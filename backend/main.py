from fastapi import Depends, FastAPI, HTTPException
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session
from config import settings
from database import get_db
from auth_dependencies import require_roles, catalog_access
from routers import appointments, auth, availability, patients, professionals, services, users
from fastapi.middleware.cors import CORSMiddleware
from routers import ai_reception, reports

from routers import whatsapp, whatsapp_demo, clinic
from services.whatsapp_delivery import lifespan

app = FastAPI(
    lifespan=lifespan,
    title="OdontoBot API",
    version="0.1.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

for catalog_router in (professionals.router, services.router, availability.router):
    app.include_router(catalog_router, dependencies=[Depends(catalog_access)])
for clinical_router in (patients.router, appointments.router):
    app.include_router(clinical_router, dependencies=[Depends(require_roles('admin','secretary'))])
app.include_router(clinic.router)
app.include_router(whatsapp.router)
app.include_router(whatsapp_demo.router)
app.include_router(auth.router)
app.include_router(users.router)
app.include_router(ai_reception.router, dependencies=[Depends(require_roles('admin','secretary'))])
app.include_router(reports.router)

@app.get("/")   # devuelve informacion basica de la API
def root():
    return {
        "message": "OdontoBot API running",
        "version": "0.1.0"
    }


@app.get("/health")   # health endpoint para verificar si la API esta funcionando (si el backend esta funcionando)                
def health():
    return {
        "status": "ok"
    }


@app.get("/ready")
def readiness(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT id FROM appointments LIMIT 0"))
    except SQLAlchemyError:
        raise HTTPException(503, "Database unavailable") from None
    return {"status": "ready"}

from routers import reception_queue
app.include_router(reception_queue.router, dependencies=[Depends(require_roles('admin','secretary'))])

from routers import reminders
app.include_router(reminders.router)

from routers import reception_simulator
app.include_router(reception_simulator.router, dependencies=[Depends(require_roles('admin','secretary'))])
