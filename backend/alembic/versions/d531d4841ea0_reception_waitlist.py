"""Reception waitlist, offers and staff handoffs."""
from alembic import op
import sqlalchemy as sa

revision = "d531d4841ea0"
down_revision = "44d5bd0df85c"
branch_labels = depends_on = None


def upgrade():
    op.create_table("wait_entries", sa.Column("id",sa.Integer,primary_key=True),
        sa.Column("patient_id",sa.Integer,sa.ForeignKey("patients.id"),nullable=False,index=True),
        sa.Column("service_id",sa.Integer,sa.ForeignKey("services.id"),nullable=False),
        sa.Column("professional_id",sa.Integer,sa.ForeignKey("professionals.id")),
        sa.Column("from_day",sa.Date,nullable=False),sa.Column("until_day",sa.Date,nullable=False),
        sa.Column("earliest",sa.Time,nullable=False),sa.Column("latest",sa.Time,nullable=False),
        sa.Column("status",sa.String(16),nullable=False,index=True))
    op.create_table("wait_offers",sa.Column("id",sa.Integer,primary_key=True),
        sa.Column("entry_id",sa.Integer,sa.ForeignKey("wait_entries.id"),nullable=False,index=True),
        sa.Column("source_id",sa.Integer,sa.ForeignKey("appointments.id"),nullable=False,index=True),
        sa.Column("replacement_id",sa.Integer,sa.ForeignKey("appointments.id")),
        sa.Column("professional_id",sa.Integer,sa.ForeignKey("professionals.id"),nullable=False),
        sa.Column("slot_start",sa.DateTime(timezone=True),nullable=False),sa.Column("status",sa.String(16),nullable=False),
        sa.Column("offered_at",sa.DateTime(timezone=True),server_default=sa.func.now(),nullable=False))
    op.create_table("reception_cases",sa.Column("id",sa.Integer,primary_key=True),
        sa.Column("request_key",sa.String(36),unique=True,nullable=False),
        sa.Column("created_by",sa.Integer,sa.ForeignKey("users.id"),nullable=False),
        sa.Column("message",sa.String(3000),nullable=False),sa.Column("summary",sa.String(2000),nullable=False),
        sa.Column("question",sa.String(2000),nullable=False),sa.Column("resolved",sa.Boolean,nullable=False),
        sa.Column("created_at",sa.DateTime(timezone=True),server_default=sa.func.now(),nullable=False))


def downgrade():
    for table in ("reception_cases","wait_offers","wait_entries"):
        op.drop_table(table)
