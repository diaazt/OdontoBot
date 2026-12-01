"""Run with python -m scripts.demo_consultorio from backend (local PostgreSQL only)."""
import os
import secrets
import struct
import zlib
from datetime import datetime, time, timedelta
from threading import Lock

import uvicorn
from fastapi import HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session
from starlette.middleware.trustedhost import TrustedHostMiddleware


def illustration():
    """An intentionally schematic tooth illustration, encoded as a grayscale PNG."""
    width, height = 480, 250
    pixels = bytearray()
    for y in range(height):
        pixels.append(0)
        for x in range(width):
            shade = 35
            for center in (90, 240, 390):
                crown = ((x-center)/52)**2 + ((y-85)/40)**2
                root_width = max(0, 17*(215-y)/110)
                root_offset = 18+(y-110)*0.1
                root = 100<=y<215 and abs(abs(x-center)-root_offset)<root_width
                if crown<1 or root:
                    shade = 188 if crown>0.64 else 218
            pixels.append(shade)
    def chunk(kind,data):
        return struct.pack(">I",len(data))+kind+data+struct.pack(">I",zlib.crc32(kind+data))
    return (b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",struct.pack(">2I5B",width,height,8,0,0,0,0))
            +chunk(b"IDAT",zlib.compress(bytes(pixels)))+chunk(b"IEND",b""))


def main():
    origin="http://127.0.0.1:3100"
    os.environ.update(DATABASE_NAME="odontobot_test", AUTH_SECRET_KEY=secrets.token_urlsafe(48),
        CORS_ORIGINS='["http://127.0.0.1:3100"]', PATIENT_SITE_URL=origin,
        WHATSAPP_PHONE_ID="",WHATSAPP_ACCESS_TOKEN="",WHATSAPP_APP_SECRET="",WHATSAPP_VERIFY_TOKEN="",
        PGOPTIONS="-c search_path=pg_temp")
    from database import Base, engine, get_db
    if engine.url.host not in ("localhost","127.0.0.1","::1") or engine.url.database!="odontobot_test":
        raise RuntimeError("La demo requiere la base de pruebas local.")
    from main import app
    from models import Patient,Professional,User,Service,ProfessionalWorkingHours,ReceptionActivation,Appointment
    from clinic_models import CareTeam,ClinicIdentity,ClinicalEntry,ClinicalFile
    from routers.reception_simulator import VERSION
    from routers.whatsapp import ingest
    from services.whatsapp_conversation import ZONE
    from security import create_access_token,hash_password

    # PostgreSQL keeps these tables private to this connection, including across commits.
    with engine.connect() as conn:
        conn.exec_driver_sql("CREATE TEMP TABLE demo_marker (id integer)")
        Base.metadata.create_all(conn,checkfirst=False)
        conn.commit()
        lock=Lock()
        def demo_db():
            with lock, Session(bind=conn) as session:
                yield session
        app.dependency_overrides[get_db]=demo_db
        day=datetime.now(ZONE).date()+timedelta(days=1)
        with Session(bind=conn) as db, db.begin():
            accounts={role:User(email=email+"@example.com",role=role,password_hash=hash_password(secrets.token_urlsafe(32)))
                      for role,email in (("secretary","recepcion.demo"),("professional","julia.demo"),("patient","ana.demo"))}
            ana=Patient(first_name="Ana",last_name="Prueba",phone="+5491100000000")
            julia=Professional(first_name="Julia",last_name="Demo")
            db.add_all([*accounts.values(),ana,julia,Service(name="Limpieza",estimated_duration_minutes=30),
                        ReceptionActivation(id=1,version=VERSION,enabled=True,report="[]")])
            db.flush()
            db.add_all([ClinicIdentity(user_id=accounts["patient"].id,patient_id=ana.id),
                        ClinicIdentity(user_id=accounts["professional"].id,professional_id=julia.id),
                        CareTeam(patient_id=ana.id,professional_id=julia.id,granted_by=accounts["professional"].id),
                        ProfessionalWorkingHours(professional_id=julia.id,weekday=day.weekday(),start_time=time(14),end_time=time(18),active=True),
                        ClinicalEntry(patient_id=ana.id,author_id=julia.id,body="Evolución ficticia de la visita anterior. Revisar el estudio durante el control."),
                        ClinicalFile(patient_id=ana.id,author_id=julia.id,title="Esquema dental de demostración",mime="image/png",shared=False,data=illustration())])
            db.flush()
            for index,msg in enumerate([f"Turno para limpieza el {day:%d/%m/%Y} a la tarde con cualquiera","1","Ana Prueba","Confirmo"]):
                ingest(db,"demo",{"id":f"local-{index}","type":"text","text":{"body":msg},
                    "from":ana.phone[1:],"timestamp":int(datetime.now(ZONE).timestamp())})
                db.flush()
            visit=db.scalars(select(Appointment)).one()
            ids={role:u.id for role,u in accounts.items()}
            day_string=visit.start_at.astimezone(ZONE).date().isoformat()

        app.add_middleware(TrustedHostMiddleware,allowed_hosts=["127.0.0.1","localhost"])
        @app.post("/local-demo/session/{role}",include_in_schema=False)
        def enter(role:str,request:Request):
            if request.headers.get("origin")!=origin or role not in ids:
                raise HTTPException(403)
            return {"access_token":create_access_token(ids[role]),"day":day_string}

        uvicorn.run(app,host="127.0.0.1",port=8100)
    engine.dispose()


if __name__=="__main__":
    main()
