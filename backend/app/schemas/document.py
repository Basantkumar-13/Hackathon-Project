from pydantic import BaseModel
from typing import Optional, List, Dict, Any
from datetime import datetime


class DocumentResponse(BaseModel):
    id: int
    filename: str
    original_filename: str
    file_type: str
    file_size: int
    page_count: int
    status: str
    category: Optional[str]
    department: Optional[str]
    metadata_json: Dict[str, Any]
    uploaded_at: datetime
    processed_at: Optional[datetime]
    entity_count: Optional[int] = 0
    chunk_count: Optional[int] = 0

    class Config:
        from_attributes = True


class DocumentListResponse(BaseModel):
    documents: List[DocumentResponse]
    total: int
    page: int
    page_size: int


class EntityResponse(BaseModel):
    id: int
    entity_type: str
    entity_value: str
    confidence: float
    page_number: Optional[int]
    context_snippet: Optional[str]
    document_id: int

    class Config:
        from_attributes = True


class ProcessingStatus(BaseModel):
    document_id: int
    status: str
    progress: float
    current_step: str
    steps_completed: List[str]
    error_message: Optional[str] = None
