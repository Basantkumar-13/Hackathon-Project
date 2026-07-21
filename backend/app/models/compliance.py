from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Text, JSON
from datetime import datetime, timezone
from app.database import Base


class ComplianceRule(Base):
    __tablename__ = "compliance_rules"

    id = Column(Integer, primary_key=True, index=True)
    rule_code = Column(String(100), unique=True, nullable=False)
    regulation = Column(String(200), nullable=False, index=True)
    category = Column(String(200), nullable=True)
    title = Column(String(500), nullable=False)
    description = Column(Text, nullable=False)
    requirement = Column(Text, nullable=False)
    check_type = Column(String(100), nullable=False)
    frequency = Column(String(100), nullable=True)
    severity = Column(String(50), default="medium")
    applicable_equipment = Column(JSON, default=list)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


class ComplianceCheck(Base):
    __tablename__ = "compliance_checks"

    id = Column(Integer, primary_key=True, index=True)
    rule_id = Column(Integer, ForeignKey("compliance_rules.id", ondelete="CASCADE"), nullable=False)
    entity_value = Column(String(500), nullable=True)
    equipment_id = Column(String(200), nullable=True)
    status = Column(String(50), nullable=False, default="pending")
    gap_type = Column(String(100), nullable=True)
    gap_description = Column(Text, nullable=True)
    evidence_document_id = Column(Integer, ForeignKey("documents.id", ondelete="SET NULL"), nullable=True)
    last_checked = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    next_due = Column(DateTime(timezone=True), nullable=True)
    resolved_at = Column(DateTime(timezone=True), nullable=True)
    resolution_notes = Column(Text, nullable=True)
    metadata_json = Column(JSON, default=dict)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
