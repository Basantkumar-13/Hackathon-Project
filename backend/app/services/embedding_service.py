import logging
from typing import List, Dict, Any, Optional
import hashlib

import chromadb
from chromadb.utils import embedding_functions

from app.config import settings

logger = logging.getLogger(__name__)


class EmbeddingService:
    _instance = None

    @classmethod
    def get_instance(cls):
        if cls._instance is None:
            cls._instance = cls()
        return cls._instance

    def __init__(self):
        persist_dir = settings.chroma_persist_dir
        self._client = chromadb.PersistentClient(path=persist_dir)
        self._ef = embedding_functions.DefaultEmbeddingFunction()
        logger.info("ChromaDB initialized at %s", persist_dir)

    def _get_collection(self, name: str):
        return self._client.get_or_create_collection(
            name=name,
            embedding_function=self._ef,
            metadata={"hnsw:space": "cosine"},
        )

    

    def embed_text(self, text: str) -> List[float]:
        """Return the embedding vector for a single string."""
        return self._ef([text])[0]

    def embed_batch(self, texts: List[str]) -> List[List[float]]:
        return self._ef(texts)

    def add_documents(
        self,
        collection_name: str,
        documents: List[str],
        metadatas: List[Dict],
        ids: List[str],
    ) -> None:
        col = self._get_collection(collection_name)
        
        clean_metas = []
        for m in metadatas:
            clean = {}
            for k, v in m.items():
                if isinstance(v, (str, int, float, bool)):
                    clean[k] = v
                else:
                    clean[k] = str(v)
            clean_metas.append(clean)

        # Upsert so re-seeding is idempotent
        col.upsert(documents=documents, metadatas=clean_metas, ids=ids)

    def search(
        self,
        collection_name: str,
        query: str,
        n_results: int = 10,
        where: Optional[Dict] = None,
    ) -> Dict[str, Any]:
        col = self._get_collection(collection_name)
        if col.count() == 0:
            return {"documents": [[]], "metadatas": [[]], "distances": [[]]}

        n = min(n_results, col.count())
        kwargs: Dict[str, Any] = {"query_texts": [query], "n_results": n}
        if where:
            kwargs["where"] = where

        results = col.query(**kwargs)
        return {
            "documents": results.get("documents", [[]]),
            "metadatas": results.get("metadatas", [[]]),
            "distances": results.get("distances", [[]]),
        }

    def delete_documents(self, collection_name: str, where: Dict) -> None:
        try:
            col = self._get_collection(collection_name)
            col.delete(where=where)
        except Exception:
            pass

    def delete_collection(self, collection_name: str) -> None:
        """Delete a collection entirely (useful for re-seeding)."""
        try:
            self._client.delete_collection(collection_name)
        except Exception:
            pass

    def generate_id(self, document_id: int, chunk_index: int) -> str:
        raw = f"doc_{document_id}_chunk_{chunk_index}"
        return hashlib.md5(raw.encode()).hexdigest()
