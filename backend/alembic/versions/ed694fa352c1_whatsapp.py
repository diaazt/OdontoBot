"""Persistent WhatsApp conversations and outgoing messages."""
import sqlalchemy as sa
from alembic import op

revision = "ed694fa352c1"
down_revision = "d610cab88ae1"
branch_labels = depends_on = None


def upgrade():
    op.create_table("whatsapp_chats", sa.Column("key",sa.String(220),primary_key=True),
        sa.Column("phone_id",sa.String(40),nullable=False), sa.Column("sender",sa.String(150),nullable=False),
        sa.Column("phone",sa.String(20)), sa.Column("last_in",sa.DateTime(timezone=True),nullable=False),
        sa.Column("paused",sa.Boolean,nullable=False),sa.Column("state",sa.JSON,nullable=False))
    op.create_table("whatsapp_turns",sa.Column("id",sa.Integer,primary_key=True),
        sa.Column("event_id",sa.String(300),unique=True,nullable=False),
        sa.Column("chat_key",sa.String(220),sa.ForeignKey("whatsapp_chats.key"),index=True,nullable=False),
        sa.Column("at",sa.DateTime(timezone=True),nullable=False),sa.Column("incoming",sa.Text,nullable=False),
        sa.Column("reply",sa.Text),sa.Column("delivery",sa.String(24),index=True,nullable=False),
        sa.Column("remote_id",sa.String(300),unique=True),sa.Column("attempts",sa.Integer,nullable=False),
        sa.Column("next_try",sa.DateTime(timezone=True),nullable=False))


def downgrade():
    op.drop_table("whatsapp_turns")
    op.drop_table("whatsapp_chats")
