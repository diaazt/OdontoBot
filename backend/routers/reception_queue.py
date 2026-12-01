from datetime import date, datetime, time, timedelta, timezone
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

import crud
from auth_dependencies import require_roles
from config import settings
from database import get_db
from services.appointment_history import record
from models import Appointment, Patient, Professional, ReceptionCase, Service, WaitEntry, WaitOffer

staff = Depends(require_roles("admin", "secretary"))
router = APIRouter(prefix="/reception", tags=["Recepción"])
zone = ZoneInfo(settings.clinic_timezone)


class EntryInput(BaseModel):
    patient_id: int
    service_id: int
    professional_id: int | None = None
    from_day: date
    until_day: date
    earliest: time
    latest: time


class Acceptance(BaseModel):
    move_id: int | None = None


class CaseInput(BaseModel):
    request_key: UUID
    message: str = Field(min_length=1, max_length=3000)
    summary: str = Field(max_length=2000)
    question: str = Field(min_length=1, max_length=2000)


def conflict(message):
    raise HTTPException(409, message)


def active(item):
    return item and item.active and not item.deleted_at


def live_gap(source):
    return source and not source.deleted_at and source.status == "cancelled" and source.start_at > datetime.now(timezone.utc)


def fits(db, entry, source):
    if not live_gap(source) or entry.status != "waiting" or source.patient_id == entry.patient_id: return False
    if db.scalar(select(WaitOffer.id).where(WaitOffer.entry_id==entry.id, WaitOffer.source_id==source.id, WaitOffer.status=="declined").limit(1)): return False
    if db.scalar(select(WaitOffer.id).where(WaitOffer.source_id==source.id,WaitOffer.status=="accepted").limit(1)): return False
    service = db.get(Service, entry.service_id)
    if not active(service) or not active(db.get(Patient,entry.patient_id)) or not active(db.get(Professional,source.professional_id)): return False
    if entry.professional_id not in (None,source.professional_id): return False
    start = source.start_at.astimezone(zone)
    end = start + timedelta(minutes=service.estimated_duration_minutes)
    if not (entry.from_day <= start.date() <= entry.until_day and start.date()==end.date()
            and entry.earliest <= start.time() and end.time() <= entry.latest and end <= source.end_at): return False
    periods = crud.get_active_working_hours_for_weekday(db,source.professional_id,start.weekday())
    if not any(p.start_time <= start.time() and end.time() <= p.end_time for p in periods): return False
    if crud.find_overlapping_time_off(db,source.professional_id,start,end): return False
    if crud.find_overlapping_appointment(db,source.professional_id,start,end): return False
    return not db.scalar(select(Appointment.id).where(Appointment.patient_id==entry.patient_id,
        Appointment.deleted_at.is_(None),Appointment.status.in_(("scheduled","confirmed")),
        Appointment.start_at<end,Appointment.end_at>start).limit(1))


def later_bookings(db, entry, source):
    return list(db.scalars(select(Appointment).where(Appointment.patient_id==entry.patient_id,
        Appointment.service_id==entry.service_id,Appointment.deleted_at.is_(None),
        Appointment.status.in_(("scheduled","confirmed")),Appointment.start_at>source.start_at).order_by(Appointment.start_at)))


@router.post("/waitlist", dependencies=[staff], status_code=201)
def add_entry(data: EntryInput, db: Session=Depends(get_db)):
    if data.from_day>data.until_day or data.until_day<datetime.now(zone).date() or data.earliest>=data.latest:
        raise HTTPException(422,"Revisá el período y la franja horaria.")
    if not active(db.get(Patient,data.patient_id)) or not active(db.get(Service,data.service_id)):
        conflict("Paciente o servicio inactivo.")
    if data.professional_id is not None and not active(db.get(Professional,data.professional_id)):
        conflict("Profesional inactivo.")
    entry=WaitEntry(**data.model_dump(),status="waiting")
    db.add(entry); db.commit()
    return {"id":entry.id}


@router.get("/waitlist", dependencies=[staff])
def entries(source_id: int | None=None, db: Session=Depends(get_db)):
    source=db.get(Appointment,source_id) if source_id else None
    if source_id and not live_gap(source): conflict("El turno debe ser una cancelación futura.")
    result=[]
    for entry in db.scalars(select(WaitEntry).where(WaitEntry.status=="waiting").order_by(WaitEntry.id)):
        if source and not fits(db,entry,source): continue
        patient=db.get(Patient,entry.patient_id)
        service=db.get(Service,entry.service_id)
        professional=db.get(Professional,entry.professional_id) if entry.professional_id else None
        offer=db.scalar(select(WaitOffer).where(WaitOffer.entry_id==entry.id,WaitOffer.source_id==source_id,
                        WaitOffer.status=="offered")) if source else None
        pending = [] if source else [
            {"source_id":gap.id, "start":gap.start_at}
            for gap in db.scalars(select(Appointment).join(WaitOffer,WaitOffer.source_id==Appointment.id)
                .where(WaitOffer.entry_id==entry.id,WaitOffer.status=="offered",Appointment.status=="cancelled",
                       Appointment.deleted_at.is_(None),Appointment.start_at>datetime.now(timezone.utc))
                .order_by(Appointment.start_at))
            if fits(db,entry,gap)
        ]
        local_start=source.start_at.astimezone(zone) if source else None
        result.append(dict(id=entry.id,patient=f"{patient.first_name} {patient.last_name}",service=service.name,
            professional=f"{professional.first_name} {professional.last_name}" if professional else "Cualquiera",
            from_day=entry.from_day,until_day=entry.until_day,earliest=entry.earliest,latest=entry.latest,
            offer_id=offer.id if offer else None, pending=pending,
            message=(f"Hola, {patient.first_name}. Tenemos un horario disponible el {local_start:%d/%m/%Y} a las {local_start:%H:%M}. ¿Te interesa?" if source else None),
            later=[{"id":a.id,"start":a.start_at} for a in later_bookings(db,entry,source)] if source else []))
    return result


