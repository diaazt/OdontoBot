from datetime import datetime, time, timedelta, timezone
from urllib.parse import urlsplit

import pytest
from sqlalchemy import func, select
from models import Appointment, AppointmentEvent, Patient, Professional, Reminder, User
from routers.reminders import zone
from security import create_access_token


@pytest.fixture
def visit(db):
    p=Patient(first_name="Paciente",last_name="Ensayo",phone="+5491100001234")
    pro=Professional(first_name="Ana",last_name="Prueba")
    db.add_all([p,pro]);db.flush()
    day=datetime.now(zone).date()+timedelta(days=1)
    start=datetime.combine(day,time(10),zone)
    a=Appointment(patient_id=p.id,professional_id=pro.id,start_at=start,end_at=start+timedelta(minutes=30),
                  reason="nota interna de prueba",status="scheduled")
    db.add(a);db.flush()
    return a


def prepare(client,a):
    r=client.post(f"/reception/reminders/{a.id}/prepare")
    assert r.status_code==200,r.text
    link=urlsplit(r.json()["url"])
    assert not link.query
    return {"X-Reminder":link.fragment}


def test_opening_link_changes_nothing_and_limits_data(client,visit,db):
    headers=prepare(client,visit)
    count=db.scalar(select(func.count()).select_from(AppointmentEvent))
    for _ in range(2):
        result=client.get("/patient-reminder",headers=headers)
        assert result.status_code==200
        assert set(result.json())=={"start","professional","timezone","answer","cancelled"}
        assert result.headers["cache-control"]=="no-store"
    assert db.scalar(select(func.count()).select_from(AppointmentEvent))==count
    assert visit.status=="scheduled"


def test_one_operator_prepares_and_marks_delivery(client,visit,db):
    headers=prepare(client,visit)
    other=User(email="otra@example.com",password_hash="unused",role="secretary")
    db.add(other);db.flush()
    auth={"Authorization":f"Bearer {create_access_token(other.id)}"}
    assert client.post(f"/reception/reminders/{visit.id}/prepare",headers=auth).status_code==409
    contact=f"/reception/reminders/{visit.id}/contact"
    sent={"action":"sent","revision":visit.reminder_revision}
    assert client.post(contact,json=sent,headers=auth).status_code==409
    for _ in range(2): assert client.post(contact,json=sent).status_code==200
    assert client.get("/reception/reminders").json()["items"][0]["sent_at"]
    assert client.post(f"/reception/reminders/{visit.id}/prepare").status_code==409
    assert client.get("/patient-reminder",headers=headers).status_code==200


def test_change_then_cancel_is_atomic_and_repeatable(client,visit,db):
    headers=prepare(client,visit)
    start=visit.start_at
    for _ in range(2):
        assert client.post("/patient-reminder",headers=headers,json={"action":"change"}).status_code==200
    assert visit.start_at==start and visit.status=="scheduled"
    assert client.get("/reception/reminders").json()["changes"][0]["id"]==visit.id
    for action in ("confirm","confirm","cancel","cancel"):
        assert client.post("/patient-reminder",headers=headers,json={"action":action}).status_code==200
    assert visit.status=="cancelled" and not client.get("/reception/reminders").json()["changes"]
    assert client.get(f"/reception/waitlist?source_id={visit.id}").status_code==200
    assert client.post("/patient-reminder",headers=headers,json={"action":"confirm"}).status_code==409
    history=client.get(f"/reception/reminders/{visit.id}/history").json()
    assert sum("Solicitó cambiar" in event["detail"] for event in history)==1
    assert sum("Respondió al recordatorio: cancelación" in e["detail"] for e in history)==1


def test_reschedule_even_back_to_original_invalidates_old_link(client,visit):
    headers=prepare(client,visit)
    start,end=visit.start_at,visit.end_at
    for shift in (1,0):
        result=client.patch(f"/appointments/{visit.id}",json={"start_at":(start+timedelta(days=shift)).isoformat(),
            "end_at":(end+timedelta(days=shift)).isoformat()})
        assert result.status_code==200
    assert client.post("/patient-reminder",headers=headers,json={"action":"cancel"}).status_code==410
    assert prepare(client,visit)!=headers


def test_expired_and_invented_links(client,visit,db):
    headers=prepare(client,visit)
    r=db.get(Reminder,visit.id)
    r.expires_at=datetime.now(timezone.utc)-timedelta(minutes=1);db.flush()
    for key in (headers["X-Reminder"],"123.bad","",f"{visit.id}."+64*"0","9999999999."+64*"a"):
        assert client.get("/patient-reminder",headers={"X-Reminder":key}).status_code==410


def test_call_pending_and_completed(client,visit):
    for action,wanted in (("call",True),("called",False)):
        assert client.post(f"/reception/reminders/{visit.id}/contact",json={"action":action,"revision":visit.reminder_revision}).status_code==200
        row=client.get("/reception/reminders").json()["items"][0]
        assert row["call_needed"]==wanted
        assert row["preparing"] is None


def test_reminder_staff_endpoints_are_private(anonymous_client):
    for path in ("/reception/reminders","/reception/reminders/1/history"):
        assert anonymous_client.get(path).status_code==401


def test_expired_claim_can_be_taken_without_authorizing_old_draft(client,visit,db):
    old=prepare(client,visit)
    db.get(Reminder,visit.id).claimed_at=datetime.now(timezone.utc)-timedelta(minutes=18)
    other=User(email="otra@example.com",password_hash="unused",role="secretary")
    db.add(other);db.flush()
    result=client.post(f"/reception/reminders/{visit.id}/prepare",headers={"Authorization":f"Bearer {create_access_token(other.id)}"})
    assert result.status_code==200
    assert client.get("/patient-reminder",headers=old).status_code==410


def test_past_turn_and_staff_role_boundaries(anonymous_client,visit,db):
    user=User(email="prof@example.com",password_hash="unused",role="professional")
    db.add(user);db.flush()
    headers={"Authorization":"Bearer "+create_access_token(user.id)}
    assert anonymous_client.get("/reception/reminders",headers=headers).status_code==403
    user.role="admin"
    visit.start_at-=timedelta(days=2)
    visit.end_at-=timedelta(days=2)
    db.flush()
    assert anonymous_client.post(f"/reception/reminders/{visit.id}/prepare",headers=headers).status_code==409


def test_cancel_opens_compatible_patient_list(client,db,visit):
    from models import Service, ProfessionalWorkingHours
    service=Service(name="Prueba 15 minutos",estimated_duration_minutes=15)
    waiting=Patient(first_name="Candidato",last_name="Prueba",phone="+5491100001235")
    db.add_all([service,waiting]);db.flush()
    local=visit.start_at.astimezone(zone)
    db.add(ProfessionalWorkingHours(professional_id=visit.professional_id,weekday=local.weekday(),
        start_time=time(8),end_time=time(18),active=True))
    db.flush()
    entry=client.post("/reception/waitlist",json={"patient_id":waiting.id,"service_id":service.id,
        "from_day":str(local.date()),"until_day":str(local.date()),"earliest":"09:00","latest":"14:00"})
    assert entry.status_code==201
    headers=prepare(client,visit)
    assert client.post("/patient-reminder",headers=headers,json={"action":"cancel"}).status_code==200
    matches=client.get(f"/reception/waitlist?source_id={visit.id}")
    assert [row["id"] for row in matches.json()]==[entry.json()["id"]]
