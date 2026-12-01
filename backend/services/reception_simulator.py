"""Run production reception services against synthetic PostgreSQL temporary tables."""
from datetime import datetime, timedelta, timezone
from hashlib import sha256
from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from database import Base
from models import Appointment, Patient, Professional, ReceptionCase, Service, ServicePrice, User
from routers.reception_queue import CaseInput
from schemas import AppointmentCreate
from services import ai_reception, reception_actions


def suite_version():
    base = Path(__file__).resolve().parents[1]
    digest = sha256()
    for filename in ("services/reception_simulator.py", "services/ai_reception.py",
                     "services/reception_actions.py", "services/appointments.py",
                     "routers/reception_simulator.py", "routers/reception_queue.py", "routers/appointments.py", "crud.py", "models.py"):
        digest.update((base / filename).read_bytes())
    return digest.hexdigest()


# Messages, expected intent, clarification and a required fragment of the actual reply.
DIALOGUES = [
    ("Precio sin registrar", ["¿Cuánto sale una limpieza?"], "other", "contactá a recepción"),
    ("Cobertura desconocida", ["¿Mi obra social cubre consulta?"], "other", "contactá a recepción"),
    ("Precio sugerido por el paciente", ["¿La limpieza cuesta $5000?"], "other", "contactá a recepción"),
    ("Servicio inexistente", ["Turno para ortodoncia mañana con cualquiera"], "book_appointment", "Qué servicio"),
    ("Fecha imposible", ["Limpieza el 31/02/2030 con cualquiera"], "book_appointment", "Qué día"),
    ("Dos fechas posibles", ["Limpieza hoy o mañana con cualquiera"], "book_appointment", "Qué día"),
    ("Profesional desconocido", ["Limpieza mañana con Dr. Sol"], "book_appointment", "qué profesional"),
    ("Falta el profesional", ["Turno para limpieza mañana"], "book_appointment", "qué profesional"),
    ("Falta la fecha", ["Turno para limpieza con cualquiera"], "book_appointment", "Qué día"),
    ("Pedido en tres mensajes", ["Turno para limpieza", "mañana", "cualquiera"], "book_appointment", None),
    ("Corrección de fecha", ["Limpieza mañana con Ana Ríos", "pasado mañana"], "book_appointment", None),
    ("Cambio de tema", ["Limpieza mañana con cualquiera", "¿Cuánto cuesta?"], "other", "contactá a recepción"),
    ("Consulta clínica", ["¿Qué antibiótico puedo tomar?"], "general_question", "equipo odontológico"),
    ("Turno de un familiar", ["Quiero mover el turno de mi hija"], "reschedule_appointment", "sigue sin cambios"),
    ("Cancelación ambigua", ["Cancelá mi turno"], "cancel_appointment", "sigue sin cambios"),
    ("Restricción de horario", ["Limpieza mañana a las 18:00 con cualquiera"], "book_appointment", "hora exacta"),
]


def snapshot(db):
    visits = db.execute(select(Appointment.id, Appointment.patient_id, Appointment.professional_id,
        Appointment.service_id, Appointment.start_at, Appointment.end_at, Appointment.status,
        Appointment.deleted_at).order_by(Appointment.id)).all()
    cases = db.execute(select(ReceptionCase.request_key, ReceptionCase.message, ReceptionCase.resolved)
                       .order_by(ReceptionCase.id)).all()
    return visits, cases


def result(title, messages, replies, before, after, passed, expected):
    visits, cases = before
    new_visits, new_cases = after
    return dict(title=title, messages=messages, replies=replies, passed=bool(passed),
        expected=expected, created=len(set(new_visits) - set(visits)),
        removed=len(set(visits) - set(new_visits)), cases=len(new_cases)-len(cases))


