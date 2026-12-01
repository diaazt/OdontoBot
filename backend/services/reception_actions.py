"""Outcomes displayed by AI Reception only after the underlying write succeeds."""
from fastapi import HTTPException
from sqlalchemy.exc import SQLAlchemyError
from services import appointments
from routers.reception_queue import create_case


def reserve(db, data):
    try:
        appointment = appointments.create_appointment(db, data)
    except appointments.AppointmentConflictError as exc:
        raise HTTPException(409, "El horario ya no está disponible.") from exc
    except (appointments.PatientUnavailableError, appointments.ServiceUnavailableError,
            appointments.ProfessionalUnavailableError) as exc:
        raise HTTPException(409, "El paciente, servicio o profesional ya no está disponible.") from exc
    return {"id": appointment.id, "reply": "El turno quedó reservado."}


def handoff(db, data, user):
    try:
        create_case(data, user, db)
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(503, "No se pudo registrar el pedido en recepción.") from exc
    return {"reply": "El pedido quedó registrado en recepción."}
