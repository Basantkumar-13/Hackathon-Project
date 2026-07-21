import { useState, useEffect, useRef } from 'react';
import cytoscape from 'cytoscape';
import { api } from '../lib/api';


const typeColors: Record<string, string> = {
  equipment: '#10b981',
  document: '#3b82f6',
  incident: '#f97316',
  compliance_check: '#ef4444',
  compliance_rule: '#f43f5e',
  person: '#f59e0b',
  engineer: '#f59e0b',
  regulatory_clause: '#8b5cf6',
  safety_reference: '#d946ef',
  tribal_knowledge: '#64748b',
  maintenance_event: '#06b6d4',
  failure_mode: '#ec4899',
  date: '#94a3b8',
  unknown: '#6366f1'
};

const typeLabels: Record<string, string> = {
  equipment: 'Equipment',
  document: 'Document',
  incident: 'Incident',
  compliance_check: 'Compliance Check',
  compliance_rule: 'Compliance Rule',
  person: 'Person',
  engineer: 'Engineer',
  regulatory_clause: 'Regulation',
  safety_reference: 'Safety Ref',
  tribal_knowledge: 'Knowledge',
  maintenance_event: 'Maintenance',
  failure_mode: 'Failure Mode',
  date: 'Date',
  unknown: 'Other'
};

const typeEmojis: Record<string, string> = {
  equipment: '⚙️',
  document: '📄',
  incident: '⚠️',
  compliance_check: '🛡️',
  compliance_rule: '📋',
  person: '👷',
  engineer: '👷',
  regulatory_clause: '⚖️',
  safety_reference: '🚨',
  tribal_knowledge: '🧠',
  maintenance_event: '🔧',
  failure_mode: '💥',
  date: '📅',
  unknown: '⚫'
};

const SUPPORTING_NODE_TYPES = new Set(['document', 'date', 'person', 'engineer', 'unknown']);
const NODE_PRIORITY: Record<string, number> = {
  incident: 6, failure_mode: 5, compliance_check: 5, compliance_rule: 5,
  regulatory_clause: 4, equipment: 4, maintenance_event: 3,
  safety_reference: 3, tribal_knowledge: 2,
};
const MAX_VISIBLE_NODES = 120;
const MAX_VISIBLE_EDGES = 160;

