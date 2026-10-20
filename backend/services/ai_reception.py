import os

from datetime import datetime
from zoneinfo import ZoneInfo

from dotenv import load_dotenv
from openai import OpenAI, OpenAIError
from sqlalchemy.orm import Session

import ai_schemas
import crud


load_dotenv()


CLINIC_TIMEZONE = ZoneInfo(
    "America/Argentina/Buenos_Aires"
)


class AIConfigurationError(Exception):
    pass


class AIProviderError(Exception):
    pass


def _professional_name(
    professional
) -> str:
    return " ".join(
        part
        for part in [
            professional.first_name,
            professional.last_name,
        ]
        if part
    ).strip()


def interpret_message(
    db: Session,
    message: str
) -> ai_schemas.AIReceptionResponse:

    api_key = os.getenv(
        "OPENAI_API_KEY"
    )

    if not api_key:
        raise AIConfigurationError(
            "OPENAI_API_KEY is not configured."
        )

    model = os.getenv(
        "OPENAI_MODEL",
        "gpt-5-mini"
    )


    services, _ = crud.get_services(
        db=db,
        active=True,
        page=1,
        page_size=100
    )


    professionals, _ = (
        crud.get_professionals(
            db=db,
            active=True,
            page=1,
            page_size=100
        )
    )


    service_by_id = {
        service.id: service
        for service in services
    }


    professional_by_id = {
        professional.id: professional
        for professional in professionals
    }


    services_context = "\n".join(
        (
            f"- ID {service.id}: "
            f"{service.name} "
            f"({service.estimated_duration_minutes} min)"
        )
        for service in services
    )

    if not services_context:
        services_context = (
            "- No hay servicios activos."
        )


    professionals_context = "\n".join(
        (
            f"- ID {professional.id}: "
            f"{_professional_name(professional)}"
            + (
                f" - {professional.specialty}"
                if professional.specialty
                else ""
            )
        )
        for professional in professionals
    )

    if not professionals_context:
        professionals_context = (
            "- No hay profesionales activos."
        )


    today = datetime.now(
        CLINIC_TIMEZONE
    ).date()


    instructions = f"""
Sos el intérprete de mensajes de AI Reception,
la recepción virtual de un consultorio odontológico.

Tu trabajo NO es dar diagnóstico médico.
Tu trabajo es convertir el mensaje del paciente
en datos estructurados que OdontoBot pueda validar.

Fecha actual del consultorio:
{today.isoformat()}

SERVICIOS ACTIVOS:
{services_context}

PROFESIONALES ACTIVOS:
{professionals_context}

REGLAS:

1. Para pedir un turno usar:
   intent = "book_appointment".

2. Para reprogramar:
   intent = "reschedule_appointment".

3. Para cancelar:
   intent = "cancel_appointment".

4. Consultas médicas, síntomas, diagnósticos,
   urgencias o preguntas clínicas deben usar:
   intent = "general_question".

5. Nunca inventes un service_id.
   Solo podés usar IDs de SERVICIOS ACTIVOS.

6. Nunca inventes un professional_id.
   Solo podés usar IDs de PROFESIONALES ACTIVOS.

7. Si el paciente menciona un servicio de forma
   coloquial, podés asociarlo a un servicio existente
   solamente cuando la relación sea clara.

8. Si menciona a un profesional por nombre o apellido,
   asociarlo solamente si coincide claramente.

9. Si no menciona profesional:
   - si existe exactamente un profesional activo,
     podés seleccionarlo;
   - si existen varios, professional_id debe ser null.

10. Interpretá fechas relativas usando la fecha actual.
    Ejemplos: mañana, pasado mañana, el martes.

11. target_date siempre debe ser una fecha ISO resuelta,
    nunca texto como "mañana".

12. time_preference:
    - "morning" = mañana
    - "afternoon" = tarde
    - "evening" = noche
    - "any" = sin preferencia

13. Para buscar disponibilidad necesitamos:
    service_id,
    professional_id
    y target_date.

14. Si falta alguno de esos datos para reservar,
    needs_clarification debe ser true y
    clarification_question debe contener
    UNA pregunta corta para obtener el dato faltante.

15. summary debe describir brevemente lo entendido.
    No inventes información.

16. confidence representa tu confianza de 0 a 1.
"""


    client = OpenAI(
        api_key=api_key
    )


    try:
        response = client.responses.parse(
            model=model,
            instructions=instructions,
            input=message,
            text_format=(
                ai_schemas
                .AIReceptionInterpretation
            ),
        )

    except OpenAIError as exc:
        raise AIProviderError(
            "The AI provider could not process the request."
        ) from exc


    interpretation = (
        response.output_parsed
    )


    if interpretation is None:
        raise AIProviderError(
            "The AI response could not be interpreted."
        )


    service = None

    if interpretation.service_id is not None:
        service = service_by_id.get(
            interpretation.service_id
        )

        if service is None:
            interpretation.service_id = None


    professional = None

    if (
        interpretation.professional_id
        is not None
    ):
        professional = (
            professional_by_id.get(
                interpretation.professional_id
            )
        )

        if professional is None:
            interpretation.professional_id = None


    if (
        interpretation.intent
        == "book_appointment"
        and interpretation.professional_id
        is None
        and len(professionals) == 1
    ):
        professional = professionals[0]

        interpretation.professional_id = (
            professional.id
        )


    if (
        interpretation.intent
        == "book_appointment"
    ):
        missing_fields = []

        if interpretation.service_id is None:
            missing_fields.append(
                "servicio"
            )

        if (
            interpretation.professional_id
            is None
        ):
            missing_fields.append(
                "profesional"
            )

        if interpretation.target_date is None:
            missing_fields.append(
                "fecha"
            )


        if missing_fields:
            interpretation.needs_clarification = (
                True
            )

            if (
                not interpretation
                .clarification_question
            ):
                missing = (
                    missing_fields[0]
                )

                questions = {
                    "servicio":
                        "¿Qué tratamiento o servicio necesitás?",

                    "profesional":
                        "¿Con qué profesional querés atenderte?",

                    "fecha":
                        "¿Para qué día querés el turno?",
                }

                interpretation.clarification_question = (
                    questions[missing]
                )


    if interpretation.service_id is not None:
        service = service_by_id.get(
            interpretation.service_id
        )


    if (
        interpretation.professional_id
        is not None
    ):
        professional = (
            professional_by_id.get(
                interpretation.professional_id
            )
        )


    return ai_schemas.AIReceptionResponse(
        **interpretation.model_dump(),

        service_name=(
            service.name
            if service
            else None
        ),

        professional_name=(
            _professional_name(
                professional
            )
            if professional
            else None
        ),

        duration_minutes=(
            service.estimated_duration_minutes
            if service
            else None
        ),
    )