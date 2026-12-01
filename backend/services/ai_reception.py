"""Recepción administrativa local: las respuestas se construyen con datos del consultorio."""
import re
import unicodedata
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import select

from ai_schemas import AIReceptionResponse
from config import settings
from models import Professional, Service, ServicePrice


def normalize(text):
    return " ".join("".join(c for c in unicodedata.normalize("NFKD", text.casefold())
                            if not unicodedata.combining(c)).split())


def mentions(text, name):
    return bool(name and re.search(r"(?<!\w)" + re.escape(normalize(name)) + r"(?!\w)", text))


def resolve_date(text, today):
    values = []
    for match in re.findall(r"\b(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}/\d{1,2}(?:/\d{4})?)\b", text):
        try:
            if "-" in match:
                y,m,d = map(int,match.split("-"))
            else:
                parts = list(map(int,match.split("/")))
                d,m = parts[:2]
                y = parts[2] if len(parts)==3 else today.year
            values.append(date(y,m,d))
        except ValueError:
            values.append(None)
    clean = re.sub(r"\b(?:por|a|de) la manana\b","",text)
    for word in re.findall(r"\b(pasado manana|manana|hoy)\b",clean):
        values.append(today+timedelta(days={"hoy":0,"manana":1,"pasado manana":2}[word]))
    for index, day in enumerate(("lunes","martes","miercoles","jueves","viernes","sabado","domingo")):
        if mentions(clean,day):
            values.append(today+timedelta(days=(index-today.weekday())%7 or 7))
    if re.search(r"\b(semana|mes|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\b",clean):
        return True,None
    if not values: return False,None
    value=values[0]
    return True,value if len(set(values))==1 and value and value>=today else None