export default function KnowledgeGraph() {
  const containerRef = useRef<HTMLDivElement>(null);
  const cyRef = useRef<cytoscape.Core | null>(null);

  // ── Document picker state ──
  const [documents, setDocuments] = useState<any[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<number | null>(null);
  const [loadingDocs, setLoadingDocs] = useState(true);

  // ── Graph data state ──
  const [loading, setLoading] = useState(false);
  const [graphLoaded, setGraphLoaded] = useState(false);
  const [selectedNode, setSelectedNode] = useState<any>(null);
  const [nodeSummary, setNodeSummary] = useState<string>('');
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [nodeCount, setNodeCount] = useState(0);
  const [edgeCount, setEdgeCount] = useState(0);
  const [legendTypes, setLegendTypes] = useState<string[]>([]);
  const [showSupportingNodes, setShowSupportingNodes] = useState(false);

  // ── Load documents on mount ──
  useEffect(() => {
    const loadDocs = async () => {
      try {
        const res = await api.documents.list(1, 100);
        const readyDocs = (res.documents || []).filter((d: any) => d.status === 'ready');
        setDocuments(readyDocs);
      } catch {}
      setLoadingDocs(false);
    };
    loadDocs();
  }, []);

  // ── When a document is selected, auto-load its graph ──
  useEffect(() => {
    if (!selectedDocId) {
      if (cyRef.current) { cyRef.current.destroy(); cyRef.current = null; }
      setGraphLoaded(false);
      setSelectedNode(null);
      setNodeSummary('');
      setNodeCount(0);
      setEdgeCount(0);
      setLegendTypes([]);
      return;
    }
    loadGraphForDocument(selectedDocId);
  }, [selectedDocId, showSupportingNodes]);

  const fetchNodeSummary = async (nodeId: number) => {
    setLoadingSummary(true);
    setNodeSummary('');
    try {
      const res = await api.knowledgeGraph.getNodeSummary(nodeId);
      setNodeSummary(res.summary || '');
    } catch (err) {
      setNodeSummary('');
    }
    setLoadingSummary(false);
  };

  const loadGraphForDocument = async (docId: number) => {
    setLoading(true);
    setSelectedNode(null);
    setNodeSummary('');
    setGraphLoaded(false);
    try {
      const res = await api.knowledgeGraph.get({
        document_id: String(docId),
        limit: '200'
      });
      const allNodes = res.nodes || [];
      const allEdges = res.edges || [];
      const rankedNodes = allNodes
        .filter((node: any) => showSupportingNodes || !SUPPORTING_NODE_TYPES.has(node.node_type))
        .sort((first: any, second: any) =>
          (NODE_PRIORITY[second.node_type] || 1) - (NODE_PRIORITY[first.node_type] || 1)
        )
        .slice(0, MAX_VISIBLE_NODES);
      const visibleNodeIds = new Set(rankedNodes.map((node: any) => String(node.id)));
      const edges = allEdges
        .filter((edge: any) =>
          visibleNodeIds.has(String(edge.source_node_id)) &&
          visibleNodeIds.has(String(edge.target_node_id)) &&
          edge.relationship_type !== 'mentions'
        )
        .sort((first: any, second: any) => (second.weight || 0) - (first.weight || 0))
        .slice(0, MAX_VISIBLE_EDGES);
      const connectedNodeIds = new Set(edges.flatMap((edge: any) => [String(edge.source_node_id), String(edge.target_node_id)]));
      const nodes = connectedNodeIds.size > 0
        ? rankedNodes.filter((node: any) => connectedNodeIds.has(String(node.id)))
        : rankedNodes;

      setNodeCount(nodes.length);
      setEdgeCount(edges.length);

      const types = [...new Set(nodes.map((n: any) => n.node_type))] as string[];
      setLegendTypes(types);

      if (nodes.length === 0) {
        setGraphLoaded(true);
        setLoading(false);
        return;
      }

      buildGraph(nodes, edges);
      setGraphLoaded(true);
    } catch (err) {
      console.error('Failed to load graph:', err);
    }
    setLoading(false);
  };

  // ── Build Cytoscape graph ──
  const buildGraph = (nodesData: any[], edgesData: any[]) => {
    if (!containerRef.current) return;
    if (cyRef.current) { cyRef.current.destroy(); }

    const nodeIdSet = new Set(nodesData.map((n: any) => String(n.id)));

    const elements = [
      ...nodesData.map((n: any) => {
        const color = typeColors[n.node_type] || typeColors.unknown;
        let size = 40;
        if (n.node_type === 'equipment') size = 60;
        else if (n.node_type === 'incident' || n.node_type === 'compliance_check') size = 55;
        else if (n.node_type === 'date' || n.node_type === 'person') size = 35;

        return {
          group: 'nodes' as const,
          data: {
            id: String(n.id),
            label: n.label,
            node_type: n.node_type,
            description: n.description || '',
            properties: n.properties || {},
            size,
            color
          }
        };
      }),
      ...edgesData
        .filter((e: any) => nodeIdSet.has(String(e.source_node_id)) && nodeIdSet.has(String(e.target_node_id)))
        .map((e: any) => {
          const relLabel = (e.relationship_type || 'related')
            .replace(/_/g, ' ')
            .replace(/\b\w/g, (c: string) => c.toUpperCase());
          return {
            group: 'edges' as const,
            data: {
              id: `e_${e.id}`,
              source: String(e.source_node_id),
              target: String(e.target_node_id),
              label: relLabel,
              weight: e.weight || 1.0,
              width: Math.max(1.5, Math.min(5, (e.weight || 1) * 3))
            }
          };
        })
    ];

    const cy = cytoscape({
      container: containerRef.current,
      elements,
      style: [
        {
          selector: 'node',
          style: {
            'background-color': 'data(color)',
            'label': 'data(label)',
            'width': 'data(size)',
            'height': 'data(size)',
            'color': '#e2e8f0',
            'font-size': '13px',
            'font-family': 'Inter, system-ui, sans-serif',
            'font-weight': 600,
            'text-valign': 'bottom',
            'text-halign': 'center',
            'text-margin-y': 8,
            'text-wrap': 'ellipsis',
            'text-max-width': '120px',
            'border-width': 3,
            'border-color': 'rgba(255,255,255,0.12)',
            'overlay-opacity': 0,
            'text-background-opacity': 0.85,
            'text-background-color': '#0f172a',
            'text-background-padding': '4px',
            'text-background-shape': 'roundrectangle'
          } as any
        },
        {
          selector: 'node:active, node:selected',
          style: {
            'border-color': '#818cf8',
            'border-width': 4,
            'overlay-opacity': 0.08,
            'overlay-color': '#818cf8'
          }
        },
        {
          selector: 'edge',
          style: {
            'width': 'data(width)',
            'line-color': 'rgba(99, 102, 241, 0.18)',
            'target-arrow-color': 'rgba(99, 102, 241, 0.3)',
            'target-arrow-shape': 'triangle',
            'curve-style': 'bezier',
            'font-size': '9px',
            'color': '#94a3b8',
            'text-background-opacity': 0.9,
            'text-background-color': '#0f172a',
            'text-background-padding': '3px',
            'text-background-shape': 'roundrectangle',
            'text-rotation': 'autorotate',
            'font-family': 'Inter, system-ui, sans-serif'
          }
        },
        {
          selector: 'edge.highlighted',
          style: {
            'line-color': '#818cf8',
            'target-arrow-color': '#818cf8',
            'width': 4,
            'label': 'data(label)'
          } as any
        },
        {
          selector: 'edge:selected',
          style: {
            'line-color': '#818cf8',
            'target-arrow-color': '#818cf8',
            'width': 4
          }
        }
      ],
      layout: {
        name: 'cose',
        animate: true,
        animationDuration: 600,
        fit: true,
        padding: 60,
        idealEdgeLength: () => 140,
        nodeOverlap: 30,
        componentSpacing: 120,
        nodeRepulsion: () => 500000,
        edgeElasticity: () => 120,
        nestingFactor: 5,
        gravity: 60,
        numIter: 1500,
        initialTemp: 250,
        coolingFactor: 0.95,
        minTemp: 1.0,
        randomize: false
      } as any
    });

    // Click node to show details and auto-center
    cy.on('tap', 'node', (evt) => {
      const node = evt.target;
      const nodeId = Number(node.id());

      cy.edges().removeClass('highlighted');
      node.connectedEdges().addClass('highlighted');

      cy.animate({
        center: { eles: node },
        duration: 350
      });

      const rawConnections = node.connectedEdges().map((e: any) => {
        const otherId = e.source().id() === node.id() ? e.target().id() : e.source().id();
        const otherNode = cy.getElementById(otherId);
        return {
          label: otherNode.data('label'),
          type: otherNode.data('node_type'),
          relationship: e.data('label')
        };
      });

      setSelectedNode({
        id: nodeId,
        label: node.data('label'),
        node_type: node.data('node_type'),
        description: node.data('description'),
        properties: node.data('properties'),
        connections: rawConnections
      });

      fetchNodeSummary(nodeId);
    });

    // Click background to deselect
    cy.on('tap', (evt) => {
      if (evt.target === cy) {
        cy.edges().removeClass('highlighted');
        setSelectedNode(null);
        setNodeSummary('');
      }
    });

    cyRef.current = cy;
  };

  // ── Zoom controls ──
  const zoomIn = () => cyRef.current?.zoom(cyRef.current.zoom() * 1.3);
  const zoomOut = () => cyRef.current?.zoom(cyRef.current.zoom() * 0.7);
  const fitAll = () => cyRef.current?.fit(undefined, 50);
  const reLayout = (name: string) => {
    if (!cyRef.current) return;
    const opts: any = {
      name, animate: true, animationDuration: 500, fit: true, padding: 50
    };
    if (name === 'cose') {
      opts.idealEdgeLength = () => 140;
      opts.nodeRepulsion = () => 500000;
      opts.gravity = 60;
      opts.numIter = 1500;
    }
    if (name === 'breadthfirst') { opts.directed = true; }
    cyRef.current.layout(opts).run();
  };

  const selectedDocName = documents.find(d => d.id === selectedDocId)?.original_filename || '';

  // Connection categories
  const connections = selectedNode?.connections || [];
  const incidentConns = connections.filter((c: any) => ['incident', 'failure_mode'].includes(c.type));
  const complianceConns = connections.filter((c: any) => ['compliance_check', 'compliance_rule', 'regulatory_clause', 'safety_reference'].includes(c.type));
  const equipmentConns = connections.filter((c: any) => ['equipment', 'maintenance_event'].includes(c.type));
  const otherConns = connections.filter((c: any) => !['incident', 'failure_mode', 'compliance_check', 'compliance_rule', 'regulatory_clause', 'safety_reference', 'equipment', 'maintenance_event'].includes(c.type));

  return (
    <div style={{ display: 'flex', height: 'calc(100vh - 80px)', gap: 0, overflow: 'hidden' }}>

      {/* ════════════════════ LEFT: Document Picker + Legend ════════════════════ */}
      <div style={{
        width: 280, flexShrink: 0, background: 'var(--bg-secondary)',
        borderRight: '1px solid var(--border-primary)', display: 'flex', flexDirection: 'column',
        overflow: 'hidden'
      }}>
        {/* Header */}
        <div style={{ padding: '20px 16px 12px', borderBottom: '1px solid var(--border-primary)' }}>
          <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 12, color: 'var(--text-primary)' }}>
            📊 Knowledge Graph
          </h3>

          {/* Document Selector */}
          <label style={{
            fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em',
            color: 'var(--accent-cyan)', marginBottom: 6, display: 'block'
          }}>
            Step 1: Choose a Document
          </label>
          {loadingDocs ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: 12 }}>
              <span className="spinner" style={{ width: 18, height: 18, borderWidth: 2 }} />
            </div>
          ) : documents.length === 0 ? (
            <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '6px 0' }}>
              No processed documents. Upload files first.
            </div>
          ) : (
            <select
              className="input"
              value={selectedDocId ?? ''}
              onChange={e => setSelectedDocId(e.target.value ? Number(e.target.value) : null)}
              style={{ width: '100%', fontSize: 13, padding: '8px 10px' }}
            >
              <option value="">-- Select a file --</option>
              {documents.map(doc => (
                <option key={doc.id} value={doc.id}>
                  {doc.original_filename}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Stats bar */}
        {graphLoaded && selectedDocId && (
          <div style={{
            display: 'flex', gap: 8, padding: '10px 16px',
            borderBottom: '1px solid var(--border-primary)', fontSize: 12
          }}>
            <div style={{
              flex: 1, textAlign: 'center', padding: '6px 0',
              background: 'rgba(16, 185, 129, 0.08)', borderRadius: 'var(--radius-sm)'
            }}>
              <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--accent-emerald)' }}>{nodeCount}</div>
              <div style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 600 }}>Entities</div>
            </div>
            <div style={{
              flex: 1, textAlign: 'center', padding: '6px 0',
              background: 'rgba(99, 102, 241, 0.08)', borderRadius: 'var(--radius-sm)'
            }}>
              <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--accent-indigo)' }}>{edgeCount}</div>
              <div style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 600 }}>Links</div>
            </div>
          </div>
        )}

        {/* Color Legend */}
        <div style={{ flex: 1, overflow: 'auto', padding: '12px 16px' }}>
          {legendTypes.length > 0 && (
            <div>
              <div style={{
                fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em',
                color: 'var(--text-muted)', marginBottom: 8
              }}>
                🎨 Color Legend
              </div>
              <div style={{ display: 'grid', gap: 4 }}>
                {legendTypes.map(type => (
                  <div key={type} style={{
                    display: 'flex', alignItems: 'center', gap: 8, padding: '5px 8px',
                    borderRadius: 'var(--radius-sm)', fontSize: 12
                  }}>
                    <div style={{
                      width: 14, height: 14, borderRadius: '50%',
                      background: typeColors[type] || typeColors.unknown, flexShrink: 0
                    }} />
                    <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>
                      {typeEmojis[type] || '⚫'} {typeLabels[type] || type.replace(/_/g, ' ')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {graphLoaded && selectedDocId && (
            <label style={{
              display: 'flex', gap: 8, alignItems: 'center', marginTop: 16,
              fontSize: 12, color: 'var(--text-secondary)', cursor: 'pointer'
            }}>
              <input
                type="checkbox"
                checked={showSupportingNodes}
                onChange={event => setShowSupportingNodes(event.target.checked)}
              />
              Show supporting details (dates, people, documents)
            </label>
          )}

          {/* Layout controls */}
          {graphLoaded && nodeCount > 0 && (
            <div style={{ marginTop: 16 }}>
              <div style={{
                fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em',
                color: 'var(--text-muted)', marginBottom: 8
              }}>
                🔀 Layout
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
                {[
                  { name: 'cose', label: 'Auto' },
                  { name: 'circle', label: 'Circle' },
                  { name: 'grid', label: 'Grid' },
                  { name: 'breadthfirst', label: 'Tree' },
                ].map(l => (
                  <button
                    key={l.name}
                    className="btn btn-secondary btn-sm"
                    onClick={() => reLayout(l.name)}
                    style={{ fontSize: 11, padding: '5px 8px' }}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* How to use */}
          {!selectedDocId && (
            <div style={{
              marginTop: 16, padding: '12px', background: 'rgba(99, 102, 241, 0.05)',
              border: '1px solid rgba(99, 102, 241, 0.1)', borderRadius: 'var(--radius-md)'
            }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent-indigo)', marginBottom: 6 }}>
                💡 How it works
              </div>
              <ol style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.7, paddingLeft: 16, margin: 0 }}>
                <li>Select a document above</li>
                <li>See all entities & relationships from that file</li>
                <li>Click any node to view detailed insights</li>
                <li>Each file has its own separate graph</li>
              </ol>
            </div>
          )}
        </div>
      </div>

      {/* ════════════════════ CENTER: Graph Canvas + Floating Details Card ════════════════════ */}
      <div style={{ flex: 1, position: 'relative', background: 'var(--bg-primary)', overflow: 'hidden' }}>
        {/* Floating zoom controls */}
        {graphLoaded && nodeCount > 0 && (
          <div style={{
            position: 'absolute', top: 16, left: 16, zIndex: 10,
            display: 'flex', flexDirection: 'column', gap: 4,
            background: 'var(--bg-secondary)', border: '1px solid var(--border-primary)',
            borderRadius: 'var(--radius-md)', padding: 4
          }}>
            <button onClick={zoomIn} title="Zoom In" style={zoomBtnStyle}>➕</button>
            <button onClick={zoomOut} title="Zoom Out" style={zoomBtnStyle}>➖</button>
            <button onClick={fitAll} title="Fit All" style={zoomBtnStyle}>🎯</button>
          </div>
        )}

        {/* Floating Node Details Card (Enriched, Detailed & Easy to Understand) */}
        {selectedNode && (
          <div style={{
            position: 'absolute', top: 16, right: 16, width: 350,
            maxHeight: 'calc(100% - 32px)', background: 'rgba(15, 23, 42, 0.95)',
            backdropFilter: 'blur(18px)', border: '1px solid rgba(255, 255, 255, 0.16)',
            borderRadius: 'var(--radius-lg)', boxShadow: '0 24px 48px rgba(0, 0, 0, 0.6)',
            zIndex: 40, display: 'flex', flexDirection: 'column', overflow: 'hidden'
          }}>
            {/* Header */}
            <div style={{
              padding: '14px 16px', borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
              display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
              background: 'rgba(255, 255, 255, 0.04)'
            }}>
              <div style={{ overflow: 'hidden', flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                  <div style={{
                    width: 10, height: 10, borderRadius: '50%',
                    background: typeColors[selectedNode.node_type] || typeColors.unknown
                  }} />
                  <span style={{
                    fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em',
                    color: typeColors[selectedNode.node_type] || typeColors.unknown
                  }}>
                    {typeLabels[selectedNode.node_type] || selectedNode.node_type}
                  </span>
                </div>
                <div style={{
                  fontSize: 16, fontWeight: 800, color: '#f8fafc',
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'
                }}>
                  {typeEmojis[selectedNode.node_type] || '⚫'} {selectedNode.label}
                </div>
              </div>
              <button
                onClick={() => { setSelectedNode(null); setNodeSummary(''); }}
                style={{
                  background: 'rgba(255,255,255,0.08)', border: 'none',
                  borderRadius: 'var(--radius-sm)', width: 26, height: 26,
                  cursor: 'pointer', color: '#94a3b8', fontSize: 12,
                  display: 'flex', alignItems: 'center', justifyContent: 'center'
                }}
              >✕</button>
            </div>

            {/* Scrollable Details Content */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '14px 16px' }}>

              {/* 1. 🤖 AI Operational Summary Synthesis */}
              <div style={{ marginBottom: 14 }}>
                <div style={{
                  fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em',
                  color: 'var(--accent-indigo)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 4
                }}>
                  🤖 AI Operational Synthesis
                </div>
                <div style={{
                  padding: '10px 12px', background: 'rgba(99, 102, 241, 0.08)',
                  border: '1px solid rgba(99, 102, 241, 0.25)', borderRadius: 'var(--radius-md)',
                  fontSize: 12, color: '#e2e8f0', lineHeight: 1.6,
                  whiteSpace: 'pre-wrap', wordBreak: 'break-word',
                  maxHeight: 220, overflowY: 'auto'
                }}>
                  {loadingSummary ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#94a3b8', padding: '4px 0' }}>
                      <span className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} />
                      <span>Synthesizing operational context...</span>
                    </div>
                  ) : nodeSummary ? (
                    nodeSummary
                  ) : (
                    <span>This entity is indexed in <strong>{selectedDocName}</strong> as a key operational item.</span>
                  )}
                </div>
              </div>

              {/* 2. 💡 Description / Context */}
              {selectedNode.description && (
                <div style={{ marginBottom: 14 }}>
                  <div style={{
                    fontSize: 10, fontWeight: 700, textTransform: 'uppercase',
                    color: '#94a3b8', marginBottom: 4
                  }}>Description</div>
                  <p style={{
                    fontSize: 12, color: '#cbd5e1', lineHeight: 1.5, margin: 0,
                    padding: '8px 10px', background: 'rgba(255, 255, 255, 0.04)',
                    borderRadius: 'var(--radius-sm)', border: '1px solid rgba(255,255,255,0.06)'
                  }}>
                    {selectedNode.description}
                  </p>
                </div>
              )}

              {/* 3. 📋 Key Properties & Metadata */}
              {selectedNode.properties && Object.keys(selectedNode.properties).length > 0 && (
                <div style={{ marginBottom: 14 }}>
                  <div style={{
                    fontSize: 10, fontWeight: 700, textTransform: 'uppercase',
                    color: '#94a3b8', marginBottom: 6
                  }}>Key Properties</div>
                  <div style={{
                    background: 'rgba(255, 255, 255, 0.04)', borderRadius: 'var(--radius-sm)',
                    padding: '4px 10px', border: '1px solid rgba(255,255,255,0.06)'
                  }}>
                    {Object.entries(selectedNode.properties).map(([key, val]: any) => (
                      <div key={key} style={{
                        display: 'flex', justifyContent: 'space-between', fontSize: 11,
                        padding: '4px 0', borderBottom: '1px solid rgba(255,255,255,0.05)'
                      }}>
                        <span style={{ color: '#94a3b8', textTransform: 'capitalize' }}>
                          {key.replace(/_/g, ' ')}
                        </span>
                        <span style={{ fontWeight: 600, color: '#e2e8f0', textAlign: 'right', maxWidth: 150, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {typeof val === 'number' && key === 'confidence' ? `${Math.round(val * 100)}%` : String(val)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 4. 🔗 Categorized Connected Relationships */}
              {connections.length > 0 ? (
                <div style={{ display: 'grid', gap: 10 }}>
                  
                  {/* Incidents & Failures */}
                  {incidentConns.length > 0 && (
                    <div>
                      <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: 'var(--accent-rose)', marginBottom: 4 }}>
                        ⚠️ Associated Incidents ({incidentConns.length})
                      </div>
                      <div style={{ display: 'grid', gap: 4 }}>
                        {incidentConns.map((conn: any, i: number) => (
                          <div key={i} style={{
                            padding: '6px 8px', background: 'rgba(239, 68, 68, 0.08)',
                            borderRadius: 'var(--radius-sm)', border: '1px solid rgba(239, 68, 68, 0.2)', fontSize: 11
                          }}>
                            <div style={{ fontWeight: 600, color: '#fca5a5' }}>💥 {conn.label}</div>
                            <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 1 }}>{conn.relationship}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Compliance & Regulations */}
                  {complianceConns.length > 0 && (
                    <div>
                      <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: 'var(--accent-violet)', marginBottom: 4 }}>
                        🛡️ Safety & Regulatory Checks ({complianceConns.length})
                      </div>
                      <div style={{ display: 'grid', gap: 4 }}>
                        {complianceConns.map((conn: any, i: number) => (
                          <div key={i} style={{
                            padding: '6px 8px', background: 'rgba(139, 92, 246, 0.08)',
                            borderRadius: 'var(--radius-sm)', border: '1px solid rgba(139, 92, 246, 0.2)', fontSize: 11
                          }}>
                            <div style={{ fontWeight: 600, color: '#c4b5fd' }}>⚖️ {conn.label}</div>
                            <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 1 }}>{conn.relationship}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Equipment & Components */}
                  {equipmentConns.length > 0 && (
                    <div>
                      <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: 'var(--accent-emerald)', marginBottom: 4 }}>
                        ⚙️ Equipment & Component Links ({equipmentConns.length})
                      </div>
                      <div style={{ display: 'grid', gap: 4 }}>
                        {equipmentConns.map((conn: any, i: number) => (
                          <div key={i} style={{
                            padding: '6px 8px', background: 'rgba(16, 185, 129, 0.08)',
                            borderRadius: 'var(--radius-sm)', border: '1px solid rgba(16, 185, 129, 0.2)', fontSize: 11
                          }}>
                            <div style={{ fontWeight: 600, color: '#6ee7b7' }}>⚙️ {conn.label}</div>
                            <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 1 }}>{conn.relationship}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Other Context Links */}
                  {otherConns.length > 0 && (
                    <div>
                      <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: '#94a3b8', marginBottom: 4 }}>
                        🔗 Contextual Links ({otherConns.length})
                      </div>
                      <div style={{ display: 'grid', gap: 4 }}>
                        {otherConns.map((conn: any, i: number) => (
                          <div key={i} style={{
                            padding: '6px 8px', background: 'rgba(255, 255, 255, 0.04)',
                            borderRadius: 'var(--radius-sm)', border: '1px solid rgba(255, 255, 255, 0.06)', fontSize: 11
                          }}>
                            <div style={{ fontWeight: 600, color: '#e2e8f0' }}>{typeEmojis[conn.type] || '⚫'} {conn.label}</div>
                            <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 1 }}>{conn.relationship}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                </div>
              ) : (
                <div style={{
                  fontSize: 11, color: '#94a3b8', textAlign: 'center', padding: '16px 0'
                }}>
                  No additional connected entities
                </div>
              )}

            </div>
          </div>
        )}

        {/* Graph container */}
        <div ref={containerRef} style={{ width: '100%', height: '100%' }} />

        {/* Empty states */}
        {!selectedDocId && (
          <div style={{
            position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center', gap: 12
          }}>
            <div style={{ fontSize: 64 }}>📂</div>
            <h2 style={{ fontSize: 22, fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
              Select a Document
            </h2>
            <p style={{
              fontSize: 14, color: 'var(--text-muted)', maxWidth: 400, textAlign: 'center', lineHeight: 1.6
            }}>
              Pick a document from the left panel to visualize all the entities, equipment, 
              and relationships the AI extracted from that specific file.
            </p>
          </div>
        )}

        {loading && (
          <div style={{
            position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center', gap: 12,
            background: 'rgba(15, 23, 42, 0.7)', zIndex: 20
          }}>
            <div className="spinner" />
            <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
              Building knowledge graph for <strong>{selectedDocName}</strong>...
            </span>
          </div>
        )}

        {graphLoaded && nodeCount === 0 && selectedDocId && (
          <div style={{
            position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center', gap: 12
          }}>
            <div style={{ fontSize: 48 }}>🔍</div>
            <h3 style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
              No entities found in this document
            </h3>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', maxWidth: 360 }}>
              The AI didn't extract any entities from <strong>{selectedDocName}</strong>. 
              Try reprocessing the document from the Documents page.
            </p>
          </div>
        )}
      </div>

    </div>
  );
}

// ── Zoom button style ──
const zoomBtnStyle: React.CSSProperties = {
  width: 36, height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center',
  background: 'var(--bg-tertiary)', border: '1px solid var(--border-primary)',
  borderRadius: 'var(--radius-sm)', cursor: 'pointer', fontSize: 14,
  color: 'var(--text-primary)', transition: 'background 0.15s ease'
};
