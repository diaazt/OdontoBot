from datetime import date, datetime, time, timedelta, timezone
import hashlib
import hmac
import secrets
from typing import Literal
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Header, HTTPException, Response
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from auth_dependencies import require_roles
from config import settings
from database import get_db
from models import Appointment, AppointmentEvent, Patient, Professional, Reminder, User
from services.appointment_history import record

router = APIRouter(tags=["Confirmaciones"])
staff = Depends(require_roles("admin","secretary"))
zone = ZoneInfo(settings.clinic_timezone)
ACTIVE = ("scheduled","confirmed")
CLAIM = timedelta(minutes=15)


def now():
    return datetime.now(timezone.utc)


def lock(db, aid):
    appointment = db.get(Appointment,aid,with_for_update=True)
    if not appointment:
        raise HTTPException(404,"Turno inexistente.")
    return appointment


def available(a):
    return not a.deleted_at and a.start_at > now() and a.status in ACTIVE


def current(a, r):
    return r is not None and r.revision == a.reminder_revision


def signature(r):
    payload = f"patient-reminder:v1:{r.appointment_id}:{r.nonce}".encode()
    return hmac.new(settings.auth_secret_key.encode(),payload,hashlib.sha256).hexdigest()


def patient_url(r):
    base = settings.patient_site_url.rstrip("/")
    parts = urlsplit(base)
    if not parts.hostname or parts.username or parts.password or parts.query or parts.fragment or not (
        parts.scheme=="https" or (parts.scheme=="http" and parts.hostname in ("localhost","127.0.0.1","::1"))):
        raise HTTPException(503,"Configurá una URL pública HTTPS para los recordatorios.")
    return f"{base}/mi-turno#{r.appointment_id}.{signature(r)}"


def check_patient(db, token, write=False):
    invalid = HTTPException(410,"Este enlace venció o el turno cambió. Contactá a recepción.")
    if not token or len(token)>100: raise invalid
    prefix, _, mac = token.partition(".")
    if not prefix.isascii() or not prefix.isdecimal() or len(prefix)>10 or int(prefix)>2147483647 or len(mac)!=64 or not mac.isascii(): raise invalid
    aid=int(prefix)
    a=db.get(Appointment,aid,with_for_update=write)
    r=db.get(Reminder,aid)
    if not a or not current(a,r) or not hmac.compare_digest(signature(r),mac) or r.expires_at<=now() or a.deleted_at: raise invalid
    return a,r


def row(a,p,pro,r,owners):
    valid=current(a,r)
    usable=valid and r.expires_at>now()
    return dict(id=a.id,patient=f"{p.first_name} {p.last_name}",professional=f"{pro.first_name} {pro.last_name}",
        start=a.start_at,revision=a.reminder_revision,phone=p.phone,status=a.status,answer=r.answer if valid else None,
        sent_at=r.sent_at if usable or (valid and r.answer) else None,call_needed=bool(valid and r.call_needed),
        preparing=owners.get(r.owner_id) if usable and not r.sent_at and r.claimed_at+CLAIM>now() else None)


@router.get("/reception/reminders")
def inbox(day:date|None=None,user=staff,db:Session=Depends(get_db)):
    tomorrow=datetime.now(zone).date()+timedelta(days=1)
    day=day or tomorrow
    if day==date.max: raise HTTPException(422,"Fecha fuera de rango.")
    start=datetime.combine(day,time.min,zone)
    query=select(Appointment,Patient,Professional,Reminder).join(Patient,Appointment.patient_id==Patient.id).join(
        Professional,Appointment.professional_id==Professional.id).outerjoin(Reminder,Reminder.appointment_id==Appointment.id).where(
        Appointment.deleted_at.is_(None)).order_by(Appointment.start_at,Appointment.id)
    owners=dict(db.execute(select(User.id,User.email)).all())
    rows=db.execute(query.where(Appointment.start_at>=start,Appointment.start_at<start+timedelta(days=1))).all()
    changes=db.execute(query.where(Reminder.answer=="change",Reminder.revision==Appointment.reminder_revision,
        Appointment.status.in_(ACTIVE),Appointment.start_at>now())).all()
    return {"day":day,"tomorrow":tomorrow,"timezone":settings.clinic_timezone,"operator":user.email,
        "items":[row(*item,owners) for item in rows],"changes":[row(*item,owners) for item in changes]}


