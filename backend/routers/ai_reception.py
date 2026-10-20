from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
)

from sqlalchemy.orm import Session

import ai_schemas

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
    try:
        return (
            ai_reception_service
            .interpret_message(
                db=db,
                message=request.message
            )
        )

    except (
        ai_reception_service
        .AIConfigurationError
    ) as exc:
        raise HTTPException(
            status_code=503,
            detail=str(exc)
        )

    except (
        ai_reception_service
        .AIProviderError
    ) as exc:
        raise HTTPException(
            status_code=502,
            detail=str(exc)
        )