def lock_pair(db, source_id, entry_id):
    source=db.get(Appointment,source_id,with_for_update=True)
    entry=db.get(WaitEntry,entry_id,with_for_update=True)
    if not source or not entry: raise HTTPException(404,"Turno o solicitud inexistente.")
    crud.lock_professional_schedule(db, source.professional_id)
    return source,entry


@router.post("/waitlist/{entry_id}/offers/{source_id}", dependencies=[staff])
def offer(entry_id:int,source_id:int,db: Session=Depends(get_db)):
    source,entry=lock_pair(db,source_id,entry_id)
    if not fits(db,entry,source): conflict("El horario ya no es compatible.")
    old=db.scalar(select(WaitOffer).where(WaitOffer.source_id==source_id,WaitOffer.entry_id==entry_id,WaitOffer.status=="offered"))
    if old: return {"id":old.id}
    row=WaitOffer(source_id=source_id,entry_id=entry_id,status="offered",slot_start=source.start_at,professional_id=source.professional_id)
    db.add(row)
    record(db,source.id,"Registró una oferta a la lista de espera")
    db.commit()
    return {"id":row.id}


@router.post("/offers/{offer_id}/accept", dependencies=[staff])
def accept(offer_id:int,data:Acceptance,db:Session=Depends(get_db)):
    row=db.get(WaitOffer,offer_id,with_for_update=True)
    if not row: raise HTTPException(404,"Oferta inexistente.")
    if row.status=="accepted": return {"appointment_id":row.replacement_id}
    source,entry=lock_pair(db,row.source_id,row.entry_id)
    db.get(Patient,entry.patient_id,with_for_update=True)
    if (row.status!="offered" or row.slot_start!=source.start_at or row.professional_id!=source.professional_id
            or not fits(db,entry,source)): conflict("El horario cambió. Volvé a consultar la agenda.")
    later=later_bookings(db,entry,source)
    if later and data.move_id not in [a.id for a in later]: conflict("Seleccioná el turno existente que se adelantará.")
    if data.move_id:
        booking=db.scalar(select(Appointment).where(Appointment.id==data.move_id).with_for_update().execution_options(populate_existing=True))
        if not booking or booking.patient_id!=entry.patient_id or booking.service_id!=entry.service_id or booking.deleted_at or booking.status not in ("scheduled","confirmed") or booking.start_at<=source.start_at:
            conflict("El turno original cambió.")
    else:
        booking=Appointment(patient_id=entry.patient_id,service_id=entry.service_id)
        db.add(booking)
    booking.professional_id=source.professional_id
    booking.start_at=source.start_at
    booking.end_at=source.start_at+timedelta(minutes=db.get(Service,entry.service_id).estimated_duration_minutes)
    booking.status="confirmed"
    db.flush()
    row.replacement_id=booking.id
    row.status="accepted"
    record(db,source.id,"Hueco cubierto con el turno #" + str(booking.id))
    record(db,booking.id,"Oferta aceptada para el hueco del turno #" + str(source.id))
    entry.status="fulfilled"
    db.commit()
    return {"appointment_id":booking.id}


@router.post("/cases")
def create_case(data:CaseInput,user=Depends(require_roles("admin","secretary","professional")),db:Session=Depends(get_db)):
    key=str(data.request_key)
    db.execute(insert(ReceptionCase).values(request_key=key,created_by=user.id,message=data.message,
        summary=data.summary,question=data.question,resolved=False).on_conflict_do_nothing(index_elements=["request_key"]))
    db.commit()
    return {"registered":True}


@router.get("/cases",dependencies=[staff])
def open_cases(db:Session=Depends(get_db)):
    return [{"id":c.id,"message":c.message,"summary":c.summary,"question":c.question,"created_at":c.created_at}
        for c in db.scalars(select(ReceptionCase).where(ReceptionCase.resolved.is_(False)).order_by(ReceptionCase.id))]


@router.post("/cases/{case_id}/resolve",dependencies=[staff])
def resolve(case_id:int,db:Session=Depends(get_db)):
    case=db.get(ReceptionCase,case_id)
    if not case: raise HTTPException(404,"Caso inexistente.")
    case.resolved=True
    db.commit()
    return {"resolved":True}

@router.post("/offers/{offer_id}/decline",dependencies=[staff])
def decline(offer_id:int,db:Session=Depends(get_db)):
    offer=db.get(WaitOffer,offer_id,with_for_update=True)
    if not offer or offer.status!="offered": conflict("La oferta ya no está pendiente.")
    offer.status="declined"
    db.commit()
    return {"status":offer.status}


@router.post("/waitlist/{entry_id}/close",dependencies=[staff])
def close(entry_id:int,db:Session=Depends(get_db)):
    entry=db.get(WaitEntry,entry_id,with_for_update=True)
    if not entry or entry.status!="waiting": conflict("La solicitud ya está cerrada.")
    entry.status="withdrawn"
    db.commit()
    return {"status":entry.status}
