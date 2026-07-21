from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Float, JSON, Text
from datetime import datetime, timezone
from app.database import Base


class KGNode(Base):
    __tablename__ = "kg_nodes"

    id = Column(Integer, primary_key=True, index=True)
    node_type = Column(String(100), nullable=False, index=True)
    label = Column(String(500), nullable=False)
    description = Column(Text, nullable=True)
    properties = Column(JSON, default=dict)
    source_document_id = Column(Integer, ForeignKey("documents.id", ondelete="SET NULL"), nullable=True)
    source_entity_id = Column(Integer, ForeignKey("entities.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))


class KGEdge(Base):
    __tablename__ = "kg_edges"

    id = Column(Integer, primary_key=True, index=True)
    source_node_id = Column(Integer, ForeignKey("kg_nodes.id", ondelete="CASCADE"), nullable=False)
    target_node_id = Column(Integer, ForeignKey("kg_nodes.id", ondelete="CASCADE"), nullable=False)
    relationship_type = Column(String(200), nullable=False, index=True)
    weight = Column(Float, default=1.0)
    properties = Column(JSON, default=dict)
    evidence_document_id = Column(Integer, ForeignKey("documents.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
