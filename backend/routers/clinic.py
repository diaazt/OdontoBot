from typing import Literal
from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select, delete
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from auth_dependencies import get_current_user, require_roles
from config import settings
from database import get_db
from models import Appointment, Patient, Professional, User, ReceptionCase
from clinic_models import ClinicIdentity, CareTeam, ClinicalEntry, ClinicalFile

router = APIRouter(prefix="/clinic")
admin = Depends(require_roles("admin"))
member = Depends(require_roles("professional","patient","admin"))
session = Depends(get_db)


def active(kind):
    return select(kind).where(kind.active, kind.deleted_at.is_(None))


def named(person):
    return {"id":person.id,"name":f"{person.first_name} {person.last_name}"}


def identity(db,user):
    link = db.get(ClinicIdentity,user.id)
    if not link:
        return None
    if user.role=="patient":
        return db.scalar(active(Patient).where(Patient.id==link.patient_id))
    if user.role in ("professional","admin"):
        return db.scalar(active(Professional).where(Professional.id==link.professional_id))
    return None


def record_access(db,user,pid,clinical=False):
    person = identity(db,user)
    if person and user.role=="patient" and not clinical and person.id==pid:
        return person
    if person and user.role!="patient" and db.get(CareTeam,(pid,person.id)) and db.scalar(active(Patient).where(Patient.id==pid)):
        return person
    raise HTTPException(404,"Ficha no disponible.")


@router.get("/access")
def accounts(user=admin,db:Session=session):
    links={r.user_id:r for r in db.scalars(select(ClinicIdentity))}
    users=db.scalars(select(User).where(User.active,User.role!="secretary").order_by(User.email))
    return {"accounts":[{"id":u.id,"email":u.email,"role":u.role,
        "linked":(links[u.id].patient_id or links[u.id].professional_id) if u.id in links else None} for u in users],
        "patients":[named(p) for p in db.scalars(active(Patient).order_by(Patient.last_name))],
        "professionals":[named(p) for p in db.scalars(active(Professional).order_by(Professional.last_name))],
        "team":[{"patient":t.patient_id,"professional":t.professional_id} for t in db.scalars(select(CareTeam))]}


class Binding(BaseModel):
    user_id:int
    entity_id:int|None


@router.post("/access")
def bind(data:Binding,user=admin,db:Session=session):
    account=db.get(User,data.user_id,with_for_update=True)
    if not account or not account.active or account.role=="secretary":
        raise HTTPException(404)
    db.execute(delete(ClinicIdentity).where(ClinicIdentity.user_id==account.id))
    if data.entity_id is not None:
        kind=Patient if account.role=="patient" else Professional
        if not db.scalar(active(kind).where(kind.id==data.entity_id)):
            raise HTTPException(404)
        db.add(ClinicIdentity(user_id=account.id,patient_id=data.entity_id if kind==Patient else None,
                              professional_id=data.entity_id if kind==Professional else None))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409,"Esta ficha ya está vinculada a otra cuenta.")
    return {"saved":True}


class TeamChange(BaseModel):
    patient:int
    professional:int
    grant:bool=True


@router.post("/team")
def change_team(data:TeamChange,user=member,db:Session=session):
    if user.role!="admin":
        if user.role!="professional" or not data.grant:
            raise HTTPException(403)
        record_access(db,user,data.patient,clinical=True)
    if not db.scalar(active(Patient).where(Patient.id==data.patient)) or not db.scalar(active(Professional).where(Professional.id==data.professional)):
        raise HTTPException(404)
    if data.grant:
        db.execute(insert(CareTeam).values(patient_id=data.patient,professional_id=data.professional,
                                          granted_by=user.id).on_conflict_do_nothing())
    else:
        db.execute(delete(CareTeam).where(CareTeam.patient_id==data.patient,CareTeam.professional_id==data.professional))
    db.commit()
    return {"saved":True}


@router.get("/me")
def workspace(user=member,db:Session=session):
    person=identity(db,user)
    patient=user.role=="patient"
    if not person:
        return {"timezone":settings.clinic_timezone,"role":user.role,"linked":False,"patients":[],"visits":[],"professionals":[]}
    people=active(Patient)
    visits=select(Appointment,Patient,Professional).join(Patient,Patient.id==Appointment.patient_id).join(
        Professional,Professional.id==Appointment.professional_id).where(Appointment.deleted_at.is_(None))
    if patient:
        people=people.where(Patient.id==person.id)
        visits=visits.where(Appointment.patient_id==person.id)
    else:
        people=people.join(CareTeam).where(CareTeam.professional_id==person.id)
        visits=visits.where(Appointment.professional_id==person.id)
    return {"timezone":settings.clinic_timezone,"role":user.role,"linked":True,"email":person.email if patient else None,"patients":[named(p) for p in db.scalars(people.order_by(Patient.last_name))],
            "professionals":[] if patient else [named(p) for p in db.scalars(active(Professional).where(Professional.id!=person.id))],
            "visits":[{"id":a.id,"patient":named(p),"professional":named(pro),"start":a.start_at,"status":a.status}
                      for a,p,pro in db.execute(visits.order_by(Appointment.start_at.desc()))]}


