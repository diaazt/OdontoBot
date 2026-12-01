from datetime import datetime, timedelta, time
from uuid import uuid4

import pytest
from sqlalchemy import func, select

from config import settings
from models import Appointment, Patient, Professional, ProfessionalWorkingHours, Service, User
from routers.reception_queue import zone
from security import create_access_token


@pytest.fixture
def scenario(db,client):
    start = (datetime.now(zone) + timedelta(days=7)).replace(hour=10,minute=0,second=0,microsecond=0)
    p,q = [Patient(first_name=n,last_name="Ensayo",phone=f"+54911123456{i:02d}") for i,n in enumerate(["Ana","Luz"])]
    dentist=Professional(first_name="Eva",last_name="Paz")
    service=Service(name="Limpieza",estimated_duration_minutes=30)
    db.add_all([p,q,dentist,service]); db.flush()
    db.add(ProfessionalWorkingHours(professional_id=dentist.id,weekday=start.weekday(),start_time=time(9),end_time=time(18),active=True))
    source=Appointment(patient_id=q.id,professional_id=dentist.id,service_id=service.id,
                       start_at=start,end_at=start+timedelta(minutes=45),status="cancelled")
    db.add(source);db.flush()
    data=dict(patient_id=p.id,service_id=service.id,professional_id=None,from_day=str(start.date()),
              until_day=str(start.date()),earliest="09:00",latest="12:00")
    result=client.post("/reception/waitlist",json=data)
    assert result.status_code==201
    entry=result.json()["id"]
    return start,p,dentist,service,source,entry


def send_offer(client,entry,source):
    result=client.post(f"/reception/waitlist/{entry}/offers/{source.id}")
    assert result.status_code==200,result.text
    return result.json()["id"]


@pytest.mark.parametrize("advance",[True,False])
def test_recover_slot_and_attribute_attendance(client,db,scenario,advance):
    start,p,dentist,service,source,entry=scenario
    original=None
    if advance:
        original=Appointment(patient_id=p.id,professional_id=dentist.id,service_id=service.id,
            start_at=start+timedelta(days=3),end_at=start+timedelta(days=3,minutes=30),status="scheduled")
        db.add(original);db.flush()
    rows=client.get(f"/reception/waitlist?source_id={source.id}").json()
    assert len(rows)==1 and rows[0]["offer_id"] is None and "10:00" in rows[0]["message"]
    offer=send_offer(client,entry,source)
    assert send_offer(client,entry,source)==offer
    path=f"/reception/offers/{offer}/accept"
    if advance:
        assert client.post(path,json={}).status_code==409
    data={"move_id":original.id} if advance else {}
    reply=client.post(path,json=data)
    assert reply.status_code==200,reply.text
    booking_id=reply.json()["appointment_id"]
    assert client.post(path,json=data).json()==reply.json()
    if advance: assert booking_id==original.id
    assert db.scalar(select(func.count()).select_from(Appointment).where(Appointment.patient_id==p.id))==1
    assert client.get(f"/reception/waitlist?source_id={source.id}").json()==[]
    assert client.patch(f"/appointments/{booking_id}",json={"status":"completed"}).status_code==200
    admin=User(email="owner@example.com",password_hash="unused",role="admin");db.add(admin);db.flush()
    row=client.get(f"/reports/activity?start={start.date()}&end={start.date()}",
        headers={"Authorization":f"Bearer {create_access_token(admin.id)}"}).json()["days"][0]
    assert (row["cancelled"],row["recovered"],row["recovered_attended"])==(1,1,1)


def test_offer_loses_slot(client,db,scenario):
    start,p,dentist,service,source,entry=scenario
    offer=send_offer(client,entry,source)
    db.add(Appointment(patient_id=source.patient_id,professional_id=dentist.id,
        start_at=start,end_at=start+timedelta(minutes=30),status="confirmed"));db.flush()
    assert client.post(f"/reception/offers/{offer}/accept",json={}).status_code==409


def test_decline_and_withdraw(client,scenario):
    _,_,_,_,source,entry=scenario
    offer=send_offer(client,entry,source)
    assert client.post(f"/reception/offers/{offer}/decline").status_code==200
    assert client.post(f"/reception/offers/{offer}/accept",json={}).status_code==409
    assert client.post(f"/reception/waitlist/{entry}/close").status_code==200
    assert client.get("/reception/waitlist").json()==[]


def test_handoff_is_idempotent_and_can_be_resolved(client):
    payload={"request_key":str(uuid4()),"message":"Mejor el viernes","summary":"Limpieza con Eva",
             "question":"Confirmar disponibilidad"}
    for _ in range(2): assert client.post("/reception/cases",json=payload).status_code==200
    cases=client.get("/reception/cases").json()
    assert len(cases)==1 and cases[0]["message"]==payload["message"]
    assert client.post(f"/reception/cases/{cases[0]['id']}/resolve").status_code==200
    assert client.get("/reception/cases").json()==[]


def test_incompatible_duration(client,db,scenario):
    _,_,_,service,source,entry=scenario
    service.estimated_duration_minutes=90;db.flush()
    assert client.get(f"/reception/waitlist?source_id={source.id}").json()==[]
    assert client.post(f"/reception/waitlist/{entry}/offers/{source.id}").status_code==409
