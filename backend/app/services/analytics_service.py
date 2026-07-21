from datetime import datetime, timezone, timedelta
from typing import List, Dict, Any
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from app.models.document import Document
from app.models.entity import Entity
from app.models.incident import Incident
from app.models.compliance import ComplianceCheck, ComplianceRule
from app.models.knowledge_graph import KGNode, KGEdge
from app.models.audit import KnowledgeFreshness, VersionRecord, EvidenceTrail
from app.models.memory import OperationalMemory, TribalKnowledge


class AnalyticsService:
    @staticmethod
    async def get_summary(db: AsyncSession) -> Dict[str, Any]:
        docs_result = await db.execute(select(func.count(Document.id)).where(Document.status == "ready"))
        docs_count = docs_result.scalar() or 0

        entities_result = await db.execute(select(func.count(Entity.id)))
        entities_count = entities_result.scalar() or 0

        assets_result = await db.execute(
            select(func.count(func.distinct(Entity.entity_value))).where(Entity.entity_type.in_(["equipment", "asset_id"]))
        )
        assets_count = assets_result.scalar() or 0

        incidents_result = await db.execute(select(func.count(Incident.id)))
        incidents_count = incidents_result.scalar() or 0

        gap_result = await db.execute(
            select(func.count(ComplianceCheck.id)).where(ComplianceCheck.status == "gap")
        )
        gaps_count = gap_result.scalar() or 0

        total_rules = await db.execute(select(func.count(ComplianceRule.id)))
        total_rules_count = total_rules.scalar() or 0
        compliance_score = ((total_rules_count - gaps_count) / max(total_rules_count, 1)) * 100

        freshness_result = await db.execute(select(func.avg(KnowledgeFreshness.freshness_score)))
        avg_freshness = freshness_result.scalar() or 85.0

        equipment_failures = await db.execute(
            select(Incident.equipment_name, func.count(Incident.id).label("count"))
            .where(Incident.equipment_name.isnot(None))
            .group_by(Incident.equipment_name)
            .order_by(func.count(Incident.id).desc())
            .limit(5)
        )
        failing_equipment = [{"equipment": row[0], "count": row[1]} for row in equipment_failures.all()]

        repeated = await db.execute(
            select(Incident.root_cause, func.count(Incident.id).label("count"))
            .where(Incident.root_cause.isnot(None))
            .group_by(Incident.root_cause)
            .having(func.count(Incident.id) > 1)
            .order_by(func.count(Incident.id).desc())
            .limit(5)
        )
        repeated_failures = [{"cause": row[0][:100], "count": row[1]} for row in repeated.all()]

        risk = "low"
        if gaps_count > 5 or incidents_count > 10:
            risk = "high"
        elif gaps_count > 2 or incidents_count > 5:
            risk = "medium"

        recent_result = await db.execute(
            select(EvidenceTrail).order_by(EvidenceTrail.created_at.desc()).limit(10)
        )
        recent = recent_result.scalars().all()
        recent_activity = [
            {"type": "query", "description": r.query[:100], "timestamp": r.created_at.isoformat()}
            for r in recent
        ]

        return {
            "documents_processed": docs_count,
            "entities_extracted": entities_count,
            "total_assets": assets_count,
            "total_incidents": incidents_count,
            "compliance_gaps": gaps_count,
            "compliance_score": round(compliance_score, 1),
            "knowledge_freshness": round(avg_freshness, 1),
            "most_failing_equipment": failing_equipment,
            "repeated_failures": repeated_failures,
            "operational_risk": risk,
            "recent_activity": recent_activity
        }


class KnowledgeDecayService:
    @staticmethod
    async def calculate_freshness(db: AsyncSession) -> List[Dict[str, Any]]:
        docs_result = await db.execute(select(Document).where(Document.status == "ready"))
        documents = docs_result.scalars().all()

        freshness_data = []
        now = datetime.now(timezone.utc)

        for doc in documents:
            uploaded_at = doc.uploaded_at
            if uploaded_at and uploaded_at.tzinfo is None:
                uploaded_at = uploaded_at.replace(tzinfo=timezone.utc)
            days_old = (now - uploaded_at).days if uploaded_at else 0
            score = max(0, 100 - (days_old * 0.15))
            flag = "fresh" if score > 70 else ("aging" if score > 40 else "stale")

            existing = await db.execute(
                select(KnowledgeFreshness).where(KnowledgeFreshness.document_id == doc.id)
            )
            record = existing.scalar_one_or_none()

            if record:
                record.freshness_score = score
                record.staleness_flag = flag
                record.last_updated = now
            else:
                record = KnowledgeFreshness(
                    document_id=doc.id,
                    entity_value=doc.original_filename,
                    entity_type="document",
                    freshness_score=score,
                    staleness_flag=flag,
                    review_due=now + timedelta(days=90) if score < 50 else None
                )
                db.add(record)

            freshness_data.append({
                "document": doc.original_filename,
                "score": round(score, 1),
                "flag": flag,
                "days_old": days_old
            })

        await db.commit()
        return freshness_data


