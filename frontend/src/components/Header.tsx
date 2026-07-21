import { useTheme } from '../lib/store';

interface HeaderProps {
  title: string;
  subtitle: string;
  onMenuClick: () => void;
}

export default function Header({ title, subtitle, onMenuClick }: HeaderProps) {
  const { theme, toggle } = useTheme();

  return (
    <header className="header">
      <div className="header-left">
        <button className="header-btn" onClick={onMenuClick} style={{ display: 'none' }} id="menu-toggle">
          ☰
        </button>
        <div>
          <div className="header-title">{title}</div>
          <div className="header-subtitle">{subtitle}</div>
        </div>
      </div>
      <div className="header-right">
        <button className="header-btn" onClick={toggle} title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}>
          {theme === 'dark' ? '☀️' : '🌙'}
        </button>
        <button className="header-btn" title="Notifications">
          🔔
        </button>
      </div>
    </header>
  );
}
