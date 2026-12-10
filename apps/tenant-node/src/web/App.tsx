import React, { Suspense, lazy, useEffect, useState } from 'react';
import { LicenseProvider } from '@chth/auth-sdk/react';
import type { BusinessSettings, LicenseEvaluation } from '@chth/types';
import { apiJson, currentSurface } from './offline.ts';

const PublicSurface = lazy(() => import('./surfaces/public/PublicSurface.tsx'));
const DeskSurface = lazy(() => import('./surfaces/desk/DeskSurface.tsx'));
const AdminSurface = lazy(() => import('./surfaces/admin/AdminSurface.tsx'));

export default function App() {
  const surface = currentSurface();
  const [license, setLicense] = useState<LicenseEvaluation>({ state: 'missing', payload: null });
  const [settings, setSettings] = useState<BusinessSettings | null>(null);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      return localStorage.getItem('chth_theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.classList.toggle('light', theme === 'light');
    try {
      localStorage.setItem('chth_theme', theme);
    } catch { /* ignore */ }
  }, [theme]);

  useEffect(() => {
    void apiJson<LicenseEvaluation>('/api/license')
      .then(setLicense)
      .catch(() => {});
    void apiJson<{ data: BusinessSettings | null }>('/api/settings')
      .then((res) => {
        if (res.data) {
          setSettings(res.data);
          document.title =
            surface === 'admin'
              ? `${res.data.business_name} · Admin`
              : surface === 'desk'
                ? `${res.data.business_name} · Daily`
                : res.data.business_name;
        }
      })
      .catch(() => {});
  }, [surface]);

  const toggleTheme = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'));

  const loadingFallback = (
    <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', opacity: 0.7 }}>
      Loading CHTH Business OS…
    </div>
  );

  return (
    <LicenseProvider evaluation={license}>
      <Suspense fallback={loadingFallback}>
        {surface === 'admin' ? (
          <AdminSurface settings={settings} onSettingsChange={setSettings} theme={theme} onToggleTheme={toggleTheme} />
        ) : surface === 'desk' ? (
          <DeskSurface settings={settings} theme={theme} onToggleTheme={toggleTheme} />
        ) : (
          <PublicSurface settings={settings} theme={theme} onToggleTheme={toggleTheme} />
        )}
      </Suspense>
    </LicenseProvider>
  );
}
