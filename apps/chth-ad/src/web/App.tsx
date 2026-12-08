import React, { useEffect, useState } from 'react';
import {
  ChthCookieNotice,
  ChthFooter,
  ChthNavbar,
  formatNumber,
  KitButton,
  KitEmptyState,
  KitField,
  KitNotice,
  KitSegmented,
  LocaleProvider,
  toast,
  useLocale,
  useTranslator,
} from '@chth/ui';
import { AD_STRINGS } from './i18n.ts';
import { AdVerticalIcon, FraudPipelineGraphic, SurfaceWireframeGraphic } from './AdGraphics.tsx';

type AdSlotKey = 'cafe' | 'gym' | 'salon' | 'retail';

const DEMO_SLOTS: Record<
  AdSlotKey,
  {
    vertical: AdSlotKey;
    city: string;
    adminHost: string;
    rev: string;
    stockAlert: string;
    defaultBid: number;
    headline: string;
    bodyKey: string;
    domain: string;
  }
> = {
  cafe: {
    vertical: 'cafe',
    city: 'Austin',
    adminHost: 'cornerbeans.cafe/admin',
    rev: '$1,284',
    stockAlert: 'Espresso beans · 4.1 kg',
    defaultBid: 65,
    headline: 'Single-Origin Wholesale Beans',
    bodyKey: 'Fresh single-origin wholesale lots matched to Café stock BOM.',
    domain: 'roastsupply.example',
  },
  gym: {
    vertical: 'gym',
    city: 'Berlin',
    adminHost: 'ironworks.fit/admin',
    rev: '$2,140',
    stockAlert: 'Whey Isolate · 6 tubs',
    defaultBid: 90,
    headline: 'IronHardware Commercial Racks',
    bodyKey: 'Commercial racks shipped in 10 days for Studio coaching floors.',
    domain: 'ironhardware.example',
  },
  salon: {
    vertical: 'salon',
    city: 'Tehran',
    adminHost: 'atelierspa.co/admin',
    rev: '$940',
    stockAlert: 'Keratin serum · 3 bottles',
    defaultBid: 65,
    headline: 'Botanica Salon Backbar Supply',
    bodyKey: 'Sulfate-free backbar refills with salon commission tracking.',
    domain: 'botanica.example',
  },
  retail: {
    vertical: 'retail',
    city: 'Dubai',
    adminHost: 'goodsmarket.shop/admin',
    rev: '$3,420',
    stockAlert: 'Mailer boxes · 18 left',
    defaultBid: 65,
    headline: 'SmartPack Kraft Pouches',
    bodyKey: 'Custom-printed compostable bags synced to low-SKU reorder alerts.',
    domain: 'smartpack.example',
  },
};

const VERTICAL_REACH_CARDS: Array<{ key: AdSlotKey; title: string; desc: string; label: string }> = [
  { key: 'cafe', title: 'Cafés & Roasteries', desc: 'Roasters, milk suppliers, packaging & POS hardware.', label: 'Café · Austin' },
  { key: 'gym', title: 'Gyms & Coaching Studios', desc: 'Commercial racks, wholesale supplements & apparel.', label: 'Gym · Berlin' },
  { key: 'salon', title: 'Salons & Wellness Spas', desc: 'Backbar refills, booking tools & skincare distributors.', label: 'Salon · Tehran' },
  { key: 'retail', title: 'Retail & Boutiques', desc: 'Shipping pouches, barcode printers & local couriers.', label: 'Retail · Dubai' },
];

const BID_OPTIONS = [45, 65, 90, 120] as const;

