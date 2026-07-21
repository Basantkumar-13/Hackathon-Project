from typing import List, Dict, Any, Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, text, and_, or_
from app.models.knowledge_graph import KGNode, KGEdge
from app.config import settings

GEMINI_AVAILABLE = False
genai = None
try:
    import google.generativeai as google_genai
    genai = google_genai
    GEMINI_AVAILABLE = True
except ImportError:
    pass


class KnowledgeGraphService:
    @staticmethod
    async def get_graph_data(db: AsyncSession, node_types: Optional[List[str]] = None,
                              relationship_types: Optional[List[str]] = None,
                              equipment_id: Optional[str] = None,
                              department: Optional[str] = None,
                              document_id: Optional[int] = None,
                              search_query: Optional[str] = None,
                              limit: int = 200) -> Dict[str, Any]:
        node_query = select(KGNode)
        filters = []

        if node_types:
            filters.append(KGNode.node_type.in_(node_types))
        if search_query:
            filters.append(KGNode.label.ilike(f"%{search_query}%"))
        if document_id:
            filters.append(KGNode.source_document_id == document_id)

        if filters:
            node_query = node_query.where(and_(*filters))
        node_query = node_query.limit(limit)

        result = await db.execute(node_query)
        nodes = result.scalars().all()
        node_ids = [n.id for n in nodes]

        edges = []
        if node_ids:
            edge_query = select(KGEdge).where(
                or_(
                    KGEdge.source_node_id.in_(node_ids),
                    KGEdge.target_node_id.in_(node_ids)
                )
            )
            if relationship_types:
                edge_query = edge_query.where(KGEdge.relationship_type.in_(relationship_types))

            result = await db.execute(edge_query)
            edges = result.scalars().all()

            connected_ids = set()
            for e in edges:
                connected_ids.add(e.source_node_id)
                connected_ids.add(e.target_node_id)

            missing_ids = connected_ids - set(node_ids)
            if missing_ids:
                extra_result = await db.execute(
                    select(KGNode).where(KGNode.id.in_(missing_ids))
                )
                extra_nodes = extra_result.scalars().all()
                nodes = list(nodes) + list(extra_nodes)

        total_nodes = await db.execute(select(func.count(KGNode.id)))
        total_edges = await db.execute(select(func.count(KGEdge.id)))

        return {
            "nodes": nodes,
            "edges": edges,
            "total_nodes": total_nodes.scalar() or 0,
            "total_edges": total_edges.scalar() or 0
        }

    @staticmethod
    async def get_node_neighbors(db: AsyncSession, node_id: int, depth: int = 1, document_id: Optional[int] = None) -> Dict[str, Any]:
        visited_nodes = set()
        visited_edges = set()
        nodes_to_process = [node_id]

        for _ in range(depth):
            if not nodes_to_process:
                break

            edge_query = select(KGEdge).where(
                or_(
                    KGEdge.source_node_id.in_(nodes_to_process),
                    KGEdge.target_node_id.in_(nodes_to_process)
                )
            )
            if document_id is not None:
                edge_query = edge_query.where(KGEdge.evidence_document_id == document_id)

            edge_result = await db.execute(edge_query)
            edges = edge_result.scalars().all()

            next_nodes = []
            for edge in edges:
                visited_edges.add(edge.id)
                if edge.source_node_id not in visited_nodes:
                    visited_nodes.add(edge.source_node_id)
                    next_nodes.append(edge.source_node_id)
                if edge.target_node_id not in visited_nodes:
                    visited_nodes.add(edge.target_node_id)
                    next_nodes.append(edge.target_node_id)

            nodes_to_process = next_nodes

        visited_nodes.add(node_id)
        node_query = select(KGNode).where(KGNode.id.in_(visited_nodes))
        if document_id is not None:
            node_query = node_query.where(
                or_(
                    KGNode.source_document_id == document_id,
                    KGNode.id == node_id
                )
            )

        node_result = await db.execute(node_query)
        all_nodes = node_result.scalars().all()


        edge_result = await db.execute(
            select(KGEdge).where(KGEdge.id.in_(visited_edges))
        )
        all_edges = edge_result.scalars().all()

        return {"nodes": all_nodes, "edges": all_edges}

    @staticmethod
    async def get_node_types(db: AsyncSession) -> List[Dict[str, Any]]:
        result = await db.execute(
            select(KGNode.node_type, func.count(KGNode.id).label("count"))
            .group_by(KGNode.node_type)
            .order_by(func.count(KGNode.id).desc())
        )
        return [{"type": row[0], "count": row[1]} for row in result.all()]

    @staticmethod
    async def get_relationship_types(db: AsyncSession) -> List[Dict[str, Any]]:
        result = await db.execute(
            select(KGEdge.relationship_type, func.count(KGEdge.id).label("count"))
            .group_by(KGEdge.relationship_type)
            .order_by(func.count(KGEdge.id).desc())
        )
        return [{"type": row[0], "count": row[1]} for row in result.all()]

    @staticmethod
    async def get_node_summary(db: AsyncSession, node_id: int) -> Dict[str, Any]:
        node_result = await db.execute(select(KGNode).where(KGNode.id == node_id))
        node = node_result.scalar_one_or_none()
        if not node:
            return {"summary": "Node not found."}

        edge_result = await db.execute(
            select(KGEdge).where(
                or_(
                    KGEdge.source_node_id == node_id,
                    KGEdge.target_node_id == node_id
                )
            )
        )
        edges = edge_result.scalars().all()

        neighbor_ids = set()
        for e in edges:
            neighbor_ids.add(e.source_node_id)
            neighbor_ids.add(e.target_node_id)
        neighbor_ids.discard(node_id)

        neighbors = []
        if neighbor_ids:
            neighbors_result = await db.execute(
                select(KGNode).where(KGNode.id.in_(neighbor_ids))
            )
            neighbors = neighbors_result.scalars().all()

        connections_desc = []
        for n in neighbors:
            rel = next((e.relationship_type for e in edges if e.source_node_id == n.id or e.target_node_id == n.id), "connected to")
            connections_desc.append(f"- {rel.replace('_', ' ')}: {n.label} ({n.node_type})")

        connections_text = "\n".join(connections_desc)

        if GEMINI_AVAILABLE and settings.gemini_api_key:
            genai.configure(api_key=settings.gemini_api_key)
            model = genai.GenerativeModel("gemini-2.5-flash")
            prompt = f"""You are an Industrial Operations Intelligence Assistant. Synthesize a complete, detailed, and thorough operational summary for this asset or item based on its knowledge graph relationships.

Selected Item: {node.label} ({node.node_type.replace('_', ' ')})
Description: {node.description or 'No description recorded'}
Connected Entities & Context:
{connections_text if connections_text else 'No connected entities.'}

Instructions:
- Provide a full, detailed operational summary.
- Detail its role, connected equipment, safety regulations, and any failure modes or incidents.
- Do NOT truncate or restrict the length arbitrarily.
- Be direct, professional, and clear.
"""
            try:
                response = model.generate_content(prompt)
                return {"summary": response.text.strip()}
            except Exception:
                pass

        summary_parts = []
        summary_parts.append(f"• Role & Type: {node.label} is an active {node.node_type.replace('_', ' ')} in the system.")
        if node.description:
            summary_parts.append(f"• Description: {node.description}")

        incidents = [n for n in neighbors if n.node_type in ("incident", "failure_mode")]
        regs = [n for n in neighbors if n.node_type in ("regulatory_clause", "safety_reference", "compliance_check", "compliance_rule")]
        docs = [n for n in neighbors if n.node_type == "document"]
        equip = [n for n in neighbors if n.node_type in ("equipment", "maintenance_event")]

        if incidents:
            summary_parts.append(f"• Incidents & Failures ({len(incidents)}): Linked to {', '.join([i.label for i in incidents])}.")
        if regs:
            summary_parts.append(f"• Safety & Regulations ({len(regs)}): Governed by {', '.join([r.label for r in regs])}.")
        if equip:
            summary_parts.append(f"• Connected Components ({len(equip)}): Linked to {', '.join([e.label for e in equip])}.")
        if docs:
            summary_parts.append(f"• Source Documents: Referenced in {', '.join([d.label for d in docs])}.")

        if not incidents and not regs and not docs and not equip:
            summary_parts.append("• Operational Status: Active node with no recorded incident alerts or safety violations.")

        return {"summary": "\n\n".join(summary_parts)}

