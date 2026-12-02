from datetime import datetime
from pydantic import BaseModel, ConfigDict

from app.models import TicketStatus


class RoomOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    number: str
    floor: int
    title: str | None = None


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    login: str
    full_name: str
    role: str
    subtitle: str
    default_room: RoomOut | None = None


class LoginRequest(BaseModel):
    login: str
    password: str


class RegisterRequest(BaseModel):
    login: str
    password: str
    full_name: str
    role: str = "teacher"
    subtitle: str = ""


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class AttachmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    file_url: str


class TicketCreate(BaseModel):
    recipient_id: int
    room_id: int
    description: str | None = None


class TicketStatusUpdate(BaseModel):
    status: TicketStatus


class TicketOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    author: UserOut
    recipient: UserOut
    room: RoomOut
    description: str | None = None
    status: str
    created_at: datetime
    updated_at: datetime
    attachments: list[AttachmentOut] = []
    last_message: "MessageOut | None" = None


class MessageCreate(BaseModel):
    text: str


class MessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    ticket_id: int
    sender: UserOut
    text: str | None = None
    voice_url: str | None = None
    voice_duration_sec: int | None = None
    created_at: datetime


class NotificationSettingsOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    push_enabled: bool
    new_tickets_to_me: bool
    chat_messages: bool
    dnd_after_19: bool


class NotificationSettingsUpdate(BaseModel):
    push_enabled: bool | None = None
    new_tickets_to_me: bool | None = None
    chat_messages: bool | None = None
    dnd_after_19: bool | None = None
