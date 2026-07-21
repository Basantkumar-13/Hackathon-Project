import os
import uuid
import asyncio
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from app.config import settings
from app.models.document import Document, DocumentChunk
from app.models.entity import Entity
from app.models.knowledge_graph import KGNode, KGEdge
from app.services.ocr_service import OCRService
from app.services.embedding_service import EmbeddingService
from app.services.entity_extractor import EntityExtractor


class DocumentProcessor:
    CHUNK_SIZE = 1000
    CHUNK_OVERLAP = 200

    @staticmethod
    def chunk_text(text: str, chunk_size: int = 1000, overlap: int = 200) -> List[Dict[str, Any]]:
        chunks = []
        if not text.strip():
            return chunks

        sentences = text.replace("\n\n", "\n").split("\n")
        current_chunk = ""
        current_page = 1
        page_markers = text.split("\f")

        idx = 0
        for sentence in sentences:
            sentence = sentence.strip()
            if not sentence:
                continue

            if len(current_chunk) + len(sentence) > chunk_size and current_chunk:
                chunks.append({
                    "content": current_chunk.strip(),
                    "page_number": current_page,
                    "chunk_index": idx
                })
                idx += 1
                overlap_text = current_chunk[-overlap:] if len(current_chunk) > overlap else current_chunk
                current_chunk = overlap_text + " " + sentence
            else:
                current_chunk += " " + sentence if current_chunk else sentence

        if current_chunk.strip():
            chunks.append({
                "content": current_chunk.strip(),
                "page_number": current_page,
                "chunk_index": idx
            })

        return chunks

    @staticmethod
    async def process_document(db: AsyncSession, document_id: int) -> Dict[str, Any]:
        result = await db.execute(select(Document).where(Document.id == document_id))
        doc = result.scalar_one_or_none()
        if not doc:
            raise ValueError(f"Document {document_id} not found")

        status_updates = []

        try:
            doc.status = "processing"
            await db.commit()
            status_updates.append("started")

            file_ext = doc.filename.rsplit(".", 1)[-1].lower() if "." in doc.filename else ""
            text, page_count = OCRService.extract_text(doc.file_path, file_ext)

            if not text.strip():
                doc.status = "error"
                doc.error_message = "No text could be extracted from this document"
                await db.commit()
                return {"status": "error", "message": "No text extracted"}

            doc.page_count = page_count
            status_updates.append("text_extracted")

            chunks = DocumentProcessor.chunk_text(text)
            status_updates.append("chunked")

            embedding_svc = EmbeddingService.get_instance()
            chunk_records = []
            chunk_texts = []
            chunk_metadatas = []
            chunk_ids = []

            for chunk_data in chunks:
                chunk_record = DocumentChunk(
                    document_id=document_id,
                    chunk_index=chunk_data["chunk_index"],
                    content=chunk_data["content"],
                    page_number=chunk_data["page_number"],
                    token_count=len(chunk_data["content"].split()),
                )
                emb_id = embedding_svc.generate_id(document_id, chunk_data["chunk_index"])
                chunk_record.embedding_id = emb_id
                db.add(chunk_record)
                chunk_records.append(chunk_record)
                chunk_texts.append(chunk_data["content"])
                chunk_metadatas.append({
                    "document_id": str(document_id),
                    "chunk_index": chunk_data["chunk_index"],
                    "page_number": chunk_data["page_number"],
                    "filename": doc.original_filename
                })
                chunk_ids.append(emb_id)

            await db.flush()
            status_updates.append("chunks_saved")

            if chunk_texts:
                embedding_svc.add_documents(
                    "opsmind_documents",
                    chunk_texts,
                    chunk_metadatas,
                    chunk_ids
                )
            status_updates.append("embeddings_stored")

            all_entities = []
            for chunk_record in chunk_records:
                extracted = EntityExtractor.extract_with_gemini(chunk_record.content)
                for ent in extracted:
                    entity = Entity(
                        document_id=document_id,
                        chunk_id=chunk_record.id,
                        entity_type=ent.get("entity_type", "unknown"),
                        entity_value=ent.get("entity_value", ""),
                        confidence=ent.get("confidence", 0.5),
                        page_number=chunk_record.page_number,
                        context_snippet=ent.get("context", "")[:1000],
                    )
                    db.add(entity)
                    all_entities.append(entity)

            await db.flush()
            status_updates.append("entities_extracted")

            await DocumentProcessor.build_knowledge_graph(db, document_id, all_entities, doc)
            status_updates.append("knowledge_graph_built")

            doc.status = "ready"
            doc.processed_at = datetime.now(timezone.utc)
            await db.commit()
            status_updates.append("completed")

            return {
                "status": "ready",
                "chunks": len(chunks),
                "entities": len(all_entities),
                "pages": page_count,
                "steps": status_updates
            }

        except Exception as e:
            doc.status = "error"
            doc.error_message = str(e)[:500]
            await db.commit()
            return {"status": "error", "message": str(e)}

    @staticmethod
    async def build_knowledge_graph(db: AsyncSession, document_id: int,
                                     entities: List[Entity], doc: Document):
        doc_node = KGNode(
            node_type="document",
            label=doc.original_filename,
            description=f"Document: {doc.original_filename} ({doc.file_type})",
            properties={"category": doc.category, "department": doc.department},
            source_document_id=document_id
        )
        db.add(doc_node)
        await db.flush()

        entity_nodes = {}
        for entity in entities:
            node_key = f"{entity.entity_type}:{entity.entity_value.lower()}"
            if node_key in entity_nodes:
                continue

            existing = await db.execute(
                select(KGNode).where(
                    KGNode.node_type == entity.entity_type,
                    KGNode.label == entity.entity_value
                )
            )
            existing_node = existing.scalar_one_or_none()

            if existing_node:
                entity_nodes[node_key] = existing_node
            else:
                new_node = KGNode(
                    node_type=entity.entity_type,
                    label=entity.entity_value,
                    properties={"confidence": entity.confidence},
                    source_document_id=document_id,
                    source_entity_id=entity.id
                )
                db.add(new_node)
                await db.flush()
                entity_nodes[node_key] = new_node

            edge = KGEdge(
                source_node_id=doc_node.id,
                target_node_id=entity_nodes[node_key].id,
                relationship_type="mentions",
                weight=entity.confidence,
                evidence_document_id=document_id
            )
            db.add(edge)

        node_list = list(entity_nodes.values())
        for i, node_a in enumerate(node_list):
            for node_b in node_list[i+1:]:
                if node_a.node_type != node_b.node_type:
                    edge = KGEdge(
                        source_node_id=node_a.id,
                        target_node_id=node_b.id,
                        relationship_type="co_occurs_with",
                        weight=0.5,
                        evidence_document_id=document_id
                    )
                    db.add(edge)

        await db.flush()
