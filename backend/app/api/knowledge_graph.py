from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Optional, List
from app.database import get_db
from app.schemas.knowledge_graph import GraphDataResponse, KGNodeResponse, KGEdgeResponse
from app.core.security import get_current_user
from app.models.user import User
from app.services.knowledge_graph_service import KnowledgeGraphService

router = APIRouter(prefix="/api/knowledge-graph", tags=["Knowledge Graph"])


@router.get("/", response_model=GraphDataResponse)
async def get_graph(
    node_types: Optional[str] = Query(default=None),
    relationship_types: Optional[str] = Query(default=None),
    equipment_id: Optional[str] = Query(default=None),
    document_id: Optional[int] = Query(default=None),
    search: Optional[str] = Query(default=None),
    limit: int = Query(default=200, ge=1, le=1000),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    nt = node_types.split(",") if node_types else None
    rt = relationship_types.split(",") if relationship_types else None

    data = await KnowledgeGraphService.get_graph_data(
        db, node_types=nt, relationship_types=rt,
        equipment_id=equipment_id, document_id=document_id,
        search_query=search, limit=limit
    )

    return GraphDataResponse(
        nodes=[KGNodeResponse.model_validate(n) for n in data["nodes"]],
        edges=[KGEdgeResponse.model_validate(e) for e in data["edges"]],
        total_nodes=data["total_nodes"],
        total_edges=data["total_edges"]
    )


@router.get("/node/{node_id}/neighbors")
async def get_neighbors(
    node_id: int,
    depth: int = Query(default=1, ge=1, le=3),
    document_id: Optional[int] = Query(default=None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    data = await KnowledgeGraphService.get_node_neighbors(db, node_id, depth, document_id)
    return {
        "nodes": [KGNodeResponse.model_validate(n) for n in data["nodes"]],
        "edges": [KGEdgeResponse.model_validate(e) for e in data["edges"]]
    }


@router.get("/node-types")
async def get_node_types(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    return await KnowledgeGraphService.get_node_types(db)


@router.get("/relationship-types")
async def get_relationship_types(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    return await KnowledgeGraphService.get_relationship_types(db)


@router.get("/node/{node_id}/summary")
async def get_node_summary(
    node_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return await KnowledgeGraphService.get_node_summary(db, node_id)

