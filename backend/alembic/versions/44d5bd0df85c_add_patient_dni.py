"""add patient dni

Revision ID: 44d5bd0df85c
Revises: 7e8432477f39
Create Date: 2026-10-15 16:03:19.313441

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "44d5bd0df85c"
down_revision: Union[str, Sequence[str], None] = "7e8432477f39"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "patients",
        sa.Column(
            "dni",
            sa.String(length=20),
            nullable=True
        )
    )

    op.create_index(
        op.f("ix_patients_dni"),
        "patients",
        ["dni"],
        unique=True
    )

    op.create_check_constraint(
        "ck_patients_dni_format",
        "patients",
        "dni IS NULL OR dni ~ '^[0-9]{6,8}$'"
    )


def downgrade() -> None:
    op.drop_constraint(
        "ck_patients_dni_format",
        "patients",
        type_="check"
    )

    op.drop_index(
        op.f("ix_patients_dni"),
        table_name="patients"
    )

    op.drop_column(
        "patients",
        "dni"
    )