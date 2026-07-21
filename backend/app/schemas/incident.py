from pydantic import BaseModel
from typing import Optional, List, Dict, Any
from datetime import datetime


class IncidentCreate(BaseModel):
    title: str
    equipment_id: Optional[str] = None
    equipment_name: Optional[str] = None
    department: Optional[str] = None
    location: Optional[str] = None
    severity: str = "medium"
    date_occurred: Optional[datetime] = None
    symptoms: Optional[str] = None
    root_cause: Optional[str] = None
    corrective_action: Optional[str] = None
    preventive_action: Optional[str] = None
    lessons_learned: Optional[str] = None
    warning_signs: Optional[str] = None
    description: Optional[str] = None
    impact: Optional[str] = None
    downtime_hours: int = 0


class IncidentResponse(BaseModel):
    id: int
    title: str
    incident_id: Optional[str]
    equipment_id: Optional[str]
    equipment_name: Optional[str]
    department: Optional[str]
    severity: str
    status: str
    date_occurred: Optional[datetime]
    symptoms: Optional[str]
    root_cause: Optional[str]
    corrective_action: Optional[str]
    lessons_learned: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True


class SimilarIncident(BaseModel):
    incident: IncidentResponse
    similarity_score: float
    matching_factors: List[str]


class SimilaritySearchResponse(BaseModel):
    query_incident_id: int
    similar_incidents: List[SimilarIncident]
    total_found: int


class RCARequest(BaseModel):
    incident_id: Optional[int] = None
    description: str
    equipment_id: Optional[str] = None
    symptoms: Optional[str] = None


class RCAResponse(BaseModel):
    likely_causes: List[Dict[str, Any]]
    confidence: float
    historical_similar: List[SimilarIncident]
    evidence: List[Dict[str, Any]]
    recommended_actions: List[str]
    risk_level: str
    reasoning: str


class ComplianceRuleResponse(BaseModel):
    id: int
    rule_code: str
    regulation: str
    category: Optional[str]
    title: str
    description: str
    requirement: str
    check_type: str
    frequency: Optional[str]
    severity: str

    class Config:
        from_attributes = True


class ComplianceGap(BaseModel):
    rule: ComplianceRuleResponse
    status: str
    gap_type: Optional[str]
    gap_description: Optional[str]
    equipment_id: Optional[str]
    last_checked: Optional[datetime]
    next_due: Optional[datetime]


class ComplianceReportResponse(BaseModel):
    total_rules: int
    compliant: int
    gaps: int
    critical_gaps: int
    gap_details: List[ComplianceGap]
    compliance_score: float
    generated_at: datetime


class TribalKnowledgeCreate(BaseModel):
    equipment_id: Optional[str] = None
    equipment_name: Optional[str] = None
    title: str
    content: str
    category: str
    department: Optional[str] = None
    tags: List[str] = []


class TribalKnowledgeResponse(BaseModel):
    id: int
    contributor_id: Optional[int]
    equipment_id: Optional[str]
    equipment_name: Optional[str]
    title: str
    content: str
    category: str
    department: Optional[str]
    verified: bool
    tags: List[str]
    source_type: str
    created_at: datetime

    class Config:
        from_attributes = True


class MemoryCreate(BaseModel):
    memory_type: str
    equipment_id: Optional[str] = None
    equipment_name: Optional[str] = None
    title: str
    description: str
    context: Optional[str] = None
    outcome: Optional[str] = None
    conditions: Optional[str] = None
    tags: List[str] = []


class MemoryResponse(BaseModel):
    id: int
    memory_type: str
    equipment_id: Optional[str]
    equipment_name: Optional[str]
    title: str
    description: str
    context: Optional[str]
    outcome: Optional[str]
    source_type: str
    tags: List[str]
    created_at: datetime

    class Config:
        from_attributes = True


class AnalyticsSummary(BaseModel):
    documents_processed: int
    entities_extracted: int
    total_assets: int
    total_incidents: int
    compliance_gaps: int
    compliance_score: float
    knowledge_freshness: float
    most_failing_equipment: List[Dict[str, Any]]
    repeated_failures: List[Dict[str, Any]]
    operational_risk: str
    recent_activity: List[Dict[str, Any]]


class TimelineEvent(BaseModel):
    id: int
    event_type: str
    title: str
    description: str
    date: datetime
    equipment_id: Optional[str]
    source_document: Optional[str]
    severity: Optional[str]


class TimelineResponse(BaseModel):
    equipment_id: str
    events: List[TimelineEvent]
    total_events: int


class ImpactSimulationRequest(BaseModel):
    equipment_id: str
    failure_type: Optional[str] = None
    description: Optional[str] = None


class ImpactSimulationResponse(BaseModel):
    equipment_id: str
    affected_assets: List[Dict[str, Any]]
    production_impact: str
    estimated_downtime_hours: int
    operational_risk: str
    suggested_preventive_actions: List[str]
    alternative_workflows: List[str]
    confidence: float
