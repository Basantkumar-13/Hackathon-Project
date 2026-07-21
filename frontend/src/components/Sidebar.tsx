import { useAuth } from '../lib/store';

interface SidebarProps {
  currentPage: string;
  onNavigate: (page: string) => void;
  isOpen: boolean;
}

const navSections = [
  {
    title: 'Overview',
    items: [
      { id: 'dashboard', icon: '📊', label: 'Dashboard' },
    ]
  },
  {
    title: 'Intelligence',
    items: [
      { id: 'documents', icon: '📄', label: 'Documents' },
      { id: 'knowledge-graph', icon: '🔗', label: 'Knowledge Graph' },
      { id: 'copilot', icon: '🤖', label: 'AI Copilot' },
    ]
  },
  {
    title: 'Operations',
    items: [
      { id: 'compliance', icon: '✅', label: 'Compliance' },
      { id: 'incidents', icon: '⚠️', label: 'Incidents & RCA' },
      { id: 'memory', icon: '🧠', label: 'Knowledge Memory' },
    ]
  },
  {
    title: 'Insights',
    items: [
      { id: 'analytics', icon: '📈', label: 'Analytics' },
    ]
  }
];

export default function Sidebar({ currentPage, onNavigate, isOpen }: SidebarProps) {
  const { user, logout } = useAuth();

  return (
    <aside className={`sidebar ${isOpen ? 'open' : ''}`}>
      <div className="sidebar-header">
        <div className="sidebar-logo">⚙</div>
        <div className="sidebar-brand">
          <h1>OpsMind AI</h1>
          <p>Operations Brain</p>
        </div>
      </div>

      <nav className="sidebar-nav">
        {navSections.map(section => (
          <div className="nav-section" key={section.title}>
            <div className="nav-section-title">{section.title}</div>
            {section.items.map(item => (
              <div
                key={item.id}
                className={`nav-item ${currentPage === item.id ? 'active' : ''}`}
                onClick={() => onNavigate(item.id)}
              >
                <span className="nav-icon">{item.icon}</span>
                <span>{item.label}</span>
              </div>
            ))}
          </div>
        ))}
      </nav>

      <div style={{ padding: '16px 12px', borderTop: '1px solid var(--border-primary)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 12px' }}>
          <div style={{
            width: 36, height: 36, borderRadius: '50%',
            background: 'var(--gradient-primary)', display: 'flex',
            alignItems: 'center', justifyContent: 'center',
            fontSize: 14, fontWeight: 700, color: 'white'
          }}>
            {user?.name?.charAt(0) || 'U'}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {user?.name}
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'capitalize' }}>
              {user?.role} • {user?.department}
            </div>
          </div>
          <button onClick={logout} className="header-btn" title="Logout" style={{ width: 32, height: 32, fontSize: 14 }}>
            🚪
          </button>
        </div>
      </div>
    </aside>
  );
}