@router.get("/patients/{pid}")
def record(pid:int,response:Response,user=member,db:Session=session):
    record_access(db,user,pid)
    response.headers["Cache-Control"]="private, no-store"
    files=select(ClinicalFile).where(ClinicalFile.patient_id==pid)
    if user.role=="patient":
        files=files.where(ClinicalFile.shared)
        notes=[]
    else:
        notes=[{"id":n.id,"body":n.body,"author":named(pro)["name"],"at":n.created_at}
               for n,pro in db.execute(select(ClinicalEntry,Professional).join(Professional,Professional.id==ClinicalEntry.author_id)
                   .where(ClinicalEntry.patient_id==pid).order_by(ClinicalEntry.id.desc()))]
    return {"notes":notes,"files":[{"id":f.id,"title":f.title,"shared":f.shared,"at":f.created_at}
                                   for f in db.scalars(files.order_by(ClinicalFile.id.desc()))]}


class Note(BaseModel):
    body:str=Field(min_length=1,max_length=10000)


@router.post("/patients/{pid}/notes")
def add_note(pid:int,data:Note,user=member,db:Session=session):
    author=record_access(db,user,pid,clinical=True)
    if not data.body.strip():
        raise HTTPException(422)
    db.add(ClinicalEntry(body=data.body.strip(),patient_id=pid,author_id=author.id))
    db.commit()
    return {"saved":True}


@router.post("/patients/{pid}/files")
async def upload(pid:int,title:str,request:Request,user=member,db:Session=session):
    author=record_access(db,user,pid,clinical=True)
    if not 1<=len(title.strip())<=120:
        raise HTTPException(422,"Indicá un título de hasta 120 caracteres.")
    data=bytearray()
    async for chunk in request.stream():
        if len(data)+len(chunk)>8*1024*1024:
            raise HTTPException(413,"El tamaño máximo es 8 MB.")
        data.extend(chunk)
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        mime="image/png"
    elif data.startswith(b"\xff\xd8\xff"):
        mime="image/jpeg"
    else:
        raise HTTPException(415,"Seleccioná una imagen PNG o JPEG.")
    db.add(ClinicalFile(patient_id=pid,author_id=author.id,title=title.strip(),mime=mime,data=bytes(data),shared=False))
    db.commit()
    return {"saved":True}


@router.get("/patients/{pid}/files/{fid}")
def download(pid:int,fid:int,user=member,db:Session=session):
    record_access(db,user,pid)
    f=db.get(ClinicalFile,fid)
    if not f or f.patient_id!=pid or (user.role=="patient" and not f.shared):
        raise HTTPException(404)
    ext="png" if f.mime=="image/png" else "jpg"
    return Response(f.data,media_type=f.mime,headers={"Cache-Control":"private, no-store",
        "X-Content-Type-Options":"nosniff","Content-Disposition":f'attachment; filename="estudio-{fid}.{ext}"'})


class Sharing(BaseModel):
    shared:bool


@router.post("/patients/{pid}/files/{fid}/sharing")
def sharing(pid:int,fid:int,data:Sharing,user=member,db:Session=session):
    record_access(db,user,pid,clinical=True)
    f=db.get(ClinicalFile,fid,with_for_update=True)
    if not f or f.patient_id!=pid:
        raise HTTPException(404)
    f.shared=data.shared
    db.commit()
    return {"saved":True}


class VisitAction(BaseModel):
    action:Literal["confirm","cancel","change"]


@router.post("/visits/{aid}")
def visit_action(aid:int,data:VisitAction,user=Depends(require_roles("patient")),db:Session=session):
    person=identity(db,user)
    a=db.get(Appointment,aid,with_for_update=True)
    if not person or not a or a.patient_id!=person.id or a.deleted_at:
        raise HTTPException(404)
    target={"confirm":"confirmed","cancel":"cancelled"}.get(data.action)
    if a.start_at<=datetime.now(timezone.utc) or a.status not in ("scheduled","confirmed"):
        raise HTTPException(409,"Este turno ya no admite cambios.")
    if target:
        a.status=target
    else:
        key=f"portal:{a.id}:{a.reminder_revision}"
        db.execute(insert(ReceptionCase).values(request_key=key,created_by=user.id,message="Solicitud de cambio de turno",
            summary=f"Turno {a.id} · {named(person)['name']}",question="Contactar al paciente para reprogramar.",resolved=False)
            .on_conflict_do_nothing(index_elements=["request_key"]))
    db.commit()
    return {"saved":True}

class PatientRequest(BaseModel):
    message: str = Field(min_length=1,max_length=500)
    request_id: UUID


@router.post("/requests")
def request_visit(data:PatientRequest,user=Depends(require_roles("patient")),db:Session=session):
    person=identity(db,user)
    if not person:
        raise HTTPException(403)
    if not data.message.strip():
        raise HTTPException(422)
    from uuid import uuid5, NAMESPACE_URL
    key=str(uuid5(NAMESPACE_URL,f"portal/{person.id}/{data.request_id}"))
    db.execute(insert(ReceptionCase).values(request_key=key,created_by=user.id,
        message=data.message.strip(),summary=f"Pedido de turno · {named(person)['name']} (#{person.id})",
        question="Coordinar disponibilidad con el paciente.",resolved=False).on_conflict_do_nothing(index_elements=["request_key"]))
    db.commit()
    return {"saved":True}


class ContactEmail(BaseModel):
    email: EmailStr


@router.post("/contact")
def update_contact(data:ContactEmail,user=Depends(require_roles("patient")),db:Session=session):
    person=identity(db,user)
    if not person:
        raise HTTPException(403)
    person.email=str(data.email)
    db.commit()
    return {"saved":True}
