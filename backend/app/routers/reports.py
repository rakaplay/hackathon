import re
import secrets

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models import (
    AnonymousReport,
    NotificationSettings,
    Room,
    TeacherActivationRequest,
    Ticket,
    TicketAttachment,
    TicketMessage,
    TicketStatus,
    User,
    UserRole,
)
from app.schemas import (
    AnonymousReportCreate,
    AnonymousReportOut,
    LinkScheduleUserRequest,
    RoomCreate,
    RoomOut,
    TeacherActivationOut,
    TicketStatusUpdate,
    UserOut,
)
from app.security import hash_password, require_admin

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
            User.is_active.is_(True),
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


@admin.get("/teacher-links")
def list_teacher_links(db: Session = Depends(get_db)):
    schedule_teachers = list(db.scalars(
        select(User).where(
            User.role == UserRole.TEACHER.value,
            User.password_hash == "",
            User.is_active.is_(True),
        ).order_by(User.full_name)
    ))
    real_teachers = list(db.scalars(
        select(User).where(
            User.role.in_([UserRole.TEACHER.value, UserRole.STAFF.value, UserRole.ADMIN.value]),
            User.password_hash != "",
            User.is_active.is_(True),
        ).order_by(User.full_name)
    ))
    return {
        "schedule_teachers": [UserOut.model_validate(u) for u in schedule_teachers],
        "real_teachers": [UserOut.model_validate(u) for u in real_teachers],
    }


@admin.post("/link-teacher")
def link_teacher(payload: LinkScheduleUserRequest, db: Session = Depends(get_db)):
    if payload.schedule_user_id == payload.target_user_id:
        raise HTTPException(400, "Нельзя привязать пользователя к самому себе")
    sched = db.get(User, payload.schedule_user_id)
    target = db.get(User, payload.target_user_id)
    if sched is None or sched.password_hash:
        raise HTTPException(404, "Запись из расписания не найдена")
    if target is None or not target.password_hash:
        raise HTTPException(404, "Реальный аккаунт не найден")

    res_rec = db.execute(
        update(Ticket).where(Ticket.recipient_id == sched.id).values(recipient_id=target.id)
    )
    res_auth = db.execute(
        update(Ticket).where(Ticket.author_id == sched.id).values(author_id=target.id)
    )
    db.execute(
        update(TicketMessage).where(TicketMessage.sender_id == sched.id).values(sender_id=target.id)
    )
    db.execute(delete(NotificationSettings).where(NotificationSettings.user_id == sched.id))
    db.delete(sched)
    db.commit()
    return {"linked": True, "moved_tickets": (res_rec.rowcount or 0) + (res_auth.rowcount or 0)}


@admin.get("/teacher-requests", response_model=list[TeacherActivationOut])
def list_teacher_requests(db: Session = Depends(get_db)):
    return list(db.scalars(
        select(TeacherActivationRequest)
        .options(joinedload(TeacherActivationRequest.user))
        .where(TeacherActivationRequest.status == "pending")
        .order_by(TeacherActivationRequest.id.desc())
    ))


@admin.post("/teacher-requests/{req_id}/approve")
def approve_teacher_request(req_id: int, db: Session = Depends(get_db)):
    req = db.get(TeacherActivationRequest, req_id)
    if req is None or req.status != "pending":
        raise HTTPException(404, "Запрос не найден")
    user = db.get(User, req.user_id)
    if user is None:
        raise HTTPException(404, "Пользователь не найден")
    user.password_hash = req.password_hash
    if user.subtitle == "Учитель (из расписания)":
        user.subtitle = "Учитель"
    req.status = "approved"
    db.execute(
        update(TeacherActivationRequest)
        .where(
            TeacherActivationRequest.user_id == user.id,
            TeacherActivationRequest.id != req.id,
            TeacherActivationRequest.status == "pending",
        )
        .values(status="rejected")
    )
    db.commit()
    return {"approved": True, "login": user.login}


