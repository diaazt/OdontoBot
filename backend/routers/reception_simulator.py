import json
import logging

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from auth_dependencies import require_roles
from database import get_db
from models import ReceptionActivation
from routers.reception_queue import CaseInput
from schemas import AppointmentCreate
from services import reception_actions
from services.reception_simulator import DIALOGUES, simulate, suite_version

router = APIRouter(prefix="/ai-reception")
staff = Depends(require_roles("admin", "secretary", "professional"))
admin = Depends(require_roles("admin"))
VERSION = suite_version()


def require_activation(db: Session = Depends(get_db)):
    state = db.scalar(select(ReceptionActivation).where(ReceptionActivation.id == 1).with_for_update(read=True))
    if not state or not state.enabled or state.version != VERSION:
        raise HTTPException(409, "AI Reception está en modo de prueba. Un administrador debe verificar y activar el simulador.")


def approved(rows):
    return len(rows) == len(DIALOGUES) + 4 and all(row["passed"] for row in rows)


def describe(state, user):
    current = state and state.version == VERSION
    return {"enabled": bool(current and state.enabled), "results": json.loads(state.report) if current else [],
            "can_manage": user.role == "admin"}


@router.get("/simulator")
def status(user=staff, db: Session = Depends(get_db)):
    return describe(db.get(ReceptionActivation, 1), user)


@router.post("/simulator/run")
def run(user=admin, db: Session = Depends(get_db)):
    state = db.get(ReceptionActivation, 1, with_for_update=True)
    try:
        rows = simulate(db.get_bind().engine)
    except Exception:
        logging.getLogger(__name__).exception("Falló la ejecución del simulador")
        state.enabled = False
        state.report = "[]"
        state.version = VERSION
        db.commit()
        raise HTTPException(503, "No se pudo completar la simulación. La activación está bloqueada.")
    state.enabled = state.enabled and state.version == VERSION and approved(rows)
    state.report = json.dumps(rows, ensure_ascii=False)
    state.version = VERSION
    db.commit()
    return describe(state, user)


@router.post("/simulator/activate")
def activate(user=admin, db: Session = Depends(get_db)):
    state = db.get(ReceptionActivation, 1, with_for_update=True)
    rows = json.loads(state.report)
    if state.version != VERSION or not approved(rows):
        raise HTTPException(409, "La versión actual necesita una simulación completa sin fallas.")
    state.enabled = True
    db.commit()
    return describe(state, user)


@router.post("/reserve", dependencies=[Depends(require_activation)])
def reserve(data: AppointmentCreate, user=staff, db: Session = Depends(get_db)):
    return reception_actions.reserve(db, data)


@router.post("/handoff", dependencies=[Depends(require_activation)])
def handoff(data: CaseInput, user=staff, db: Session = Depends(get_db)):
    return reception_actions.handoff(db, data, user)
