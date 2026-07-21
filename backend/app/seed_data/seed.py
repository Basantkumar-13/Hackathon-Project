from sqlalchemy import select
from app.database import async_session
from app.models.compliance import ComplianceRule
from app.models.incident import Incident
from app.models.memory import OperationalMemory, TribalKnowledge
from app.services.embedding_service import EmbeddingService


async def run_seed():
    async with async_session() as db:
        # Check if rules are already seeded
        existing_rule = await db.execute(select(ComplianceRule).limit(1))
        if existing_rule.scalar_one_or_none():
            await _ensure_embeddings(db)
            return

        # Seed ONLY the core compliance rules/regulations
        compliance_rules = [
            ComplianceRule(rule_code="OISD-154-01", regulation="OISD-154", category="Fire Protection", title="Fire Water System Inspection", description="Fire water system shall be inspected and tested periodically", requirement="Monthly inspection of fire water pumps, quarterly full system test", check_type="inspection_required", frequency="Monthly", severity="critical"),
            ComplianceRule(rule_code="OISD-154-02", regulation="OISD-154", category="Fire Protection", title="Fire Extinguisher Maintenance", description="All fire extinguishers shall be maintained and inspected", requirement="Annual hydrostatic testing, monthly visual inspection", check_type="inspection_required", frequency="Monthly", severity="critical"),
            ComplianceRule(rule_code="OISD-116-01", regulation="OISD-116", category="Electrical Safety", title="Electrical Installation Inspection", description="Electrical installations in hazardous areas shall be inspected", requirement="Annual inspection by competent person, certification required", check_type="certification_validity", frequency="Annual", severity="critical"),
            ComplianceRule(rule_code="FA-2048-01", regulation="Factory Act", category="Worker Safety", title="Safety Committee Meeting", description="Regular safety committee meetings as per Factory Act", requirement="Monthly safety committee meeting with documented minutes", check_type="procedure_exists", frequency="Monthly", severity="high"),
            ComplianceRule(rule_code="FA-2048-02", regulation="Factory Act", category="Record Keeping", title="Accident Register Maintenance", description="Maintain accident register as per Factory Act Section 88", requirement="All accidents and dangerous occurrences to be recorded within 24 hours", check_type="procedure_exists", frequency="Continuous", severity="high"),
            ComplianceRule(rule_code="PESO-01", regulation="PESO", category="Pressure Vessels", title="Boiler Inspection Certificate", description="All boilers must have valid inspection certificates", requirement="Annual inspection by PESO approved inspector, certificate validity", check_type="certification_validity", frequency="Annual", severity="critical"),
            ComplianceRule(rule_code="PESO-02", regulation="PESO", category="Pressure Vessels", title="Pressure Vessel Testing", description="Periodic hydrostatic testing of pressure vessels", requirement="Hydrostatic test every 3 years, annual visual inspection", check_type="inspection_required", frequency="3 Years", severity="critical"),
            ComplianceRule(rule_code="IS-2062-01", regulation="IS Standards", category="Material Safety", title="Material Test Certificate", description="All structural steel must have material test certificates", requirement="MTC from approved lab for each batch of structural steel", check_type="certification_validity", frequency="Per Batch", severity="medium"),
            ComplianceRule(rule_code="SOP-MAINT-01", regulation="Internal SOP", category="Maintenance", title="Preventive Maintenance Schedule", description="Equipment preventive maintenance must follow documented schedule", requirement="PM schedule for all critical equipment, completion tracking", check_type="procedure_exists", frequency="As Scheduled", severity="high"),
            ComplianceRule(rule_code="SOP-SAFETY-01", regulation="Internal SOP", category="Safety", title="PTW System Compliance", description="Permit to Work system for all hazardous activities", requirement="Valid PTW for hot work, confined space, height work, excavation", check_type="procedure_exists", frequency="Per Activity", severity="critical"),
            ComplianceRule(rule_code="ENV-01", regulation="Environmental", category="Emission Monitoring", title="Stack Emission Monitoring", description="Regular monitoring of stack emissions per CPCB norms", requirement="Quarterly stack emission monitoring, annual compliance report", check_type="inspection_required", frequency="Quarterly", severity="high"),
            ComplianceRule(rule_code="OISD-144-01", regulation="OISD-144", category="Pipeline Safety", title="Pipeline Integrity Management", description="Cross-country pipelines integrity management system", requirement="Annual pigging, corrosion monitoring, leak detection system", check_type="inspection_required", frequency="Annual", severity="critical"),
        ]
        for rule in compliance_rules:
            db.add(rule)

        await db.commit()
        await _index_all(db)


async def _ensure_embeddings(db):
    """Make sure embeddings exist even when the DB was already seeded."""
    embedding_svc = EmbeddingService.get_instance()
    col = embedding_svc._get_collection("opsmind_incidents")
    if col.count() > 0:
        return
    await _index_all(db)


async def _index_all(db):
    """Index active incidents, memories, and tribal knowledge from DB into ChromaDB (if any exist)."""
    embedding_svc = EmbeddingService.get_instance()

    # -- Incidents --
    result = await db.execute(select(Incident))
    incidents = result.scalars().all()
    if incidents:
        docs, metas, ids = [], [], []
        for inc in incidents:
            text = f"{inc.title}. {inc.symptoms or ''} {inc.description or ''} {inc.root_cause or ''} {inc.equipment_name or ''}"
            docs.append(text)
            metas.append({
                "incident_id": str(inc.id),
                "equipment": inc.equipment_id or "",
                "severity": inc.severity or "medium",
            })
            ids.append(f"incident_{inc.id}")
            inc.embedding_id = f"incident_{inc.id}"
        embedding_svc.add_documents("opsmind_incidents", docs, metas, ids)
        await db.commit()

    # -- Operational Memories --
    result = await db.execute(select(OperationalMemory))
    memories = result.scalars().all()
    if memories:
        docs, metas, ids = [], [], []
        for mem in memories:
            text = f"{mem.title}. {mem.description} {mem.context or ''} {mem.outcome or ''}"
            docs.append(text)
            metas.append({
                "memory_id": str(mem.id),
                "type": mem.memory_type,
                "equipment": mem.equipment_id or "",
            })
            ids.append(f"memory_{mem.id}")
            mem.embedding_id = f"memory_{mem.id}"
        embedding_svc.add_documents("opsmind_memories", docs, metas, ids)
        await db.commit()

    # -- Tribal Knowledge --
    result = await db.execute(select(TribalKnowledge))
    tribal_entries = result.scalars().all()
    if tribal_entries:
        docs, metas, ids = [], [], []
        for entry in tribal_entries:
            text = f"{entry.title}. {entry.content} {entry.equipment_name or ''}"
            docs.append(text)
            metas.append({
                "tribal_id": str(entry.id),
                "category": entry.category,
                "equipment": entry.equipment_id or "",
            })
            ids.append(f"tribal_{entry.id}")
            entry.embedding_id = f"tribal_{entry.id}"
        embedding_svc.add_documents("opsmind_tribal", docs, metas, ids)
        await db.commit()
