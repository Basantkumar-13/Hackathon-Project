import { useState, useEffect } from 'react';
import { api } from '../lib/api';

export default function Dashboard() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.analytics.summary()
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}><div className="spinner" /></div>;
  }

  const stats = [
    { icon: '📄', label: 'Documents Processed', value: data?.documents_processed || 0, color: 'var(--accent-indigo)', bg: 'rgba(99, 102, 241, 0.12)' },
    { icon: '🔍', label: 'Entities Extracted', value: data?.entities_extracted || 0, color: 'var(--accent-cyan)', bg: 'rgba(6, 182, 212, 0.12)' },
    { icon: '⚙️', label: 'Total Assets', value: data?.total_assets || 0, color: 'var(--accent-emerald)', bg: 'rgba(16, 185, 129, 0.12)' },
    { icon: '⚠️', label: 'Total Incidents', value: data?.total_incidents || 0, color: 'var(--accent-amber)', bg: 'rgba(245, 158, 11, 0.12)' },
    { icon: '🛡️', label: 'Compliance Gaps', value: data?.compliance_gaps || 0, color: 'var(--accent-rose)', bg: 'rgba(244, 63, 94, 0.12)' },
    { icon: '📊', label: 'Compliance Score', value: `${data?.compliance_score || 0}%`, color: 'var(--accent-violet)', bg: 'rgba(139, 92, 246, 0.12)' },
    { icon: '🧠', label: 'Knowledge Freshness', value: `${data?.knowledge_freshness || 0}%`, color: 'var(--accent-cyan)', bg: 'rgba(6, 182, 212, 0.12)' },
    { icon: '🎯', label: 'Operational Risk', value: (data?.operational_risk || 'low').toUpperCase(), color: data?.operational_risk === 'high' ? 'var(--accent-rose)' : 'var(--accent-emerald)', bg: data?.operational_risk === 'high' ? 'rgba(244, 63, 94, 0.12)' : 'rgba(16, 185, 129, 0.12)' },
  ];

  return (
    <div>
      <div className="stat-grid">
        {stats.map((stat, i) => (
          <div className="stat-card animate-fadeIn" key={stat.label} style={{ animationDelay: `${i * 50}ms` }}>
            <div className="stat-icon" style={{ background: stat.bg, color: stat.color }}>
              {stat.icon}
            </div>
            <div className="stat-value" style={{ color: stat.color }}>{stat.value}</div>
            <div className="stat-label">{stat.label}</div>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
        <div className="card">
          <div className="card-header">
            <div className="card-title">🔧 Most Failing Equipment</div>
          </div>
          {data?.most_failing_equipment?.length > 0 ? (
            <div style={{ display: 'grid', gap: 10 }}>
              {data.most_failing_equipment.map((item: any, i: number) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', background: 'var(--bg-glass)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)' }}>
                  <span style={{ fontWeight: 600, fontSize: 14 }}>{item.equipment}</span>
                  <span className="badge badge-danger">{item.count} failures</span>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ color: 'var(--text-muted)', fontSize: 14, textAlign: 'center', padding: 30 }}>No failure data available</div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <div className="card-title">🔄 Repeated Failures</div>
          </div>
          {data?.repeated_failures?.length > 0 ? (
            <div style={{ display: 'grid', gap: 10 }}>
              {data.repeated_failures.map((item: any, i: number) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', background: 'var(--bg-glass)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)' }}>
                  <span style={{ fontWeight: 500, fontSize: 13, flex: 1, marginRight: 12 }}>{item.cause}</span>
                  <span className="badge badge-warning">{item.count}x</span>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ color: 'var(--text-muted)', fontSize: 14, textAlign: 'center', padding: 30 }}>No repeated failures detected</div>
          )}
        </div>
      </div>

      {data?.recent_activity?.length > 0 && (
        <div className="card" style={{ marginTop: 24 }}>
          <div className="card-header">
            <div className="card-title">📋 Recent Activity</div>
          </div>
          <div style={{ display: 'grid', gap: 8 }}>
            {data.recent_activity.slice(0, 8).map((item: any, i: number) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', background: 'var(--bg-glass)', borderRadius: 'var(--radius-md)' }}>
                <span style={{ fontSize: 16 }}>🤖</span>
                <span style={{ flex: 1, fontSize: 13, color: 'var(--text-secondary)' }}>{item.description}</span>
                <span style={{ fontSize: 11, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                  {new Date(item.timestamp).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