class VersionConflictService:
    @staticmethod
    async def detect_conflicts(db: AsyncSession) -> List[Dict[str, Any]]:
        docs_result = await db.execute(select(Document).where(Document.status == "ready"))
        documents = docs_result.scalars().all()

        name_groups = {}
        for doc in documents:
            base_name = doc.original_filename.rsplit(".", 1)[0].lower()
            import re
            clean_name = re.sub(r'[_\-\s]v?\d+\.?\d*', '', base_name)
            clean_name = re.sub(r'[_\-\s]rev\w*', '', clean_name)
            clean_name = re.sub(r'[_\-\s]draft\w*', '', clean_name)
            if clean_name not in name_groups:
                name_groups[clean_name] = []
            name_groups[clean_name].append(doc)

        conflicts = []
        for name, docs in name_groups.items():
            if len(docs) > 1:
                sorted_docs = sorted(docs, key=lambda d: d.uploaded_at, reverse=True)
                conflicts.append({
                    "base_name": name,
                    "versions": [
                        {
                            "document_id": d.id,
                            "filename": d.original_filename,
                            "uploaded_at": d.uploaded_at.isoformat(),
                            "status": "current" if d == sorted_docs[0] else "deprecated"
                        }
                        for d in sorted_docs
                    ],
                    "conflict_type": "multiple_versions",
                    "newest": sorted_docs[0].original_filename
                })

        return conflicts


class ImpactSimulator:
    @staticmethod
    async def simulate(db: AsyncSession, equipment_id: str, failure_type: str = None,
                       description: str = None) -> Dict[str, Any]:
        incidents_result = await db.execute(
            select(Incident).where(Incident.equipment_id == equipment_id)
        )
        past_incidents = incidents_result.scalars().all()

        edges_result = await db.execute(
            select(KGEdge).join(KGNode, KGEdge.source_node_id == KGNode.id)
            .where(KGNode.label.ilike(f"%{equipment_id}%"))
        )
        related_edges = edges_result.scalars().all()

        affected_ids = set()
        for edge in related_edges:
            affected_ids.add(edge.target_node_id)

        affected_assets = []
        if affected_ids:
            nodes_result = await db.execute(
                select(KGNode).where(KGNode.id.in_(affected_ids), KGNode.node_type == "equipment")
            )
            for node in nodes_result.scalars().all():
                affected_assets.append({"asset_id": node.label, "type": node.node_type, "impact": "potential"})

        avg_downtime = 0
        if past_incidents:
            downtimes = [i.downtime_hours for i in past_incidents if i.downtime_hours]
            avg_downtime = sum(downtimes) // max(len(downtimes), 1) if downtimes else 8

        risk = "medium"
        if len(past_incidents) > 3 or avg_downtime > 24:
            risk = "high"
        elif len(past_incidents) == 0:
            risk = "low"

        return {
            "equipment_id": equipment_id,
            "affected_assets": affected_assets,
            "production_impact": f"Based on {len(past_incidents)} historical incidents, production may be affected in connected systems",
            "estimated_downtime_hours": avg_downtime if avg_downtime else 8,
            "operational_risk": risk,
            "suggested_preventive_actions": [
                "Schedule immediate inspection",
                "Review maintenance history",
                "Prepare backup equipment",
                "Notify operations team",
                "Check connected systems"
            ],
            "alternative_workflows": [
                "Activate standby equipment",
                "Reroute through bypass systems",
                "Implement manual operation procedures"
            ],
            "confidence": 0.7 if past_incidents else 0.3
        }


class TimelineGenerator:
    @staticmethod
    async def generate(db: AsyncSession, equipment_id: str) -> Dict[str, Any]:
        incidents = await db.execute(
            select(Incident).where(
                Incident.equipment_id == equipment_id
            ).order_by(Incident.date_occurred.asc())
        )
        incident_list = incidents.scalars().all()

        events = []
        for inc in incident_list:
            events.append({
                "id": inc.id,
                "event_type": "incident",
                "title": inc.title,
                "description": inc.description or inc.symptoms or "",
                "date": inc.date_occurred or inc.created_at,
                "equipment_id": inc.equipment_id,
                "source_document": None,
                "severity": inc.severity
            })

        entities = await db.execute(
            select(Entity).where(
                Entity.entity_value.ilike(f"%{equipment_id}%"),
                Entity.entity_type.in_(["inspection_reference", "maintenance_event"])
            )
        )
        for ent in entities.scalars().all():
            events.append({
                "id": ent.id + 100000,
                "event_type": ent.entity_type,
                "title": f"{ent.entity_type.replace('_', ' ').title()}: {ent.entity_value}",
                "description": ent.context_snippet or "",
                "date": ent.created_at,
                "equipment_id": equipment_id,
                "source_document": None,
                "severity": None
            })

        events.sort(key=lambda e: e["date"] if e["date"] else datetime.min.replace(tzinfo=timezone.utc))

        return {
            "equipment_id": equipment_id,
            "events": events,
            "total_events": len(events)
        }
