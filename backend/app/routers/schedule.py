import json
import re
import urllib.request
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import NotificationSettings, Room, User, UserRole
from app.security import get_current_user, hash_password

router = APIRouter(prefix="/api/schedule", tags=["schedule"])

DEFAULT_NIKA_URL = "https://lyceum.nstu.ru/rasp/nika_data_02122026_192126.js"
SCHEDULE_PAGE_URL = "https://lyceum.nstu.ru/rasp/m.schedule.html"

_TRANSLIT = {
    "а": "a", "б": "b", "в": "v", "г": "g", "д": "d", "е": "e", "ё": "e",
    "ж": "zh", "з": "z", "и": "i", "й": "y", "к": "k", "л": "l", "м": "m",
    "н": "n", "о": "o", "п": "p", "р": "r", "с": "s", "т": "t", "у": "u",
    "ф": "f", "х": "h", "ц": "ts", "ч": "ch", "ш": "sh", "щ": "sch", "ъ": "",
    "ы": "y", "ь": "", "э": "e", "ю": "yu", "я": "ya",
}


def _slugify(text: str) -> str:
    res = []
    for ch in text.lower():
        if ch in _TRANSLIT:
            res.append(_TRANSLIT[ch])
        elif ch.isalnum():
            res.append(ch)
        elif ch in (" ", "-", "."):
            res.append("_")
    slug = re.sub(r"_+", "_", "".join(res)).strip("_")
    return slug or "user"


def _fetch_nika_data(url: str = DEFAULT_NIKA_URL) -> dict[str, Any]:
    try:
        raw = urllib.request.urlopen(url, timeout=10).read().decode("utf-8-sig")
        json_part = raw.split("var NIKA=", 1)[1].rstrip(";\r\n ")
        return json.loads(json_part)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Не удалось загрузить расписание: {exc}",
        ) from exc


def _infer_floor(room_number: str) -> int:
    m = re.match(r"^\d+[кk](\d+)", room_number, re.IGNORECASE)
    if m:
        room_digits = m.group(1)
        return int(room_digits[0]) if room_digits else 1
    digits = "".join(ch for ch in room_number if ch.isdigit())
    if digits and digits[0].isdigit():
        return int(digits[0])
    return 1


def _format_room(raw_room: str) -> tuple[str, int, str | None]:
    num = re.sub(r"\s+", " ", str(raw_room).strip())
    m = re.match(r"^(\d+)[кk](\d+.*)$", num, re.IGNORECASE)
    if m:
        corp, aud = m.group(1), m.group(2)
        return num, _infer_floor(num), f"{corp} корпус НГТУ, ауд. {aud}"
    return num, _infer_floor(num), None


def _format_teacher_name(raw_name: str) -> str:
    name = re.sub(r"\s+", " ", str(raw_name).strip())
    # Add missing trailing dot on initials like "Авдюшева М.Н" -> "Авдюшева М.Н."
    if re.search(r"\b[А-ЯЁ]\.[А-ЯЁ]$", name):
        name += "."
    return name


def _format_class_name(raw_class: str) -> str:
    cls = re.sub(r"\s+", " ", str(raw_class).strip())
    m = re.match(r"^(\d+)\s*([а-яёa-z])$", cls, re.IGNORECASE)
    if m:
        return f"{m.group(1)} «{m.group(2).upper()}» класс"
    return f"{cls} класс"


@router.get("/overview")
def get_schedule_overview(url: str = Query(default=DEFAULT_NIKA_URL)):
    """Return parsed teachers, classes, rooms, and lesson times from NIKA."""
    data = _fetch_nika_data(url)
    return {
        "export_date": data.get("EXPORT_DATE"),
        "export_time": data.get("EXPORT_TIME"),
        "teachers": data.get("TEACHERS", {}),
        "classes": data.get("CLASSES", {}),
        "rooms": data.get("ROOMS", {}),
        "subjects": data.get("SUBJECTS", {}),
        "lesson_times": data.get("LESSON_TIMES", {}),
    }


@router.post("/sync")
def sync_schedule_to_db(
    url: str = Query(default=DEFAULT_NIKA_URL),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Sync rooms, teachers, and classes from NIKA schedule into the local database."""
    data = _fetch_nika_data(url)
    rooms_added = 0
    users_added = 0

    existing_rooms = {r.number for r in db.scalars(select(Room)).all()}
    for room_num in data.get("ROOMS", {}).values():
        num, floor, title = _format_room(room_num)
        if num and num not in existing_rooms:
            db.add(Room(number=num, floor=floor, title=title))
            existing_rooms.add(num)
            rooms_added += 1

    existing_logins = {u.login for u in db.scalars(select(User)).all()}
    existing_names = {u.full_name for u in db.scalars(select(User)).all()}
    default_pw = hash_password("123456")

    for teacher_name in data.get("TEACHERS", {}).values():
        name = _format_teacher_name(teacher_name)
        if not name or name in existing_names:
            continue
        base_login = _slugify(name)
        login = base_login
        idx = 2
        while login in existing_logins:
            login = f"{base_login}_{idx}"
            idx += 1
        user = User(
            login=login,
            password_hash=default_pw,
            full_name=name,
            role=UserRole.TEACHER.value,
            subtitle="Учитель (из расписания)",
        )
        db.add(user)
        db.flush()
        db.add(NotificationSettings(user_id=user.id))
        existing_logins.add(login)
        existing_names.add(name)
        users_added += 1

    for class_name in data.get("CLASSES", {}).values():
        name = _format_class_name(class_name)
        if not name or name in existing_names:
            continue
        base_login = f"class_{_slugify(str(class_name))}"
        login = base_login
        idx = 2
        while login in existing_logins:
            login = f"{base_login}_{idx}"
            idx += 1
        user = User(
            login=login,
            password_hash=default_pw,
            full_name=name,
            role=UserRole.STUDENT.value,
            subtitle="Класс (из расписания)",
        )
        db.add(user)
        db.flush()
        db.add(NotificationSettings(user_id=user.id))
        existing_logins.add(login)
        existing_names.add(name)
        users_added += 1

    db.commit()
    return {
        "status": "synced",
        "rooms_added": rooms_added,
        "users_added": users_added,
    }
