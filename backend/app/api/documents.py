import os
import uuid
import aiofiles
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Query, BackgroundTasks
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from app.database import get_db
from app.models.document import Document, DocumentChunk
from app.models.entity import Entity
from app.schemas.document import DocumentResponse, DocumentListResponse, EntityResponse
from app.core.security import get_current_user
from app.models.user import User
from app.config import settings
from app.services.document_processor import DocumentProcessor

router = APIRouter(prefix="/api/documents", tags=["Documents"])

ALLOWED_EXTENSIONS = {"pdf", "docx", "txt", "csv", "xlsx", "xls", "png", "jpg", "jpeg", "tiff", "bmp"}


@router.post("/upload", response_model=DocumentResponse)
async def upload_document(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    category: str = Query(default=None),
    department: str = Query(default=None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    ext = file.filename.rsplit(".", 1)[-1].lower() if "." in file.filename else ""
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(400, f"File type .{ext} not supported. Allowed: {', '.join(ALLOWED_EXTENSIONS)}")

    os.makedirs(settings.upload_dir, exist_ok=True)
    unique_name = f"{uuid.uuid4().hex}_{file.filename}"
    file_path = os.path.join(settings.upload_dir, unique_name)

    async with aiofiles.open(file_path, "wb") as f:
        content = await file.read()
        await f.write(content)

    doc = Document(
        filename=unique_name,
        original_filename=file.filename,
        file_type=ext,
        file_path=file_path,
        file_size=len(content),
        status="pending",
        category=category,
        department=department,
        uploaded_by=current_user.id
    )
    db.add(doc)
    await db.commit()
    await db.refresh(doc)

    background_tasks.add_task(process_document_background, doc.id)

    return DocumentResponse(
        id=doc.id,
        filename=doc.filename,
        original_filename=doc.original_filename,
        file_type=doc.file_type,
        file_size=doc.file_size,
        page_count=doc.page_count,
        status=doc.status,
        category=doc.category,
        department=doc.department,
        metadata_json=doc.metadata_json or {},
        uploaded_at=doc.uploaded_at,
        processed_at=doc.processed_at
    )


async def process_document_background(document_id: int):
    from app.database import async_session
    async with async_session() as db:
        await DocumentProcessor.process_document(db, document_id)


@router.get("/", response_model=DocumentListResponse)
async def list_documents(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    status: str = Query(default=None),
    category: str = Query(default=None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = select(Document)
    if status:
        query = query.where(Document.status == status)
    if category:
        query = query.where(Document.category == category)
    query = query.order_by(Document.uploaded_at.desc())

    total_result = await db.execute(select(func.count(Document.id)))
    total = total_result.scalar() or 0

    query = query.offset((page - 1) * page_size).limit(page_size)
    result = await db.execute(query)
    documents = result.scalars().all()

    doc_responses = []
    for doc in documents:
        entity_count = await db.execute(
            select(func.count(Entity.id)).where(Entity.document_id == doc.id)
        )
        chunk_count = await db.execute(
            select(func.count(DocumentChunk.id)).where(DocumentChunk.document_id == doc.id)
        )
        doc_responses.append(DocumentResponse(
            id=doc.id,
            filename=doc.filename,
            original_filename=doc.original_filename,
            file_type=doc.file_type,
            file_size=doc.file_size,
            page_count=doc.page_count,
            status=doc.status,
            category=doc.category,
            department=doc.department,
            metadata_json=doc.metadata_json or {},
            uploaded_at=doc.uploaded_at,
            processed_at=doc.processed_at,
            entity_count=entity_count.scalar() or 0,
            chunk_count=chunk_count.scalar() or 0
        ))

    return DocumentListResponse(documents=doc_responses, total=total, page=page, page_size=page_size)


@router.get("/{document_id}", response_model=DocumentResponse)
async def get_document(document_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(Document).where(Document.id == document_id))
    doc = result.scalar_one_or_none()
    if not doc:
        raise HTTPException(404, "Document not found")
    return DocumentResponse.model_validate(doc)


@router.get("/{document_id}/entities", response_model=list[EntityResponse])
async def get_document_entities(document_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(Entity).where(Entity.document_id == document_id).order_by(Entity.entity_type))
    entities = result.scalars().all()
    return [EntityResponse.model_validate(e) for e in entities]


@router.delete("/{document_id}")
async def delete_document(document_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(Document).where(Document.id == document_id))
    doc = result.scalar_one_or_none()
    if not doc:
        raise HTTPException(404, "Document not found")

    from app.models.knowledge_graph import KGNode, KGEdge
    from app.models.audit import KnowledgeFreshness, VersionRecord
    from app.models.compliance import ComplianceCheck
    from app.models.incident import Incident
    from app.models.memory import OperationalMemory
    from sqlalchemy import delete, update, or_

    # 1. Find KG Nodes sourced from this document
    nodes_result = await db.execute(select(KGNode.id).where(KGNode.source_document_id == document_id))
    node_ids = nodes_result.scalars().all()

    # 2. Delete Knowledge Graph edges referencing this document or its nodes
    if node_ids:
        await db.execute(
            delete(KGEdge).where(
                or_(
                    KGEdge.evidence_document_id == document_id,
                    KGEdge.source_node_id.in_(node_ids),
                    KGEdge.target_node_id.in_(node_ids)
                )
            )
        )
    else:
        await db.execute(delete(KGEdge).where(KGEdge.evidence_document_id == document_id))

    # 3. Delete Knowledge Graph nodes sourced from this document
    await db.execute(delete(KGNode).where(KGNode.source_document_id == document_id))

    # 4. Unlink optional foreign keys referencing this document
    await db.execute(update(ComplianceCheck).where(ComplianceCheck.evidence_document_id == document_id).values(evidence_document_id=None))
    await db.execute(update(Incident).where(Incident.source_document_id == document_id).values(source_document_id=None))
    await db.execute(update(OperationalMemory).where(OperationalMemory.source_document_id == document_id).values(source_document_id=None))

    # 5. Delete audit and version history
    await db.execute(delete(KnowledgeFreshness).where(KnowledgeFreshness.document_id == document_id))
    await db.execute(delete(VersionRecord).where(or_(VersionRecord.document_id == document_id, VersionRecord.supersedes_id == document_id)))

    # 6. Delete entities, chunks, and document row
    await db.execute(delete(Entity).where(Entity.document_id == document_id))
    await db.execute(delete(DocumentChunk).where(DocumentChunk.document_id == document_id))
    await db.execute(delete(Document).where(Document.id == document_id))

    await db.commit()

    # 7. Delete vectors from ChromaDB
    from app.services.embedding_service import EmbeddingService
    try:
        embedding_svc = EmbeddingService.get_instance()
        embedding_svc.delete_documents("opsmind_documents", {"document_id": str(document_id)})
    except Exception as e:
        print(f"Chroma document deletion info: {e}")

    # 8. Delete physical file
    if os.path.exists(doc.file_path):
        try:
            os.remove(doc.file_path)
        except OSError:
            pass

    return {"message": "Document deleted successfully"}



@router.post("/{document_id}/reprocess")
async def reprocess_document(document_id: int, background_tasks: BackgroundTasks,
                              db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(Document).where(Document.id == document_id))
    doc = result.scalar_one_or_none()
    if not doc:
        raise HTTPException(404, "Document not found")

    doc.status = "pending"
    await db.commit()
    background_tasks.add_task(process_document_background, document_id)
    return {"message": "Reprocessing started"}
