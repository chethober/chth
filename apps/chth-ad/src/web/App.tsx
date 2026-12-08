import React, { useEffect, useState } from 'react';
import { Badge, Button, Card, Field, Input, Notice, Select, WorkspaceShell } from '@chth/ui';
import { BarChart3, Megaphone, Wallet } from 'lucide-react';

export default function App() {
  const isDash = typeof window !== 'undefined' && window.location.pathname.startsWith('/dashboard');
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [tab, setTab] = useState<'campaigns' | 'wallet' | 'analytics'>('campaigns');
  const [me, setMe] = useState<Record<string, any> | null>(null);
  const [unauth, setUnauth] = useState(false);

  const [form, setForm] = useState({
    name: '',
    headline: '',
    body: '',
    destination_url: 'https://',
    verticals: 'cafe',
    cities: '',
    bid_cents: '50',
    daily_budget_cents: '2500',
  });

  const loadMe = () => {
    fetch('/api/advertiser/me', { credentials: 'same-origin' })
      .then((r) => (r.status === 401 ? (setUnauth(true), null) : r.json()))
      .then((d) => { if (d) setMe(d as Record<string, any>); })
      .catch(() => {});
  };

  useEffect(() => {
    if (isDash) loadMe();
  }, [isDash]);

  if (!isDash) {
    return (
      <div style={{ minHeight: '100dvh', maxWidth: 960, margin: '0 auto', padding: '56px 20px' }}>
        <Badge tone="accent">CHTH B2B Ad Network</Badge>
        <h1 style={{ fontSize: 38, fontWeight: 700, margin: '12px 0' }}>
          Reach cafe, gym, salon &amp; retail owners inside their daily Business OS.
        </h1>
        <p style={{ fontSize: 16, opacity: 0.8, maxWidth: 680, marginBottom: 24 }}>
          Non-intrusive native slots inside tenant <code>/admin</code> dashboards. Target by business vertical, city, country, and active modules with HMAC-signed click fraud protection.
        </p>
        <div style={{ display: 'flex', gap: 12 }}>
          <Button size="lg" onClick={() => { window.location.href = '/api/auth/chth/start'; }}>
            Sign in with CHTH ID
          </Button>
          <Button size="lg" variant="secondary" onClick={() => { window.location.href = '/dashboard'; }}>
            Advertiser Console
          </Button>
        </div>
      </div>
    );
  }

  if (unauth) {
    return (
      <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 20 }}>
        <Card title="CHTH.ad Advertiser Sign In" subtitle="Authenticate with your central CHTH ID">
          <Button onClick={() => { window.location.href = '/api/auth/chth/start'; }}>Continue with CHTH ID</Button>
        </Card>
      </div>
    );
  }

  return (
    <WorkspaceShell
      kind="Advertiser"
      businessName={me?.advertiser?.company_name || 'CHTH.ad'}
      nav={[
        { id: 'campaigns', label: 'Campaigns', icon: Megaphone },
        { id: 'wallet', label: 'Wallet & Top-Up', icon: Wallet },
        { id: 'analytics', label: 'Performance', icon: BarChart3 },
      ]}
      active={tab}
      onNavigate={setTab}
      theme={theme}
      onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
    >
      {tab === 'campaigns' && (
        <div style={{ display: 'grid', gap: 16 }}>
          <Card title="Launch Targeted B2B Campaign" subtitle="Targets tenants by vertical, city, and module">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void fetch('/api/advertiser/campaigns', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    name: form.name,
                    headline: form.headline,
                    body: form.body,
                    destination_url: form.destination_url,
                    verticals: form.verticals ? form.verticals.split(',').map((s) => s.trim()) : [],
                    cities: form.cities ? form.cities.split(',').map((s) => s.trim()) : [],
                    bid_cents: Number(form.bid_cents),
                    daily_budget_cents: Number(form.daily_budget_cents),
                  }),
                }).then(() => loadMe());
              }}
              style={{ display: 'grid', gap: 10, maxWidth: 520 }}
            >
              <Field label="Campaign Name"><Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required /></Field>
              <Field label="Headline"><Input value={form.headline} onChange={(e) => setForm((f) => ({ ...f, headline: e.target.value }))} required /></Field>
              <Field label="Body"><Input value={form.body} onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))} required /></Field>
              <Field label="Destination URL"><Input value={form.destination_url} onChange={(e) => setForm((f) => ({ ...f, destination_url: e.target.value }))} required /></Field>
              <Field label="Target Verticals (comma-separated)">
                <Select value={form.verticals} onChange={(e) => setForm((f) => ({ ...f, verticals: e.target.value }))}>
                  <option value="cafe">cafe</option>
                  <option value="gym">gym</option>
                  <option value="salon">salon</option>
                  <option value="retail">retail</option>
                  <option value="">All Verticals</option>
                </Select>
              </Field>
              <Field label="Target Cities (optional, comma-separated)"><Input value={form.cities} onChange={(e) => setForm((f) => ({ ...f, cities: e.target.value }))} placeholder="Austin, Tehran, Berlin" /></Field>
              <div style={{ display: 'flex', gap: 10 }}>
                <Field label="CPC Bid (cents)"><Input type="number" value={form.bid_cents} onChange={(e) => setForm((f) => ({ ...f, bid_cents: e.target.value }))} /></Field>
                <Field label="Daily Budget (cents)"><Input type="number" value={form.daily_budget_cents} onChange={(e) => setForm((f) => ({ ...f, daily_budget_cents: e.target.value }))} /></Field>
              </div>
              <Button type="submit">Create Campaign</Button>
            </form>
          </Card>

          <Card title="Active Campaigns">
            {(me?.campaigns ?? []).map((c: Record<string, any>) => (
              <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--chth-line)' }}>
                <span>{c.name}</span>
                <Badge tone="accent">{c.status} · Bid ${(c.bid_cents / 100).toFixed(2)}</Badge>
              </div>
            ))}
          </Card>
        </div>
      )}

      {tab === 'wallet' && (
        <Card title="Advertiser Wallet" subtitle={`Balance: $${(((me?.wallet?.balance_cents ?? 0) as number) / 100).toFixed(2)}`}>
          <Button
            onClick={() =>
              void fetch('/api/advertiser/wallet/topup', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ amount_cents: 5000, provider: 'stripe', confirm_immediate: true }),
              }).then(() => loadMe())
            }
          >
            Add $50.00 Credits
          </Button>
        </Card>
      )}

      {tab === 'analytics' && (
        <Card title="Delivery & Fraud-Filtered Analytics">
          <Notice>
            Impressions: {me?.stats?.impressions ?? 0} · Valid Clicks: {me?.stats?.clicks ?? 0} · Total Spend: $
            {(((me?.stats?.spend_cents ?? 0) as number) / 100).toFixed(2)}
          </Notice>
        </Card>
      )}
    </WorkspaceShell>
  );
}