def interpret_message(db, message, history=()):
    services = db.scalars(select(Service).where(Service.active,Service.deleted_at.is_(None)).order_by(Service.name)).all()
    staff = db.scalars(select(Professional).where(Professional.active,Professional.deleted_at.is_(None))).all()
    today = datetime.now(ZoneInfo(settings.clinic_timezone)).date()
    service, professional, day = None,None,None
    preference, period, intent = "unknown","any","other"
    question_override = None
    for raw in [*history,message]:
        question_override = None
        text = normalize(raw)
        candidates = [s for s in services if mentions(text,s.name)]
        if re.search(r"\b(duele|dolor|sangr\w*|hinch\w*|fiebre|urgencia|diagnost\w*|medic\w*|tomar|antibiotico\w*)\b",text):
            intent="general_question"
        elif re.search(r"\b(cancel\w*|anular|dar de baja)\b",text): intent="cancel_appointment"
        elif re.search(r"\b(reprogram\w*|cambiar (?:mi |el )?turno|mover (?:mi |el )?turno)\b",text): intent="reschedule_appointment"
        elif re.search(r"\b(precio|cuesta|cuanto sale|direccion|obra social|cobertura|costo)\b",text): intent="other"
        elif candidates or re.search(r"\b(turnos?|reserv\w*|agend\w*|cita|disponibilidad)\b",text): intent="book_appointment"
        if intent!="book_appointment":
            service, professional, day, preference, period=None,None,None,"unknown","any"
            continue
        if candidates: service=candidates[0] if len(candidates)==1 else None
        names=[p for p in staff if mentions(text,p.first_name+" "+p.last_name)]
        if not names: names=[p for p in staff if mentions(text,p.first_name) or mentions(text,p.last_name)]
        requested = re.search(r"\bcon\s+(?:(?:el|la)\s+)?(?:(?:dr|dra|doctor|doctora)\.?\s+)?([a-z]+(?:\s+[a-z]+)*)", text)
        if requested:
            name = re.split(r"\s+(?:el|la|los|para|por|a|manana|hoy|pasado|este|y|que|en)\b",requested[1])[0]
            names = [p for p in staff if name in (normalize(p.first_name), normalize(p.last_name),
                                                   normalize(p.first_name+" "+p.last_name))]
        if re.search(r"\b(cualquiera|cualquier profesional|me da igual|sin preferencia|quien tenga lugar)\b",text):
            professional,preference=None,"any"
        elif not re.search(r"\b(?:mism[ao]|igual)\s+(?:doctor[a]?|profesional|dentista)\b",text) and (names or re.search(r"\b(con|doctor|doctora|dr|dra)\s",text)):
            professional=names[0] if len(names)==1 else None
            preference="specific" if professional else "unknown"
        has_date,resolved=resolve_date(text,today)
        if has_date: day=resolved
        if re.search(r"\b(por|a|de) la manana\b",text): period="morning"
        elif mentions(text,"tarde"): period="afternoon"
        elif mentions(text,"noche"): period="evening"
        elif mentions(text,"cualquier horario"): period="any"
        if re.search(r"\b(no|excepto|menos|en vez de)\b",text):
            service,professional,day,preference,period=None,None,None,"unknown","any"
        choice_any = preference == "any" and re.search(r"\b(cualquiera|cualquier profesional|me da igual|sin preferencia|quien tenga lugar)\b",text)
        if (not candidates and not names and not choice_any and not has_date and not
                re.search(r"\b(turnos?|cita|disponibilidad|reserv\w*|agend\w*|tarde|noche|manana)\b",text)):
            service, professional, day, preference, period = None, None, None, "unknown", "any"
            question_override = "No pude verificar ese cambio. Indicame el servicio, el profesional o una fecha concreta."
        if re.search(r"\b(despues de|antes de|entre las|a partir de|a las|menos|excepto)\b|\d{1,2}:\d{2}", text):
            question_override = "Para elegir una hora exacta, consultemos la agenda. Indicame el servicio y el día sin restricciones horarias y luego elegí un horario de la lista."
        if re.search(r"\b(no|excepto|menos|en vez de)\b", text):
            question_override = "Para evitar una reserva equivocada, indicame de nuevo el servicio, el profesional y el día que sí preferís."
    questions={"general_question":"Las consultas clínicas requieren atención del equipo odontológico. Contactá al consultorio.",
               "other":"Puedo ayudarte a buscar un turno. Para otras consultas, contactá a recepción.",
               "cancel_appointment":"Para cancelar un turno existente, usá la agenda o contactá a recepción. El turno sigue sin cambios.",
               "reschedule_appointment":"Para reprogramar un turno existente, usá la agenda o contactá a recepción. El turno sigue sin cambios."}
    question=questions.get(intent)
    if intent == "other" and len(candidates) == 1 and re.search(r"\b(precio|cuesta|cuanto sale|costo|obra social|cobertura)\b", text):
        instant = datetime.now(ZoneInfo(settings.clinic_timezone))
        prices = db.scalars(select(ServicePrice.amount).where(
            ServicePrice.service_id == candidates[0].id, ServicePrice.valid_from <= instant,
            (ServicePrice.valid_until.is_(None)) | (ServicePrice.valid_until > instant))).all()
        if len(prices) == 1:
            amount = format(prices[0], ",.2f").translate(str.maketrans(".,", ",."))
            question = f"El precio de lista registrado para {candidates[0].name} es ${amount}. Para verificar cobertura y el importe a tu cargo, contactá a recepción."

    if intent=="book_appointment":
        if not service:
            options=", ".join(s.name for s in services[:6])
            question=f"¿Qué servicio necesitás? Opciones registradas: {options}." if options else "Recepción debe configurar los servicios antes de buscar un turno."
        elif not day: question="¿Qué día preferís? Podés responder con una fecha en formato día/mes/año."
        elif preference=="unknown": question="¿Con qué profesional querés atenderte? También podés responder «cualquiera»."
    if question_override:
        question = question_override
    if intent == "book_appointment" and not staff:
        question = "No hay profesionales activos en el catálogo. Contactá a recepción."
    name=f"{professional.first_name} {professional.last_name}" if professional else None
    return AIReceptionResponse(intent=intent,service_id=service.id if service else None,service_name=service.name if service else None,
        duration_minutes=service.estimated_duration_minutes if service else None,professional_id=professional.id if professional else None,
        professional_preference=preference,professional_name=name or ("Cualquier profesional" if preference=="any" else None),
        target_date=day,time_preference=period,needs_clarification=bool(question),clarification_question=question,
        summary=" · ".join(filter(None,[service.name if service else None,name,day.isoformat() if day else None])) or "Sin datos de reserva verificados.",
        confidence=0 if question else 1)
