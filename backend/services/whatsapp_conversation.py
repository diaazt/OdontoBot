"""Administrative conversation state machine for one clinic phone."""
import re
from datetime import date, datetime, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import select

import crud
from config import settings
from models import Patient, Professional, Service
from schemas import AppointmentCreate
from services.ai_reception import interpret_message, normalize
from services.availability import get_available_slots

ZONE = ZoneInfo(settings.clinic_timezone)


def pause(chat):
    chat.paused = True
    chat.state = {}
    return "Dejé tu mensaje en la bandeja de recepción. El equipo puede continuar por este chat."


def options(db, state):
    query = select(Professional).where(Professional.active, Professional.deleted_at.is_(None))
    if state["professional"]:
        query = query.where(Professional.id == state["professional"])
    found = []
    for pro in db.scalars(query.order_by(Professional.id)):
        slots = get_available_slots(db, pro.id, date.fromisoformat(state["day"]), state["duration"], 30)
        for slot in slots:
            start = slot["start_at"]
            if start <= datetime.now(timezone.utc):
                continue
            period = "morning" if start.hour < 12 else "afternoon" if start.hour < 18 else "evening"
            if state["period"] not in ("any", period):
                continue
            found.append(dict(start=start.isoformat(), end=slot["end_at"].isoformat(),
                              pro=pro.id, name=f"{pro.first_name} {pro.last_name}"))
    return sorted(found, key=lambda slot: (slot["start"], slot["pro"]))


def label(slot):
    start = datetime.fromisoformat(slot["start"]).astimezone(ZONE)
    return f"{start:%d/%m a las %H:%M} con {slot['name']}"


def offer(db, chat, state):
    slots = options(db, state)[:3]
    chat.state = {**state, "phase":"choose", "slots":slots}
    if not slots:
        return "No encontré horarios disponibles para ese pedido. ¿Qué otro día preferís?"
    lines = [f"{index}. {label(slot)}" for index, slot in enumerate(slots, 1)]
    return "Estos son los horarios disponibles:\n" + "\n".join(lines) + "\nRespondé con el número de la opción."


def matching_patient(db, phone):
    if not phone:
        return None
    people = db.scalars(select(Patient).where(Patient.phone == "+"+phone, Patient.active,
                                               Patient.deleted_at.is_(None)).limit(2)).all()
    return people[0] if len(people)==1 else None


def respond(db, chat, message):
    text = normalize(message).strip(" .!?¿¡")
    if re.search(r"\b(human[oa]|persona|recepcionista|hablar con recepcion|mi hij\w*|mi (?:mama|papa|pareja)|para otra persona)\b", text):
        return pause(chat)
    state = dict(chat.state)
    phase = state.get("phase")
    if phase == "choose" and text.isdigit():
        slots = state["slots"]
        if text not in [str(i) for i in range(1,len(slots)+1)]:
            return "Elegí uno de los números que aparecen junto a los horarios."
        if not matching_patient(db, chat.phone):
            return pause(chat)
        chat.state = {**state, "phase":"identity", "slot":slots[int(text)-1]}
        return "Si el turno es para vos, escribí tu nombre y apellido como figuran en el consultorio."
    if phase == "identity":
        patient = matching_patient(db, chat.phone)
        if not patient or text != normalize(patient.first_name+" "+patient.last_name):
            return pause(chat)
        chat.state = {**state, "phase":"confirm", "patient":patient.id}
        return f"¿Confirmás {state['service_name']} el {label(state['slot'])}? Respondé «confirmo» para reservar."
    if text == "confirmo" and phase == "done":
        return "Tu turno ya fue registrado."
    if text == "confirmo" and phase == "confirm":
        patient = matching_patient(db, chat.phone)
        if not patient or patient.id != state["patient"]:
            return pause(chat)
        slot = state["slot"]
        crud.lock_professional_schedule(db, slot["pro"])
        service = db.get(Service,state["service"],with_for_update=True)
        if not service or service.deleted_at or not service.active or service.estimated_duration_minutes != state["duration"]:
            return pause(chat)
        if slot not in options(db,state):
            return "Ese horario ya no está disponible. " + offer(db, chat, state)
        data = AppointmentCreate(patient_id=patient.id, professional_id=slot["pro"],
            service_id=service.id, start_at=slot["start"], end_at=slot["end"], reason="Reserva por WhatsApp")
        appointment = crud.create_appointment(db, data)
        chat.state = {"phase":"done","appointment":appointment.id}
        return f"Turno reservado para {service.name} el {label(slot)}."
    if text in ("si","dale","ok","confirmo"):
        return "Respondé «confirmo» para reservar el horario elegido." if phase=="confirm" else "Para reservar, primero elegí un servicio y un horario."
    history = state.get("history", [])[-10:]
    answer = interpret_message(db,message,history)
    if answer.intent in ("cancel_appointment","reschedule_appointment","general_question"):
        return pause(chat)
    chat.state = {"history":[*history,message]}
    if answer.needs_clarification:
        return answer.clarification_question
    state = {**chat.state, "service":answer.service_id, "service_name":answer.service_name,
        "professional":answer.professional_id, "day":answer.target_date.isoformat(),
        "duration":answer.duration_minutes, "period":answer.time_preference}
    return offer(db, chat, state)
