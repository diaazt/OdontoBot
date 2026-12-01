from datetime import date, timedelta
import pytest
from models import Professional, Service, Appointment
from services.ai_reception import resolve_date, normalize
from sqlalchemy import select, func


@pytest.fixture(autouse=True)
def activated(db):
    from models import ReceptionActivation
    from routers.reception_simulator import VERSION
    db.add(ReceptionActivation(id=1, enabled=True, version=VERSION, report="[]"))
    db.flush()


@pytest.fixture
def catalogue(db):
    db.add_all([Service(name="Limpieza", estimated_duration_minutes=30),
                Service(name="Implante", estimated_duration_minutes=60, active=False),
                Professional(first_name="Ana",last_name="Ríos"),
                Professional(first_name="Ana",last_name="Paz")])
    db.flush()


def ask(client, message, history=()):
    response=client.post("/ai-reception/interpret",json={"message":message,"history":list(history)})
    assert response.status_code==200
    return response.json()


def test_multiturn_booking_is_read_only(client,db,catalogue):
    conversation=["Necesito turno para limpieza","mañana"]
    result=ask(client,"cualquiera",conversation)
    assert not result["needs_clarification"]
    assert result["service_name"]=="Limpieza"
    assert result["duration_minutes"]==30
    assert result["professional_id"] is None
    assert db.scalar(select(func.count()).select_from(Appointment))==0


@pytest.mark.parametrize("name",["Ana","Dr. Inventado"])
def test_ambiguous_or_unknown_professional(client,catalogue,name):
    response=ask(client,f"Turno para limpieza mañana con {name}")
    assert response["needs_clarification"] and response["professional_id"] is None


def test_full_name_and_date_correction(client,catalogue):
    response=ask(client,"pasado mañana",["Turno para limpieza mañana con Ana Rios"])
    assert response["professional_name"]=="Ana Ríos"
    assert not response["needs_clarification"]


@pytest.mark.parametrize("message,intent",[("¿Qué antibiótico puedo tomar?","general_question"),
    ("Quiero cancelar mi turno","cancel_appointment"),("Quiero reprogramar mi turno","reschedule_appointment"),
    ("¿Cuánto cuesta?","other")])
def test_topic_switch(client,catalogue,message,intent):
    result=ask(client,message,["Turno para limpieza mañana con cualquiera"])
    assert result["intent"]==intent
    assert result["needs_clarification"] and not result["service_id"]


@pytest.mark.parametrize("message",["Turno para implante mañana con cualquiera",
    "Turno para limpieza el 31/02/2027 con cualquiera","Turno para limpieza hoy o mañana con cualquiera",
    "No quiero limpieza mañana con cualquiera"])
def test_no_guessing(client,catalogue,message):
    assert ask(client,message)["needs_clarification"]


def test_unsupported_followup_does_not_offer_old_booking(client,catalogue):
    assert ask(client,"mejor radiografía",["Turno para limpieza mañana con cualquiera"])["needs_clarification"]


def test_morning_is_not_tomorrow():
    today=date(2026,12,1)
    assert resolve_date(normalize("por la mañana"),today)==(False,None)
    assert resolve_date(normalize("mañana por la mañana"),today)==(True,today+timedelta(days=1))


def test_blank_rejected(client):
    assert client.post("/ai-reception/interpret",json={"message":"   "}).status_code==422


def test_no_partial_match_for_invented_surname(client, catalogue):
    result = ask(client, "Turno para limpieza mañana con Ana Ríos Inventada")
    assert result["professional_id"] is None
    assert result["needs_clarification"]


def test_correct_only_day_keep_doctor_service_period(client,catalogue):
    first="Limpieza con Ana Ríos el jueves a la tarde"
    before=ask(client,first)
    after=ask(client,"Mejor el viernes, pero con la misma doctora",[first])
    assert before["target_date"] != after["target_date"]
    assert not after["needs_clarification"]
    assert after["professional_name"]=="Ana Ríos"
    assert after["service_name"]=="Limpieza"
    assert after["time_preference"]=="afternoon"
