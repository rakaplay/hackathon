from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models import AnonymousReport, Room, Ticket, TicketStatus, User, UserRole
from app.schemas import AnonymousReportCreate, AnonymousReportOut, RoomCreate, RoomOut, TicketStatusUpdate
from app.security import require_admin

public = APIRouter(prefix="/api/public", tags=["anonymous reports"])
admin = APIRouter(prefix="/api/admin", tags=["admin"], dependencies=[Depends(require_admin)])


@public.get("/rooms", response_model=list[RoomOut])
def rooms(db: Session = Depends(get_db)):
    return list(db.scalars(select(Room).order_by(Room.floor, Room.number)))


@public.post("/reports", status_code=201)
def submit_report(payload: AnonymousReportCreate, db: Session = Depends(get_db)):
    if db.get(Room, payload.room_id) is None:
        raise HTTPException(404, "Кабинет не найден")
    report = AnonymousReport(room_id=payload.room_id, description=payload.description)
    db.add(report)
    db.commit()
    return {"id": report.id}


@admin.post("/rooms", response_model=RoomOut, status_code=201)
def create_room(payload: RoomCreate, db: Session = Depends(get_db)):
    room = Room(number=payload.number, floor=payload.floor)
    db.add(room)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        if db.scalar(select(Room.id).where(Room.number == payload.number)) is None:
            raise
        raise HTTPException(409, "Кабинет с таким номером уже есть") from exc
    db.refresh(room)
    return room


@admin.get("/reports", response_model=list[AnonymousReportOut])
def list_reports(
    status: TicketStatus | None = None,
    before: int | None = Query(default=None, gt=0),
    db: Session = Depends(get_db),
):
    stmt = select(AnonymousReport).options(joinedload(AnonymousReport.room))
    if status is not None:
        stmt = stmt.where(AnonymousReport.status == status.value)
    if before is not None:
        stmt = stmt.where(AnonymousReport.id < before)
    return list(db.scalars(stmt.order_by(AnonymousReport.id.desc()).limit(50)))


@admin.patch("/reports/{report_id}/status", response_model=AnonymousReportOut)
def update_report(report_id: int, payload: TicketStatusUpdate, db: Session = Depends(get_db)):
    report = db.get(AnonymousReport, report_id)
    if report is None:
        raise HTTPException(404, "Обращение не найдено")
    report.status = payload.status.value
    db.commit()
    db.refresh(report)
    return report


@admin.get("/stats")
def stats(db: Session = Depends(get_db)):
    accounts = dict(db.execute(
        select(User.role, func.count()).where(
            User.password_hash != "",
            User.subtitle.not_in(["Учитель (из расписания)", "Класс (из расписания)"]),
            User.role.in_([UserRole.STUDENT.value, UserRole.TEACHER.value]),
        ).group_by(User.role)
    ).all())
    return {
        "students": accounts.get(UserRole.STUDENT.value, 0),
        "teachers": accounts.get(UserRole.TEACHER.value, 0),
        "tickets": db.scalar(select(func.count()).select_from(Ticket)),
        "anonymous_reports": db.scalar(select(func.count()).select_from(AnonymousReport)),
        "new_anonymous_reports": db.scalar(select(func.count()).select_from(AnonymousReport).where(
            AnonymousReport.status == TicketStatus.NEW.value
        )),
    }
