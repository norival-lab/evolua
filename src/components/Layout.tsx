import type { ReactNode } from 'react';
import {
  Activity,
  History,
  Home,
  PlusCircle,
  Settings,
  ArrowLeft
} from 'lucide-react';

export type AppTab = 'dashboard' | 'register' | 'evolution' | 'history';

interface LayoutProps {
  appName: string;
  activeTab: AppTab;
  isSettingsOpen: boolean;
  onSelectTab: (tab: AppTab) => void;
  onToggleSettings: () => void;
  children: ReactNode;
}

const NAV_ITEMS: Array<{ id: AppTab; label: string; icon: typeof Home }> = [
  { id: 'dashboard', label: 'Início', icon: Home },
  { id: 'register', label: 'Registrar', icon: PlusCircle },
  { id: 'evolution', label: 'Evolução', icon: Activity },
  { id: 'history', label: 'Histórico', icon: History }
];

export function Layout({
  appName,
  activeTab,
  isSettingsOpen,
  onSelectTab,
  onToggleSettings,
  children
}: LayoutProps) {
  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header-inner">
          <div className="app-brand">
            <span className="app-brand-dot" aria-hidden="true" />
            <span>{appName.trim() || 'EVOLUA'}</span>
          </div>

          <button
            type="button"
            className={`icon-btn ${isSettingsOpen ? 'active' : ''}`}
            onClick={onToggleSettings}
            aria-label={isSettingsOpen ? 'Voltar ao painel' : 'Configurações e backups'}
            title={isSettingsOpen ? 'Voltar' : 'Configurações e backups'}
          >
            {isSettingsOpen ? <ArrowLeft size={20} /> : <Settings size={20} />}
          </button>
        </div>
      </header>

      <main className="app-main">{children}</main>

      <nav className="bottom-nav" aria-label="Navegação principal">
        <div className="bottom-nav-inner">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const isActive = !isSettingsOpen && activeTab === id;
            return (
              <button
                key={id}
                type="button"
                className={`nav-item ${isActive ? 'active' : ''}`}
                onClick={() => onSelectTab(id)}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon size={20} strokeWidth={isActive ? 2.2 : 1.8} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
