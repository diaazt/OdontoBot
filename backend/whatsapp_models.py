from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from database import Base


class WhatsAppChat(Base):
    __tablename__ = "whatsapp_chats"
    key: Mapped[str] = mapped_column(String(220), primary_key=True)
    phone_id: Mapped[str] = mapped_column(String(40))
    sender: Mapped[str] = mapped_column(String(150))
    phone: Mapped[str | None] = mapped_column(String(20))
    last_in: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    paused: Mapped[bool] = mapped_column(default=False)
    state: Mapped[dict] = mapped_column(JSON, default=dict)


class WhatsAppTurn(Base):
    __tablename__ = "whatsapp_turns"
    id: Mapped[int] = mapped_column(primary_key=True)
    event_id: Mapped[str] = mapped_column(String(300), unique=True)
    chat_key: Mapped[str] = mapped_column(ForeignKey("whatsapp_chats.key"), index=True)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    incoming: Mapped[str] = mapped_column(Text)
    reply: Mapped[str | None] = mapped_column(Text)
    delivery: Mapped[str] = mapped_column(String(24), index=True)
    remote_id: Mapped[str | None] = mapped_column(String(300), unique=True)
    attempts: Mapped[int] = mapped_column(default=0)
    next_try: Mapped[datetime] = mapped_column(DateTime(timezone=True))
