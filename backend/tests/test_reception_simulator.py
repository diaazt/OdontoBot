from sqlalchemy import func, select

from models import Appointment, ReceptionActivation, ReceptionCase, User
from routers import reception_simulator as gate


def setup_admin(client, db):
    user = db.scalar(select(User))
    user.role = "admin"
    db.add(ReceptionActivation(id=1, version="", enabled=False, report="[]"))
    db.flush()


def test_simulate_activate_and_invalidate(client, db, monkeypatch):
    setup_admin(client, db)
    endpoint = "/ai-reception/simulator"
    assert client.post(endpoint+"/activate").status_code == 409
    assert client.post("/ai-reception/interpret", json={"message":"Hola"}).status_code == 409
    response = client.post(endpoint+"/run")
    rows = response.json()["results"]
    assert len(rows) == len({r["title"] for r in rows}) == 20
    assert not [r for r in rows if not r["passed"]]
    assert db.scalar(select(func.count()).select_from(Appointment)) == 0
    assert db.scalar(select(func.count()).select_from(ReceptionCase)) == 0
    assert client.post(endpoint+"/activate").json()["enabled"]
    assert client.post("/ai-reception/interpret", json={"message":"Hola"}).status_code == 200
    monkeypatch.setattr(gate, "simulate", lambda engine: [{"passed":False}])
    assert not client.post(endpoint+"/run").json()["enabled"]
    assert client.post(endpoint+"/activate").status_code == 409


def test_role_and_version(client, db):
    assert client.post("/ai-reception/simulator/run").status_code == 403
    assert client.post("/ai-reception/simulator/activate").status_code == 403
    db.add(ReceptionActivation(id=1, version="previous", enabled=True, report='[{"passed":true}]'))
    db.flush()
    assert not client.get("/ai-reception/simulator").json()["enabled"]
    assert client.post("/ai-reception/interpret", json={"message":"Hola"}).status_code == 409
