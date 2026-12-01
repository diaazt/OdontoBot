from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints


AIIntent = Literal[
    "book_appointment",
    "reschedule_appointment",
    "cancel_appointment",
    "general_question",
    "other",
]


TimePreference = Literal[
    "morning",
    "afternoon",
    "evening",
    "any",
]


ProfessionalPreference = Literal[
    "specific",
    "any",
    "unknown",
]


class AIReceptionRequest(BaseModel):
    history: list[Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=3000)]] = Field(default_factory=list, max_length=12)
    message: Annotated[str, StringConstraints(strip_whitespace=True)] = Field(
        min_length=1,
        max_length=3000
    )


class AIReceptionInterpretation(BaseModel):
    intent: AIIntent

    service_id: int | None

    professional_id: int | None

    professional_preference: ProfessionalPreference

    target_date: date | None

    time_preference: TimePreference

    needs_clarification: bool

    clarification_question: str | None

    summary: str

    confidence: float = Field(
        ge=0,
        le=1
    )


class AIReceptionResponse(
    AIReceptionInterpretation
):
    service_name: str | None = None

    professional_name: str | None = None

    duration_minutes: int | None = None