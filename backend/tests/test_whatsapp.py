import hashlib
import hmac
import json
from datetime import datetime, time, timedelta, timezone
from unittest.mock import Mock

import httpx
import pytest
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from config import settings
from models import Appointment, Patient, Professional, ProfessionalWorkingHours, ReceptionActivation, Service
from routers.reception_simulator import VERSION
from services.whatsapp_conversation import ZONE
from services.whatsapp_delivery import dispatch_one
from whatsapp_models import WhatsAppChat, WhatsAppTurn

PHONE="5491199999999"
KEY="101:"+PHONE


@pytest.fixture
def clinic(db,monkeypatch,client):
    for name,value in {"whatsapp_phone_id":"101","whatsapp_app_secret":"testsecret",
                       "whatsapp_access_token":"dummy","whatsapp_verify_token":"verify"}.items():
        monkeypatch.setattr(settings,name,value)
    patient=Patient(first_name="Ana",last_name="Prueba",phone="+"+PHONE)
    pro=Professional(first_name="Lucas",last_name="Demo")
    service=Service(name="Limpieza",estimated_duration_minutes=30)
    db.add_all([patient,pro,service,ReceptionActivation(id=1,enabled=True,version=VERSION,report="[]")])
    db.flush()
    day=datetime.now(ZONE).date()+timedelta(days=1)
    db.add(ProfessionalWorkingHours(professional_id=pro.id,weekday=day.weekday(),
                                   start_time=time(14),end_time=time(18),active=True))
    db.commit()
    return client


def send(client,body,event,phone_id="101",signature=True):
    payload={"object":"whatsapp_business_account","entry":[{"changes":[{"field":"messages","value":{
        "metadata":{"phone_number_id":phone_id},"messages":[{"id":event,"type":"text","from":PHONE,
        "timestamp":str(int(datetime.now(timezone.utc).timestamp())),"text":{"body":body}}]}}]}]}
    raw=json.dumps(payload).encode()
    digest=hmac.new(b"testsecret",raw,hashlib.sha256).hexdigest()
    return client.post("/webhooks/whatsapp",content=raw,headers={"X-Hub-Signature-256":"sha256="+digest if signature else "bad"})


def select_visit(client):
    for i,text in enumerate(["Turno para limpieza mañana a la tarde con cualquiera","1","Ana Prueba"]):
        assert send(client,text,str(i)).status_code==200


def test_full_booking_and_delivery(clinic,db):
    select_visit(clinic)
    for event in ["confirm","confirm","again"]:
        assert send(clinic,"confirmo",event).status_code==200
    assert db.scalar(select(func.count()).select_from(Appointment))==1
    rows=db.scalars(select(WhatsAppTurn).order_by(WhatsAppTurn.id)).all()
    assert len(rows)==5 and "Turno reservado" in rows[3].reply
    factory=lambda:Session(bind=db.get_bind(),join_transaction_mode="create_savepoint")
    post=Mock(return_value=httpx.Response(200,json={"messages":[{"id":"wamid.out"}]}))
    assert dispatch_one(factory,post)
    assert post.call_args.kwargs["json"]["to"]==PHONE
    db.expire_all()
    assert rows[0].delivery=="accepted"


def test_signature_recipient_challenge(clinic,db):
    assert send(clinic,"hola","bad",signature=False).status_code==403
    assert send(clinic,"hola","wrong",phone_id="999").status_code==200
    assert db.scalar(select(func.count()).select_from(WhatsAppTurn))==0
    url="/webhooks/whatsapp?hub.mode=subscribe&hub.challenge=42&hub.verify_token="
    assert clinic.get(url+"incorrecto").status_code==403
    assert clinic.get(url+"verify").text=="42"


def test_collision_and_handoff(clinic,db):
    select_visit(clinic)
    chat=db.get(WhatsAppChat,KEY)
    slot=chat.state["slot"]
    db.add(Appointment(patient_id=chat.state["patient"],professional_id=slot["pro"],
        service_id=chat.state["service"],start_at=datetime.fromisoformat(slot["start"]),
        end_at=datetime.fromisoformat(slot["end"]),status="scheduled"))
    db.commit()
    send(clinic,"confirmo","four")
    assert "ya no está disponible" in db.scalar(select(WhatsAppTurn.reply).where(WhatsAppTurn.event_id=="four"))
    send(clinic,"Es para mi hija","five")
    send(clinic,"¿Hola?","six")
    db.refresh(chat)
    assert chat.paused and db.scalar(select(WhatsAppTurn.reply).where(WhatsAppTurn.event_id=="six")) is None
    path="/reception/whatsapp/"+KEY
    for _ in range(2):
        assert clinic.post(path,json={"action":"reply","message":"Te atiende recepción","request_id":"staff1"}).status_code==200
    assert len([row for row in clinic.get(path).json() if row["reply"]=="Te atiende recepción"])==1
    assert clinic.post(path,json={"action":"resume","request_id":"resume"}).status_code==200
    db.refresh(chat)
    assert not chat.paused


def test_ambiguous_patient_and_disabled_ai(clinic,db):
    db.add(Patient(first_name="Otra",last_name="Persona",phone="+"+PHONE))
    db.commit()
    send(clinic,"Limpieza mañana con cualquiera","1")
    send(clinic,"1","2")
    chat=db.get(WhatsAppChat,KEY)
    assert chat.paused and not chat.state
    chat.paused=False
    db.get(ReceptionActivation,1).enabled=False
    db.commit()
    send(clinic,"quiero turno","3")
    db.refresh(chat)
    assert chat.paused


def test_unknown_delivery_and_expired_window(clinic,db):
    send(clinic,"Hola","1")
    factory=lambda:Session(bind=db.get_bind(),join_transaction_mode="create_savepoint")
    post=Mock(side_effect=httpx.ReadTimeout("test"))
    assert dispatch_one(factory,post)
    assert not dispatch_one(factory,post)
    assert post.call_count==1
    assert db.scalar(select(WhatsAppTurn.delivery))=="unknown"
    send(clinic,"Hola","2")
    db.get(WhatsAppChat,KEY).last_in=datetime.now(timezone.utc)-timedelta(days=2)
    db.commit()
    assert dispatch_one(factory,post)
    assert post.call_count==1


def test_booking_demo_isolated(client, db):
    for _ in range(2):
        response = client.post("/reception/whatsapp-demo")
        assert response.status_code == 200
        assert [r["bookings"] for r in response.json()["turns"]] == [0, 0, 0, 1, 1]
    for model in (Appointment, WhatsAppTurn, WhatsAppChat, Patient):
        assert db.scalar(select(func.count()).select_from(model)) == 0
