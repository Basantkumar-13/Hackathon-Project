import { useState } from 'react';
import { useAuth } from '../lib/store';

export default function Login() {
  const { login, register } = useAuth();
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState('engineer');
  const [department, setDepartment] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (isRegister) {
        await register({ email, password, name, role, department });
      } else {
        await login(email, password);
      }
    } catch (err: any) {
      setError(err.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-container">
      <div className="login-card animate-scaleIn">
        <div className="login-logo">⚙</div>
        <h2 style={{ textAlign: 'center', fontSize: 24, fontWeight: 800, marginBottom: 6, letterSpacing: '-0.02em' }}>
          OpsMind AI
        </h2>
        <p style={{ textAlign: 'center', fontSize: 13, color: 'var(--text-muted)', marginBottom: 32 }}>
          Industrial Knowledge Intelligence Platform
        </p>

        <div className="tab-bar">
          <button className={`tab ${!isRegister ? 'active' : ''}`} onClick={() => setIsRegister(false)}>Sign In</button>
          <button className={`tab ${isRegister ? 'active' : ''}`} onClick={() => setIsRegister(true)}>Register</button>
        </div>

        {error && (
          <div style={{ background: 'rgba(244, 63, 94, 0.1)', border: '1px solid rgba(244, 63, 94, 0.3)', borderRadius: 'var(--radius-md)', padding: '10px 14px', marginBottom: 18, fontSize: 13, color: 'var(--accent-rose)' }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {isRegister && (
            <div className="input-group">
              <label className="input-label">Full Name</label>
              <input className="input" value={name} onChange={e => setName(e.target.value)} placeholder="Enter your name" required />
            </div>
          )}

          <div className="input-group">
            <label className="input-label">Email</label>
            <input className="input" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="your@email.com" required />
          </div>

          <div className="input-group">
            <label className="input-label">Password</label>
            <input className="input" type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" required />
          </div>

          {isRegister && (
            <>
              <div className="input-group">
                <label className="input-label">Role</label>
                <select className="input" value={role} onChange={e => setRole(e.target.value)}>
                  <option value="engineer">Engineer</option>
                  <option value="operator">Operator</option>
                  <option value="viewer">Viewer</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div className="input-group">
                <label className="input-label">Department</label>
                <input className="input" value={department} onChange={e => setDepartment(e.target.value)} placeholder="e.g. Maintenance, Operations" />
              </div>
            </>
          )}

          <button className="btn btn-primary" type="submit" disabled={loading} style={{ width: '100%', marginTop: 8, height: 46 }}>
            {loading ? <span className="spinner" style={{ width: 20, height: 20, borderWidth: 2 }} /> : (isRegister ? 'Create Account' : 'Sign In')}
          </button>
        </form>
      </div>
    </div>
  );
}