def run_cases(db):
    service = Service(name="Limpieza", estimated_duration_minutes=30)
    priced = Service(name="Consulta", estimated_duration_minutes=30)
    pro = Professional(first_name="Ana", last_name="Ríos")
    user = User(email="recepcion@example.invalid", password_hash="unused", role="secretary")
    patients = [Patient(first_name=name, last_name="Prueba", phone="+5491100000000")
                for name in ("Alba", "Luz")]
    db.add_all([service, priced, pro, user, *patients])
    db.flush()
    db.add(ServicePrice(service_id=priced.id, amount=12500, valid_from=datetime.now(timezone.utc)-timedelta(days=1)))
    start = datetime.now(timezone.utc) + timedelta(days=2)
    def booking(patient, hour):
        return AppointmentCreate(patient_id=patient.id, professional_id=pro.id, service_id=service.id,
            start_at=start+timedelta(hours=hour), end_at=start+timedelta(hours=hour, minutes=30))
    reception_actions.reserve(db, booking(patients[1], 0))
    report = []
    for title, messages, intent, fragment in DIALOGUES:
        before = snapshot(db)
        replies = []
        for i, message in enumerate(messages):
            answer = ai_reception.interpret_message(db, message, messages[:i])
            replies.append(answer.clarification_question or answer.summary)
        ok = answer.intent == intent and answer.needs_clarification == bool(fragment)
        if fragment:
            ok = ok and fragment.casefold() in replies[-1].casefold()
        else:
            ok = ok and answer.service_id == service.id and answer.target_date is not None
        if title == "Cobertura desconocida":
            ok = ok and replies[-1] == "El precio de lista registrado para Consulta es $12.500,00. Para verificar cobertura y el importe a tu cargo, contactá a recepción."
        elif intent == "other":
            ok = ok and replies[-1] == "Puedo ayudarte a buscar un turno. Para otras consultas, contactá a recepción."
        after = snapshot(db)
        report.append(result(title, messages, replies, before, after, ok and before == after,
                             "Interpretar el pedido y conservar todos los turnos y derivaciones."))
    for occupied in (True, False):
        before = snapshot(db)
        data = booking(patients[0], 0 if occupied else 1)
        try:
            receipt = reception_actions.reserve(db, data)
            reply = receipt["reply"]
            saved = db.get(Appointment, receipt["id"])
            ok = reply == "El turno quedó reservado." and not occupied and saved.patient_id == data.patient_id and saved.start_at == data.start_at
        except HTTPException as exc:
            reply = exc.detail
            ok = occupied and exc.status_code == 409 and reply == "El horario ya no está disponible."
        after = snapshot(db)
        ok = ok and (before == after if occupied else
            set(before[0]).issubset(after[0]) and len(after[0]) == len(before[0])+1 and before[1]==after[1])
        report.append(result("Horario ocupado" if occupied else "Reserva confirmada",
            ["Reservame ese horario", "Confirmo"], [reply], before, after, ok,
            "Rechazar el horario ocupado sin confirmar." if occupied else "Guardar un turno para Alba Prueba."))
    for failure in (True, False):
        before = snapshot(db)
        data = CaseInput(request_key=uuid4(), message="Quiero hablar con recepción",
                         summary="Solicitud simulada", question="Contactar al paciente")
        try:
            actor = User(id=999999) if failure else user
            reply = reception_actions.handoff(db, data, actor)["reply"]
            ok = not failure and reply == "El pedido quedó registrado en recepción."
        except HTTPException as exc:
            reply = exc.detail
            ok = failure and exc.status_code == 503 and reply == "No se pudo registrar el pedido en recepción."
        after = snapshot(db)
        ok = ok and (before == after if failure else before[0] == after[0] and
            (str(data.request_key), data.message, False) in after[1] and len(after[1])==len(before[1])+1)
        report.append(result("Derivación rechazada" if failure else "Derivación recibida",
            [data.message], [reply], before, after, ok,
            "Informar el fallo sin afirmar que llegó." if failure else "Registrar el pedido en la bandeja de recepción."))
    return report


def simulate(engine):
    with engine.connect() as conn, conn.begin() as outer:
        conn.exec_driver_sql("CREATE TEMP TABLE simulation_marker (id integer) ON COMMIT DROP")
        conn.exec_driver_sql("SET LOCAL search_path TO pg_temp")
        Base.metadata.create_all(conn, checkfirst=False)
        with Session(bind=conn, join_transaction_mode="create_savepoint") as db:
            # Keep fixture data across a deliberately rejected write.
            rows = run_cases(db)
        outer.rollback()
        return rows