@admin.post("/teacher-requests/{req_id}/reject")
def reject_teacher_request(req_id: int, db: Session = Depends(get_db)):
    req = db.get(TeacherActivationRequest, req_id)
    if req is None or req.status != "pending":
        raise HTTPException(404, "Запрос не найден")
    req.status = "rejected"
    db.commit()
    return {"rejected": True}


@admin.post("/teachers/generate-accounts")
def generate_teacher_accounts(db: Session = Depends(get_db)):
    alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    teachers = list(db.scalars(
        select(User)
        .where(User.role == UserRole.TEACHER.value, User.password_hash == "", User.is_active.is_(True))
        .order_by(User.full_name)
    ))
    created = []
    for user in teachers:
        pwd = "".join(secrets.choice(alphabet) for _ in range(10))
        user.password_hash = hash_password(pwd)
        if user.subtitle == "Учитель (из расписания)":
            user.subtitle = "Учитель"
        created.append({
            "id": user.id,
            "full_name": user.full_name,
            "login": user.login,
            "password": pwd,
        })
    if created:
        db.execute(
            update(TeacherActivationRequest)
            .where(
                TeacherActivationRequest.user_id.in_([item["id"] for item in created]),
                TeacherActivationRequest.status == "pending",
            )
            .values(status="rejected")
        )
    db.commit()
    return {"created": created}


@admin.post("/danger/advance-year")
def danger_advance_academic_year(db: Session = Depends(get_db)):
    """Promote active student accounts by 1 grade, archive 11th grade graduates, and archive old schedule classes."""
    students = list(db.scalars(
        select(User).where(
            User.role == UserRole.STUDENT.value,
            User.password_hash != "",
            User.is_active.is_(True),
        )
    ))
    promoted = 0
    graduated = 0
    for student in students:
        m = re.match(r"^\s*(\d+)\s*(.*)$", student.subtitle or "")
        if not m:
            continue
        grade = int(m.group(1))
        suffix = m.group(2).strip()
        if grade >= 11:
            student.is_active = False
            graduated += 1
        elif 1 <= grade < 11:
            student.subtitle = f"{grade + 1}{suffix}"
            promoted += 1

    res_sched = db.execute(
        update(User)
        .where(
            User.role == UserRole.STUDENT.value,
            User.password_hash == "",
            User.subtitle == "Класс (из расписания)",
            User.is_active.is_(True),
        )
        .values(is_active=False)
    )
    db.commit()
    return {
        "promoted": promoted,
        "graduated": graduated,
        "schedule_classes_archived": res_sched.rowcount or 0,
    }


@admin.post("/danger/archive-schedule")
def danger_archive_schedule_entries(db: Session = Depends(get_db)):
    """Archive all unactivated schedule-only teachers and classes."""
    res = db.execute(
        update(User)
        .where(User.password_hash == "", User.is_active.is_(True))
        .values(is_active=False)
    )
    db.commit()
    return {"archived": res.rowcount or 0}


@admin.post("/danger/close-open-tickets")
def danger_close_open_tickets(db: Session = Depends(get_db)):
    """Mark all open tickets and anonymous reports as done."""
    open_statuses = [TicketStatus.NEW.value, TicketStatus.IN_PROGRESS.value]
    t_res = db.execute(
        update(Ticket).where(Ticket.status.in_(open_statuses)).values(status=TicketStatus.DONE.value)
    )
    r_res = db.execute(
        update(AnonymousReport).where(AnonymousReport.status.in_(open_statuses)).values(status=TicketStatus.DONE.value)
    )
    db.commit()
    return {
        "tickets_closed": t_res.rowcount or 0,
        "reports_closed": r_res.rowcount or 0,
    }


@admin.post("/danger/purge-tickets")
def danger_purge_tickets(db: Session = Depends(get_db)):
    """Delete all tickets, messages, attachments, and anonymous reports (keeps users and rooms)."""
    db.execute(delete(TicketAttachment))
    db.execute(delete(TicketMessage))
    t_res = db.execute(delete(Ticket))
    r_res = db.execute(delete(AnonymousReport))
    db.commit()
    return {
        "tickets_deleted": t_res.rowcount or 0,
        "reports_deleted": r_res.rowcount or 0,
    }
