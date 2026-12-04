from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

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


Login = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=64)]
FullName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=128)]
Subtitle = Annotated[str, StringConstraints(strip_whitespace=True, max_length=128)]
NewPassword = Annotated[str, Field(min_length=8, max_length=128)]


class LoginRequest(BaseModel):
    login: Login
    password: str = Field(min_length=1, max_length=128)


class RegisterRequest(BaseModel):
    login: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=64, pattern=r"^[a-zA-Z0-9_.-]+$")]
    password: NewPassword
    full_name: FullName
    role: Literal["student", "teacher"] = "student"
    subtitle: Subtitle = ""


class ProfileUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    full_name: FullName
    subtitle: Subtitle = ""


class PasswordUpdate(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: NewPassword


class AnonymousReportCreate(BaseModel):
    room_id: int = Field(gt=0)
    description: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]


class AnonymousReportOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    room: RoomOut
    description: str
    status: TicketStatus
    created_at: datetime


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
    description: str | None = Field(default=None, max_length=2000)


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
    image_url: str | None = None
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


class RoomCreate(BaseModel):
    number: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=32)]
    floor: int = Field(ge=-10, le=100)


class LinkScheduleUserRequest(BaseModel):
    schedule_user_id: int = Field(gt=0)
    target_user_id: int = Field(gt=0)


class TeacherActivationCreate(BaseModel):
    user_id: int = Field(gt=0)
    password: NewPassword


class TeacherActivationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user: UserOut
    status: str
    created_at: datetime

