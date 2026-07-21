from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from app.database import get_db
from app.models.incident import Incident
from app.schemas.incident import IncidentCreate, IncidentResponse, RCARequest
from app.core.security import get_current_user
from app.models.user import User
from app.services.incident_similarity import IncidentSimilarityService, RCAAgent

router = APIRouter(prefix="/api/incidents", tags=["Incidents"])


@router.post("/", response_model=IncidentResponse)
async def create_incident(
    data: IncidentCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    count = await db.execute(select(func.count(Incident.id)))
    total = count.scalar() or 0
    incident_id = f"INC-{total + 1:04d}"

    incident = Incident(
        **data.model_dump(),
        incident_id=incident_id,
        reported_by=current_user.id,
        status="open"
    )
    db.add(incident)
    await db.commit()
    await db.refresh(incident)

    await IncidentSimilarityService.index_incident(db, incident)
    return IncidentResponse.model_validate(incident)


@router.get("/", response_model=list[IncidentResponse])
async def list_incidents(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    severity: str = Query(default=None),
    status: str = Query(default=None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = select(Incident)
    if severity:
        query = query.where(Incident.severity == severity)
    if status:
        query = query.where(Incident.status == status)
    query = query.order_by(Incident.created_at.desc()).offset(skip).limit(limit)
    result = await db.execute(query)
    return [IncidentResponse.model_validate(i) for i in result.scalars().all()]


@router.get("/{incident_id}/similar")
async def find_similar_incidents(
    incident_id: int,
    n_results: int = Query(default=5, ge=1, le=20),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    result = await IncidentSimilarityService.find_similar(db, incident_id, n_results)
    similar_list = []
    for item in result.get("similar_incidents", []):
        inc = item.get("incident")
        if inc:
            similar_list.append({
                "incident": IncidentResponse.model_validate(inc),
                "similarity_score": item["similarity_score"],
                "matching_factors": item["matching_factors"]
            })
    return {
        "query_incident_id": result["query_incident_id"],
        "similar_incidents": similar_list,
        "total_found": result["total_found"]
    }


@router.post("/rca")
async def root_cause_analysis(
    data: RCARequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    result = await RCAAgent.analyze(
        db, data.description,
        equipment_id=data.equipment_id,
        symptoms=data.symptoms,
        incident_id=data.incident_id
    )
    historical_serialized = []
    for item in result.get("historical_similar", []):
        inc = item.get("incident")
        if inc:
            historical_serialized.append({
                "incident": IncidentResponse.model_validate(inc),
                "similarity_score": item["similarity_score"],
                "matching_factors": item.get("matching_factors", [])
            })
    result["historical_similar"] = historical_serialized
    return result
