import React, { useEffect, useState } from 'react';
import { Badge, Button, Card, Field, Input, Notice, WorkspaceShell } from '@chth/ui';
import type { BusinessVertical, ModuleId, ModuleMetadata } from '@chth/types';
import { Cloud, CreditCard, Globe, Layers, Link2, Rocket } from 'lucide-react';

interface VerticalPreset {
  id: BusinessVertical;
  name: string;
  tagline: string;
  defaultModules: ModuleId[];
}

export default function App() {
  const path = typeof window !== 'undefined' ? window.location.pathname : '/';
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [verticals, setVerticals] = useState<VerticalPreset[]>([]);
  const [modules, setModules] = useState<ModuleMetadata[]>([]);
  const [me, setMe] = useState<Record<string, any> | null>(null);
  const [unauth, setUnauth] = useState(false);

  // 3-step onboarding wizard state
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [vertical, setVertical] = useState<BusinessVertical>('cafe');
  const [selectedModules, setSelectedModules] = useState<ModuleId[]>(['cafe-menu', 'inventory', 'loyalty']);
  const [businessName, setBusinessName] = useState('');
  const [city, setCity] = useState('');
  const [customDomain, setCustomDomain] = useState('');
  const [cfToken, setCfToken] = useState('');
  const [deployStatus, setDeployStatus] = useState<string | null>(null);

  // Dashboard tabs
  const [tab, setTab] = useState<'tenants' | 'domains' | 'links' | 'billing'>('tenants');
  const [domainInput, setDomainInput] = useState('');
  const [selectedTenantId, setSelectedTenantId] = useState('');

  useEffect(() => {
    void fetch('/api/verticals')
      .then((r) => r.json())
      .then((d: any) => {
        setVerticals(d.verticals ?? []);
        setModules(d.modules ?? []);
      })
      .catch(() => {});

    if (path.startsWith('/dashboard') || path.startsWith('/onboarding')) {
      void fetch('/api/me', { credentials: 'same-origin' })
        .then((r) => (r.status === 401 ? (setUnauth(true), null) : r.json()))
        .then((d: any) => {
          if (d) {
            setMe(d);
            if (d.tenants?.[0]?.id) setSelectedTenantId(d.tenants[0].id);
          }
        })
        .catch(() => {});
    }
  }, [path]);

  // Public Landing Page (/)
  if (!path.startsWith('/dashboard') && !path.startsWith('/onboarding')) {
    return (
      <div style={{ minHeight: '100dvh', maxWidth: 1080, margin: '0 auto', padding: '48px 20px' }}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 48 }}>
          <strong style={{ fontSize: 18 }}>CHTH Business OS</strong>
          <div style={{ display: 'flex', gap: 10 }}>
            <Button variant="secondary" onClick={() => { window.location.href = '/dashboard'; }}>Dashboard</Button>
            <Button onClick={() => { window.location.href = '/onboarding'; }}>Launch Node</Button>
          </div>
        </header>

        <Badge tone="accent">Multi-Vertical BYOC Platform</Badge>
        <h1 style={{ fontSize: 40, fontWeight: 700, margin: '12px 0' }}>
          One modular Business OS. Deployed directly to your own Cloudflare account.
        </h1>
        <p style={{ fontSize: 17, opacity: 0.8, maxWidth: 720, marginBottom: 32 }}>
          Start with Café Menu, Gym Coaching, Booking, Storefront, Inventory BOM, and Loyalty — all running on your own D1, KV, R2, and custom domain.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 14, marginBottom: 32 }}>
          {verticals.map((v) => (
            <Card key={v.id} title={v.name} subtitle={v.tagline}>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {v.defaultModules.map((m) => <Badge key={m} tone="accent">{m}</Badge>)}
                {v.defaultModules.length === 0 && <Badge>Core Engine Only</Badge>}
              </div>
            </Card>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 12 }}>
          <Button size="lg" onClick={() => { window.location.href = '/onboarding'; }}>
            <Rocket width={16} height={16} /> Start 3-Step Onboarding
          </Button>
          <Button size="lg" variant="secondary" onClick={() => { window.location.href = '/api/auth/chth/start'; }}>
            Sign in with CHTH ID
          </Button>
        </div>
      </div>
    );
  }

  if (unauth) {
    return (
      <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 20 }}>
        <Card title="Sign in to CHTH.app" subtitle="Authenticate with your central CHTH ID">
          <Button onClick={() => { window.location.href = '/api/auth/chth/start'; }}>Continue with CHTH ID</Button>
        </Card>
      </div>
    );
  }

  // 3-Step Business Onboarding Wizard (/onboarding)
  if (path.startsWith('/onboarding')) {
    const toggleModule = (id: ModuleId) => {
      setSelectedModules((prev) => (prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]));
    };

    return (
      <div style={{ minHeight: '100dvh', maxWidth: 820, margin: '0 auto', padding: '40px 20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700 }}>Launch Your Business OS Node</h1>
          <Badge tone="accent">Step {step} of 3</Badge>
        </div>

        {step === 1 && (
          <Card title="Step 1: Select Your Business Vertical" subtitle="Presets configure your catalog & recommended modules">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10, marginBottom: 16 }}>
              {verticals.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => { setVertical(v.id); setSelectedModules(v.defaultModules); }}
                  style={{
                    textAlign: 'left',
                    padding: 12,
                    borderRadius: 10,
                    border: vertical === v.id ? '2px solid var(--chth-accent, #f59e0b)' : '1px solid var(--chth-line)',
                    background: 'transparent',
                    color: 'inherit',
                    cursor: 'pointer',
                  }}
                >
                  <strong>{v.name}</strong>
                  <p style={{ fontSize: 12, opacity: 0.75, margin: '4px 0 0' }}>{v.tagline}</p>
                </button>
              ))}
            </div>
            <Button onClick={() => setStep(2)}>Continue to Module Customization</Button>
          </Card>
        )}

        {step === 2 && (
          <Card title="Step 2: Customize Plug-and-Play Modules" subtitle="Gated cryptographically via Ed25519 LICENSE_JWT">
            <div style={{ display: 'grid', gap: 8, marginBottom: 16 }}>
              {modules.map((m) => {
                const checked = selectedModules.includes(m.id);
                return (
                  <label
                    key={m.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: 10,
                      borderRadius: 8,
                      border: '1px solid var(--chth-line)',
                      cursor: 'pointer',
                    }}
                  >
                    <span>
                      <strong>{m.name}</strong>
                      <span style={{ display: 'block', fontSize: 12, opacity: 0.75 }}>{m.description}</span>
                    </span>
                    <input type="checkbox" checked={checked} onChange={() => toggleModule(m.id)} />
                  </label>
                );
              })}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <Button variant="secondary" onClick={() => setStep(1)}>Back</Button>
              <Button onClick={() => setStep(3)}>Continue to Cloudflare BYOC</Button>
            </div>
          </Card>
        )}

        {step === 3 && (
          <Card title="Step 3: Connect Cloudflare & Deploy" subtitle="Your Worker, D1, KV, and optional R2 live inside your own Cloudflare account">
            <div style={{ display: 'grid', gap: 12 }}>
              {deployStatus && <Notice tone="info">{deployStatus}</Notice>}
              <Field label="Business Name"><Input value={businessName} onChange={(e) => setBusinessName(e.target.value)} placeholder="Botanical Roastery" /></Field>
              <Field label="City (for local B2B insights)"><Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Austin" /></Field>
              <Field label="Custom Domain (optional, single domain for /, /desk, /admin)"><Input value={customDomain} onChange={(e) => setCustomDomain(e.target.value)} placeholder="mycafe.com" /></Field>

              {!(me?.connections?.length > 0) && (
                <div style={{ display: 'grid', gap: 8, padding: 12, borderRadius: 8, border: '1px solid var(--chth-line)' }}>
                  <Field label="Cloudflare API Token (Workers, D1, KV Edit)">
                    <Input type="password" value={cfToken} onChange={(e) => setCfToken(e.target.value)} />
                  </Field>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <Button
                      variant="secondary"
                      onClick={() =>
                        void fetch('/api/onboarding/connect-token', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ token: cfToken }),
                        }).then(() => setDeployStatus('Cloudflare account connected!'))
                      }
                    >
                      Save API Token
                    </Button>
                    {me?.oauthAvailable && (
                      <Button variant="secondary" onClick={() => { window.location.href = '/api/onboarding/cf-oauth'; }}>
                        Connect with Cloudflare OAuth
                      </Button>
                    )}
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', gap: 8 }}>
                <Button variant="secondary" onClick={() => setStep(2)}>Back</Button>
                <Button
                  onClick={() => {
                    setDeployStatus('Provisioning D1, KV, R2, and deploying tenant Worker…');
                    void fetch('/api/onboarding/deploy', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        name: businessName || 'My CHTH Business',
                        vertical,
                        city,
                        modules: selectedModules,
                        customDomain: customDomain || null,
                      }),
                    })
                      .then((r) => r.json())
                      .then((d: any) => {
                        setDeployStatus(d.ok ? `Live at ${d.url} (Setup link: ${d.adminUrl}#setup=${d.setupToken})` : `Error: ${d.error}`);
                      });
                  }}
                >
                  <Cloud width={16} height={16} /> Deploy to My Cloudflare
                </Button>
              </div>
            </div>
          </Card>
        )}
      </div>
    );
  }

  // Fleet Control Plane (/dashboard)
  return (
    <WorkspaceShell
      kind="Control Plane"
      businessName={me?.account?.name || 'CHTH.app'}
      nav={[
        { id: 'tenants', label: 'My Nodes & Modules', icon: Layers },
        { id: 'domains', label: 'Custom Domains', icon: Globe },
        { id: 'links', label: 'Smart QR Links', icon: Link2 },
        { id: 'billing', label: 'Subscriptions', icon: CreditCard },
      ]}
      active={tab}
      onNavigate={setTab}
      theme={theme}
      onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
    >
      {tab === 'tenants' && (
        <div style={{ display: 'grid', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ margin: 0, fontSize: 18 }}>Deployed Tenant Nodes</h2>
            <Button onClick={() => { window.location.href = '/onboarding'; }}>+ Deploy New Business</Button>
          </div>
          {(me?.tenants ?? []).map((t: Record<string, any>) => (
            <Card key={t.id} title={t.name} subtitle={`${t.vertical} · ${t.url || t.script_name}`} action={<Badge tone={t.status === 'live' ? 'success' : 'warning'}>{t.status}</Badge>}>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                {t.url && <a href={t.url} target="_blank" rel="noreferrer">Public (/)</a>}
                {t.desk_url && <a href={t.desk_url} target="_blank" rel="noreferrer">Desk (/desk)</a>}
                {t.admin_url && <a href={t.admin_url} target="_blank" rel="noreferrer">Admin (/admin)</a>}
              </div>
            </Card>
          ))}
        </div>
      )}

      {tab === 'domains' && (
        <Card title="Attach Single-Hostname Custom Domain" subtitle="Serves /, /desk, and /admin on your domain">
          <div style={{ display: 'flex', gap: 8, maxWidth: 460 }}>
            <Input value={domainInput} onChange={(e) => setDomainInput(e.target.value)} placeholder="store.example.com" />
            <Button
              disabled={!selectedTenantId || !domainInput}
              onClick={() =>
                void fetch(`/api/tenants/${selectedTenantId}/domain`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ customDomain: domainInput }),
                })
              }
            >
              Attach
            </Button>
          </div>
        </Card>
      )}

      {tab === 'links' && (
        <Card title="Smart Links & Dynamic QR Redirector (chth.me/l/...)">
          <p style={{ opacity: 0.75, margin: 0 }}>Create short links and table QR codes routed via chth.me edge workers.</p>
        </Card>
      )}

      {tab === 'billing' && (
        <Card title="Subscriptions & Module Licenses">
          {(me?.subscriptions ?? []).map((s: Record<string, any>) => (
            <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--chth-line)' }}>
              <span>Tenant {s.tenant_id} ({s.plan_tier})</span>
              <Badge tone="success">${(s.amount_cents / 100).toFixed(2)}/mo · {s.status}</Badge>
            </div>
          ))}
        </Card>
      )}
    </WorkspaceShell>
  );
}
