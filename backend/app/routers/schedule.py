import json
import re
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import NotificationSettings, Room, User, UserRole
from app.security import get_current_user, require_admin

router = APIRouter(prefix="/api/schedule", tags=["schedule"])

SCHEDULE_PAGE_URL = "https://lyceum.nstu.ru/rasp/m.schedule.html"
_NIKA_SCRIPT_RE = re.compile(r"""src=["']([^"']*nika_data_[^"']+\.js)["']""", re.IGNORECASE)
_USER_AGENT = "Mozilla/5.0 (compatible; SchoolHelper/1.0)"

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


def _decode_bytes(raw: bytes, charset: str | None = None) -> str:
    """Decode HTTP response bytes using declared charset, UTF-8, or Windows-1251."""
    candidates: list[str] = []
    for enc in (charset, "utf-8-sig", "utf-8", "cp1251"):
        if enc and enc.lower() not in candidates:
            candidates.append(enc.lower())
    for enc in candidates:
        try:
            return raw.decode(enc)
        except (LookupError, UnicodeDecodeError):
            continue
    return raw.decode("utf-8", errors="replace")


def _format_http_error(exc: Exception) -> str:
    """Fix mojibake in urllib HTTPError reason phrases (latin-1 -> utf-8/cp1251)."""
    if isinstance(exc, urllib.error.HTTPError):
        reason = exc.reason or ""
        try:
            raw_reason = reason.encode("latin-1")
            try:
                reason = raw_reason.decode("utf-8")
            except UnicodeDecodeError:
                reason = raw_reason.decode("cp1251")
        except (UnicodeEncodeError, UnicodeDecodeError):
            pass
        return f"HTTP Error {exc.code}: {reason}"
    return str(exc)


def _validate_schedule_url(url: str) -> None:
    parsed = urllib.parse.urlsplit(url)
    if parsed.scheme != "https" or parsed.netloc.lower() != urllib.parse.urlsplit(SCHEDULE_PAGE_URL).netloc:
        raise ValueError("Разрешены только HTTPS-ссылки на сайт расписания лицея")


class ScheduleRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        _validate_schedule_url(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def _fetch_text(url: str) -> str:
    _validate_schedule_url(url)
    req = urllib.request.Request(url, headers={"User-Agent": _USER_AGENT})
    with urllib.request.build_opener(ScheduleRedirect()).open(req, timeout=10) as resp:
        charset = resp.headers.get_content_charset() if resp.headers else None
        return _decode_bytes(resp.read(20_000_001), charset)


def _discover_nika_url() -> str:
    """Fetch SCHEDULE_PAGE_URL and extract the current nika_data_*.js script URL."""
    html = _fetch_text(SCHEDULE_PAGE_URL)
    match = _NIKA_SCRIPT_RE.search(html)
    if not match:
        raise ValueError("На странице расписания не найдена ссылка на файл nika_data_*.js")
    return urllib.parse.urljoin(SCHEDULE_PAGE_URL, match.group(1))


def _fetch_nika_data(url: str | None = None) -> tuple[dict[str, Any], str]:
    try:
        resolved_url = url.strip() if url and url.strip() else _discover_nika_url()
        raw = _fetch_text(resolved_url)
        if "var NIKA=" not in raw:
            raise ValueError("Некорректный формат файла расписания (не найден var NIKA=)")
        json_part = raw.split("var NIKA=", 1)[1].rstrip(";\r\n ")
        return json.loads(json_part), resolved_url
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Не удалось загрузить расписание: {_format_http_error(exc)}",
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
def get_schedule_overview(url: str | None = Query(default=None), _: User = Depends(get_current_user)):
    """Return parsed teachers, classes, rooms, and lesson times from NIKA."""
    data, resolved_url = _fetch_nika_data(url)
    return {
        "source_url": resolved_url,
        "export_date": data.get("EXPORT_DATE"),
        "export_time": data.get("EXPORT_TIME"),
        "teachers": data.get("TEACHERS", {}),
        "classes": data.get("CLASSES", {}),
        "rooms": data.get("ROOMS", {}),
        "subjects": data.get("SUBJECTS", {}),
        "lesson_times": data.get("LESSON_TIMES", {}),
    }


def _current_academic_year() -> str:
    now = datetime.now(timezone.utc)
    start = now.year if now.month >= 8 else now.year - 1
    return f"{start}-{start + 1}"


@router.post("/sync")
def sync_schedule_to_db(
    url: str | None = Query(default=None),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """Sync rooms, teachers, and classes from NIKA schedule into the local database."""
    data, resolved_url = _fetch_nika_data(url)
    academic_year = _current_academic_year()
    rooms_added = 0
    teachers_added = 0
    classes_added = 0
    reactivated = 0
    deactivated = 0

    existing_rooms = {r.number: r for r in db.scalars(select(Room)).all()}
    for room_num in data.get("ROOMS", {}).values():
        num, floor, title = _format_room(room_num)
        if not num:
            continue
        room = existing_rooms.get(num)
        if room is None:
            room = Room(number=num, floor=floor, title=title, is_active=True)
            db.add(room)
            existing_rooms[num] = room
            rooms_added += 1
        elif not room.is_active:
            room.is_active = True
            reactivated += 1

    all_users = list(db.scalars(select(User)).all())
    existing_logins = {u.login for u in all_users}
    users_by_name = {u.full_name: u for u in all_users}

    nika_teacher_names: set[str] = set()
    for teacher_name in data.get("TEACHERS", {}).values():
        name = _format_teacher_name(teacher_name)
        if not name:
            continue
        nika_teacher_names.add(name)
        existing = users_by_name.get(name)
        if existing is not None:
            if not existing.is_active:
                existing.is_active = True
                reactivated += 1
            if existing.subtitle == "Учитель (из расписания)":
                existing.academic_year = academic_year
            continue
        base_login = _slugify(name)
        login = base_login
        idx = 2
        while login in existing_logins:
            login = f"{base_login}_{idx}"
            idx += 1
        user = User(
            login=login,
            password_hash="",
            full_name=name,
            role=UserRole.TEACHER.value,
            subtitle="Учитель (из расписания)",
            is_active=True,
            academic_year=academic_year,
        )
        db.add(user)
        db.flush()
        db.add(NotificationSettings(user_id=user.id))
        existing_logins.add(login)
        users_by_name[name] = user
        teachers_added += 1

    nika_class_names: set[str] = set()
    for class_name in data.get("CLASSES", {}).values():
        name = _format_class_name(class_name)
        if not name:
            continue
        nika_class_names.add(name)
        existing = users_by_name.get(name)
        if existing is not None:
            if not existing.is_active:
                existing.is_active = True
                reactivated += 1
            if existing.subtitle == "Класс (из расписания)":
                existing.academic_year = academic_year
            continue
        base_login = f"class_{_slugify(str(class_name))}"
        login = base_login
        idx = 2
        while login in existing_logins:
            login = f"{base_login}_{idx}"
            idx += 1
        user = User(
            login=login,
            password_hash="",
            full_name=name,
            role=UserRole.STUDENT.value,
            subtitle="Класс (из расписания)",
            is_active=True,
            academic_year=academic_year,
        )
        db.add(user)
        db.flush()
        db.add(NotificationSettings(user_id=user.id))
        existing_logins.add(login)
        users_by_name[name] = user
        classes_added += 1

    # Deactivate schedule-only teachers and classes that are no longer in NIKA
    for user in all_users:
        if not user.is_active or user.password_hash:
            continue
        if user.subtitle == "Учитель (из расписания)" and user.full_name not in nika_teacher_names:
            user.is_active = False
            deactivated += 1
        elif user.subtitle == "Класс (из расписания)" and user.full_name not in nika_class_names:
            user.is_active = False
            deactivated += 1

    db.commit()
    return {
        "status": "synced",
        "academic_year": academic_year,
        "source_url": resolved_url,
        "rooms_added": rooms_added,
        "teachers_added": teachers_added,
        "classes_added": classes_added,
        "users_added": teachers_added + classes_added,
        "reactivated": reactivated,
        "deactivated": deactivated,
    }
