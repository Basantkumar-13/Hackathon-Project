from pydantic import BaseModel
from typing import Optional, List, Dict, Any
from datetime import datetime


class CopilotQuery(BaseModel):
    query: str
    context_filters: Optional[Dict[str, Any]] = None
    include_graph: bool = True
    include_tribal: bool = True
    max_sources: int = 10


class SourceEvidence(BaseModel):
    document_name: str
    document_id: int
    page_numbers: List[int]
    snippet: str
    relevance_score: float
    source_type: str


class GraphNodeReference(BaseModel):
    node_id: int
    label: str
    node_type: str
    relationship: str


class CopilotResponse(BaseModel):
    answer: str
    confidence: float
    reasoning: str
    sources: List[SourceEvidence]
    graph_nodes: List[GraphNodeReference]
    source_breakdown: Dict[str, float]
    evidence_sufficient: bool
    query_id: int
    response_time_ms: int
