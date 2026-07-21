import { useState, useEffect } from 'react';
import { api } from '../lib/api';

export default function Compliance() {
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<any>(null);

  useEffect(() => {
    api.compliance.summary().then(setSummary).catch(() => {});
  }, []);

  const runCheck = async () => {
    setLoading(true);
    try {
      const res = await api.compliance.check();
      setReport(res);
    } catch { }
    setLoading(false);
  };

  const severityBadge = (sev: string) => {
    const map: Record<string, string> = { critical: 'badge-danger', high: 'badge-warning', medium: 'badge-info', low: 'badge-success' };
    return <span className={`badge ${map[sev] || 'badge-info'}`}>{sev}</span>;
  };

  const gapTypeBadge = (type: string) => {
    const labels: Record<string, string> = {
      missing_inspection: '🔍 Missing Inspection',
      expired_certification: '📋 Expired Certification',
      missing_procedure: '📄 Missing Procedure',
      outdated_sop: '⏰ Outdated SOP',
    };
    return labels[type] || type;
  };

  return (
    <div>
      <div style={{ display: 'flex', gap: 16, marginBottom: 24 }}>
        <button className="btn btn-primary" onClick={runCheck} disabled={loading}>
          {loading ? <span className="spinner" style={{ width: 18, height: 18, borderWidth: 2 }} /> : '🛡️'} Run Compliance Check
        </button>
      </div>

      <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: 'rgba(99, 102, 241, 0.12)', color: 'var(--accent-indigo)' }}>📋</div>
          <div className="stat-value">{report?.total_rules || summary?.total_rules || 0}</div>
          <div className="stat-label">Total Rules</div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: 'rgba(16, 185, 129, 0.12)', color: 'var(--accent-emerald)' }}>✅</div>
          <div className="stat-value" style={{ color: 'var(--accent-emerald)' }}>{report?.compliant || summary?.compliant || 0}</div>
          <div className="stat-label">Compliant</div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: 'rgba(244, 63, 94, 0.12)', color: 'var(--accent-rose)' }}>❌</div>
          <div className="stat-value" style={{ color: 'var(--accent-rose)' }}>{report?.gaps || summary?.gaps || 0}</div>
          <div className="stat-label">Gaps Found</div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: 'rgba(139, 92, 246, 0.12)', color: 'var(--accent-violet)' }}>📊</div>
          <div className="stat-value" style={{ color: 'var(--accent-violet)' }}>{report?.compliance_score || summary?.compliance_score || 0}%</div>
          <div className="stat-label">Compliance Score</div>
        </div>
      </div>

      {report?.gap_details?.length > 0 && (
        <div className="card" style={{ marginTop: 8 }}>
          <div className="card-header">
            <div className="card-title">🔍 Compliance Gaps</div>
            <span className="badge badge-danger">{report.gaps} gaps</span>
          </div>
          <div style={{ display: 'grid', gap: 12 }}>
            {report.gap_details.map((gap: any, i: number) => (
              <div key={i} className="animate-fadeIn" style={{
                padding: '16px', background: 'var(--bg-glass)', borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-primary)', borderLeft: `3px solid ${gap.rule?.severity === 'critical' ? 'var(--accent-rose)' : 'var(--accent-amber)'}`,
                animationDelay: `${i * 50}ms`
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                  <span style={{ fontSize: 13, fontWeight: 700 }}>{gap.rule?.rule_code}</span>
                  {severityBadge(gap.rule?.severity || 'medium')}
                  <span className="badge badge-primary">{gap.rule?.regulation}</span>
                </div>
                <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 6 }}>{gap.rule?.title}</div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8 }}>{gap.gap_description}</div>
                <div style={{ display: 'flex', gap: 16, fontSize: 12, color: 'var(--text-muted)' }}>
                  <span>{gapTypeBadge(gap.gap_type)}</span>
                  {gap.next_due && <span>📅 Due: {new Date(gap.next_due).toLocaleDateString()}</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {!report && !loading && (
        <div className="card">
          <div className="empty-state">
            <div className="empty-icon">🛡️</div>
            <h3>Run a compliance check</h3>
            <p>Click the button above to scan your knowledge base against Factory Act, OISD, PESO, and internal SOP requirements</p>
          </div>
        </div>
      )}
    </div>
  );
}
