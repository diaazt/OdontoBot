from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
)

from sqlalchemy.orm import Session

import ai_schemas
from routers.reception_simulator import require_activation

from auth_dependencies import require_roles
from database import get_db

from services import (
    ai_reception as ai_reception_service,
)


router = APIRouter(
    prefix="/ai-reception",
    tags=["AI Reception"]
)


@router.post(
    "/interpret",
    dependencies=[Depends(require_activation)],
    response_model=ai_schemas.AIReceptionResponse
)
def interpret_message(
    request: ai_schemas.AIReceptionRequest,

    db: Session = Depends(
        get_db
    ),

    current_user=Depends(
        require_roles(
            "admin",
            "secretary",
            "professional",
        )
    ),
):
    return ai_reception_service.interpret_message(db, request.message, request.history)