function AdAppShell() {
  const { locale } = useLocale();
  const t = useTranslator(AD_STRINGS);

  const [path, setPath] = useState(() => (typeof window !== 'undefined' ? window.location.pathname : '/'));
  const [slotKey, setSlotKey] = useState<AdSlotKey>('cafe');
  const [bidCents, setBidCents] = useState<number>(65);
  const [walletCents, setWalletCents] = useState<number>(5000);
  const [simToken, setSimToken] = useState('clk_9f2a8c1d');
  const [simSpent, setSimSpent] = useState(false);
  const [simLog, setSimLog] = useState('');
  const [simNoticeTone, setSimNoticeTone] = useState<'success' | 'warning'>('success');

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

  const navigate = (nextPath: string) => {
    if (typeof window !== 'undefined' && window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath + window.location.search);
    }
    setPath(nextPath);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0 });
  };

  const selectDemoSlot = (nextKey: AdSlotKey) => {
    setSlotKey(nextKey);
    setBidCents(DEMO_SLOTS[nextKey].defaultBid);
    setSimSpent(false);
    setSimLog('');
  };

  const loadMe = () => {
    setUnauth(false);
    fetch('/api/advertiser/me', { credentials: 'same-origin' })
      .then((r) => (r.status === 401 ? (setUnauth(true), null) : r.json()))
      .then((d) => { if (d) setMe(d as Record<string, any>); })
      .catch(() => {});
  };

  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    if (path.startsWith('/dashboard')) loadMe();
  }, [path]);

  const demo = DEMO_SLOTS[slotKey];
  const bidFormatted = formatNumber(Number((bidCents / 100).toFixed(2)), locale);

  return (
    <div className="chth-shell-page">
      <ChthNavbar
        product="ad"
        overlay={!path.startsWith('/dashboard')}
        home="/"
        leadHref="/dashboard"
        account={{ href: '/dashboard', label: t('Advertiser Console') }}
        onNavigate={navigate}
      />

      <main style={{ flex: 1 }} key={locale}>
        {!path.startsWith('/dashboard') ? (
          <>
            {/* Hero Stage + Full-Width Interactive /admin Placement & Auction Studio */}
            <section className="hero-stage">
              <div className="chth-wrap hero-inner">
                <div className="hero-header">
                  <div>
                    <h1 className="ad-display hero-title">
                      {t('Reach venue owners inside their daily admin desk.')}
                    </h1>
                  </div>
                  <div className="hero-aside">
                    <p className="hero-lede">
                      {t('One quiet native partner card inside tenant /admin dashboards—never on customer menus or /desk counters. Your sponsorships directly fund free Business OS hosting on chth.xyz.')}
                    </p>
                    <div className="ad-cta-row">
                      <KitButton
                        locale={locale}
                        variant="solid"
                        tone="accent"
                        size="lg"
                        label={t('Open advertiser console')}
                        onClick={() => navigate('/dashboard')}
                      />
                      <KitButton
                        locale={locale}
                        variant="outline"
                        tone="neutral"
                        size="lg"
                        label={t('Inspect live auction')}
                        href="#studio"
                      />
                    </div>
                    <ul className="hero-facts">
                      <li>{t('Verified first clicks only')}</li>
                      <li>{t('Zero cross-site tracking')}</li>
                      <li>{t('Funds free chth.xyz nodes')}</li>
                    </ul>
                  </div>
                </div>

                {/* Live Interactive /admin Placement & Auction Studio */}
                <figure className="studio-frame" id="studio" aria-label={t('Tenant /admin preview')}>
                  <div className="studio-top">
                    <div className="studio-host">
                      <span className="studio-dot" aria-hidden="true" />
                      <span dir="ltr">{demo.adminHost}</span>
                    </div>

                    <div className="seg-scroll">
                      <KitSegmented
                        locale={locale}
                        name="ad-slot-preset"
                        label={t('Target node')}
                        size="sm"
                        value={slotKey}
                        options={[
                          { value: 'cafe', label: t('Café') },
                          { value: 'gym', label: t('Gym') },
                          { value: 'salon', label: t('Salon') },
                          { value: 'retail', label: t('Retail') },
                        ]}
                        onChange={(v) => selectDemoSlot(v as AdSlotKey)}
                      />
                    </div>

                    <span style={{ fontFamily: 'var(--mono)', fontSize: 'var(--chth-text-12)', color: 'var(--muted)' }} dir="ltr">
                      {demo.city}
                    </span>
                  </div>

                  <div className="studio-body">
                    {/* Left: Real Tenant /admin Context with 1 quiet partner card */}
                    <div key={slotKey} className="admin-mock ad-step-enter">
                      <div className="admin-mock__rows">
                        <div className="admin-mock__row">
                          <span>{t('Daily revenue')}</span>
                          <strong className="tabular" style={{ color: 'var(--fg)', fontFamily: 'var(--mono)' }} dir="ltr">
                            {demo.rev}
                          </strong>
                        </div>
                        <div className="admin-mock__row">
                          <span>{t('Low stock alert')}</span>
                          <span style={{ fontFamily: 'var(--mono)' }} dir="ltr">{demo.stockAlert}</span>
                        </div>
                      </div>

                      <div className="ad-partner-card">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 'var(--chth-text-12)' }}>
                          <span style={{ color: 'var(--accent-ink)', fontWeight: 600 }}>{t('Sponsored Partner')}</span>
                          <span className="tabular" style={{ fontFamily: 'var(--mono)', color: 'var(--muted)' }} dir="ltr">
                            ${bidFormatted} CPC
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
                          <AdVerticalIcon vertical={demo.vertical} />
                          <strong style={{ fontSize: 'var(--chth-text-15)' }}>{t(demo.headline)}</strong>
                        </div>
                        <p className="ad-tile__desc">{t(demo.bodyKey)}</p>
                        <span style={{ fontFamily: 'var(--mono)', fontSize: 'var(--chth-text-12)', color: 'var(--muted)' }} dir="ltr">
                          {demo.domain} · /track/click/{simToken}
                        </span>
                      </div>
                    </div>

                    {/* Right: Interactive Auction & Fraud Guard Simulator */}
                    <div className="studio-controls">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: 'var(--chth-text-14)' }}>{t('Live auction simulator')}</strong>
                        <span style={{ fontFamily: 'var(--mono)', fontSize: 'var(--chth-text-12)', color: 'var(--muted)' }} dir="ltr">
                          GET /serve?vertical={demo.vertical}&amp;city={demo.city}
                        </span>
                      </div>

                      <div>
                        <span style={{ display: 'block', fontSize: 'var(--chth-text-12)', color: 'var(--muted)', marginBottom: '0.4rem' }}>
                          {t('Select CPC bid')}
                        </span>
                        <div className="bid-group">
                          {BID_OPTIONS.map((cents) => {
                            const active = bidCents === cents;
                            return (
                              <button
                                key={cents}
                                type="button"
                                className={`bid-btn ${active ? 'bid-btn--active' : ''}`}
                                onClick={() => setBidCents(cents)}
                                dir="ltr"
                              >
                                ${(cents / 100).toFixed(2)}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="studio-wallet">
                        <span style={{ color: 'var(--muted)' }}>{t('Simulated wallet')}</span>
                        <strong className="tabular" style={{ fontFamily: 'var(--mono)', color: 'var(--accent-ink)' }} dir="ltr">
                          ${formatNumber(Number((walletCents / 100).toFixed(2)), locale)}
                        </strong>
                      </div>

                      <div className="ad-cta-row">
                        <KitButton
                          locale={locale}
                          variant="solid"
                          tone="accent"
                          size="sm"
                          label={t('Simulate 1st click')}
                          onClick={() => {
                            if (simSpent) {
                              setSimNoticeTone('warning');
                              setSimLog(t('BLOCKED duplicate replay on {token} ($0 billed).', { token: simToken }));
                            } else {
                              setSimSpent(true);
                              setWalletCents((w) => Math.max(0, w - bidCents));
                              setSimNoticeTone('success');
                              setSimLog(t('VALID first click verified & billed ${amount}.', { amount: bidFormatted }));
                            }
                          }}
                        />
                        <KitButton
                          locale={locale}
                          variant="outline"
                          tone="neutral"
                          size="sm"
                          label={t('Replay token')}
                          onClick={() => {
                            setSimNoticeTone('warning');
                            setSimLog(t('BLOCKED duplicate replay on {token} ($0 billed).', { token: simToken }));
                          }}
                        />
                        <KitButton
                          locale={locale}
                          variant="outline"
                          tone="neutral"
                          size="sm"
                          label={t('Simulate bot')}
                          onClick={() => {
                            setSimNoticeTone('warning');
                            setSimLog(t('BLOCKED bot User-Agent on {token} ($0 billed).', { token: simToken }));
                          }}
                        />
                        <KitButton
                          locale={locale}
                          variant="ghost"
                          size="sm"
                          label={t('Reset token')}
                          onClick={() => {
                            setSimToken(`clk_${Math.random().toString(16).slice(2, 10)}`);
                            setSimSpent(false);
                            setSimLog('');
                          }}
                        />
                      </div>

                      {simLog && <KitNotice locale={locale} tone={simNoticeTone} text={simLog} />}
                    </div>
                  </div>
                </figure>
              </div>
            </section>

            {/* Strict Surface Isolation */}
            <section className="ad-band" id="boundaries">
              <div className="chth-wrap">
                <div className="band-head">
                  <h2 className="ad-display band-title">
                    {t('One surface only. Never on customer screens.')}
                  </h2>
                  <p className="band-sub">
                    {t('Public menus and daily POS counters remain completely clean and tracker-free. One native card lives exclusively inside the owner /admin dashboard.')}
                  </p>
                </div>

                <SurfaceWireframeGraphic
                  labels={{
                    noAds: t('No ads'),
                    partnerSlot: t('1 partner card'),
                  }}
                />

                <div className="hairline-grid hairline-grid--3">
                  <div className="hairline-cell">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <code dir="ltr" style={{ fontFamily: 'var(--mono)', fontSize: 'var(--chth-text-13)' }}>/</code>
                      <span style={{ fontSize: 'var(--chth-text-12)', color: 'var(--muted)' }}>{t('No ads')}</span>
                    </div>
                    <strong style={{ fontSize: 'var(--chth-text-15)' }}>{t('Customer storefront')}</strong>
                    <p className="ad-tile__desc">{t('Customer storefront, QR menus & booking flows')}</p>
                  </div>

                  <div className="hairline-cell">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <code dir="ltr" style={{ fontFamily: 'var(--mono)', fontSize: 'var(--chth-text-13)' }}>/desk</code>
                      <span style={{ fontSize: 'var(--chth-text-12)', color: 'var(--muted)' }}>{t('No ads')}</span>
                    </div>
                    <strong style={{ fontSize: 'var(--chth-text-15)' }}>{t('Daily POS & KDS desk')}</strong>
                    <p className="ad-tile__desc">{t('Daily POS desk & kitchen tickets')}</p>
                  </div>

                  <div className="hairline-cell" style={{ background: 'color-mix(in srgb, var(--accent-ink) 6%, var(--surface-1))' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <code dir="ltr" style={{ fontFamily: 'var(--mono)', fontSize: 'var(--chth-text-13)', color: 'var(--accent-ink)' }}>/admin</code>
                      <span style={{ fontSize: 'var(--chth-text-12)', color: 'var(--accent-ink)', fontWeight: 600 }}>{t('1 native slot')}</span>
                    </div>
                    <strong style={{ fontSize: 'var(--chth-text-15)' }}>{t('Owner back-office')}</strong>
                    <p className="ad-tile__desc">{t('Back-office ledger, inventory & payroll')}</p>
                  </div>
                </div>
              </div>
            </section>

            {/* Verticals & Purchase Intent */}
            <section className="ad-band" id="verticals">
              <div className="chth-wrap">
                <div className="band-head">
                  <h2 className="ad-display band-title">
                    {t('Target active venues by category and city.')}
                  </h2>
                  <p className="band-sub">
                    {t('Pick a business vertical below to preview its live /admin card above.')}
                  </p>
                </div>

                <div className="hairline-grid hairline-grid--4">
                  {VERTICAL_REACH_CARDS.map((card) => {
                    const active = slotKey === card.key;
                    return (
                      <button
                        key={card.key}
                        type="button"
                        aria-pressed={active}
                        className={`hairline-cell reach-cell ${active ? 'reach-cell--selected' : ''}`}
                        onClick={() => selectDemoSlot(card.key)}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                          <AdVerticalIcon vertical={card.key} />
                          <span style={{ fontFamily: 'var(--mono)', fontSize: 'var(--chth-text-12)', color: 'var(--muted)' }}>
                            {t(card.label)}
                          </span>
                        </div>
                        <strong style={{ fontSize: 'var(--chth-text-15)' }}>{t(card.title)}</strong>
                        <p className="ad-tile__desc">{t(card.desc)}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Fraud-Proof Verification Pipeline */}
            <section className="ad-band" id="how">
              <div className="chth-wrap">
                <div className="band-head">
                  <h2 className="ad-display band-title">
                    {t('Pay only for verified first clicks.')}
                  </h2>
                  <p className="band-sub">
                    {t('Every served ad mints a short-lived HMAC token validated against bot signatures and a single-use KV lock.')}
                  </p>
                </div>

                <FraudPipelineGraphic
                  labels={{
                    serveTitle: 'GET /serve',
                    serveSub: t('Vertical match'),
                    hmacTitle: t('Mint HMAC'),
                    hmacSub: t('Tenant + expiry'),
                    kvTitle: t('Single-use KV'),
                    kvSub: t('Zero duplicate cost'),
                  }}
                />

                <div className="hairline-grid hairline-grid--3">
                  <div className="hairline-cell">
                    <strong style={{ fontSize: 'var(--chth-text-15)' }}>{t('HMAC-SHA256 signed token')}</strong>
                    <p className="ad-tile__desc">{t('Tokens bind tenant ID, campaign ID, and expiry so forged or cross-tenant redirects fail verification.')}</p>
                  </div>
                  <div className="hairline-cell">
                    <strong style={{ fontSize: 'var(--chth-text-15)' }}>{t('Bot UA & velocity shield')}</strong>
                    <p className="ad-tile__desc">{t('Automated crawlers, prefetchers, and rapid replay bursts are filtered before any wallet balance is debited.')}</p>
                  </div>
                  <div className="hairline-cell">
                    <strong style={{ fontSize: 'var(--chth-text-15)' }}>{t('Single-use KV lock')}</strong>
                    <p className="ad-tile__desc">{t('Once a click token settles, an atomic KV flag blocks repeat clicks and redirects without double billing.')}</p>
                  </div>
                </div>
              </div>
            </section>

            {/* Ecosystem Funding Band */}
            <section className="ad-band" id="ecosystem">
              <div className="chth-wrap">
                <div className="hairline-grid" style={{ gridTemplateColumns: 'minmax(0, 1fr)' }}>
                  <div className="hairline-cell" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1.25rem' }}>
                    <div style={{ maxWidth: '42rem', display: 'grid', gap: '0.4rem' }}>
                      <h2 className="ad-display" style={{ margin: 0, fontSize: 'clamp(1.35rem, 2.5vw, 1.85rem)' }}>
                        {t('Funding open Business OS for everyone')}
                      </h2>
                      <p className="ad-tile__desc">
                        {t('B2B partner spend sustains free Cloudflare deployments, core ledgers, and all six modules on chth.xyz without paywalls or seat fees.')}
                      </p>
                    </div>
                    <div className="ad-cta-row">
                      <KitButton
                        locale={locale}
                        variant="solid"
                        tone="accent"
                        label={t('Open advertiser console')}
                        onClick={() => navigate('/dashboard')}
                      />
                      <KitButton
                        locale={locale}
                        variant="outline"
                        tone="neutral"
                        label={t('Visit chth.xyz')}
                        href="https://chth.xyz"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </>
        ) : unauth ? (
          <div className="chth-wrap" style={{ paddingBlock: 'clamp(2rem, 6vw, 4rem)', maxWidth: '34rem' }}>
            <div className="ad-tile">
              <h1 className="ad-display" style={{ margin: 0, fontSize: 'var(--chth-type-2xl)' }}>{t('Advertiser Console')}</h1>
              <p className="ad-tile__desc">{t('Authenticate with CHTH ID to launch campaigns and manage prepaid spend.')}</p>
              <div className="ad-cta-row">
                <KitButton
                  locale={locale}
                  variant="solid"
                  tone="accent"
                  label={t('Sign in with CHTH ID')}
                  onClick={() => { window.location.href = '/api/auth/chth/start'; }}
                />
                <KitButton locale={locale} variant="ghost" label={t('Back to landing')} onClick={() => navigate('/')} />
              </div>
            </div>
          </div>
        ) : (
          <div className="chth-wrap" style={{ paddingBlock: 'clamp(1.5rem, 4vw, 2.5rem)', display: 'grid', gap: '1.25rem' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <div>
                <span className="ad-kicker">{me?.advertiser?.company_name || 'CHTH.ad'}</span>
                <h1 className="ad-display" style={{ margin: '6px 0 0', fontSize: 'var(--chth-type-2xl)' }}>{t('Advertiser Console')}</h1>
              </div>
              <div className="seg-scroll">
                <KitSegmented
                  locale={locale}
                  name="ad-tab"
                  label={t('Advertiser Console')}
                  value={tab}
                  options={[
                    { value: 'campaigns', label: t('Campaigns') },
                    { value: 'wallet', label: t('Wallet') },
                    { value: 'analytics', label: t('Analytics') },
                  ]}
                  onChange={(v) => setTab(v as 'campaigns' | 'wallet' | 'analytics')}
                />
              </div>
            </div>

            {tab === 'campaigns' && (
              <div className="ad-bento">
                <form
                  className="ad-tile span-3"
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
                    }).then(() => {
                      toast.success('Campaign created');
                      loadMe();
                    });
                  }}
                >
                  <h3>{t('Create Campaign')}</h3>
                  <KitField locale={locale} name="c_name" label={t('Campaign Name')} value={form.name} required onChange={(v) => setForm((f) => ({ ...f, name: v }))} />
                  <KitField locale={locale} name="c_head" label={t('Headline')} value={form.headline} required onChange={(v) => setForm((f) => ({ ...f, headline: v }))} />
                  <KitField locale={locale} name="c_body" label={t('Body')} value={form.body} required onChange={(v) => setForm((f) => ({ ...f, body: v }))} />
                  <KitField locale={locale} name="c_url" type="url" label={t('Destination URL')} value={form.destination_url} required onChange={(v) => setForm((f) => ({ ...f, destination_url: v }))} />
                  <KitField
                    locale={locale}
                    name="c_vert"
                    type="select"
                    label="Vertical"
                    value={form.verticals}
                    options={[
                      { value: 'cafe', label: 'cafe' },
                      { value: 'gym', label: 'gym' },
                      { value: 'salon', label: 'salon' },
                      { value: 'retail', label: 'retail' },
                      { value: '', label: 'All' },
                    ]}
                    onChange={(v) => setForm((f) => ({ ...f, verticals: v }))}
                  />
                  <KitField locale={locale} name="c_cities" label={t('Target Cities (optional)')} value={form.cities} placeholder="Austin, Berlin" onChange={(v) => setForm((f) => ({ ...f, cities: v }))} />
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <KitField locale={locale} name="c_bid" type="number" label="CPC (¢)" value={form.bid_cents} onChange={(v) => setForm((f) => ({ ...f, bid_cents: v }))} />
                    <KitField locale={locale} name="c_budget" type="number" label="Daily (¢)" value={form.daily_budget_cents} onChange={(v) => setForm((f) => ({ ...f, daily_budget_cents: v }))} />
                  </div>
                  <KitButton locale={locale} type="submit" variant="solid" tone="accent" label={t('Create Campaign')} />
                </form>

                <div className="ad-tile span-3">
                  <h3>{t('Active Campaigns')}</h3>
                  {(me?.campaigns ?? []).length === 0 ? (
                    <KitEmptyState locale={locale} title={t('No campaigns yet')} text={t('Launch your first B2B partner campaign on the left.')} />
                  ) : (
                    <div>
                      {(me?.campaigns ?? []).map((c: Record<string, any>) => (
                        <div className="ad-row" key={c.id}>
                          <span>{c.name}</span>
                          <strong style={{ color: 'var(--accent-ink)' }} dir="ltr">
                            {c.status} · ${formatNumber(Number((c.bid_cents / 100).toFixed(2)), locale)}
                          </strong>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'wallet' && (
              <div className="ad-tile" style={{ maxWidth: '30rem' }}>
                <h3>{t('Wallet')}</h3>
                <strong style={{ fontSize: 'var(--chth-type-2xl)', fontFamily: 'var(--mono)' }} dir="ltr">
                  ${formatNumber(Number((((me?.wallet?.balance_cents ?? 0) as number) / 100).toFixed(2)), locale)}
                </strong>
                <div>
                  <KitButton
                    locale={locale}
                    variant="solid"
                    tone="accent"
                    label={t('Add $50.00 Credits')}
                    onClick={() => {
                      void fetch('/api/advertiser/wallet/topup', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ amount_cents: 5000, provider: 'stripe', confirm_immediate: true }),
                      }).then(() => loadMe());
                    }}
                  />
                </div>
              </div>
            )}

            {tab === 'analytics' && (
              <div className="ad-tile">
                <h3>{t('Analytics')}</h3>
                <KitNotice
                  locale={locale}
                  tone="info"
                  text={`${t('Impressions')}: ${formatNumber(me?.stats?.impressions ?? 0, locale)} · ${t('Valid Clicks')}: ${formatNumber(me?.stats?.clicks ?? 0, locale)} · ${t('Total Spend')}: $${formatNumber(Number((((me?.stats?.spend_cents ?? 0) as number) / 100).toFixed(2)), locale)}`}
                />
              </div>
            )}
          </div>
        )}
      </main>

      <ChthFooter product="ad" />
      <ChthCookieNotice />
    </div>
  );
}

export default function App() {
  return (
    <LocaleProvider>
      <AdAppShell />
    </LocaleProvider>
  );
}
