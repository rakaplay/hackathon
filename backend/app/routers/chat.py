import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models import Ticket, TicketMessage, User
from app.schemas import MessageCreate, MessageOut
from app.security import get_current_user

router = APIRouter(prefix="/api/tickets/{ticket_id}/messages", tags=["chat"])


def _get_accessible_ticket(ticket_id: int, current_user: User, db: Session) -> Ticket:
    ticket = db.get(Ticket, ticket_id)
    if ticket is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Заявка не найдена")
    if current_user.id not in (ticket.author_id, ticket.recipient_id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Нет доступа к чату")
    return ticket


@router.get("", response_model=list[MessageOut])
def list_messages(
    ticket_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _get_accessible_ticket(ticket_id, current_user, db)
    stmt = (
        select(TicketMessage)
        .where(TicketMessage.ticket_id == ticket_id)
        .order_by(TicketMessage.created_at.asc())
    )
    return list(db.scalars(stmt).all())


@router.post("", response_model=MessageOut, status_code=status.HTTP_201_CREATED)
def send_message(
    ticket_id: int,
    payload: MessageCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _get_accessible_ticket(ticket_id, current_user, db)
    msg = TicketMessage(ticket_id=ticket_id, sender_id=current_user.id, text=payload.text)
    db.add(msg)
    db.commit()
    db.refresh(msg)
    return msg


@router.post("/voice", response_model=MessageOut, status_code=status.HTTP_201_CREATED)
async def send_voice_message(
    ticket_id: int,
    file: UploadFile = File(...),
    duration_sec: int | None = Form(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _get_accessible_ticket(ticket_id, current_user, db)
    ext = Path(file.filename or "voice.webm").suffix or ".webm"
    filename = f"voice_{uuid.uuid4().hex}{ext}"
    dest = settings.UPLOAD_DIR / filename
    dest.write_bytes(await file.read())

    msg = TicketMessage(
        ticket_id=ticket_id,
        sender_id=current_user.id,
        voice_url=f"/uploads/{filename}",
        voice_duration_sec=duration_sec,
    )
    db.add(msg)
    db.commit()
    db.refresh(msg)
    return msg
