import { useState, useEffect } from 'react';
import { api } from '../lib/api';

export default function Incidents() {
  const [incidents, setIncidents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'list' | 'create' | 'rca'>('list');
  const [selectedIncident, setSelectedIncident] = useState<any>(null);
  const [similarResults, setSimilarResults] = useState<any>(null);
  const [rcaResult, setRcaResult] = useState<any>(null);
  const [rcaLoading, setRcaLoading] = useState(false);
  const [form, setForm] = useState({ title: '', equipment_id: '', equipment_name: '', department: '', severity: 'medium', symptoms: '', description: '', root_cause: '', corrective_action: '', lessons_learned: '', downtime_hours: 0 });
  const [rcaForm, setRcaForm] = useState({ description: '', equipment_id: '', symptoms: '' });

  useEffect(() => { loadIncidents(); }, []);

  const loadIncidents = async () => {
    try { const res = await api.incidents.list(); setIncidents(res); } catch { }
    setLoading(false);
  };

  const createIncident = async () => {
    try { await api.incidents.create(form); setTab('list'); loadIncidents(); } catch { }
  };

  const findSimilar = async (id: number) => {
    try {
      const res = await api.incidents.findSimilar(id);
      setSimilarResults(res);
    } catch { }
  };

  const runRCA = async () => {
    setRcaLoading(true);
    try {
      const res = await api.incidents.rca(rcaForm);
      setRcaResult(res);
    } catch { }
    setRcaLoading(false);
  };

  const severityBadge = (sev: string) => {
    const map: Record<string, string> = { critical: 'badge-danger', high: 'badge-warning', medium: 'badge-info', low: 'badge-success' };
    return <span className={`badge ${map[sev] || 'badge-info'}`}>{sev}</span>;
  };

  return (
    <div>
      <div className="tab-bar">
        <button className={`tab ${tab === 'list' ? 'active' : ''}`} onClick={() => setTab('list')}>📋 Incidents</button>
        <button className={`tab ${tab === 'create' ? 'active' : ''}`} onClick={() => setTab('create')}>➕ Report New</button>
        <button className={`tab ${tab === 'rca' ? 'active' : ''}`} onClick={() => setTab('rca')}>🔬 Root Cause Analysis</button>
      </div>

      {tab === 'list' && (
        <div style={{ display: 'grid', gridTemplateColumns: selectedIncident ? '1fr 420px' : '1fr', gap: 24 }}>
          <div>
            {loading ? (
              <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}><div className="spinner" /></div>
            ) : incidents.length === 0 ? (
              <div className="empty-state"><div className="empty-icon">⚠️</div><h3>No incidents recorded</h3></div>
            ) : (
              <div style={{ display: 'grid', gap: 12 }}>
                {incidents.map((inc: any) => (
                  <div key={inc.id} className="card" style={{ cursor: 'pointer', padding: 16 }} onClick={() => { setSelectedIncident(inc); findSimilar(inc.id); }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                      <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent-indigo)' }}>{inc.incident_id}</span>
                      {severityBadge(inc.severity)}
                      <span className={`badge ${inc.status === 'resolved' ? 'badge-success' : 'badge-warning'}`}>{inc.status}</span>
                    </div>
                    <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 4 }}>{inc.title}</div>
                    <div style={{ display: 'flex', gap: 16, fontSize: 12, color: 'var(--text-muted)' }}>
                      {inc.equipment_name && <span>⚙️ {inc.equipment_name}</span>}
                      {inc.department && <span>🏢 {inc.department}</span>}
                      {inc.downtime_hours > 0 && <span>⏱️ {inc.downtime_hours}h downtime</span>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {selectedIncident && (
            <div className="card animate-slideIn" style={{ height: 'fit-content', maxHeight: '80vh', overflow: 'auto' }}>
              <div className="card-header">
                <div className="card-title">📋 {selectedIncident.incident_id}</div>
                <button className="header-btn" onClick={() => { setSelectedIncident(null); setSimilarResults(null); }} style={{ width: 28, height: 28, fontSize: 12 }}>✕</button>
              </div>
              <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>{selectedIncident.title}</h3>

              {[
                { label: 'Symptoms', value: selectedIncident.symptoms },
                { label: 'Root Cause', value: selectedIncident.root_cause },
                { label: 'Corrective Action', value: selectedIncident.corrective_action },
                { label: 'Lessons Learned', value: selectedIncident.lessons_learned },
                { label: 'Warning Signs', value: selectedIncident.warning_signs },
              ].filter(f => f.value).map(field => (
                <div key={field.label} style={{ marginBottom: 12 }}>
                  <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 4 }}>{field.label}</div>
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6 }}>{field.value}</div>
                </div>
              ))}

              {similarResults?.similar_incidents?.length > 0 && (
                <div style={{ marginTop: 16 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent-amber)', marginBottom: 8 }}>🔗 SIMILAR INCIDENTS</div>
                  {similarResults.similar_incidents.map((sim: any, i: number) => (
                    <div key={i} style={{ padding: '10px 12px', background: 'var(--bg-glass)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)', marginBottom: 8 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                        <span style={{ fontSize: 13, fontWeight: 600 }}>{sim.incident?.title || 'Unknown'}</span>
                        <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--accent-amber)' }}>{sim.similarity_score}%</span>
                      </div>
                      {sim.matching_factors?.length > 0 && (
                        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                          {sim.matching_factors.map((f: string, j: number) => (
                            <span key={j} className="badge badge-info" style={{ fontSize: 9 }}>{f}</span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {tab === 'create' && (
        <div className="card" style={{ maxWidth: 700 }}>
          <div className="card-title" style={{ marginBottom: 20 }}>Report New Incident</div>
          <div className="data-grid-2" style={{ gap: 16 }}>
            <div className="input-group"><label className="input-label">Title</label><input className="input" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="Incident title" /></div>
            <div className="input-group"><label className="input-label">Severity</label><select className="input" value={form.severity} onChange={e => setForm({ ...form, severity: e.target.value })}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option></select></div>
            <div className="input-group"><label className="input-label">Equipment ID</label><input className="input" value={form.equipment_id} onChange={e => setForm({ ...form, equipment_id: e.target.value })} placeholder="e.g. P-101" /></div>
            <div className="input-group"><label className="input-label">Equipment Name</label><input className="input" value={form.equipment_name} onChange={e => setForm({ ...form, equipment_name: e.target.value })} placeholder="e.g. Centrifugal Pump" /></div>
            <div className="input-group"><label className="input-label">Department</label><input className="input" value={form.department} onChange={e => setForm({ ...form, department: e.target.value })} /></div>
            <div className="input-group"><label className="input-label">Downtime (hours)</label><input className="input" type="number" value={form.downtime_hours} onChange={e => setForm({ ...form, downtime_hours: parseInt(e.target.value) || 0 })} /></div>
          </div>
          <div className="input-group"><label className="input-label">Symptoms</label><textarea className="input" value={form.symptoms} onChange={e => setForm({ ...form, symptoms: e.target.value })} /></div>
          <div className="input-group"><label className="input-label">Description</label><textarea className="input" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></div>
          <div className="input-group"><label className="input-label">Root Cause</label><textarea className="input" value={form.root_cause} onChange={e => setForm({ ...form, root_cause: e.target.value })} /></div>
          <div className="input-group"><label className="input-label">Corrective Action</label><textarea className="input" value={form.corrective_action} onChange={e => setForm({ ...form, corrective_action: e.target.value })} /></div>
          <div className="input-group"><label className="input-label">Lessons Learned</label><textarea className="input" value={form.lessons_learned} onChange={e => setForm({ ...form, lessons_learned: e.target.value })} /></div>
          <button className="btn btn-primary" onClick={createIncident}>📝 Submit Incident Report</button>
        </div>
      )}

      {tab === 'rca' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
          <div className="card">
            <div className="card-title" style={{ marginBottom: 20 }}>🔬 Root Cause Analysis Input</div>
            <div className="input-group"><label className="input-label">Incident Description</label><textarea className="input" value={rcaForm.description} onChange={e => setRcaForm({ ...rcaForm, description: e.target.value })} placeholder="Describe the incident in detail" /></div>
            <div className="input-group"><label className="input-label">Equipment ID</label><input className="input" value={rcaForm.equipment_id} onChange={e => setRcaForm({ ...rcaForm, equipment_id: e.target.value })} placeholder="e.g. P-101" /></div>
            <div className="input-group"><label className="input-label">Symptoms</label><textarea className="input" value={rcaForm.symptoms} onChange={e => setRcaForm({ ...rcaForm, symptoms: e.target.value })} placeholder="Observed symptoms" /></div>
            <button className="btn btn-primary" onClick={runRCA} disabled={rcaLoading || !rcaForm.description}>
              {rcaLoading ? <span className="spinner" style={{ width: 18, height: 18, borderWidth: 2 }} /> : '🔬'} Analyze Root Cause
            </button>
          </div>

          <div className="card">
            <div className="card-title" style={{ marginBottom: 20 }}>📊 Analysis Results</div>
            {rcaResult ? (
              <div style={{ display: 'grid', gap: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)' }}>Risk Level:</span>
                  {severityBadge(rcaResult.risk_level)}
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginLeft: 8 }}>Confidence:</span>
                  <span style={{ fontWeight: 800, color: 'var(--accent-indigo)' }}>{Math.round((rcaResult.confidence || 0) * 100)}%</span>
                </div>

                {rcaResult.likely_causes?.length > 0 && (
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8 }}>LIKELY CAUSES</div>
                    {rcaResult.likely_causes.map((cause: any, i: number) => (
                      <div key={i} style={{ padding: '12px', background: 'var(--bg-glass)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)', marginBottom: 8 }}>
                        <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 4 }}>{cause.cause}</div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <div className="confidence-bar" style={{ width: 100, height: 4 }}>
                            <div className="confidence-bar-fill" style={{ width: `${(cause.confidence || 0) * 100}%`, background: 'var(--accent-indigo)' }} />
                          </div>
                          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{Math.round((cause.confidence || 0) * 100)}%</span>
                        </div>
                        {cause.reasoning && <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6 }}>{cause.reasoning}</div>}
                      </div>
                    ))}
                  </div>
                )}

                {rcaResult.recommended_actions?.length > 0 && (
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8 }}>RECOMMENDED ACTIONS</div>
                    {rcaResult.recommended_actions.map((action: string, i: number) => (
                      <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 0', borderBottom: '1px solid var(--border-primary)', fontSize: 13 }}>
                        <span style={{ color: 'var(--accent-emerald)' }}>✓</span> {action}
                      </div>
                    ))}
                  </div>
                )}

                {rcaResult.reasoning && (
                  <div style={{ padding: '12px', background: 'var(--bg-glass)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)' }}>
                    <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 4 }}>REASONING</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>{rcaResult.reasoning}</div>
                  </div>
                )}
              </div>
            ) : (
              <div className="empty-state" style={{ padding: 30 }}>
                <div className="empty-icon" style={{ fontSize: 40 }}>🔬</div>
                <h3 style={{ fontSize: 14 }}>Enter incident details and run analysis</h3>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
