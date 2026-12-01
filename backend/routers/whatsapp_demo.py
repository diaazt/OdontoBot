from datetime import datetime, time, timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from auth_dependencies import require_roles
from database import Base, get_db
from models import Appointment, Patient, Professional, ProfessionalWorkingHours, ReceptionActivation, Service
from routers.reception_simulator import VERSION
from routers.whatsapp import ingest
from services.whatsapp_conversation import ZONE
from whatsapp_models import WhatsAppTurn

router = APIRouter()


@router.post("/reception/whatsapp-demo", dependencies=[Depends(require_roles("admin","secretary"))])
def demo(db: Session = Depends(get_db)):
    with db.get_bind().engine.connect() as conn, conn.begin() as sandbox:
        conn.exec_driver_sql("CREATE TEMP TABLE whatsapp_demo_marker (id integer) ON COMMIT DROP")
        conn.exec_driver_sql("SET LOCAL search_path TO pg_temp")
        Base.metadata.create_all(conn, checkfirst=False)
        with Session(bind=conn, join_transaction_mode="create_savepoint") as session:
            result = run_demo(session)
        sandbox.rollback()
        return result


def run_demo(db):
    now = datetime.now(ZONE)
    day = now.date() + timedelta(days=1)
    sender = "5491100000000"
    pro = Professional(first_name="Julia", last_name="Demo")
    db.add_all([pro, Patient(first_name="Ana", last_name="Prueba", phone="+"+sender),
                Service(name="Limpieza", estimated_duration_minutes=30),
                ReceptionActivation(id=1, enabled=True, version=VERSION, report="[]")])
    db.flush()
    db.add(ProfessionalWorkingHours(professional_id=pro.id, weekday=day.weekday(),
        start_time=time(14), end_time=time(16), active=True))
    db.flush()
    transcript = []
    for index, text in enumerate([f"Quiero turno para limpieza el {day:%d/%m/%Y} a la tarde con cualquiera",
                                  "1", "Ana Prueba", "Confirmo", "Confirmo"]):
        event_id = f"demo-{index}"
        ingest(db, "demo", {"id":event_id, "from":sender, "type":"text",
                            "timestamp":int(now.timestamp()), "text":{"body":text}})
        db.flush()
        turn = db.scalar(select(WhatsAppTurn).where(WhatsAppTurn.event_id == event_id))
        transcript.append({"message":text, "reply":turn.reply,
            "bookings":db.scalar(select(func.count()).select_from(Appointment))})
    return {"turns":transcript}
