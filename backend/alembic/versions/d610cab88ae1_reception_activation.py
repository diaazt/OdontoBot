"""Activation report for AI Reception."""
from alembic import op
import sqlalchemy as sa

revision = "d610cab88ae1"
down_revision = "f2a10c401ddd"
branch_labels = depends_on = None


def upgrade():
    op.create_table("reception_activation",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("version", sa.String(64), nullable=False),
        sa.Column("enabled", sa.Boolean, nullable=False),
        sa.Column("report", sa.Text, nullable=False))
    op.execute("INSERT INTO reception_activation VALUES (1, '', false, '[]')")


def downgrade():
    op.drop_table("reception_activation")
