import logging
from secrets import token_urlsafe

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.config import settings
from app.models import NotificationSettings, User, UserRole
from app.security import hash_password, verify_password

logger = logging.getLogger("uvicorn.error")


def seed_demo_data(db: Session) -> None:
    db.execute(
        update(User).where(
            User.password_hash != "",
            User.subtitle.in_(["Учитель (из расписания)", "Класс (из расписания)"]),
            User.role.in_([UserRole.STUDENT.value, UserRole.TEACHER.value]),
        ).values(password_hash="")
    )

    admin = db.scalar(select(User).where(User.login == "admin"))
    if admin and admin.role != UserRole.ADMIN.value:
        raise RuntimeError("Логин admin занят аккаунтом без административной роли")
    if admin and admin.password_hash and not verify_password("123456", admin.password_hash):
        db.commit()
        return

    configured = settings.ADMIN_INITIAL_PASSWORD
    password = configured.get_secret_value() if configured else token_urlsafe(15)
    if len(password) < 8 or len(password) > 128:
        raise RuntimeError("ADMIN_INITIAL_PASSWORD должен содержать от 8 до 128 символов")
    if admin is None:
        admin = User(
            login="admin",
            full_name="Администратор",
            role=UserRole.ADMIN.value,
            subtitle="Системный администратор",
        )
        db.add(admin)
        admin.password_hash = hash_password(password)
        db.flush()
        db.add(NotificationSettings(user_id=admin.id))
    else:
        admin.password_hash = hash_password(password)
    db.commit()
    if configured is None:
        logger.info("Первый вход администратора — логин admin, пароль %s", password)
