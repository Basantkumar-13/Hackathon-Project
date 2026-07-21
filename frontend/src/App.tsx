import { useState } from 'react';
import { AuthProvider, useAuth, ThemeProvider } from './lib/store';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Documents from './pages/Documents';
import KnowledgeGraph from './pages/KnowledgeGraph';
import Copilot from './pages/Copilot';
import Compliance from './pages/Compliance';
import Incidents from './pages/Incidents';
import Memory from './pages/Memory';
import Analytics from './pages/Analytics';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import './index.css';

function AppContent() {
  const { user, loading } = useAuth();
  const [currentPage, setCurrentPage] = useState('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: 'var(--bg-primary)' }}>
        <div className="spinner" style={{ width: 48, height: 48 }} />
      </div>
    );
  }

  if (!user) {
    return <Login />;
  }

  const pageMap: Record<string, { component: React.ReactNode; title: string; subtitle: string }> = {
    dashboard: { component: <Dashboard />, title: 'Operations Dashboard', subtitle: 'Real-time operational intelligence overview' },
    documents: { component: <Documents />, title: 'Document Intelligence', subtitle: 'Upload and process industrial documents' },
    'knowledge-graph': { component: <KnowledgeGraph />, title: 'Knowledge Graph', subtitle: 'Interactive knowledge network visualization' },
    copilot: { component: <Copilot />, title: 'AI Copilot', subtitle: 'Industrial operations intelligence assistant' },
    compliance: { component: <Compliance />, title: 'Compliance Intelligence', subtitle: 'Regulatory gap detection and monitoring' },
    incidents: { component: <Incidents />, title: 'Incident Intelligence', subtitle: 'Incident tracking, similarity analysis & RCA' },
    memory: { component: <Memory />, title: 'Knowledge Preservation', subtitle: 'Operational memory and tribal knowledge capture' },
    analytics: { component: <Analytics />, title: 'Analytics & Insights', subtitle: 'Business intelligence and operational metrics' },
  };

  const current = pageMap[currentPage] || pageMap.dashboard;

  return (
    <div className="app-layout">
      <Sidebar currentPage={currentPage} onNavigate={(page) => { setCurrentPage(page); setSidebarOpen(false); }} isOpen={sidebarOpen} />
      <main className="main-content">
        <Header title={current.title} subtitle={current.subtitle} onMenuClick={() => setSidebarOpen(!sidebarOpen)} />
        <div className="page-content animate-fadeIn" key={currentPage}>
          {current.component}
        </div>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </ThemeProvider>
  );
}
