from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from app.database import get_db
from app.core.security import get_current_user
from app.models.user import User
from app.services.compliance_engine import ComplianceEngine

router = APIRouter(prefix="/api/compliance", tags=["Compliance"])


@router.post("/check")
async def run_compliance_check(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    result = await ComplianceEngine.run_compliance_check(db)
    gap_details = []
    for gap in result.get("gap_details", []):
        rule = gap.get("rule")
        gap_details.append({
            "rule": {
                "id": rule.id,
                "rule_code": rule.rule_code,
                "regulation": rule.regulation,
                "category": rule.category,
                "title": rule.title,
                "description": rule.description,
                "requirement": rule.requirement,
                "check_type": rule.check_type,
                "frequency": rule.frequency,
                "severity": rule.severity
            } if rule else None,
            "status": gap.get("status"),
            "gap_type": gap.get("gap_type"),
            "gap_description": gap.get("gap_description"),
            "equipment_id": gap.get("equipment_id"),
            "last_checked": gap.get("last_checked").isoformat() if gap.get("last_checked") else None,
            "next_due": gap.get("next_due").isoformat() if gap.get("next_due") else None
        })

    return {
        "total_rules": result["total_rules"],
        "compliant": result["compliant"],
        "gaps": result["gaps"],
        "critical_gaps": result["critical_gaps"],
        "gap_details": gap_details,
        "compliance_score": result["compliance_score"],
        "generated_at": result.get("generated_at", "").isoformat() if result.get("generated_at") else None
    }


@router.get("/summary")
async def get_compliance_summary(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return await ComplianceEngine.get_compliance_summary(db)
