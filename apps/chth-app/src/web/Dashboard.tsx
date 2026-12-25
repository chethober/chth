import React, { useState } from 'react';
import {
  KitButton,
  KitEmptyState,
  KitField,
  KitSegmented,
  WorkspaceShell,
  toast,
  useLocale,
  useTranslator,
} from '@chth/ui';
import { Globe, LayoutDashboard, Link2 } from 'lucide-react';
import { APP_STRINGS } from './i18n.ts';
import { applyTheme, readTheme } from './theme.ts';

export function Dashboard({
  me,
  unauth,
  selectedTenantId,
  onStartNew,
  onBackLanding,
}: {
  me: Record<string, any> | null;
  unauth: boolean;
  selectedTenantId: string;
  onStartNew: () => void;
  onBackLanding: () => void;
}) {
  const { locale } = useLocale();
  const t = useTranslator(APP_STRINGS);

  const [tab, setTab] = useState<'tenants' | 'domains' | 'links'>('tenants');
  const [domainInput, setDomainInput] = useState('');
  const [theme, setTheme] = useState<'light' | 'dark'>(readTheme);

  if (unauth) {
    return (
      <div className="chth-wrap" style={{ paddingBlock: 'var(--chth-space-56)', maxWidth: '34rem' }}>
        <div className="bento-tile">
          <h1 className="chth-display" style={{ margin: 0, fontSize: 'var(--chth-type-2xl)' }}>{t('Sign in to continue')}</h1>
          <p className="bento-tile__desc">{t('Authenticate with your CHTH ID account to deploy or manage tenant nodes.')}</p>
          <div className="chth-cta-row">
            <KitButton
              locale={locale}
              variant="solid"
              tone="accent"
              label={t('Sign in with CHTH ID')}
              onClick={() => { window.location.href = '/api/auth/chth/start'; }}
            />
            <KitButton locale={locale} variant="ghost" label={t('Back to landing')} onClick={onBackLanding} />
          </div>
        </div>
      </div>
    );
  }

  const tenants = (me?.tenants ?? []) as Record<string, any>[];

  return (
    <WorkspaceShell
      kind={t('Control Plane')}
      businessName={me?.account?.name || 'CHTH'}
      nav={[
        { id: 'tenants', label: t('My Nodes & Modules'), icon: LayoutDashboard },
        { id: 'domains', label: t('Custom Domains'), icon: Globe },
        { id: 'links', label: t('Smart QR Links'), icon: Link2 },
      ]}
      active={tab}
      onNavigate={setTab}
      theme={theme}
      onToggleTheme={() => {
        const next = theme === 'dark' ? 'light' : 'dark';
        applyTheme(next);
        setTheme(next);
      }}
      onSignOut={() => {
        void fetch('/api/auth/logout', { method: 'POST' }).then(() => onBackLanding());
      }}
    >
    <div className="chth-wrap" style={{ paddingBlock: 'var(--chth-space-32)', display: 'grid', gap: 'var(--chth-space-20)' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <div>
          <span className="chth-kicker">{me?.account?.name || 'CHTH.app'}</span>
          <h1 className="chth-display" style={{ margin: '6px 0 0', fontSize: 'var(--chth-type-2xl)' }}>{t('Control Plane')}</h1>
        </div>
        <div className="chth-cta-row">
          <KitButton locale={locale} variant="solid" tone="accent" size="sm" label={t('Launch your node')} onClick={onStartNew} />
          <KitButton
            locale={locale}
            variant="ghost"
            size="sm"
            label={t('Sign out')}
            onClick={() => {
              void fetch('/api/auth/logout', { method: 'POST' }).then(() => onBackLanding());
            }}
          />
        </div>
      </div>

      <KitSegmented
        locale={locale}
        name="dash-tab"
        label={t('Control Plane')}
        value={tab}
        options={[
          { value: 'tenants', label: t('My Nodes & Modules') },
          { value: 'domains', label: t('Custom Domains') },
          { value: 'links', label: t('Smart QR Links') },
        ]}
        onChange={(v) => setTab(v as 'tenants' | 'domains' | 'links')}
      />

      {tab === 'tenants' && (
        tenants.length === 0 ? (
          <div className="bento-tile">
            <KitEmptyState
              locale={locale}
              title={t('No tenant nodes yet')}
              text={t('Launch your first Business OS Worker to see it listed here.')}
              action={{ label: t('Launch your node'), href: '/onboarding' }}
            />
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 'var(--chth-space-12)' }}>
            {tenants.map((item) => (
              <div className="bento-tile" key={item.id}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                  <div>
                    <h3 style={{ margin: 0 }}>{item.name}</h3>
                    <span className="bento-tile__desc" style={{ fontFamily: 'var(--mono)' }}>{item.vertical} · {item.url || item.script_name}</span>
                  </div>
                  <span style={{ color: 'var(--chth-success-text)', fontWeight: 700, fontSize: 'var(--chth-type-xs)' }}>{item.status}</span>
                </div>
                <div className="chth-cta-row" style={{ fontFamily: 'var(--mono)', fontSize: 'var(--chth-type-xs)' }}>
                  {item.url && <a href={item.url} target="_blank" rel="noreferrer">/</a>}
                  {item.desk_url && <a href={item.desk_url} target="_blank" rel="noreferrer">/desk</a>}
                  {item.admin_url && <a href={item.admin_url} target="_blank" rel="noreferrer">/admin</a>}
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {tab === 'domains' && (
        <div className="bento-tile" style={{ maxWidth: '34rem' }}>
          <h3>{t('Custom Domains')}</h3>
          <KitField
            locale={locale}
            name="attach_domain"
            label={t('Custom Domain (optional)')}
            placeholder="store.example.com"
            value={domainInput}
            onChange={setDomainInput}
          />
          <div>
            <KitButton
              locale={locale}
              variant="solid"
              tone="accent"
              disabled={!selectedTenantId || !domainInput}
              label={t('Attach domain')}
              onClick={() => {
                void fetch(`/api/tenants/${selectedTenantId}/domain`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ customDomain: domainInput }),
                }).then(() => toast.success('Domain request sent'));
              }}
            />
          </div>
        </div>
      )}

      {tab === 'links' && (
        <div className="bento-tile">
          <h3>{t('Smart QR Links')}</h3>
          <p className="bento-tile__desc">/l/...</p>
        </div>
      )}

    </div>
    </WorkspaceShell>
  );
}
