import { useCallback, useEffect, useState } from 'react';
import { Layout, type AppTab } from './components/Layout';
import { Toast, type ToastMessage } from './components/Toast';
import { requestPersistentStorage } from './db/repository';
import { useEvoluaData } from './hooks/useEvoluaData';
import { DashboardPage } from './pages/DashboardPage';
import { EvolutionPage, type EvolutionSubTab } from './pages/EvolutionPage';
import { HistoryPage } from './pages/HistoryPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { RegisterPage } from './pages/RegisterPage';
import { SettingsPage } from './pages/SettingsPage';

export function App() {
  const { settings, measurements, photos, isLoading } = useEvoluaData();
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [evolutionSubTab, setEvolutionSubTab] = useState<EvolutionSubTab>('charts');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    void requestPersistentStorage();
  }, []);

  const showToast = useCallback(
    (text: string, tone: 'positive' | 'danger' | 'neutral' = 'positive') => {
      const id = Date.now();
      setToast({ id, text, tone });
      window.setTimeout(() => {
        setToast((current) => (current?.id === id ? null : current));
      }, 3200);
    },
    []
  );

  if (isLoading || !settings) {
    return (
      <div
        style={{
          minHeight: '100dvh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text-secondary)',
          fontSize: '0.95rem'
        }}
      >
        Carregando dados locais...
      </div>
    );
  }

  if (!settings.onboardingCompleted) {
    return (
      <>
        <OnboardingPage
          settings={settings}
          onCompleted={(msg) => showToast(msg, 'positive')}
        />
        <Toast toast={toast} />
      </>
    );
  }

  return (
    <>
      <Layout
        appName={settings.appName}
        activeTab={activeTab}
        isSettingsOpen={isSettingsOpen}
        onSelectTab={(tab) => {
          setIsSettingsOpen(false);
          if (tab === 'evolution') {
            setEvolutionSubTab('charts');
          }
          setActiveTab(tab);
        }}
        onToggleSettings={() => setIsSettingsOpen((prev) => !prev)}
      >
        {isSettingsOpen ? (
          <SettingsPage
            settings={settings}
            measurements={measurements}
            photos={photos}
            onNotify={showToast}
          />
        ) : activeTab === 'dashboard' ? (
          <DashboardPage
            settings={settings}
            measurements={measurements}
            onGoToRegister={() => setActiveTab('register')}
            onGoToEvolutionStats={() => {
              setEvolutionSubTab('stats');
              setActiveTab('evolution');
            }}
            onGoToSettings={() => setIsSettingsOpen(true)}
          />
        ) : activeTab === 'register' ? (
          <RegisterPage
            measurements={measurements}
            onSaved={(msg) => showToast(msg, 'positive')}
          />
        ) : activeTab === 'evolution' ? (
          <EvolutionPage
            settings={settings}
            measurements={measurements}
            photos={photos}
            initialSubTab={evolutionSubTab}
            onNotify={showToast}
          />
        ) : (
          <HistoryPage measurements={measurements} onNotify={showToast} />
        )}
      </Layout>
      <Toast toast={toast} />
    </>
  );
}

export default App;
