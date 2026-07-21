from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from app.database import get_db
from app.schemas.incident import TribalKnowledgeCreate, TribalKnowledgeResponse, MemoryCreate, MemoryResponse
from app.core.security import get_current_user
from app.models.user import User
from app.services.memory_service import MemoryService, TribalKnowledgeService

router = APIRouter(prefix="/api/memory", tags=["Operational Memory"])


@router.post("/operational", response_model=MemoryResponse)
async def add_memory(
    data: MemoryCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    memory = await MemoryService.add_memory(db, {**data.model_dump(), "contributed_by": current_user.id})
    return MemoryResponse.model_validate(memory)


@router.get("/operational", response_model=list[MemoryResponse])
async def list_memories(
    skip: int = Query(default=0), limit: int = Query(default=50),
    db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)
):
    memories = await MemoryService.get_all_memories(db, skip, limit)
    return [MemoryResponse.model_validate(m) for m in memories]


@router.get("/operational/search")
async def search_memories(
    q: str = Query(...), n: int = Query(default=10),
    db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)
):
    results = await MemoryService.search_memories(db, q, n)
    return [{"memory": MemoryResponse.model_validate(r["memory"]), "relevance": r["relevance"]} for r in results]


@router.post("/tribal", response_model=TribalKnowledgeResponse)
async def add_tribal_knowledge(
    data: TribalKnowledgeCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    entry = await TribalKnowledgeService.add_entry(db, data.model_dump(), current_user.id)
    return TribalKnowledgeResponse.model_validate(entry)


@router.get("/tribal", response_model=list[TribalKnowledgeResponse])
async def list_tribal_knowledge(
    skip: int = Query(default=0), limit: int = Query(default=50),
    db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)
):
    entries = await TribalKnowledgeService.get_all(db, skip, limit)
    return [TribalKnowledgeResponse.model_validate(e) for e in entries]


@router.get("/tribal/search")
async def search_tribal_knowledge(
    q: str = Query(...), n: int = Query(default=10),
    db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)
):
    results = await TribalKnowledgeService.search(db, q, n)
    return [{"entry": TribalKnowledgeResponse.model_validate(r["entry"]), "relevance": r["relevance"]} for r in results]
