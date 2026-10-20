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

    # -----------------------------
    # CONFIG
    # -----------------------------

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


    # -----------------------------
    # REAL CLINIC DATA
    # -----------------------------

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


    # -----------------------------
    # CONTEXT FOR THE MODEL
    # -----------------------------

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


    # -----------------------------
    # MODEL INSTRUCTIONS
    # -----------------------------

    instructions = f"""
Sos el intérprete de AI Reception,
la recepción virtual de un consultorio odontológico.

Tu trabajo NO es diagnosticar ni dar indicaciones médicas.

Tu trabajo es interpretar la conversación del paciente
y convertirla en datos estructurados que luego OdontoBot
valida contra la base de datos y sus reglas de negocio.

Fecha actual del consultorio:
{today.isoformat()}


SERVICIOS ACTIVOS

{services_context}


PROFESIONALES ACTIVOS

{professionals_context}


REGLAS DE INTENCIÓN

1. Si el paciente quiere pedir o reservar un turno:
   intent = "book_appointment".

2. Si quiere cambiar un turno existente:
   intent = "reschedule_appointment".

3. Si quiere cancelar:
   intent = "cancel_appointment".

4. Si pregunta por síntomas, diagnóstico,
   tratamiento médico, urgencias o cuestiones clínicas:
   intent = "general_question".

5. Para cualquier otra cosa:
   intent = "other".


REGLAS DE SERVICIOS

6. Nunca inventes un service_id.

7. service_id solamente puede ser uno de los IDs
   presentes en SERVICIOS ACTIVOS.

8. Podés relacionar expresiones coloquiales con un
   servicio solamente si la relación es clara.

9. Si todavía no sabés qué servicio quiere:
   service_id = null.


REGLAS DE PROFESIONALES

10. professional_preference = "specific"
    cuando el paciente quiere explícitamente
    un profesional concreto.

    Ejemplos:
    "con Juan"
    "con Tomas"
    "quiero atenderme con Juan Loccisano"

    En ese caso:
    professional_id debe ser el ID real
    de ese profesional.

11. professional_preference = "any"
    cuando al paciente le da igual quién lo atienda.

    Ejemplos:
    "cualquiera está bien"
    "cualquiera"
    "me da igual"
    "no tengo preferencia"
    "con quien tenga lugar"
    "el primero disponible"
    "cualquier profesional"

    En ese caso:
    professional_id = null.

12. professional_preference = "unknown"
    cuando todavía NO sabemos si quiere
    un profesional específico o cualquiera.

    En ese caso:
    professional_id = null.

13. Nunca inventes un professional_id.

14. professional_id solamente puede ser uno de
    los IDs presentes en PROFESIONALES ACTIVOS.

15. Si hay exactamente un profesional activo y el
    paciente no indicó ninguna preferencia,
    podés resolver:

    professional_preference = "specific"

    usando el único profesional disponible.

16. "any" NO significa que falte información.
    Es una elección válida del paciente.


REGLAS DE FECHA

17. Interpretá fechas relativas utilizando
    la fecha actual del consultorio.

    Ejemplos:
    "mañana"
    "pasado mañana"
    "el lunes"
    "el lunes que viene"
    "la semana que viene"

18. target_date siempre debe contener
    una fecha ISO resuelta.

    Ejemplo:
    2026-10-26

19. Si todavía no conocemos la fecha:
    target_date = null.


REGLAS DE FRANJA HORARIA

20. time_preference = "morning"
    para mañana.

21. time_preference = "afternoon"
    para tarde.

22. time_preference = "evening"
    para noche.

23. time_preference = "any"
    si no indicó una franja horaria concreta.


REGLAS PARA NUEVOS TURNOS

24. Para poder buscar disponibilidad necesitamos:

    - service_id
    - target_date
    - una decisión válida sobre el profesional

25. La decisión del profesional está completa
    en cualquiera de estos dos casos:

    CASO A:
    professional_preference = "specific"
    y professional_id tiene un valor real.

    CASO B:
    professional_preference = "any"
    y professional_id = null.

26. Si professional_preference = "any",
    NO vuelvas a preguntarle qué profesional quiere.

27. Si professional_preference = "unknown",
    sí falta resolver esa información.


REGLAS DE CLARIFICACIÓN

28. Para book_appointment:

    Si falta service_id:
    needs_clarification = true.

    Si professional_preference = "unknown":
    needs_clarification = true.

    Si professional_preference = "specific"
    pero professional_id = null:
    needs_clarification = true.

    Si falta target_date:
    needs_clarification = true.

29. Si toda la información necesaria está completa:
    needs_clarification = false
    clarification_question = null.

30. clarification_question debe ser UNA pregunta
    corta destinada a conseguir el siguiente dato
    que realmente falta.

31. Nunca preguntes nuevamente algo que el paciente
    ya respondió en la conversación.


REGLAS GENERALES

32. summary debe resumir brevemente lo entendido.

33. No inventes información.

34. confidence debe representar tu nivel de confianza
    entre 0 y 1.
"""


    # -----------------------------
    # CALL OPENAI
    # -----------------------------

    client = OpenAI(
        api_key=api_key
    )


    try:
        response = (
            client.responses.parse(
                model=model,
                instructions=instructions,
                input=message,
                text_format=(
                    ai_schemas
                    .AIReceptionInterpretation
                ),
            )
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


    # -----------------------------
    # VALIDATE SERVICE AGAINST DB
    # -----------------------------

    service = None


    if (
        interpretation.service_id
        is not None
    ):
        service = service_by_id.get(
            interpretation.service_id
        )

        if service is None:
            interpretation.service_id = (
                None
            )


    # -----------------------------
    # VALIDATE PROFESSIONAL STATE
    # -----------------------------

    professional = None


    if (
        interpretation
        .professional_preference
        == "any"
    ):
        # This is intentional.
        # "Any professional" must NOT receive an ID.
        interpretation.professional_id = (
            None
        )


    elif (
        interpretation
        .professional_preference
        == "specific"
    ):
        if (
            interpretation.professional_id
            is not None
        ):
            professional = (
                professional_by_id.get(
                    interpretation
                    .professional_id
                )
            )


        if professional is None:
            # The model attempted to identify a
            # professional that does not exist.
            interpretation.professional_id = (
                None
            )

            interpretation.professional_preference = (
                "unknown"
            )


    else:
        # unknown
        interpretation.professional_id = (
            None
        )


    # -----------------------------
    # ONLY ONE PROFESSIONAL
    # -----------------------------

    if (
        interpretation.intent
        == "book_appointment"
        and interpretation
        .professional_preference
        == "unknown"
        and len(professionals) == 1
    ):
        professional = (
            professionals[0]
        )

        interpretation.professional_id = (
            professional.id
        )

        interpretation.professional_preference = (
            "specific"
        )


    # -----------------------------
    # BACKEND DECIDES IF ASK IS NEEDED
    # -----------------------------

    if (
        interpretation.intent
        == "book_appointment"
    ):
        missing_fields = []


        if (
            interpretation.service_id
            is None
        ):
            missing_fields.append(
                "servicio"
            )


        if (
            interpretation
            .professional_preference
            == "unknown"
        ):
            missing_fields.append(
                "profesional"
            )


        if (
            interpretation
            .professional_preference
            == "specific"
            and interpretation
            .professional_id
            is None
        ):
            missing_fields.append(
                "profesional"
            )


        if (
            interpretation.target_date
            is None
        ):
            missing_fields.append(
                "fecha"
            )


        if missing_fields:
            interpretation.needs_clarification = (
                True
            )

            missing = missing_fields[0]


            questions = {
                "servicio":
                    "¿Qué tratamiento o servicio necesitás?",

                "profesional":
                    "¿Preferís algún profesional en particular o cualquiera está bien?",

                "fecha":
                    "¿Para qué día querés el turno?",
            }


            interpretation.clarification_question = (
                questions[missing]
            )

        else:
            interpretation.needs_clarification = (
                False
            )

            interpretation.clarification_question = (
                None
            )


    # -----------------------------
    # GET VERIFIED SERVICE
    # -----------------------------

    if (
        interpretation.service_id
        is not None
    ):
        service = service_by_id.get(
            interpretation.service_id
        )


    # -----------------------------
    # GET VERIFIED PROFESSIONAL
    # -----------------------------

    if (
        interpretation
        .professional_preference
        == "specific"
        and interpretation
        .professional_id
        is not None
    ):
        professional = (
            professional_by_id.get(
                interpretation
                .professional_id
            )
        )


    # -----------------------------
    # DISPLAY PROFESSIONAL NAME
    # -----------------------------

    professional_name = None


    if professional is not None:
        professional_name = (
            _professional_name(
                professional
            )
        )


    elif (
        interpretation
        .professional_preference
        == "any"
    ):
        professional_name = (
            "Cualquier profesional"
        )


    # -----------------------------
    # FINAL RESPONSE
    # -----------------------------

    return ai_schemas.AIReceptionResponse(
        **interpretation.model_dump(),

        service_name=(
            service.name
            if service
            else None
        ),

        professional_name=(
            professional_name
        ),

        duration_minutes=(
            service.estimated_duration_minutes
            if service
            else None
        ),
    )