from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import NotificationSettings, User
from app.schemas import NotificationSettingsOut, NotificationSettingsUpdate
from app.security import get_current_user

router = APIRouter(prefix="/api/settings", tags=["settings"])


@router.get("/notifications", response_model=NotificationSettingsOut)
def get_notification_settings(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    prefs = db.get(NotificationSettings, current_user.id)
    if prefs is None:
        prefs = NotificationSettings(user_id=current_user.id)
        db.add(prefs)
        db.commit()
        db.refresh(prefs)
    return prefs


@router.patch("/notifications", response_model=NotificationSettingsOut)
def update_notification_settings(
    payload: NotificationSettingsUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    prefs = db.get(NotificationSettings, current_user.id)
    if prefs is None:
        prefs = NotificationSettings(user_id=current_user.id)
        db.add(prefs)

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(prefs, field, value)

    db.commit()
    db.refresh(prefs)
    return prefs
