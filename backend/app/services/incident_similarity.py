import json
import re
from typing import List, Dict, Any, Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.models.incident import Incident
from app.services.embedding_service import EmbeddingService
from app.config import settings

GEMINI_AVAILABLE = False
genai = None
try:
    import google.generativeai as google_genai
    genai = google_genai
    GEMINI_AVAILABLE = True
except ImportError:
    pass


class IncidentSimilarityService:
    @staticmethod
    async def index_incident(db: AsyncSession, incident: Incident):
        embedding_svc = EmbeddingService.get_instance()
        text = f"{incident.title} {incident.symptoms or ''} {incident.description or ''} {incident.root_cause or ''} {incident.equipment_name or ''}"
        emb_id = f"incident_{incident.id}"

        embedding_svc.add_documents(
            "opsmind_incidents",
            [text],
            [{"incident_id": str(incident.id), "equipment": incident.equipment_id or "", "severity": incident.severity}],
            [emb_id]
        )
        incident.embedding_id = emb_id
        await db.commit()

    @staticmethod
    async def find_similar(db: AsyncSession, incident_id: int, n_results: int = 5) -> Dict[str, Any]:
        result = await db.execute(select(Incident).where(Incident.id == incident_id))
        incident = result.scalar_one_or_none()
        if not incident:
            return {"query_incident_id": incident_id, "similar_incidents": [], "total_found": 0}

        query_text = f"{incident.title} {incident.symptoms or ''} {incident.description or ''}"
        embedding_svc = EmbeddingService.get_instance()
        search_results = embedding_svc.search("opsmind_incidents", query_text, n_results=n_results + 1)

        similar = []
        if search_results and search_results.get("metadatas"):
            for i, meta in enumerate(search_results["metadatas"][0]):
                found_id = int(meta.get("incident_id", 0))
                if found_id == incident_id:
                    continue

                distance = search_results["distances"][0][i] if search_results.get("distances") else 1
                similarity = max(0, (1 - distance) * 100)

                inc_result = await db.execute(select(Incident).where(Incident.id == found_id))
                found_incident = inc_result.scalar_one_or_none()
                if found_incident:
                    matching_factors = []
                    if found_incident.equipment_id == incident.equipment_id:
                        matching_factors.append("Same equipment")
                    if found_incident.severity == incident.severity:
                        matching_factors.append("Same severity")
                    if found_incident.department == incident.department:
                        matching_factors.append("Same department")

                    similar.append({
                        "incident": found_incident,
                        "similarity_score": round(similarity, 1),
                        "matching_factors": matching_factors
                    })

        return {
            "query_incident_id": incident_id,
            "similar_incidents": similar[:n_results],
            "total_found": len(similar)
        }


class RCAAgent:
    @staticmethod
    async def analyze(db: AsyncSession, description: str, equipment_id: str = None,
                      symptoms: str = None, incident_id: int = None) -> Dict[str, Any]:
        embedding_svc = EmbeddingService.get_instance()
        query = f"{description} {symptoms or ''} {equipment_id or ''}"

        doc_results = embedding_svc.search("opsmind_documents", query, n_results=5)
        inc_results = embedding_svc.search("opsmind_incidents", query, n_results=5)

        evidence = []
        if doc_results and doc_results.get("documents"):
            for i, doc in enumerate(doc_results["documents"][0]):
                meta = doc_results["metadatas"][0][i] if doc_results.get("metadatas") else {}
                evidence.append({
                    "source": meta.get("filename", "Unknown"),
                    "type": "document",
                    "snippet": doc[:300],
                    "relevance": round(1 - (doc_results["distances"][0][i] if doc_results.get("distances") else 0.5), 2)
                })

        historical = []
        if inc_results and inc_results.get("metadatas"):
            for i, meta in enumerate(inc_results["metadatas"][0]):
                inc_id = int(meta.get("incident_id", 0))
                if inc_id == incident_id:
                    continue
                inc_result = await db.execute(select(Incident).where(Incident.id == inc_id))
                inc = inc_result.scalar_one_or_none()
                if inc:
                    distance = inc_results["distances"][0][i] if inc_results.get("distances") else 0.5
                    historical.append({
                        "incident": inc,
                        "similarity_score": round((1 - distance) * 100, 1),
                        "matching_factors": []
                    })

        if GEMINI_AVAILABLE and settings.gemini_api_key:
            rca_result = RCAAgent.analyze_with_gemini(description, symptoms, evidence, historical)
        else:
            rca_result = RCAAgent.analyze_fallback(description, symptoms, evidence, historical)

        rca_result["evidence"] = evidence
        rca_result["historical_similar"] = historical[:5]
        return rca_result

    @staticmethod
    def analyze_with_gemini(description, symptoms, evidence, historical):
        genai.configure(api_key=settings.gemini_api_key)
        model = genai.GenerativeModel("gemini-2.5-flash")

        context = "\n".join([f"- {e['source']}: {e['snippet'][:200]}" for e in evidence[:5]])
        hist_context = "\n".join([f"- Previous incident on {h['incident'].equipment_name}: {h['incident'].root_cause or 'Unknown'}" for h in historical[:3] if h.get('incident')])

        prompt = f"""As an industrial Root Cause Analysis expert, analyze this incident:

Description: {description}
Symptoms: {symptoms or 'Not specified'}

Evidence from documents:
{context}

Historical similar incidents:
{hist_context}

Provide analysis in JSON:
{{
    "likely_causes": [{{"cause": "string", "confidence": 0.8, "reasoning": "string"}}],
    "recommended_actions": ["action1", "action2"],
    "risk_level": "high/medium/low",
    "confidence": 0.75,
    "reasoning": "overall analysis reasoning"
}}

Return ONLY valid JSON."""

        try:
            response = model.generate_content(prompt)
            raw = response.text.strip()
            raw = re.sub(r'^```json\s*', '', raw)
            raw = re.sub(r'\s*```$', '', raw)
            return json.loads(raw)
        except Exception:
            return RCAAgent.analyze_fallback(description, symptoms, evidence, historical)

    @staticmethod
    def analyze_fallback(description, symptoms, evidence, historical):
        causes = []
        if symptoms and "vibration" in symptoms.lower():
            causes.append({"cause": "Mechanical imbalance or misalignment", "confidence": 0.7, "reasoning": "Vibration symptoms commonly indicate mechanical issues"})
        if symptoms and "leak" in symptoms.lower():
            causes.append({"cause": "Seal degradation or gasket failure", "confidence": 0.65, "reasoning": "Leakage patterns suggest seal/gasket wear"})
        if not causes:
            causes.append({"cause": "Requires further investigation with AI analysis", "confidence": 0.3, "reasoning": "Configure Gemini API for detailed root cause analysis"})

        return {
            "likely_causes": causes,
            "recommended_actions": ["Perform detailed inspection", "Review maintenance history", "Check operating parameters"],
            "risk_level": "medium",
            "confidence": 0.4,
            "reasoning": "Preliminary analysis based on symptom matching. Enable Gemini API for comprehensive RCA."
        }
