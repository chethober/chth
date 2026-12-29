import React, { useState } from 'react';
import {
  Badge,
  Button,
  Card,
  ChthIdGate,
  EmptyState,
  Field,
  Input,
  Segmented,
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
      <ChthIdGate
        title={t('Sign in to continue')}
        description={t('Authenticate with your CHTH ID account to deploy or manage tenant nodes.')}
        signInLabel={t('Sign in with CHTH ID')}
        signInHref="/api/auth/chth/start"
        backLabel={t('Back to landing')}
        onBack={onBackLanding}
      />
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
    <div className="chth-wrap" style={{ paddingBlock: 'var(--chth-space-32)', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 'var(--chth-space-20)', minWidth: 0 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <div>
          <span className="chth-kicker">{me?.account?.name || 'CHTH.app'}</span>
          <h1 className="chth-display" style={{ margin: '6px 0 0', fontSize: 'var(--chth-type-2xl)' }}>{t('Control Plane')}</h1>
        </div>
        <div className="chth-cta-row">
          <Button variant="primary" tone="accent" size="sm" onClick={onStartNew}>{t('Launch your node')}</Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              void fetch('/api/auth/logout', { method: 'POST' }).then(() => onBackLanding());
            }}
          >
            {t('Sign out')}
          </Button>
        </div>
      </div>

      <Segmented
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
          <Card>
            <EmptyState
              title={t('No tenant nodes yet')}
              description={t('Launch your first Business OS Worker to see it listed here.')}
              action={<Button variant="primary" tone="accent" href="/onboarding">{t('Launch your node')}</Button>}
            />
          </Card>
        ) : (
          <div style={{ display: 'grid', gap: 'var(--chth-space-12)' }}>
            {tenants.map((item) => (
              <Card
                key={item.id}
                title={item.name}
                description={
                  <span className="chth-truncate-ltr" style={{ display: 'block', fontFamily: 'var(--mono)' }}>
                    {item.vertical} · {item.url || item.script_name}
                  </span>
                }
                actions={<Badge tone={item.status === 'active' ? 'positive' : 'neutral'} dot>{item.status}</Badge>}
              >
                <div className="chth-cta-row" style={{ fontFamily: 'var(--mono)', fontSize: 'var(--chth-type-xs)' }} dir="ltr">
                  {item.url && <Button variant="outline" size="sm" href={item.url} target="_blank" rel="noreferrer">/</Button>}
                  {item.desk_url && <Button variant="outline" size="sm" href={item.desk_url} target="_blank" rel="noreferrer">/desk</Button>}
                  {item.admin_url && <Button variant="outline" size="sm" href={item.admin_url} target="_blank" rel="noreferrer">/admin</Button>}
                </div>
              </Card>
            ))}
          </div>
        )
      )}

      {tab === 'domains' && (
        <Card title={t('Custom Domains')} style={{ maxInlineSize: '34rem' }}>
          <div style={{ display: 'grid', gap: 'var(--chth-space-12)' }}>
            <Field label={t('Custom Domain (optional)')}>
              {(id, describedBy) => (
                <Input
                  id={id}
                  aria-describedby={describedBy}
                  name="attach_domain"
                  dir="ltr"
                  spellCheck={false}
                  autoComplete="off"
                  placeholder="store.example.com"
                  value={domainInput}
                  onChange={(e) => setDomainInput(e.target.value)}
                />
              )}
            </Field>
            <div>
              <Button
                variant="primary"
                tone="accent"
                disabled={!selectedTenantId || !domainInput}
                onClick={() => {
                  void fetch(`/api/tenants/${selectedTenantId}/domain`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ customDomain: domainInput }),
                  }).then(() => toast.success('Domain request sent'));
                }}
              >
                {t('Attach domain')}
              </Button>
            </div>
          </div>
        </Card>
      )}

      {tab === 'links' && (
        <Card title={t('Smart QR Links')}>
          <p className="bento-tile__desc" dir="ltr">/l/...</p>
        </Card>
      )}

    </div>
    </WorkspaceShell>
  );
}
