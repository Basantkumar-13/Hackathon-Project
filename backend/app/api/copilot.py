from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from app.database import get_db
from app.schemas.copilot import CopilotQuery, CopilotResponse
from app.core.security import get_current_user
from app.models.user import User
from app.services.ai_copilot import AICopilot

router = APIRouter(prefix="/api/copilot", tags=["AI Copilot"])


@router.post("/query", response_model=CopilotResponse)
async def query_copilot(
    data: CopilotQuery,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    doc_id = None
    if data.context_filters and "document_id" in data.context_filters:
        try:
            doc_id = int(data.context_filters["document_id"])
        except (ValueError, TypeError):
            pass

    result = await AICopilot.query(
        db, data.query, user_id=current_user.id,
        document_id=doc_id,
        include_graph=data.include_graph,
        include_tribal=data.include_tribal,
        max_sources=data.max_sources
    )
    return CopilotResponse(**result)


@router.get("/history")
async def get_query_history(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    from sqlalchemy import select
    from app.models.audit import EvidenceTrail
    result = await db.execute(
        select(EvidenceTrail)
        .where(EvidenceTrail.user_id == current_user.id)
        .order_by(EvidenceTrail.created_at.desc())
        .limit(50)
    )
    trails = result.scalars().all()
    return [
        {
            "id": t.id,
            "query": t.query,
            "answer": t.answer[:200] if t.answer else "",
            "confidence": t.confidence,
            "response_time_ms": t.response_time_ms,
            "created_at": t.created_at.isoformat()
        }
        for t in trails
    ]
