"""Versioned patient links and appointment history."""
from alembic import op
import sqlalchemy as sa

revision = "f2a10c401ddd"
down_revision = "d531d4841ea0"
branch_labels = depends_on = None


def upgrade():
    op.add_column("appointments", sa.Column("reminder_revision",sa.Integer,nullable=False,server_default="1"))
    op.create_table("reminders",
        sa.Column("appointment_id",sa.Integer,sa.ForeignKey("appointments.id"),primary_key=True),
        sa.Column("revision",sa.Integer,nullable=False),sa.Column("nonce",sa.String(64),nullable=False),
        sa.Column("expires_at",sa.DateTime(timezone=True),nullable=False),
        sa.Column("owner_id",sa.Integer,sa.ForeignKey("users.id"),nullable=False),
        sa.Column("claimed_at",sa.DateTime(timezone=True),nullable=False),
        sa.Column("sent_at",sa.DateTime(timezone=True)),sa.Column("answer",sa.String(20)),
        sa.Column("call_needed",sa.Boolean,nullable=False))
    op.create_table("appointment_events",sa.Column("id",sa.Integer,primary_key=True),
        sa.Column("appointment_id",sa.Integer,sa.ForeignKey("appointments.id"),nullable=False,index=True),
        sa.Column("actor",sa.String(320),nullable=False),sa.Column("detail",sa.String(500),nullable=False),
        sa.Column("at",sa.DateTime(timezone=True),server_default=sa.func.now(),nullable=False))


def downgrade():
    op.drop_table("appointment_events")
    op.drop_table("reminders")
    op.drop_column("appointments","reminder_revision")
