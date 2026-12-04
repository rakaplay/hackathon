import io
import uuid
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models import Room, Ticket, TicketAttachment, TicketMessage, User, UserRole
from app.schemas import AttachmentOut, MessageOut, TicketCreate, TicketOut, TicketStatusUpdate
from app.security import get_current_user

router = APIRouter(prefix="/api/tickets", tags=["tickets"])


@router.post("", response_model=TicketOut, status_code=status.HTTP_201_CREATED)
def create_ticket(
    payload: TicketCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    recipient = db.get(User, payload.recipient_id)
    if recipient is None or not recipient.is_active:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Получатель не найден или неактивен")
    room = db.get(Room, payload.room_id)
    if room is None or not room.is_active:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Кабинет не найден")

    ticket = Ticket(
        author_id=current_user.id,
        recipient_id=payload.recipient_id,
        room_id=payload.room_id,
        description=payload.description,
    )
    db.add(ticket)
    db.commit()
    db.refresh(ticket)
    return ticket


@router.get("", response_model=list[TicketOut])
def list_tickets(
    direction: Literal["to_me", "from_me"] = Query(default="to_me"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    stmt = select(Ticket)
    if direction == "to_me":
        stmt = stmt.where(Ticket.recipient_id == current_user.id)
    else:
        stmt = stmt.where(Ticket.author_id == current_user.id)
    return list(db.scalars(stmt.order_by(Ticket.created_at.desc())).all())


@router.get("/shared/{share_token}")
def get_shared_ticket(share_token: str, db: Session = Depends(get_db)):
    ticket = db.scalar(select(Ticket).where(Ticket.share_token == share_token))
    if ticket is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ссылка недействительна или заявка не найдена")
    messages = list(db.scalars(
        select(TicketMessage).where(TicketMessage.ticket_id == ticket.id).order_by(TicketMessage.created_at.asc())
    ))
    return {
        "ticket": TicketOut.model_validate(ticket),
        "messages": [MessageOut.model_validate(m) for m in messages],
    }


@router.get("/{ticket_id}", response_model=TicketOut)
def get_ticket(
    ticket_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ticket = db.get(Ticket, ticket_id)
    if ticket is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Заявка не найдена")
    if current_user.id not in (ticket.author_id, ticket.recipient_id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Нет доступа к заявке")
    return ticket


@router.post("/{ticket_id}/share")
def share_ticket(
    ticket_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ticket = db.get(Ticket, ticket_id)
    if ticket is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Заявка не найдена")
    if current_user.role != UserRole.ADMIN.value and current_user.id not in (ticket.author_id, ticket.recipient_id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Нет доступа к заявке")
    if not ticket.share_token:
        ticket.share_token = uuid.uuid4().hex
        db.commit()
    return {"share_token": ticket.share_token}


@router.patch("/{ticket_id}/status", response_model=TicketOut)
def update_ticket_status(
    ticket_id: int,
    payload: TicketStatusUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ticket = db.get(Ticket, ticket_id)
    if ticket is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Заявка не найдена")
    if current_user.id not in (ticket.author_id, ticket.recipient_id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Нет доступа к заявке")

    ticket.status = payload.status.value
    db.commit()
    db.refresh(ticket)
    return ticket


def _save_image_as_webp(raw_bytes: bytes, dest: Path, max_size: int = 1600, quality: int = 80) -> None:
    """Decode an uploaded image, fix EXIF orientation, resize if large, and save as WebP."""
    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            img = ImageOps.exif_transpose(img)
            if img.mode not in ("RGB", "RGBA"):
                img = img.convert("RGB")
            img.thumbnail((max_size, max_size))
            img.save(dest, format="WEBP", quality=quality, method=6)
    except UnidentifiedImageError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Файл не является корректным изображением",
        ) from exc


@router.post("/{ticket_id}/attachments", response_model=AttachmentOut, status_code=status.HTTP_201_CREATED)
async def upload_attachment(
    ticket_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ticket = db.get(Ticket, ticket_id)
    if ticket is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Заявка не найдена")
    if current_user.id not in (ticket.author_id, ticket.recipient_id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Нет доступа к заявке")

    filename = f"{uuid.uuid4().hex}.webp"
    dest = settings.UPLOAD_DIR / filename
    _save_image_as_webp(await file.read(), dest)

    attachment = TicketAttachment(ticket_id=ticket.id, file_url=f"/uploads/{filename}")
    db.add(attachment)
    db.commit()
    db.refresh(attachment)
    return attachment