@router.post("/reception/reminders/{aid}/prepare")
def prepare(aid:int,response:Response,user=staff,db:Session=Depends(get_db)):
    a=lock(db,aid)
    if not available(a): raise HTTPException(409,"El turno ya no admite recordatorios.")
    r=db.get(Reminder,aid)
    if current(a,r) and r.answer:
        raise HTTPException(409,"El paciente ya respondió para este turno.")
    if current(a,r) and r.expires_at>now():
        if r.sent_at: raise HTTPException(409,"Ya hubo contacto para este turno.")
        if r.owner_id!=user.id and r.claimed_at+CLAIM>now(): raise HTTPException(409,"Otra persona está preparando el mensaje.")
    else:
        if not r:
            r=Reminder(appointment_id=aid)
            db.add(r)
        r.nonce=secrets.token_hex(32)
        r.revision=a.reminder_revision
        r.expires_at=min(a.start_at,now()+timedelta(days=7))
        r.sent_at=r.answer=None
        r.call_needed=False
    if r.owner_id!=user.id: r.nonce=secrets.token_hex(32)
    if r.owner_id!=user.id or not r.claimed_at or r.claimed_at+CLAIM<=now():
        record(db,aid,"Preparó el recordatorio")
    r.owner_id=user.id
    r.claimed_at=now()
    response.headers["Cache-Control"]="no-store"
    url=patient_url(r)
    pro=db.get(Professional,a.professional_id)
    message=f"Te recordamos tu turno del {a.start_at.astimezone(zone):%d/%m/%Y a las %H:%M} con {pro.first_name} {pro.last_name}. Podés responder acá: {url}"
    db.commit()
    return {"url":url,"message":message,"revision":a.reminder_revision}


class Contact(BaseModel):
    action:Literal["sent","call","called"]
    revision:int


@router.post("/reception/reminders/{aid}/contact")
def contact(aid:int,data:Contact,user=staff,db:Session=Depends(get_db)):
    a=lock(db,aid)
    r=db.get(Reminder,aid)
    if data.action=="call" and not current(a,r) and data.revision==a.reminder_revision and available(a):
        if not r:
            r=Reminder(appointment_id=aid)
            db.add(r)
        r.revision=a.reminder_revision
        r.nonce=secrets.token_hex(32)
        r.owner_id=user.id
        r.claimed_at=datetime(1970,1,1,tzinfo=timezone.utc)
        r.expires_at=min(a.start_at,now()+timedelta(days=7))
        r.sent_at=r.answer=None
        r.call_needed=False
    if not current(a,r) or data.revision!=r.revision or not available(a):
        raise HTTPException(409,"Actualizá la bandeja: el turno cambió.")
    if data.action=="sent":
        if r.owner_id!=user.id: raise HTTPException(409,"El recordatorio está asignado a otra persona.")
        if not r.sent_at:
            r.sent_at=now()
            record(db,aid,"Marcó el recordatorio como enviado")
    else:
        needed=data.action=="call"
        if r.call_needed!=needed:
            r.call_needed=needed
            record(db,aid,"Requiere llamada" if needed else "Llamada realizada")
    db.commit()
    return {"saved":True}


@router.get("/reception/reminders/{aid}/history")
def history(aid:int,user=staff,db:Session=Depends(get_db)):
    if not db.get(Appointment,aid): raise HTTPException(404,"Turno inexistente.")
    return [{"id":e.id,"at":e.at,"actor":e.actor,"detail":e.detail} for e in db.scalars(
        select(AppointmentEvent).where(AppointmentEvent.appointment_id==aid).order_by(AppointmentEvent.id.desc()))]


@router.get("/patient-reminder")
def preview(response:Response,x_reminder:str|None=Header(None),db:Session=Depends(get_db)):
    response.headers["Cache-Control"]="no-store"
    a,r=check_patient(db,x_reminder)
    pro=db.get(Professional,a.professional_id)
    return {"start":a.start_at,"professional":f"{pro.first_name} {pro.last_name}",
            "timezone":settings.clinic_timezone,"answer":r.answer,"cancelled":a.status=="cancelled"}


class Answer(BaseModel):
    action:Literal["confirm","change","cancel"]


@router.post("/patient-reminder")
def respond(data:Answer,response:Response,x_reminder:str|None=Header(None),db:Session=Depends(get_db)):
    response.headers["Cache-Control"]="no-store"
    a,r=check_patient(db,x_reminder,True)
    if r.answer==data.action: return {"answer":r.answer}
    if not available(a): raise HTTPException(409,"El turno ya no admite cambios.")
    db.info["actor"]="Paciente · enlace del turno"
    if data.action=="cancel": a.status="cancelled"
    if data.action=="confirm": a.status="confirmed"
    if data.action=="change":
        record(db,a.id,"Solicitó cambiar el turno; conserva el horario original")
    else:
        record(db,a.id,"Respondió al recordatorio: "+("confirmación" if data.action=="confirm" else "cancelación"))
    db.flush()
    r.revision=a.reminder_revision
    r.answer=data.action
    r.call_needed=False
    db.commit()
    return {"answer":data.action}
