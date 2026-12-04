import uuid
from collections import defaultdict
from pathlib import Path

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    UploadFile,
    WebSocket,
    WebSocketDisconnect,
    status,
)
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.database import SessionLocal, get_db
from app.models import Ticket, TicketMessage, User
from app.schemas import MessageCreate, MessageOut
from app.security import get_current_user

router = APIRouter(prefix="/api/tickets/{ticket_id}/messages", tags=["chat"])
ws_router = APIRouter(tags=["chat-ws"])

ALLOWED_IMAGE_EXTS = {".webp"}
ALLOWED_AUDIO_EXTS = {".webm"}


class ChatConnectionManager:
    def __init__(self) -> None:
        self.rooms: dict[int, list[WebSocket]] = defaultdict(list)

    async def connect(self, ticket_id: int, ws: WebSocket) -> None:
        await ws.accept()
        self.rooms[ticket_id].append(ws)

    def disconnect(self, ticket_id: int, ws: WebSocket) -> None:
        if ws in self.rooms[ticket_id]:
            self.rooms[ticket_id].remove(ws)
        if not self.rooms[ticket_id]:
            self.rooms.pop(ticket_id, None)

    async def broadcast(self, ticket_id: int, payload: dict) -> None:
        dead: list[WebSocket] = []
        for ws in list(self.rooms.get(ticket_id, [])):
            try:
                await ws.send_json(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(ticket_id, ws)


manager = ChatConnectionManager()


def _get_accessible_ticket(ticket_id: int, current_user: User, db: Session) -> Ticket:
    ticket = db.get(Ticket, ticket_id)
    if ticket is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Заявка не найдена")
    if current_user.id not in (ticket.author_id, ticket.recipient_id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Нет доступа к чату")
    return ticket


def _serialize_message(msg: TicketMessage) -> dict:
    return MessageOut.model_validate(msg).model_dump(mode="json")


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
async def send_message(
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
    await manager.broadcast(ticket_id, _serialize_message(msg))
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
    ext = Path(file.filename or "voice.webm").suffix.lower() or ".webm"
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
    await manager.broadcast(ticket_id, _serialize_message(msg))
    return msg


@router.post("/media", response_model=MessageOut, status_code=status.HTTP_201_CREATED)
async def send_media_message(
    ticket_id: int,
    file: UploadFile = File(...),
    text: str | None = Form(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    _get_accessible_ticket(ticket_id, current_user, db)
    ext = Path(file.filename or "").suffix.lower()
    if ext not in ALLOWED_IMAGE_EXTS | ALLOWED_AUDIO_EXTS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Поддерживаются только изображения .webp и аудио .webm",
        )

    filename = f"media_{uuid.uuid4().hex}{ext}"
    dest = settings.UPLOAD_DIR / filename
    dest.write_bytes(await file.read())

    msg = TicketMessage(
        ticket_id=ticket_id,
        sender_id=current_user.id,
        text=text.strip() if text and text.strip() else None,
        image_url=f"/uploads/{filename}" if ext in ALLOWED_IMAGE_EXTS else None,
        voice_url=f"/uploads/{filename}" if ext in ALLOWED_AUDIO_EXTS else None,
    )
    db.add(msg)
    db.commit()
    db.refresh(msg)
    await manager.broadcast(ticket_id, _serialize_message(msg))
    return msg


@ws_router.websocket("/ws/tickets/{ticket_id}")
async def chat_websocket(
    websocket: WebSocket,
    ticket_id: int,
    token: str = Query(...),
):
    with SessionLocal() as db:
        try:
            user = get_current_user(token=token, db=db)
        except Exception:
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            return

        ticket = db.get(Ticket, ticket_id)
        if not user or not ticket or user.id not in (ticket.author_id, ticket.recipient_id):
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            return

    await manager.connect(ticket_id, websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(ticket_id, websocket)
