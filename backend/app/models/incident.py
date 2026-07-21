from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Text, JSON
from datetime import datetime, timezone
from app.database import Base


class Incident(Base):
    __tablename__ = "incidents"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(500), nullable=False)
    incident_id = Column(String(100), unique=True, index=True, nullable=True)
    equipment_id = Column(String(200), nullable=True)
    equipment_name = Column(String(500), nullable=True)
    department = Column(String(255), nullable=True)
    location = Column(String(500), nullable=True)
    severity = Column(String(50), default="medium")
    status = Column(String(50), default="open")
    date_occurred = Column(DateTime(timezone=True), nullable=True)
    date_reported = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    date_resolved = Column(DateTime(timezone=True), nullable=True)
    symptoms = Column(Text, nullable=True)
    root_cause = Column(Text, nullable=True)
    corrective_action = Column(Text, nullable=True)
    preventive_action = Column(Text, nullable=True)
    lessons_learned = Column(Text, nullable=True)
    warning_signs = Column(Text, nullable=True)
    description = Column(Text, nullable=True)
    impact = Column(Text, nullable=True)
    downtime_hours = Column(Integer, default=0)
    source_document_id = Column(Integer, ForeignKey("documents.id", ondelete="SET NULL"), nullable=True)
    reported_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    embedding_id = Column(String(255), nullable=True)
    metadata_json = Column(JSON, default=dict)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))
