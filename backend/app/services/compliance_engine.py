from datetime import datetime, timezone, timedelta
from typing import List, Dict, Any
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, delete
from app.models.compliance import ComplianceRule, ComplianceCheck
from app.models.entity import Entity
from app.models.document import Document


class ComplianceEngine:
    @staticmethod
    async def run_compliance_check(db: AsyncSession) -> Dict[str, Any]:
        # ---- Delete old checks so they don't accumulate ----
        await db.execute(delete(ComplianceCheck))
        await db.flush()

        rules_result = await db.execute(select(ComplianceRule))
        rules = rules_result.scalars().all()

        if not rules:
            return {
                "total_rules": 0, "compliant": 0, "gaps": 0, "critical_gaps": 0,
                "gap_details": [], "compliance_score": 100.0, "generated_at": datetime.now(timezone.utc),
            }

        # Pre-fetch entities by type for efficient lookups
        entities_result = await db.execute(
            select(Entity).where(
                Entity.entity_type.in_(["equipment", "asset_id", "inspection_reference", "regulatory_clause"])
            )
        )
        all_entities = entities_result.scalars().all()
        inspection_entities = [e for e in all_entities if e.entity_type == "inspection_reference"]
        regulatory_entities = [e for e in all_entities if e.entity_type == "regulatory_clause"]

        # Pre-fetch documents
        sop_result = await db.execute(select(Document).where(Document.category == "sop"))
        sop_docs = sop_result.scalars().all()

        gaps = []
        compliant_count = 0

        for rule in rules:
            gap_found = False

            if rule.check_type == "inspection_required":
                # Check if any inspection_reference entity mentions this regulation
                matching = [
                    e for e in inspection_entities
                    if rule.regulation.lower() in (e.entity_value or "").lower()
                    or rule.rule_code.lower() in (e.entity_value or "").lower()
                ]
                if not matching:
                    # Also check regulatory_clause entities
                    reg_matching = [
                        e for e in regulatory_entities
                        if rule.regulation.lower() in (e.entity_value or "").lower()
                    ]
                    if not reg_matching:
                        gap_found = True
                        gaps.append({
                            "rule": rule,
                            "status": "gap",
                            "gap_type": "missing_inspection",
                            "gap_description": f"No inspection records found for: {rule.title}. Upload relevant inspection reports or certificates.",
                            "equipment_id": None,
                            "last_checked": datetime.now(timezone.utc),
                            "next_due": datetime.now(timezone.utc) + timedelta(days=30),
                        })

            elif rule.check_type == "certification_validity":
                # Check if any regulatory clause entity references this regulation
                cert_matching = [
                    e for e in regulatory_entities
                    if rule.regulation.lower() in (e.entity_value or "").lower()
                ]
                if not cert_matching:
                    # No matching certification found → warning
                    gap_found = True
                    gaps.append({
                        "rule": rule,
                        "status": "warning",
                        "gap_type": "expired_certification",
                        "gap_description": f"No certification documents found for: {rule.title}. Upload valid certificates.",
                        "equipment_id": None,
                        "last_checked": datetime.now(timezone.utc),
                        "next_due": datetime.now(timezone.utc) + timedelta(days=90),
                    })

            elif rule.check_type == "procedure_exists":
                if not sop_docs:
                    gaps.append({
                        "rule": rule,
                        "status": "gap",
                        "gap_type": "missing_procedure",
                        "gap_description": f"No SOP documents found for: {rule.title}. Upload relevant SOPs.",
                        "equipment_id": None,
                        "last_checked": datetime.now(timezone.utc),
                        "next_due": datetime.now(timezone.utc) + timedelta(days=15),
                    })
                    gap_found = True

            elif rule.check_type == "document_currency":
                doc_result = await db.execute(
                    select(Document).where(
                        Document.uploaded_at < datetime.now(timezone.utc) - timedelta(days=365)
                    )
                )
                old_docs = doc_result.scalars().all()
                if old_docs:
                    for old_doc in old_docs:
                        gaps.append({
                            "rule": rule,
                            "status": "warning",
                            "gap_type": "outdated_sop",
                            "gap_description": f"Document '{old_doc.original_filename}' may be outdated (uploaded over 1 year ago)",
                            "equipment_id": None,
                            "last_checked": datetime.now(timezone.utc),
                            "next_due": datetime.now(timezone.utc) + timedelta(days=30),
                        })
                    gap_found = True

            if not gap_found:
                compliant_count += 1

            # Store the check result
            check = ComplianceCheck(
                rule_id=rule.id,
                status="gap" if gap_found else "compliant",
                gap_type=gaps[-1]["gap_type"] if gap_found and gaps else None,
                gap_description=gaps[-1]["gap_description"] if gap_found and gaps else None,
                last_checked=datetime.now(timezone.utc),
            )
            db.add(check)

        await db.commit()

        total = len(rules)
        gap_count = len(gaps)
        critical = sum(1 for g in gaps if g.get("rule") and g["rule"].severity == "critical")
        score = (compliant_count / total * 100) if total > 0 else 100

        return {
            "total_rules": total,
            "compliant": compliant_count,
            "gaps": gap_count,
            "critical_gaps": critical,
            "gap_details": gaps,
            "compliance_score": round(score, 1),
            "generated_at": datetime.now(timezone.utc),
        }

    @staticmethod
    async def get_compliance_summary(db: AsyncSession) -> Dict[str, Any]:
        total_result = await db.execute(select(func.count(ComplianceRule.id)))
        total_count = total_result.scalar() or 0

        gap_count_result = await db.execute(
            select(func.count(ComplianceCheck.id)).where(ComplianceCheck.status == "gap")
        )
        gap_count = gap_count_result.scalar() or 0

        compliant_result = await db.execute(
            select(func.count(ComplianceCheck.id)).where(ComplianceCheck.status == "compliant")
        )
        compliant_count = compliant_result.scalar() or 0

        # Use rule count as denominator, not check count
        score = (compliant_count / max(total_count, 1)) * 100

        return {
            "total_rules": total_count,
            "compliant": compliant_count,
            "gaps": gap_count,
            "compliance_score": round(score, 1),
        }
