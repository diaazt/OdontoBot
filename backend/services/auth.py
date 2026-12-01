from sqlalchemy.orm import Session

import crud
import schemas
from security import hash_password, verify_password


class UserAlreadyExistsError(Exception):
    pass


class InvalidCredentialsError(Exception):
    pass


class InactiveUserError(Exception):
    pass


class UserNotFoundError(Exception):
    pass


class CannotModifyOwnAccessError(Exception):
    pass


def create_user(
    db: Session,
    user: schemas.UserCreate
):
    existing_user = crud.get_user_by_email(
        db,
        str(user.email)
    )

    if existing_user is not None:
        raise UserAlreadyExistsError(
            "A user with this email already exists."
        )

    hashed_password = hash_password(
        user.password
    )

    try:
        db_user = crud.create_user(
            db=db,
            email=str(user.email),
            password_hash=hashed_password,
            role=user.role
        )

        db.commit()
        db.refresh(db_user)

        return db_user

    except Exception:
        db.rollback()
        raise


def get_users(
    db: Session,
    q: str | None = None,
    role: str | None = None,
    active: bool | None = None,
    page: int = 1,
    page_size: int = 20
):
    return crud.get_users(
        db=db,
        q=q,
        role=role,
        active=active,
        page=page,
        page_size=page_size
    )


def update_user(
    db: Session,
    user_id: int,
    user_update: schemas.UserUpdate,
    current_user_id: int
):
    db_user = crud.get_user(
        db,
        user_id
    )

    if db_user is None:
        raise UserNotFoundError(
            "User not found."
        )

    update_data = user_update.model_dump(
        exclude_unset=True
    )

    if not update_data:
        return db_user

    if user_id == current_user_id:
        if (
            update_data.get("active") is False
        ):
            raise CannotModifyOwnAccessError(
                "You cannot deactivate your own account."
            )

        if (
            "role" in update_data
            and update_data["role"] != db_user.role
        ):
            raise CannotModifyOwnAccessError(
                "You cannot change your own role."
            )

    new_email = update_data.get(
        "email"
    )

    if (
        new_email is not None
        and new_email != db_user.email
    ):
        existing_user = crud.get_user_by_email(
            db,
            str(new_email)
        )

        if (
            existing_user is not None
            and existing_user.id != user_id
        ):
            raise UserAlreadyExistsError(
                "A user with this email already exists."
            )

    try:
        if "role" in update_data and update_data["role"] != db_user.role:
            from clinic_models import ClinicIdentity
            binding = db.get(ClinicIdentity, user_id)
            if binding:
                db.delete(binding)
        db_user = crud.update_user(
            db=db,
            db_user=db_user,
            update_data=update_data
        )

        db.commit()
        db.refresh(db_user)

        return db_user

    except Exception:
        db.rollback()
        raise


def authenticate_user(
    db: Session,
    login: schemas.LoginRequest
):
    user = crud.get_user_by_email(
        db,
        str(login.email)
    )

    if user is None:
        raise InvalidCredentialsError(
            "Invalid email or password."
        )

    if not verify_password(
        login.password,
        user.password_hash
    ):
        raise InvalidCredentialsError(
            "Invalid email or password."
        )

    if not user.active:
        raise InactiveUserError(
            "User account is inactive."
        )

    return user