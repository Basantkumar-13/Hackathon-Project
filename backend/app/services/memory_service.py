from typing import List, Dict, Any
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from datetime import datetime, timezone
from app.models.memory import OperationalMemory, TribalKnowledge
from app.services.embedding_service import EmbeddingService


class MemoryService:
    @staticmethod
    async def add_memory(db: AsyncSession, memory_data: dict) -> OperationalMemory:
        memory = OperationalMemory(**memory_data)
        db.add(memory)
        await db.flush()

        text = f"{memory.title} {memory.description} {memory.context or ''} {memory.outcome or ''}"
        embedding_svc = EmbeddingService.get_instance()
        emb_id = f"memory_{memory.id}"
        embedding_svc.add_documents(
            "opsmind_memories",
            [text],
            [{"memory_id": str(memory.id), "type": memory.memory_type, "equipment": memory.equipment_id or ""}],
            [emb_id]
        )
        memory.embedding_id = emb_id
        await db.commit()
        return memory

    @staticmethod
    async def search_memories(db: AsyncSession, query: str, n_results: int = 10) -> List[Dict]:
        embedding_svc = EmbeddingService.get_instance()
        results = embedding_svc.search("opsmind_memories", query, n_results=n_results)

        memories = []
        if results and results.get("metadatas"):
            for i, meta in enumerate(results["metadatas"][0]):
                mem_id = int(meta.get("memory_id", 0))
                result = await db.execute(select(OperationalMemory).where(OperationalMemory.id == mem_id))
                mem = result.scalar_one_or_none()
                if mem:
                    distance = results["distances"][0][i] if results.get("distances") else 0.5
                    memories.append({"memory": mem, "relevance": round(1 - distance, 3)})
        return memories

    @staticmethod
    async def get_all_memories(db: AsyncSession, skip: int = 0, limit: int = 50) -> List[OperationalMemory]:
        result = await db.execute(
            select(OperationalMemory).order_by(OperationalMemory.created_at.desc()).offset(skip).limit(limit)
        )
        return result.scalars().all()


class TribalKnowledgeService:
    @staticmethod
    async def add_entry(db: AsyncSession, data: dict, contributor_id: int = None) -> TribalKnowledge:
        entry = TribalKnowledge(**data, contributor_id=contributor_id, source_type="field_knowledge")
        db.add(entry)
        await db.flush()

        text = f"{entry.title} {entry.content} {entry.equipment_name or ''}"
        embedding_svc = EmbeddingService.get_instance()
        emb_id = f"tribal_{entry.id}"
        embedding_svc.add_documents(
            "opsmind_tribal",
            [text],
            [{"tribal_id": str(entry.id), "category": entry.category, "equipment": entry.equipment_id or ""}],
            [emb_id]
        )
        entry.embedding_id = emb_id
        await db.commit()
        return entry

    @staticmethod
    async def get_all(db: AsyncSession, skip: int = 0, limit: int = 50) -> List[TribalKnowledge]:
        result = await db.execute(
            select(TribalKnowledge).order_by(TribalKnowledge.created_at.desc()).offset(skip).limit(limit)
        )
        return result.scalars().all()

    @staticmethod
    async def search(db: AsyncSession, query: str, n_results: int = 10) -> List[Dict]:
        embedding_svc = EmbeddingService.get_instance()
        results = embedding_svc.search("opsmind_tribal", query, n_results=n_results)
        entries = []
        if results and results.get("metadatas"):
            for i, meta in enumerate(results["metadatas"][0]):
                tid = int(meta.get("tribal_id", 0))
                result = await db.execute(select(TribalKnowledge).where(TribalKnowledge.id == tid))
                entry = result.scalar_one_or_none()
                if entry:
                    distance = results["distances"][0][i] if results.get("distances") else 0.5
                    entries.append({"entry": entry, "relevance": round(1 - distance, 3)})
        return entries
