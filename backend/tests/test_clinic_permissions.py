from datetime import datetime, timedelta, timezone

import pytest

from models import Appointment, Patient, Professional, User
from security import create_access_token


@pytest.fixture
def clinic(anonymous_client,db):
    patients=[Patient(first_name=name,last_name="Demo",phone="+5491100000000") for name in ("Ana","Luz")]
    pros=[Professional(first_name=name,last_name="Demo") for name in ("Sol","Mar")]
    users=[User(email=f"user{i}@example.com",password_hash="unused",role=role)
           for i,role in enumerate(["admin","secretary","professional","professional","patient","patient"])]
    db.add_all([*patients,*pros,*users])
    db.flush()
    start=datetime.now(timezone.utc)+timedelta(days=1)
    visits=[Appointment(patient_id=p.id,professional_id=pro.id,start_at=start,
                        end_at=start+timedelta(minutes=30),status="scheduled") for p,pro in zip(patients,pros)]
    db.add_all(visits)
    db.commit()
    def login(i):
        anonymous_client.headers["Authorization"]="Bearer "+create_access_token(users[i].id)
        return anonymous_client
    admin=login(0)
    for user,entity in zip(users[2:],pros+patients):
        assert admin.post("/clinic/access",json={"user_id":user.id,"entity_id":entity.id}).status_code==200
    assert admin.post("/clinic/team",json={"patient":patients[0].id,"professional":pros[0].id}).status_code==200
    return login,patients,pros,visits,users


def test_private_chart_and_file_authorization(clinic):
    login,patients,pros,_,_=clinic
    path=f"/clinic/patients/{patients[0].id}"
    doctor=login(2)
    assert doctor.post(path+"/notes",json={"body":"Evolución privada"}).status_code==200
    assert doctor.post(path+"/files?title=Radiografia",content=b"\x89PNG\r\n\x1a\nfixture").status_code==200
    fid=doctor.get(path).json()["files"][0]["id"]
    file=f"{path}/files/{fid}"
    for role in (0,1,3,4,5):
        assert login(role).get(file).status_code in (403,404)
    assert not login(4).get(path).json()["notes"]
    assert not login(4).get(path).json()["files"]
    assert login(2).post(file+"/sharing",json={"shared":True}).status_code==200
    response=login(4).get(file)
    assert response.status_code==200 and "no-store" in response.headers["cache-control"]
    assert login(5).get(file).status_code==404
    assert login(4).post(path+"/notes",json={"body":"No autorizado"}).status_code==404
    assert login(2).post(file+"/sharing",json={"shared":False}).status_code==200
    assert login(4).get(file).status_code==404
    grant={"patient":patients[0].id,"professional":pros[1].id}
    assert login(3).post("/clinic/team",json=grant).status_code==404
    assert login(2).post("/clinic/team",json=grant).status_code==200
    assert login(3).get(path).json()["notes"][0]["body"]=="Evolución privada"
    assert login(0).post("/clinic/team",json={**grant,"grant":False}).status_code==200
    assert login(3).get(file).status_code==404


def test_visit_scope_and_legacy_routes(clinic):
    login,patients,pros,visits,users=clinic
    for role in (2,3,4,5):
        client=login(role)
        work=client.get("/clinic/me").json()
        assert [v["id"] for v in work["visits"]]==[visits[role%2].id]
        for path in ("/patients/","/appointments/","/users/","/reception/whatsapp","/clinic/access","/ai-reception/simulator"):
            assert client.get(path).status_code==403
    other=f"/clinic/visits/{visits[1].id}"
    assert login(4).post(other,json={"action":"cancel"}).status_code==404
    assert login(5).post(other,json={"action":"change"}).status_code==200
    assert login(5).post(other,json={"action":"confirm"}).status_code==200
    assert login(5).get("/clinic/me").json()["visits"][0]["status"]=="confirmed"
    assert login(1).get("/appointments/").status_code==200
    assert login(1).post("/services/",json={}).status_code==403
    assert login(1).patch(f"/appointments/{visits[1].id}",json={"status":"scheduled"}).status_code==200
    assert login(1).get("/clinic/me").status_code==403
    assert login(0).post("/clinic/access",json={"user_id":users[2].id,"entity_id":None}).status_code==200
    assert not login(2).get("/clinic/me").json()["linked"]
    assert login(2).get(f"/clinic/patients/{patients[0].id}").status_code==404

def test_request_and_contact_are_bound_to_current_patient(clinic):
    login,patients,_,_,_=clinic
    client=login(4)
    assert client.post("/clinic/contact",json={"email":"ana@example.com"}).status_code==200
    assert client.get("/clinic/me").json()["email"]=="ana@example.com"
    payload={"message":"Solicito control el martes", "request_id":"56656444-47eb-40fa-9e4e-8cf5fbf09a71"}
    for _ in range(2):
        assert client.post("/clinic/requests",json=payload).status_code==200
    assert login(5).get("/clinic/me").json()["email"] is None
    assert [case["message"] for case in login(1).get("/reception/cases").json()]==[payload["message"]]
