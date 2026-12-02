from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import NotificationSettings, User, UserRole
from app.security import hash_password


def seed_demo_data(db: Session) -> None:
    if db.scalar(select(User.id).limit(1)) is not None:
        return

    admin = User(
        login="admin",
        password_hash=hash_password("123456"),
        full_name="Администратор",
        role=UserRole.ADMIN.value,
        subtitle="Системный администратор",
    )
    db.add(admin)
    db.flush()
    db.add(NotificationSettings(user_id=admin.id))
    db.commit()
