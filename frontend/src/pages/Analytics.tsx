import { useState, useEffect } from 'react';
import { api } from '../lib/api';

export default function Analytics() {
  const [tab, setTab] = useState<'overview' | 'freshness' | 'conflicts' | 'impact' | 'timeline'>('overview');
  const [summary, setSummary] = useState<any>(null);
  const [freshness, setFreshness] = useState<any[]>([]);
  const [conflicts, setConflicts] = useState<any[]>([]);
  const [impactResult, setImpactResult] = useState<any>(null);
  const [timelineData, setTimelineData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [impactEquipment, setImpactEquipment] = useState('P-101');
  const [timelineEquipment, setTimelineEquipment] = useState('P-101');

  useEffect(() => { loadData(); }, [tab]);

  const loadData = async () => {
    setLoading(true);
    try {
      if (tab === 'overview') { const res = await api.analytics.summary(); setSummary(res); }
      else if (tab === 'freshness') { const res = await api.analytics.freshness(); setFreshness(res); }
      else if (tab === 'conflicts') { const res = await api.analytics.conflicts(); setConflicts(res); }
    } catch { }
    setLoading(false);
  };

  const runImpact = async () => {
    setLoading(true);
    try { const res = await api.analytics.impact({ equipment_id: impactEquipment }); setImpactResult(res); } catch { }
    setLoading(false);
  };

  const loadTimeline = async () => {
    setLoading(true);
    try { const res = await api.analytics.timeline(timelineEquipment); setTimelineData(res); } catch { }
    setLoading(false);
  };

  const freshnessColor = (score: number) => {
    if (score > 70) return 'var(--accent-emerald)';
    if (score > 40) return 'var(--accent-amber)';
    return 'var(--accent-rose)';
  };

  return (
    <div>
      <div className="tab-bar">
        <button className={`tab ${tab === 'overview' ? 'active' : ''}`} onClick={() => setTab('overview')}>📊 Overview</button>
        <button className={`tab ${tab === 'freshness' ? 'active' : ''}`} onClick={() => setTab('freshness')}>🕐 Knowledge Freshness</button>
        <button className={`tab ${tab === 'conflicts' ? 'active' : ''}`} onClick={() => setTab('conflicts')}>⚔️ Version Conflicts</button>
        <button className={`tab ${tab === 'impact' ? 'active' : ''}`} onClick={() => setTab('impact')}>💥 Impact Simulator</button>
        <button className={`tab ${tab === 'timeline' ? 'active' : ''}`} onClick={() => setTab('timeline')}>📅 Timeline</button>
      </div>

      {loading && <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}><div className="spinner" /></div>}

      {!loading && tab === 'overview' && summary && (
        <div>
          <div className="stat-grid">
            {[
              { icon: '📄', label: 'Documents', value: summary.documents_processed, color: 'var(--accent-indigo)' },
              { icon: '🔍', label: 'Entities', value: summary.entities_extracted, color: 'var(--accent-cyan)' },
              { icon: '⚙️', label: 'Assets', value: summary.total_assets, color: 'var(--accent-emerald)' },
              { icon: '⚠️', label: 'Incidents', value: summary.total_incidents, color: 'var(--accent-amber)' },
              { icon: '🛡️', label: 'Compliance Score', value: `${summary.compliance_score}%`, color: 'var(--accent-violet)' },
              { icon: '🧠', label: 'Knowledge Freshness', value: `${summary.knowledge_freshness}%`, color: 'var(--accent-cyan)' },
            ].map((s, i) => (
              <div key={i} className="stat-card animate-fadeIn" style={{ animationDelay: `${i * 50}ms` }}>
                <div className="stat-icon" style={{ background: s.color + '20', color: s.color }}>{s.icon}</div>
                <div className="stat-value" style={{ color: s.color }}>{s.value}</div>
                <div className="stat-label">{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {!loading && tab === 'freshness' && (
        <div className="card">
          <div className="card-header"><div className="card-title">🕐 Knowledge Freshness Scores</div></div>
          {freshness.length === 0 ? (
            <div className="empty-state"><div className="empty-icon">🕐</div><h3>No freshness data</h3><p>Process documents to track knowledge decay</p></div>
          ) : (
            <div style={{ display: 'grid', gap: 10 }}>
              {freshness.map((item: any, i: number) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '12px 16px', background: 'var(--bg-glass)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)' }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{item.document}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{item.days_old} days old</div>
                  </div>
                  <div style={{ width: 120 }}>
                    <div className="confidence-bar"><div className="confidence-bar-fill" style={{ width: `${item.score}%`, background: freshnessColor(item.score) }} /></div>
                  </div>
                  <span style={{ fontSize: 14, fontWeight: 800, color: freshnessColor(item.score), minWidth: 45, textAlign: 'right' }}>{item.score}%</span>
                  <span className={`badge ${item.flag === 'fresh' ? 'badge-success' : item.flag === 'aging' ? 'badge-warning' : 'badge-danger'}`}>{item.flag}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {!loading && tab === 'conflicts' && (
        <div className="card">
          <div className="card-header"><div className="card-title">⚔️ Version Conflicts</div></div>
          {conflicts.length === 0 ? (
            <div className="empty-state"><div className="empty-icon">✅</div><h3>No version conflicts detected</h3></div>
          ) : (
            <div style={{ display: 'grid', gap: 12 }}>
              {conflicts.map((conflict: any, i: number) => (
                <div key={i} style={{ padding: '16px', background: 'var(--bg-glass)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)', borderLeft: '3px solid var(--accent-amber)' }}>
                  <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 8 }}>⚔️ {conflict.base_name}</div>
                  <div style={{ display: 'grid', gap: 6 }}>
                    {conflict.versions?.map((v: any, j: number) => (
                      <div key={j} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
                        <span className={`badge ${v.status === 'current' ? 'badge-success' : 'badge-warning'}`}>{v.status}</span>
                        <span>{v.filename}</span>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 'auto' }}>{new Date(v.uploaded_at).toLocaleDateString()}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {!loading && tab === 'impact' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
          <div className="card">
            <div className="card-title" style={{ marginBottom: 16 }}>💥 Impact Simulator</div>
            <div className="input-group"><label className="input-label">Equipment ID</label><input className="input" value={impactEquipment} onChange={e => setImpactEquipment(e.target.value)} placeholder="e.g. P-101" /></div>
            <button className="btn btn-primary" onClick={runImpact}>🔮 Simulate Failure Impact</button>
          </div>
          <div className="card">
            {impactResult ? (
              <div style={{ display: 'grid', gap: 14 }}>
                <div><span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)' }}>EQUIPMENT</span><div style={{ fontSize: 18, fontWeight: 800 }}>{impactResult.equipment_id}</div></div>
                <div><span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)' }}>RISK LEVEL</span><div><span className={`badge ${impactResult.operational_risk === 'high' ? 'badge-danger' : impactResult.operational_risk === 'medium' ? 'badge-warning' : 'badge-success'}`}>{impactResult.operational_risk}</span></div></div>
                <div><span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)' }}>EST. DOWNTIME</span><div style={{ fontSize: 24, fontWeight: 800, color: 'var(--accent-amber)' }}>{impactResult.estimated_downtime_hours}h</div></div>
                <div><span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)' }}>PRODUCTION IMPACT</span><div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{impactResult.production_impact}</div></div>
                {impactResult.suggested_preventive_actions?.map((a: string, i: number) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}><span style={{ color: 'var(--accent-emerald)' }}>✓</span>{a}</div>
                ))}
              </div>
            ) : (
              <div className="empty-state" style={{ padding: 30 }}><div className="empty-icon" style={{ fontSize: 40 }}>💥</div><h3 style={{ fontSize: 14 }}>Select equipment to simulate</h3></div>
            )}
          </div>
        </div>
      )}

      {!loading && tab === 'timeline' && (
        <div className="card">
          <div style={{ display: 'flex', gap: 12, marginBottom: 20 }}>
            <input className="input" value={timelineEquipment} onChange={e => setTimelineEquipment(e.target.value)} placeholder="Equipment ID" style={{ maxWidth: 200 }} />
            <button className="btn btn-primary btn-sm" onClick={loadTimeline}>📅 Generate Timeline</button>
          </div>
          {timelineData ? (
            <div className="timeline">
              {timelineData.events?.length > 0 ? timelineData.events.map((event: any, i: number) => (
                <div key={i} className="timeline-item animate-fadeIn" style={{ animationDelay: `${i * 100}ms` }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <span className="badge badge-primary">{event.event_type.replace('_', ' ')}</span>
                    {event.severity && <span className={`badge ${event.severity === 'critical' ? 'badge-danger' : 'badge-warning'}`}>{event.severity}</span>}
                    <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 'auto' }}>{new Date(event.date).toLocaleDateString()}</span>
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>{event.title}</div>
                  {event.description && <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{event.description.slice(0, 200)}</div>}
                </div>
              )) : (
                <div className="empty-state" style={{ padding: 30 }}><h3 style={{ fontSize: 14 }}>No events found for this equipment</h3></div>
              )}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
