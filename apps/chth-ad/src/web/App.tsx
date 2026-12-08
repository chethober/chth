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

const DEMO_SLOTS: Record<AdSlotKey, { vertical: AdSlotKey; city: string; bidCents: number; headline: string; bodyKey: string; domain: string }> = {
  cafe: {
    vertical: 'cafe',
    city: 'Austin',
    bidCents: 65,
    headline: 'Single-Origin Wholesale Beans',
    bodyKey: 'Fresh single-origin wholesale lots matched to Café stock BOM.',
    domain: 'roastsupply.example',
  },
  gym: {
    vertical: 'gym',
    city: 'Berlin',
    bidCents: 80,
    headline: 'IronHardware Commercial Racks',
    bodyKey: 'Commercial racks shipped in 10 days for Studio coaching floors.',
    domain: 'ironhardware.example',
  },
  salon: {
    vertical: 'salon',
    city: 'Tehran',
    bidCents: 55,
    headline: 'Botanica Salon Backbar Supply',
    bodyKey: 'Sulfate-free backbar refills with salon commission tracking.',
    domain: 'botanica.example',
  },
  retail: {
    vertical: 'retail',
    city: 'Dubai',
    bidCents: 70,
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

function AdAppShell() {
  const { locale } = useLocale();
  const t = useTranslator(AD_STRINGS);

  const [path, setPath] = useState(() => (typeof window !== 'undefined' ? window.location.pathname : '/'));
  const [slotKey, setSlotKey] = useState<AdSlotKey>('cafe');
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
            {/* Hero + Live /admin Slot Vignette */}
            <section className="ad-hero">
              <div className="ad-hero__glow" aria-hidden="true" />
              <div className="chth-wrap ad-hero__grid">
                <div>
                  <div className="ad-kicker">{t('CHTH B2B Ad Network')}</div>
                  <h1 className="ad-display ad-hero__title">
                    {t('Reach business owners inside their daily admin panel.')}
                  </h1>
                  <p className="ad-hero__lede">
                    {t('One quiet partner card inside tenant /admin dashboards. Never on customer menus or POS desks. Target by business type and city, billed only on verified first clicks.')}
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
                      label={t('Try the auction')}
                      href="#how"
                    />
                  </div>

                  <div className="ad-mission-strip">
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <strong style={{ display: 'block', color: 'var(--chth-success-text)' }}>
                        {t('Keeps chth.xyz 100% free for every business')}
                      </strong>
                      <span className="ad-tile__desc">
                        {t('Your B2B sponsorships directly fund free Business OS hosting and all 6 modules on chth.xyz.')}
                      </span>
                    </div>
                    <KitButton
                      locale={locale}
                      variant="soft"
                      tone="neutral"
                      size="sm"
                      label={t('Visit chth.xyz')}
                      href="https://chth.xyz"
                    />
                  </div>
                </div>

                {/* Live /admin Partner Slot Vignette */}
                <figure className="ad-slot-frame" aria-label={t('Tenant /admin preview')}>
                  <div className="ad-slot-frame__bar">
                    <strong style={{ fontSize: 'var(--chth-type-xs)', fontFamily: 'var(--mono)' }}>{t('Tenant /admin preview')}</strong>
                    <KitSegmented
                      locale={locale}
                      name="ad-slot-preset"
                      label={t('Target node')}
                      size="sm"
                      value={slotKey}
                      options={[
                        { value: 'cafe', label: t('Café · Austin') },
                        { value: 'gym', label: t('Gym · Berlin') },
                        { value: 'salon', label: t('Salon · Tehran') },
                        { value: 'retail', label: t('Retail · Dubai') },
                      ]}
                      onChange={(v) => selectDemoSlot(v as AdSlotKey)}
                    />
                  </div>

                  <div style={{ padding: 'var(--chth-space-18)', display: 'grid', gap: 'var(--chth-space-12)' }}>
                    <div style={{ fontFamily: 'var(--mono)', fontSize: 'var(--chth-type-xs)', color: 'var(--muted)' }} dir="ltr">
                      GET /serve?vertical={demo.vertical}&amp;city={demo.city}
                    </div>

                    <div key={slotKey} className="ad-partner-card ad-step-enter">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 'var(--chth-type-xs)' }}>
                        <span style={{ color: 'var(--chth-product-accent)', fontWeight: 700 }}>{t('Sponsored Partner')}</span>
                        <span style={{ fontFamily: 'var(--mono)', color: 'var(--muted)' }} dir="ltr">
                          ${formatNumber(Number((demo.bidCents / 100).toFixed(2)), locale)} CPC
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--chth-space-10)' }}>
                        <AdVerticalIcon vertical={demo.vertical} />
                        <strong style={{ fontSize: 'var(--chth-type-base)' }}>{t(demo.headline)}</strong>
                      </div>
                      <p className="ad-tile__desc">{t(demo.bodyKey)}</p>
                      <span style={{ fontFamily: 'var(--mono)', fontSize: 'var(--chth-type-xs)', color: 'var(--muted)' }} dir="ltr">
                        {demo.domain} · /track/click/{simToken}
                      </span>
                    </div>

                    <div className="ad-cta-row">
                      <KitButton
                        locale={locale}
                        variant="solid"
                        tone="accent"
                        size="sm"
                        label={t('Test click (1st bills, 2nd blocked)')}
                        onClick={() => {
                          if (simSpent) {
                            setSimNoticeTone('warning');
                            setSimLog(t('BLOCKED duplicate replay on {token} ($0 billed).', { token: simToken }));
                          } else {
                            setSimSpent(true);
                            setSimNoticeTone('success');
                            setSimLog(t('VALID first click verified & billed ${amount}.', { amount: formatNumber(Number((demo.bidCents / 100).toFixed(2)), locale) }));
                          }
                        }}
                      />
                      <KitButton
                        locale={locale}
                        variant="ghost"
                        size="sm"
                        label={t('Issue fresh token')}
                        onClick={() => {
                          setSimToken(`clk_${Math.random().toString(16).slice(2, 10)}`);
                          setSimSpent(false);
                          setSimLog('');
                        }}
                      />
                    </div>

                    {simLog && (
                      <KitNotice
                        locale={locale}
                        tone={simNoticeTone}
                        text={simLog}
                      />
                    )}
                  </div>
                </figure>
              </div>
            </section>

            {/* Interactive Vertical Reach Grid */}
            <section className="ad-band" id="verticals">
              <div className="chth-wrap">
                <div className="ad-kicker">{t('Vertical targeting')}</div>
                <p className="ad-tile__desc" style={{ marginBlock: 'var(--chth-space-8) var(--chth-space-20)', fontSize: 'var(--chth-type-base)' }}>
                  {t('Pick a business vertical below to preview its live /admin card above.')}
                </p>

                <div className="ad-reach-grid">
                  {VERTICAL_REACH_CARDS.map((card) => {
                    const active = slotKey === card.key;
                    return (
                      <button
                        key={card.key}
                        type="button"
                        aria-pressed={active}
                        className={`ad-reach-card ${active ? 'ad-reach-card--selected' : ''}`}
                        onClick={() => selectDemoSlot(card.key)}
                      >
                        <div className="ad-reach-card__head">
                          <AdVerticalIcon vertical={card.key} />
                          <span className="ad-reach-pill">{t(card.label)}</span>
                        </div>
                        <strong style={{ fontSize: 'var(--chth-type-base)' }}>{t(card.title)}</strong>
                        <p className="ad-tile__desc">{t(card.desc)}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Asymmetric Bento */}
            <section className="ad-band" id="how">
              <div className="chth-wrap">
                <div className="ad-bento">
                  <article className="ad-tile span-3">
                    <div className="ad-kicker">{t('Placement boundaries')}</div>
                    <h3>{t('One surface only')}</h3>
                    <SurfaceWireframeGraphic
                      labels={{
                        noAds: t('No ads'),
                        partnerSlot: t('1 partner card'),
                      }}
                    />
                    <div>
                      <div className="ad-row">
                        <span><code dir="ltr">/</code> · {t('Customer storefront, QR menus & booking flows')}</span>
                        <strong style={{ color: 'var(--muted)' }}>{t('No ads')}</strong>
                      </div>
                      <div className="ad-row">
                        <span><code dir="ltr">/desk</code> · {t('Daily POS desk & kitchen tickets')}</span>
                        <strong style={{ color: 'var(--muted)' }}>{t('No ads')}</strong>
                      </div>
                      <div className="ad-row">
                        <span><code dir="ltr">/admin</code> · {t('Back-office ledger, inventory & payroll')}</span>
                        <strong style={{ color: 'var(--chth-product-accent)' }}>{t('1 native slot')}</strong>
                      </div>
                    </div>
                  </article>

                  <article className="ad-tile span-3">
                    <div className="ad-kicker">{t('Fraud protection')}</div>
                    <h3>/track/click/:token</h3>
                    <p className="ad-tile__desc">
                      {t('Every served impression mints a signed single-use click token verified at redirect time.')}
                    </p>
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
                    <ul style={{ margin: 0, paddingInlineStart: '1.15rem', display: 'grid', gap: 'var(--chth-space-6)', fontSize: 'var(--chth-type-sm)', color: 'var(--muted)' }}>
                      <li>{t('HMAC-SHA256 signed payload bound to tenant + campaign + expiry')}</li>
                      <li>{t('Bot User-Agent & velocity signal check before billing')}</li>
                      <li>{t('Single-use KV lock rejects duplicate replays at $0 cost')}</li>
                    </ul>
                  </article>
                </div>
              </div>
            </section>
          </>
        ) : unauth ? (
          <div className="chth-wrap" style={{ paddingBlock: 'var(--chth-space-56)', maxWidth: '34rem' }}>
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
          <div className="chth-wrap" style={{ paddingBlock: 'var(--chth-space-32)', display: 'grid', gap: 'var(--chth-space-20)' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <div>
                <span className="ad-kicker">{me?.advertiser?.company_name || 'CHTH.ad'}</span>
                <h1 className="ad-display" style={{ margin: '6px 0 0', fontSize: 'var(--chth-type-2xl)' }}>{t('Advertiser Console')}</h1>
              </div>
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
                          <strong style={{ color: 'var(--chth-product-accent)' }} dir="ltr">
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
