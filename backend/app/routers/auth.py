from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import NotificationSettings, TeacherActivationRequest, User, UserRole
from app.schemas import (
    LoginRequest,
    PasswordUpdate,
    ProfileUpdate,
    RegisterRequest,
    TeacherActivationCreate,
    TokenResponse,
    UserOut,
)
from app.security import create_access_token, get_current_user, hash_password, verify_password

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    if payload.login.lower() == "admin" or db.scalar(select(User.id).where(User.login == payload.login)) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Пользователь с таким логином уже существует",
        )
    if payload.subtitle in {"Учитель (из расписания)", "Класс (из расписания)"}:
        raise HTTPException(422, "Эта подпись зарезервирована")
    user = User(
        login=payload.login,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name,
        role=payload.role,
        subtitle=payload.subtitle,
    )
    db.add(user)
    try:
        db.flush()
        db.add(NotificationSettings(user_id=user.id))
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        if db.scalar(select(User.id).where(User.login == payload.login)) is None:
            raise
        raise HTTPException(409, "Пользователь с таким логином уже существует") from exc
    db.refresh(user)
    token = create_access_token(user)
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.login == payload.login))
    if user is None or not user.password_hash or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Неверный логин или пароль",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Аккаунт архивирован. Обратитесь к администратору.",
        )
    token = create_access_token(user)
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.get("/me", response_model=UserOut)
def me(current_user: User = Depends(get_current_user)):
    return current_user


@router.patch("/me", response_model=UserOut)
def update_profile(
    payload: ProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.subtitle in {"Учитель (из расписания)", "Класс (из расписания)"}:
        raise HTTPException(422, "Эта подпись зарезервирована")
    current_user.full_name = payload.full_name
    current_user.subtitle = payload.subtitle
    db.commit()
    db.refresh(current_user)
    return current_user


@router.post("/me/password", response_model=TokenResponse)
def change_password(
    payload: PasswordUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(400, "Текущий пароль указан неверно")
    current_user.password_hash = hash_password(payload.new_password)
    db.commit()
    db.refresh(current_user)
    return TokenResponse(access_token=create_access_token(current_user), user=UserOut.model_validate(current_user))


@router.get("/schedule-teachers", response_model=list[UserOut])
def list_schedule_teachers(db: Session = Depends(get_db)):
    return list(db.scalars(
        select(User)
        .where(User.role == UserRole.TEACHER.value, User.password_hash == "", User.is_active.is_(True))
        .order_by(User.full_name)
    ))


@router.get("/schedule-classes")
def list_schedule_classes(db: Session = Depends(get_db)):
    """Return active classes synced from the schedule, sorted by grade and letter."""
    import re
    rows = list(db.scalars(
        select(User)
        .where(
            User.role == UserRole.STUDENT.value,
            User.subtitle == "Класс (из расписания)",
            User.is_active.is_(True),
        )
    ))
    parsed = []
    for u in rows:
        m = re.match(r"^(\d+)\s*«?([А-ЯЁA-Z])»?", u.full_name, re.IGNORECASE)
        grade = m.group(1) if m else ""
        letter = m.group(2).upper() if m else ""
        label = f"{grade}{letter}" if grade and letter else u.full_name
        parsed.append({"id": u.id, "full_name": u.full_name, "grade": grade, "letter": letter, "label": label})
    parsed.sort(key=lambda item: (int(item["grade"]) if item["grade"].isdigit() else 999, item["letter"], item["full_name"]))
    return parsed


@router.post("/teacher-request", status_code=status.HTTP_201_CREATED)
def request_teacher_activation(payload: TeacherActivationCreate, db: Session = Depends(get_db)):
    user = db.get(User, payload.user_id)
    if user is None or user.role != UserRole.TEACHER.value or user.password_hash:
        raise HTTPException(404, "Неактивированный учитель из расписания не найден")
    req = TeacherActivationRequest(
        user_id=user.id,
        password_hash=hash_password(payload.password),
        status="pending",
    )
    db.add(req)
    db.commit()
    db.refresh(req)
    return {"id": req.id, "login": user.login, "status": req.status}
