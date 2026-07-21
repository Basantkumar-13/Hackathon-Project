import { useState, useEffect } from 'react';
import { api } from '../lib/api';

export default function Memory() {
  const [tab, setTab] = useState<'operational' | 'tribal'>('operational');
  const [memories, setMemories] = useState<any[]>([]);
  const [tribalEntries, setTribalEntries] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [showForm, setShowForm] = useState(false);

  const [memForm, setMemForm] = useState({ memory_type: 'observation', equipment_id: '', equipment_name: '', title: '', description: '', context: '', outcome: '', tags: [] as string[] });
  const [tribalForm, setTribalForm] = useState({ equipment_id: '', equipment_name: '', title: '', content: '', category: 'tip', department: '', tags: [] as string[] });

  useEffect(() => { loadData(); }, [tab]);

  const loadData = async () => {
    setLoading(true);
    try {
      if (tab === 'operational') {
        const res = await api.memory.listOperational();
        setMemories(res);
      } else {
        const res = await api.memory.listTribal();
        setTribalEntries(res);
      }
    } catch { }
    setLoading(false);
  };

  const search = async () => {
    if (!searchQuery.trim()) { loadData(); return; }
    setLoading(true);
    try {
      if (tab === 'operational') {
        const res = await api.memory.searchOperational(searchQuery);
        setMemories(res.map((r: any) => r.memory));
      } else {
        const res = await api.memory.searchTribal(searchQuery);
        setTribalEntries(res.map((r: any) => r.entry));
      }
    } catch { }
    setLoading(false);
  };

  const submitMemory = async () => {
    try { await api.memory.addOperational(memForm); setShowForm(false); loadData(); } catch { }
  };

  const submitTribal = async () => {
    try { await api.memory.addTribal(tribalForm); setShowForm(false); loadData(); } catch { }
  };

  const typeIcon = (type: string) => {
    const icons: Record<string, string> = { observation: '👁️', trick: '🔧', pattern: '📊', experience: '💡', tip: '💡', warning: '⚠️', note: '📝' };
    return icons[type] || '📋';
  };

  return (
    <div>
      <div className="tab-bar">
        <button className={`tab ${tab === 'operational' ? 'active' : ''}`} onClick={() => setTab('operational')}>🧠 Operational Memory</button>
        <button className={`tab ${tab === 'tribal' ? 'active' : ''}`} onClick={() => setTab('tribal')}>👷 Tribal Knowledge</button>
      </div>

      <div style={{ display: 'flex', gap: 12, marginBottom: 20 }}>
        <input className="input" placeholder={`Search ${tab} knowledge...`} value={searchQuery} onChange={e => setSearchQuery(e.target.value)} onKeyDown={e => e.key === 'Enter' && search()} style={{ maxWidth: 400 }} />
        <button className="btn btn-secondary btn-sm" onClick={search}>🔍 Search</button>
        <button className="btn btn-primary btn-sm" onClick={() => setShowForm(!showForm)} style={{ marginLeft: 'auto' }}>
          ➕ Add {tab === 'operational' ? 'Memory' : 'Knowledge'}
        </button>
      </div>

      {showForm && (
        <div className="card animate-scaleIn" style={{ marginBottom: 20, maxWidth: 600 }}>
          {tab === 'operational' ? (
            <>
              <div className="card-title" style={{ marginBottom: 16 }}>Add Operational Memory</div>
              <div className="data-grid-2" style={{ gap: 12 }}>
                <div className="input-group"><label className="input-label">Type</label><select className="input" value={memForm.memory_type} onChange={e => setMemForm({ ...memForm, memory_type: e.target.value })}><option value="observation">Observation</option><option value="pattern">Pattern</option><option value="trick">Trick</option><option value="experience">Experience</option></select></div>
                <div className="input-group"><label className="input-label">Equipment ID</label><input className="input" value={memForm.equipment_id} onChange={e => setMemForm({ ...memForm, equipment_id: e.target.value })} /></div>
              </div>
              <div className="input-group"><label className="input-label">Title</label><input className="input" value={memForm.title} onChange={e => setMemForm({ ...memForm, title: e.target.value })} /></div>
              <div className="input-group"><label className="input-label">Description</label><textarea className="input" value={memForm.description} onChange={e => setMemForm({ ...memForm, description: e.target.value })} /></div>
              <div className="input-group"><label className="input-label">Context</label><textarea className="input" value={memForm.context} onChange={e => setMemForm({ ...memForm, context: e.target.value })} style={{ minHeight: 60 }} /></div>
              <div className="input-group"><label className="input-label">Outcome</label><textarea className="input" value={memForm.outcome} onChange={e => setMemForm({ ...memForm, outcome: e.target.value })} style={{ minHeight: 60 }} /></div>
              <button className="btn btn-primary" onClick={submitMemory}>💾 Save Memory</button>
            </>
          ) : (
            <>
              <div className="card-title" style={{ marginBottom: 16 }}>Add Tribal Knowledge</div>
              <div className="data-grid-2" style={{ gap: 12 }}>
                <div className="input-group"><label className="input-label">Category</label><select className="input" value={tribalForm.category} onChange={e => setTribalForm({ ...tribalForm, category: e.target.value })}><option value="tip">Tip</option><option value="warning">Warning</option><option value="experience">Experience</option><option value="note">Field Note</option></select></div>
                <div className="input-group"><label className="input-label">Equipment ID</label><input className="input" value={tribalForm.equipment_id} onChange={e => setTribalForm({ ...tribalForm, equipment_id: e.target.value })} /></div>
              </div>
              <div className="input-group"><label className="input-label">Title</label><input className="input" value={tribalForm.title} onChange={e => setTribalForm({ ...tribalForm, title: e.target.value })} /></div>
              <div className="input-group"><label className="input-label">Content</label><textarea className="input" value={tribalForm.content} onChange={e => setTribalForm({ ...tribalForm, content: e.target.value })} placeholder="Share your field knowledge, tips, or warnings..." /></div>
              <div className="input-group"><label className="input-label">Department</label><input className="input" value={tribalForm.department} onChange={e => setTribalForm({ ...tribalForm, department: e.target.value })} /></div>
              <button className="btn btn-primary" onClick={submitTribal}>💾 Save Knowledge</button>
            </>
          )}
        </div>
      )}

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}><div className="spinner" /></div>
      ) : (
        <div style={{ display: 'grid', gap: 12 }}>
          {(tab === 'operational' ? memories : tribalEntries).map((item: any) => (
            <div key={item.id} className="card" style={{ padding: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                <span style={{ fontSize: 20 }}>{typeIcon(item.memory_type || item.category)}</span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 15, fontWeight: 700 }}>{item.title}</div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                    <span className="badge badge-primary">{item.memory_type || item.category}</span>
                    {item.equipment_id && <span className="badge badge-info">⚙️ {item.equipment_id}</span>}
                    <span className="badge badge-warning">{item.source_type === 'field_knowledge' ? '👷 Field' : '📄 Official'}</span>
                    {item.verified && <span className="badge badge-success">✅ Verified</span>}
                  </div>
                </div>
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6 }}>{item.description || item.content}</div>
              {item.context && <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 8, fontStyle: 'italic' }}>Context: {item.context}</div>}
              {item.outcome && <div style={{ fontSize: 12, color: 'var(--accent-emerald)', marginTop: 4 }}>Outcome: {item.outcome}</div>}
            </div>
          ))}
          {(tab === 'operational' ? memories : tribalEntries).length === 0 && (
            <div className="empty-state"><div className="empty-icon">{tab === 'operational' ? '🧠' : '👷'}</div><h3>No {tab} knowledge yet</h3><p>Add entries to build organizational memory</p></div>
          )}
        </div>
      )}
    </div>
  );
}
