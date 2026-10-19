from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
)

from sqlalchemy.orm import Session

import schemas

from auth_dependencies import require_roles
from database import get_db
from services import auth as auth_service


router = APIRouter(
    prefix="/users",
    tags=["Users"]
)


@router.post(
    "/",
    response_model=schemas.UserResponse,
    status_code=201
)
def create_user(
    user: schemas.UserCreate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_roles("admin")
    )
):
    try:
        return auth_service.create_user(
            db,
            user
        )

    except auth_service.UserAlreadyExistsError as exc:
        raise HTTPException(
            status_code=409,
            detail=str(exc)
        )


@router.get(
    "/",
    response_model=schemas.UserListResponse
)
def get_users(
    q: str | None = Query(
        default=None,
        max_length=100
    ),
    role: schemas.UserRole | None = None,
    active: bool | None = None,
    page: int = Query(
        default=1,
        ge=1
    ),
    page_size: int = Query(
        default=20,
        ge=1,
        le=100
    ),
    db: Session = Depends(get_db),
    current_user=Depends(
        require_roles("admin")
    )
):
    users, total = auth_service.get_users(
        db=db,
        q=q,
        role=role,
        active=active,
        page=page,
        page_size=page_size
    )

    return {
        "items": users,
        "total": total,
        "page": page,
        "page_size": page_size
    }


@router.patch(
    "/{user_id}",
    response_model=schemas.UserResponse
)
def update_user(
    user_id: int,
    user: schemas.UserUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_roles("admin")
    )
):
    try:
        return auth_service.update_user(
            db=db,
            user_id=user_id,
            user_update=user,
            current_user_id=current_user.id
        )

    except auth_service.UserNotFoundError as exc:
        raise HTTPException(
            status_code=404,
            detail=str(exc)
        )

    except auth_service.UserAlreadyExistsError as exc:
        raise HTTPException(
            status_code=409,
            detail=str(exc)
        )

    except auth_service.CannotModifyOwnAccessError as exc:
        raise HTTPException(
            status_code=409,
            detail=str(exc)
        )