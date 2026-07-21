from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from app.database import get_db
from app.core.security import get_current_user
from app.models.user import User
from app.services.analytics_service import (
    AnalyticsService, KnowledgeDecayService,
    VersionConflictService, ImpactSimulator, TimelineGenerator
)
from app.schemas.incident import ImpactSimulationRequest

router = APIRouter(prefix="/api/analytics", tags=["Analytics"])


@router.get("/summary")
async def get_analytics_summary(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return await AnalyticsService.get_summary(db)


@router.get("/knowledge-freshness")
async def get_knowledge_freshness(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return await KnowledgeDecayService.calculate_freshness(db)


@router.get("/version-conflicts")
async def get_version_conflicts(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return await VersionConflictService.detect_conflicts(db)


@router.post("/impact-simulation")
async def simulate_impact(
    data: ImpactSimulationRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return await ImpactSimulator.simulate(db, data.equipment_id, data.failure_type, data.description)


@router.get("/timeline/{equipment_id}")
async def get_timeline(
    equipment_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return await TimelineGenerator.generate(db, equipment_id)
