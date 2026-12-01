from datetime import datetime
from sqlalchemy import DateTime, ForeignKey, LargeBinary, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column
from database import Base


class ClinicIdentity(Base):
    __tablename__ = "clinic_identities"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"),primary_key=True)
    patient_id: Mapped[int|None] = mapped_column(ForeignKey("patients.id"),unique=True)
    professional_id: Mapped[int|None] = mapped_column(ForeignKey("professionals.id"),unique=True)


class CareTeam(Base):
    __tablename__ = "care_team"
    patient_id: Mapped[int] = mapped_column(ForeignKey("patients.id"),primary_key=True)
    professional_id: Mapped[int] = mapped_column(ForeignKey("professionals.id"),primary_key=True)
    granted_by: Mapped[int] = mapped_column(ForeignKey("users.id"))
    granted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True),server_default=func.now())


class ClinicalEntry(Base):
    __tablename__ = "clinical_entries"
    id: Mapped[int] = mapped_column(primary_key=True)
    patient_id: Mapped[int] = mapped_column(ForeignKey("patients.id"),index=True)
    author_id: Mapped[int] = mapped_column(ForeignKey("professionals.id"))
    body: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True),server_default=func.now())


class ClinicalFile(Base):
    __tablename__ = "clinical_files"
    id: Mapped[int] = mapped_column(primary_key=True)
    patient_id: Mapped[int] = mapped_column(ForeignKey("patients.id"),index=True)
    author_id: Mapped[int] = mapped_column(ForeignKey("professionals.id"))
    title: Mapped[str] = mapped_column(String(120))
    mime: Mapped[str] = mapped_column(String(32))
    shared: Mapped[bool] = mapped_column(default=False)
    data: Mapped[bytes] = mapped_column(LargeBinary,deferred=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True),server_default=func.now())
