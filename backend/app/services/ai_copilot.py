import json
import re
import time
from typing import List, Dict, Any, Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.config import settings
from app.models.document import Document, DocumentChunk
from app.models.entity import Entity
from app.models.knowledge_graph import KGNode, KGEdge
from app.models.audit import EvidenceTrail
from app.services.embedding_service import EmbeddingService

GEMINI_AVAILABLE = False
genai = None
try:
    import google.generativeai as google_genai
    genai = google_genai
    GEMINI_AVAILABLE = True
except ImportError:
    pass


class AICopilot:
    @staticmethod
    async def query(db: AsyncSession, query_text: str, user_id: int = None,
                    document_id: Optional[int] = None,
                    include_graph: bool = True, include_tribal: bool = True,
                    max_sources: int = 10) -> Dict[str, Any]:
        start_time = time.time()

        embedding_svc = EmbeddingService.get_instance()
        where_clause = {"document_id": str(document_id)} if document_id is not None else None
        search_results = embedding_svc.search("opsmind_documents", query_text, n_results=max_sources, where=where_clause)

        sources = []
        context_parts = []
        documents_used = []
        pages_used = []
        entities_used = []

        if search_results and search_results.get("documents"):
            for i, doc_text in enumerate(search_results["documents"][0]):
                metadata = search_results["metadatas"][0][i] if search_results.get("metadatas") else {}
                distance = search_results["distances"][0][i] if search_results.get("distances") else 0
                relevance = max(0, 1 - distance)

                doc_id = int(metadata.get("document_id", 0))
                page_num = metadata.get("page_number", 1)
                filename = metadata.get("filename", "Unknown")

                sources.append({
                    "document_name": filename,
                    "document_id": doc_id,
                    "page_numbers": [page_num],
                    "snippet": doc_text[:300],
                    "relevance_score": round(relevance, 3),
                    "source_type": "official_document"
                })
                context_parts.append(f"[Source: {filename}, Page {page_num}]\n{doc_text}")
                documents_used.append(doc_id)
                pages_used.append({"doc_id": doc_id, "page": page_num})

        graph_nodes = []
        if include_graph:
            entity_result = await db.execute(
                select(Entity).where(
                    Entity.document_id.in_(documents_used)
                ).limit(50)
            )
            found_entities = entity_result.scalars().all()
            for ent in found_entities:
                entities_used.append({"type": ent.entity_type, "value": ent.entity_value})

                node_result = await db.execute(
                    select(KGNode).where(KGNode.label == ent.entity_value).limit(1)
                )
                node = node_result.scalar_one_or_none()
                if node:
                    edge_result = await db.execute(
                        select(KGEdge).where(KGEdge.source_node_id == node.id).limit(5)
                    )
                    edges = edge_result.scalars().all()
                    for edge in edges:
                        target_result = await db.execute(
                            select(KGNode).where(KGNode.id == edge.target_node_id)
                        )
                        target = target_result.scalar_one_or_none()
                        if target:
                            graph_nodes.append({
                                "node_id": target.id,
                                "label": target.label,
                                "node_type": target.node_type,
                                "relationship": edge.relationship_type
                            })

        tribal_context = ""
        if include_tribal:
            tribal_results = embedding_svc.search("opsmind_tribal", query_text, n_results=3)
            if tribal_results and tribal_results.get("documents") and tribal_results["documents"][0]:
                for doc_text in tribal_results["documents"][0]:
                    tribal_context += f"\n[Field Knowledge]\n{doc_text}"
                    sources.append({
                        "document_name": "Field Knowledge",
                        "document_id": 0,
                        "page_numbers": [],
                        "snippet": doc_text[:300],
                        "relevance_score": 0.7,
                        "source_type": "field_knowledge"
                    })

        context = "\n\n".join(context_parts)
        if tribal_context:
            context += f"\n\n--- Field Knowledge ---{tribal_context}"

        evidence_sufficient = len(sources) > 0 and any(s["relevance_score"] > 0.3 for s in sources)

        if not GEMINI_AVAILABLE or not settings.gemini_api_key:
            answer = AICopilot.generate_fallback_answer(query_text, sources, evidence_sufficient)
        else:
            answer = AICopilot.generate_gemini_answer(query_text, context, sources, evidence_sufficient)

        elapsed_ms = int((time.time() - start_time) * 1000)

        trail = EvidenceTrail(
            user_id=user_id,
            query=query_text,
            answer=answer.get("answer", ""),
            confidence=answer.get("confidence", 0),
            reasoning=answer.get("reasoning", ""),
            documents_used=[{"id": d} for d in set(documents_used)],
            pages_used=pages_used,
            entities_used=entities_used,
            graph_nodes_used=[{"id": g["node_id"], "label": g["label"]} for g in graph_nodes],
            source_types=list(set(s["source_type"] for s in sources)),
            response_time_ms=elapsed_ms
        )
        db.add(trail)
        await db.commit()

        source_breakdown = {}
        for s in sources:
            st = s["source_type"]
            source_breakdown[st] = source_breakdown.get(st, 0) + 1

        return {
            "answer": answer.get("answer", ""),
            "confidence": answer.get("confidence", 0),
            "reasoning": answer.get("reasoning", ""),
            "sources": sources,
            "graph_nodes": graph_nodes,
            "source_breakdown": source_breakdown,
            "evidence_sufficient": evidence_sufficient,
            "query_id": trail.id,
            "response_time_ms": elapsed_ms
        }

    @staticmethod
    def generate_gemini_answer(query: str, context: str, sources: list,
                                evidence_sufficient: bool) -> Dict[str, Any]:
        genai.configure(api_key=settings.gemini_api_key)
        model = genai.GenerativeModel("gemini-2.5-flash")

        if not evidence_sufficient:
            return {
                "answer": "I cannot provide a reliable answer to this question. The available documentation does not contain sufficient evidence to address your query. Please upload relevant documents or rephrase your question.",
                "confidence": 0.0,
                "reasoning": "Insufficient evidence in the knowledge base. No relevant documents found with adequate relevance scores."
            }

        prompt = f"""You are an Industrial Operations Intelligence Assistant. Answer the following question using ONLY the provided context from industrial documents.

RULES:
1. Only use information from the provided context
2. Cite specific sources and page numbers
3. If the evidence is insufficient, say so clearly
4. Never fabricate information
5. Provide confidence level (0-100%) based on evidence quality
6. Include reasoning for your answer

QUESTION: {query}

CONTEXT:
{context[:8000]}

Respond in this JSON format:
{{
    "answer": "your detailed answer here",
    "confidence": 0.85,
    "reasoning": "why you believe this answer is correct based on the evidence"
}}

Return ONLY valid JSON."""

        try:
            response = model.generate_content(prompt)
            raw = response.text.strip()
            raw = re.sub(r'^```json\s*', '', raw)
            raw = re.sub(r'\s*```$', '', raw)
            result = json.loads(raw)
            return result
        except Exception as e:
            return {
                "answer": f"I found relevant documents but encountered an error generating the response. Available sources: {', '.join(s['document_name'] for s in sources[:3])}",
                "confidence": 0.3,
                "reasoning": f"Error during AI generation: {str(e)[:200]}"
            }

    @staticmethod
    def generate_fallback_answer(query: str, sources: list,
                                  evidence_sufficient: bool) -> Dict[str, Any]:
        if not evidence_sufficient:
            return {
                "answer": "I cannot provide a reliable answer to this question. The available documentation does not contain sufficient evidence. Please upload relevant documents or configure the Gemini API key for AI-powered answers.",
                "confidence": 0.0,
                "reasoning": "No relevant documents found. AI model not configured."
            }

        source_names = [s["document_name"] for s in sources[:5]]
        snippets = [s["snippet"][:200] for s in sources[:3]]

        return {
            "answer": f"Based on the available documents ({', '.join(source_names)}), here are the relevant excerpts:\n\n" + "\n\n".join(f"• {s}" for s in snippets) + "\n\nNote: Configure Gemini API key for AI-synthesized answers.",
            "confidence": 0.4,
            "reasoning": "Fallback response using raw document excerpts. AI synthesis unavailable."
        }
