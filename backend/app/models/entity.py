from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Float, JSON
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
from app.database import Base


class Entity(Base):
    __tablename__ = "entities"

    id = Column(Integer, primary_key=True, index=True)
    document_id = Column(Integer, ForeignKey("documents.id", ondelete="CASCADE"), nullable=False)
    chunk_id = Column(Integer, ForeignKey("document_chunks.id", ondelete="SET NULL"), nullable=True)
    entity_type = Column(String(100), nullable=False, index=True)
    entity_value = Column(String(500), nullable=False)
    normalized_value = Column(String(500), nullable=True)
    confidence = Column(Float, default=1.0)
    page_number = Column(Integer, nullable=True)
    context_snippet = Column(String(1000), nullable=True)
    metadata_json = Column(JSON, default=dict)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    document = relationship("Document", back_populates="entities")
    chunk = relationship("DocumentChunk", back_populates="entities")
