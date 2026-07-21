from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Float, Text, JSON
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
from app.database import Base


class EvidenceTrail(Base):
    __tablename__ = "evidence_trails"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    query = Column(Text, nullable=False)
    answer = Column(Text, nullable=True)
    confidence = Column(Float, default=0.0)
    reasoning = Column(Text, nullable=True)
    documents_used = Column(JSON, default=list)
    pages_used = Column(JSON, default=list)
    entities_used = Column(JSON, default=list)
    graph_nodes_used = Column(JSON, default=list)
    source_types = Column(JSON, default=list)
    response_time_ms = Column(Integer, default=0)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    user = relationship("User", back_populates="evidence_trails")


class KnowledgeFreshness(Base):
    __tablename__ = "knowledge_freshness"

    id = Column(Integer, primary_key=True, index=True)
    document_id = Column(Integer, ForeignKey("documents.id", ondelete="CASCADE"), nullable=True)
    entity_value = Column(String(500), nullable=True)
    entity_type = Column(String(100), nullable=True)
    last_updated = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    freshness_score = Column(Float, default=100.0)
    staleness_flag = Column(String(50), default="fresh")
    review_due = Column(DateTime(timezone=True), nullable=True)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


class VersionRecord(Base):
    __tablename__ = "version_records"

    id = Column(Integer, primary_key=True, index=True)
    document_id = Column(Integer, ForeignKey("documents.id", ondelete="CASCADE"), nullable=False)
    version_number = Column(String(50), nullable=True)
    supersedes_id = Column(Integer, ForeignKey("documents.id", ondelete="SET NULL"), nullable=True)
    status = Column(String(50), default="current")
    detected_conflicts = Column(JSON, default=list)
    conflict_description = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    document = relationship("Document", back_populates="version_records", foreign_keys=[document_id])
