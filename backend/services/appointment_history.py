"""Audit appointment edits in the transaction that writes the appointment."""
from sqlalchemy import event, inspect
from sqlalchemy.orm import object_session
from models import Appointment, AppointmentEvent

LABELS = {"scheduled":"Agendado","confirmed":"Confirmado","cancelled":"Cancelado",
          "completed":"Atendido","no_show":"Ausente"}


def record(db, appointment_id, detail):
    db.add(AppointmentEvent(appointment_id=appointment_id,actor=db.info.get("actor","Sistema"),detail=detail))


def write(connection, appointment, detail):
    connection.execute(AppointmentEvent.__table__.insert().values(
        appointment_id=appointment.id, actor=object_session(appointment).info.get("actor","Sistema"),detail=detail))


@event.listens_for(Appointment,"after_insert")
def created(mapper,connection,appointment):
    write(connection,appointment,"Turno creado")


@event.listens_for(Appointment,"before_update")
def version(mapper,connection,appointment):
    attrs=inspect(appointment).attrs
    if any(attrs[field].history.has_changes() for field in
           ("patient_id","professional_id","service_id","start_at","end_at","deleted_at","status")):
        appointment.reminder_revision += 1


@event.listens_for(Appointment,"after_update")
def changed(mapper,connection,appointment):
    attrs=inspect(appointment).attrs
    if attrs.deleted_at.history.has_changes():
        write(connection,appointment,"Turno archivado" if appointment.deleted_at else "Turno restaurado")
    if any(attrs[k].history.has_changes() for k in ("start_at","end_at","professional_id")):
        write(connection,appointment,"Horario o profesional actualizado")
    if attrs.status.history.has_changes():
        write(connection,appointment,LABELS.get(appointment.status,appointment.status))
    if any(attrs[k].history.has_changes() for k in ("patient_id","service_id","reason","notes")):
        write(connection,appointment,"Datos del turno actualizados")
