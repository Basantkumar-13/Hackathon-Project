from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Text, JSON, Boolean
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
from app.database import Base


class OperationalMemory(Base):
    __tablename__ = "operational_memories"

    id = Column(Integer, primary_key=True, index=True)
    memory_type = Column(String(100), nullable=False, index=True)
    equipment_id = Column(String(200), nullable=True)
    equipment_name = Column(String(500), nullable=True)
    title = Column(String(500), nullable=False)
    description = Column(Text, nullable=False)
    context = Column(Text, nullable=True)
    outcome = Column(Text, nullable=True)
    conditions = Column(Text, nullable=True)
    source_type = Column(String(50), default="observation")
    contributed_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    source_document_id = Column(Integer, ForeignKey("documents.id", ondelete="SET NULL"), nullable=True)
    tags = Column(JSON, default=list)
    embedding_id = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))


class TribalKnowledge(Base):
    __tablename__ = "tribal_knowledge"

    id = Column(Integer, primary_key=True, index=True)
    contributor_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    equipment_id = Column(String(200), nullable=True)
    equipment_name = Column(String(500), nullable=True)
    title = Column(String(500), nullable=False)
    content = Column(Text, nullable=False)
    category = Column(String(100), nullable=False)
    department = Column(String(255), nullable=True)
    verified = Column(Boolean, default=False)
    verified_by = Column(Integer, nullable=True)
    tags = Column(JSON, default=list)
    source_type = Column(String(50), default="field_knowledge")
    embedding_id = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    contributor = relationship("User", back_populates="tribal_entries")
