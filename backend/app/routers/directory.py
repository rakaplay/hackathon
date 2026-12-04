from fastapi import APIRouter, Depends, Query
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Room, User
from app.schemas import RoomOut, UserOut
from app.security import get_current_user

router = APIRouter(prefix="/api/directory", tags=["directory"])


@router.get("/recipients", response_model=list[UserOut])
def list_recipients(
    q: str | None = Query(default=None, description="Поиск по ФИО или подписи"),
    role: str | None = Query(default=None, description="Фильтр по роли: teacher, staff, student"),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    stmt = select(User).where(User.is_active.is_(True))
    if role:
        stmt = stmt.where(User.role == role)
    if q:
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(or_(User.full_name.ilike(pattern), User.subtitle.ilike(pattern)))
    return list(db.scalars(stmt.order_by(User.full_name)).all())


@router.get("/rooms", response_model=list[RoomOut])
def list_rooms(
    q: str | None = Query(default=None, description="Поиск по номеру или названию кабинета"),
    floor: int | None = Query(default=None, description="Фильтр по этажу"),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    stmt = select(Room).where(Room.is_active.is_(True))
    if floor is not None:
        stmt = stmt.where(Room.floor == floor)
    if q:
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(or_(Room.number.ilike(pattern), Room.title.ilike(pattern)))
    return list(db.scalars(stmt.order_by(Room.floor, Room.number)).all())
