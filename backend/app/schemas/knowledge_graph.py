from pydantic import BaseModel
from typing import Optional, List, Dict, Any
from datetime import datetime


class KGNodeResponse(BaseModel):
    id: int
    node_type: str
    label: str
    description: Optional[str]
    properties: Dict[str, Any]
    created_at: datetime

    class Config:
        from_attributes = True


class KGEdgeResponse(BaseModel):
    id: int
    source_node_id: int
    target_node_id: int
    relationship_type: str
    weight: float
    properties: Dict[str, Any]

    class Config:
        from_attributes = True


class GraphDataResponse(BaseModel):
    nodes: List[KGNodeResponse]
    edges: List[KGEdgeResponse]
    total_nodes: int
    total_edges: int


class GraphFilterParams(BaseModel):
    node_types: Optional[List[str]] = None
    relationship_types: Optional[List[str]] = None
    equipment_id: Optional[str] = None
    department: Optional[str] = None
    document_id: Optional[int] = None
    search_query: Optional[str] = None
    limit: int = 200
