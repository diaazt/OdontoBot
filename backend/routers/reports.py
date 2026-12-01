from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import Date, cast, func, select
from sqlalchemy.orm import Session

from auth_dependencies import require_roles
from config import settings
from database import get_db
from models import Appointment


router = APIRouter(prefix="/reports", tags=["Reports"], dependencies=[Depends(require_roles("admin"))])
STATUSES = ("scheduled", "confirmed", "completed", "cancelled", "no_show")


@router.get("/activity")
def activity(start: date, end: date, db: Session = Depends(get_db)):
    if not 0 <= (end - start).days < 366 or end == date.max:
        raise HTTPException(422, "Elegí un período de hasta 366 días.")
    zone = ZoneInfo(settings.clinic_timezone)
    local_day = cast(func.timezone(settings.clinic_timezone, Appointment.start_at), Date)
    query = select(local_day, Appointment.status, func.count()).where(
        Appointment.deleted_at.is_(None),
        Appointment.start_at >= datetime.combine(start, time.min, zone),
        Appointment.start_at < datetime.combine(end + timedelta(days=1), time.min, zone),
    ).group_by(local_day, Appointment.status).order_by(local_day)
    days = {}
    for day, status, count in db.execute(query):
        days.setdefault(day, dict.fromkeys(STATUSES, 0))[status] = count
    return {"timezone": settings.clinic_timezone,
            "days": [{"date": day, **counts} for day, counts in days.items()]}
