import React, { useEffect, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  ChthCookieNotice,
  ChthFooter,
  ChthIdGate,
  ChthNavbar,
  DataTable,
  EmptyState,
  Field,
  Input,
  LocaleProvider,
  MarketingShell,
  ChthSelect,
  Notice,
  Stat,
  StatGrid,
  WorkspaceShell,
  formatNumber,
  toast,
  useLocale,
  useTranslator,
} from '@chth/ui';
import { BarChart3, Megaphone, Wallet } from 'lucide-react';
import { applyTheme, readTheme } from './theme.ts';
import { AD_STRINGS } from './i18n.ts';
import { AdVerticalIcon } from './AdGraphics.tsx';

type AdSlotKey = 'cafe' | 'gym' | 'salon' | 'retail';

const DEMO_SLOTS: Record<
  AdSlotKey,
  {
    vertical: AdSlotKey;
    shortLabel: string;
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
    shortLabel: 'Café',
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
    shortLabel: 'Gym',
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
    shortLabel: 'Salon',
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
    shortLabel: 'Retail',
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

const BID_OPTIONS = [45, 65, 90, 120] as const;

function CheckIcon() {
  return (
    <svg className="ld-check-ico" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="10" cy="10" r="8.5" stroke="currentColor" strokeWidth="1.5" />
      <path d="m6.5 10.2 2.3 2.3 4.8-5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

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
  const [codeTab, setCodeTab] = useState<'serve' | 'click' | 'widget'>('serve');
  const [copied, setCopied] = useState(false);

  const [tab, setTab] = useState<'campaigns' | 'wallet' | 'analytics'>('campaigns');
  const [theme, setTheme] = useState<'light' | 'dark'>(readTheme);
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
      .then((r) => (r.status === 401 || !r.ok ? (setUnauth(true), null) : r.json()))
      .then((d) => { if (d) setMe(d as Record<string, any>); })
      .catch(() => setUnauth(true));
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

  const plainSnippet =
    codeTab === 'serve'
      ? `const res = await fetch(\`https://ad.chth.xyz/serve?vertical=${demo.vertical}&city=${demo.city}\`);\nconst { filled, ad } = await res.json();`
      : codeTab === 'click'
        ? `// Verify HMAC signature & atomic single-use KV lock\nif (await kv.get(\`clk:\${token}\`)) return redirect(ad.destination, 302);\nawait kv.put(\`clk:\${token}\`, "1", { expirationTtl: 86400 });`
        : `<B2BAdSlot\n  vertical="${demo.vertical}"\n  city="${demo.city}"\n  surface="/admin"\n/>`;

  const copySnippet = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(plainSnippet).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="chth-shell-page" data-chth-product="ad">
      {!(path.startsWith('/dashboard') && !unauth) && (
      <ChthNavbar
        product="ad"
        overlay={!path.startsWith('/dashboard')}
        home="/"
        leadHref="/dashboard"
        account={{ href: '/dashboard', label: t('Advertiser Console') }}
        onNavigate={navigate}
      />
      )}

      <main style={{ flex: 1 }} key={locale}>
        {!path.startsWith('/dashboard') ? (
          <MarketingShell product="ad">
            {/* Neon Control Room Hero */}
            <section className="ld-hero">
              <div className="ld-hero__wash" aria-hidden="true" />
              <div className="chth-wrap ld-hero__inner">
                <h1 className="ld-hero__title">
                  <span className="ld-hero__line1">{t('Reach real owners.')}</span>
                  <span className="ld-hero__line2">{t('Keep tools free.')}</span>
                </h1>

                <p className="ld-hero__lede">
                  {t('One quiet native partner card inside tenant /admin dashboards—never on customer menus or /desk counters. Your sponsorships directly fund free Business OS hosting on chth.xyz.')}
                </p>

                <div className="ld-console-bar">
                  <code className="ld-console-code" dir="ltr">
                    GET /serve?vertical={demo.vertical}&amp;city={demo.city}
                  </code>
                  <button type="button" className="ld-console-cta" onClick={() => navigate('/dashboard')}>
                    {t('Open advertiser console')}
                  </button>
                </div>

                <div className="ld-hero__actions">
                  <a className="ld-ghost-btn" href="#studio">
                    {t('Inspect live auction')}
                  </a>
                  <span className="ld-tag">{t('Verified first clicks only')}</span>
                </div>
              </div>
            </section>

            {/* Grayscale Ecosystem & Guarantees Strip */}
            <div className="ld-logo-strip">
              <div className="chth-wrap ld-logo-strip__row" dir="ltr">
                <a href="https://chth.xyz" target="_blank" rel="noreferrer">chth.xyz</a>
                <a href="https://chth.xyz/id" target="_blank" rel="noreferrer">chth.xyz/id</a>
                <span>HMAC-SHA256</span>
                <span>Single-Use KV</span>
                <span>Zero Cookie Tracking</span>
              </div>
            </div>

            {/* Tabbed 2-Column Live Placement & Auction Studio */}
            <section className="ld-section" id="studio">
              <div className="chth-wrap">
                <div className="ld-tabs-wrap">
                  <div className="seg-scroll">
                    <div className="ld-tabs" role="tablist" aria-label={t('Target node')}>
                      {(['cafe', 'gym', 'salon', 'retail'] as const).map((key) => {
                        const active = slotKey === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            className={`ld-tab ${active ? 'ld-tab--active' : ''}`}
                            onClick={() => selectDemoSlot(key)}
                          >
                            {active && <span className="ld-tab__dot" aria-hidden="true" />}
                            <span>{t(DEMO_SLOTS[key].shortLabel)}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="ld-split">
                  <div className="ld-split__copy">
                    <h2 className="ld-heading">{t('Verify every click at the edge.')}</h2>
                    <p className="ld-body-muted">
                      {t('Place one unobtrusive supplier card inside owner /admin dashboards—never on public menus or daily counters.')}
                    </p>

                    <ul className="ld-checklist">
                      <li>
                        <CheckIcon />
                        <span>{t('Matched strictly by vertical and city without cookies')}</span>
                      </li>
                      <li>
                        <CheckIcon />
                        <span>{t('Live CPC auction with capped daily wallet spend')}</span>
                      </li>
                      <li>
                        <CheckIcon />
                        <span>{t('Single-use KV lock blocks replays at $0 cost')}</span>
                      </li>
                    </ul>

                    <div className="ld-subcard">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.875rem' }}>
                        <strong>{t('Live auction simulator')}</strong>
                        <span className="tabular" style={{ fontFamily: 'var(--mono)', color: 'var(--accent-ink)' }} dir="ltr">
                          {t('Simulated wallet')}: ${formatNumber(Number((walletCents / 100).toFixed(2)), locale)}
                        </span>
                      </div>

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

                      <div className="ad-cta-row">
                        <Button
                          variant="primary"
                          tone="accent"
                          size="sm"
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
                        >
                          {t('Simulate 1st click')}
                        </Button>
                        <Button
                          variant="outline"
                          tone="neutral"
                          size="sm"
                          onClick={() => {
                            setSimNoticeTone('warning');
                            setSimLog(t('BLOCKED duplicate replay on {token} ($0 billed).', { token: simToken }));
                          }}
                        >
                          {t('Replay token')}
                        </Button>
                        <Button
                          variant="outline"
                          tone="neutral"
                          size="sm"
                          onClick={() => {
                            setSimNoticeTone('warning');
                            setSimLog(t('BLOCKED bot User-Agent on {token} ($0 billed).', { token: simToken }));
                          }}
                        >
                          {t('Simulate bot')}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setSimToken(`clk_${Math.random().toString(16).slice(2, 10)}`);
                            setSimSpent(false);
                            setSimLog('');
                          }}
                        >
                          {t('Reset token')}
                        </Button>
                      </div>

                      {simLog && <Notice tone={simNoticeTone}>{simLog}</Notice>}
                    </div>
                  </div>

                  {/* Pure White Tenant /admin Screenshot Panel contrasting Midnight Ink */}
                  <figure className="ld-white-panel" aria-label={t('Tenant /admin preview')}>
                    <div className="ld-wp-head">
                      <div className="ld-wp-domain">
                        <span className="ld-wp-live" aria-hidden="true" />
                        <span dir="ltr">{demo.adminHost}</span>
                      </div>
                      <span className="ld-wp-badge" dir="ltr">{demo.city}</span>
                    </div>

                    <div key={slotKey} className="ad-step-enter" style={{ display: 'grid', gap: '0.65rem' }}>
                      <div className="ld-wp-row">
                        <span>{t('Daily revenue')}</span>
                        <strong className="tabular" style={{ fontFamily: 'var(--mono)', color: '#0e0e0e' }} dir="ltr">
                          {demo.rev}
                        </strong>
                      </div>
                      <div className="ld-wp-row">
                        <span>{t('Low stock alert')}</span>
                        <span style={{ fontFamily: 'var(--mono)' }} dir="ltr">{demo.stockAlert}</span>
                      </div>

                      <div className="ld-wp-partner">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem' }}>
                          <span style={{ color: 'var(--chth-product-accent)', fontWeight: 600 }}>{t('Sponsored Partner')}</span>
                          <span className="tabular" style={{ fontFamily: 'var(--mono)', color: '#58595b' }} dir="ltr">
                            ${bidFormatted} CPC
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                          <AdVerticalIcon vertical={demo.vertical} />
                          <strong style={{ fontSize: '0.9375rem', color: '#0e0e0e' }}>{t(demo.headline)}</strong>
                        </div>
                        <span style={{ fontSize: '0.8125rem', color: '#414042' }}>{t(demo.bodyKey)}</span>
                        <span style={{ fontFamily: 'var(--mono)', fontSize: '0.75rem', color: '#58595b' }} dir="ltr">
                          {demo.domain} · /track/click/{simToken}
                        </span>
                      </div>
                    </div>
                  </figure>
                </div>
              </div>
            </section>

            {/* 2-Column Code Integration + Fraud Protection */}
            <section className="ld-section" id="how">
              <div className="chth-wrap">
                <div className="ld-split" style={{ alignItems: 'start' }}>
                  <div className="ld-split__copy">
                    <h2 className="ld-heading">{t('Ship in three calls.')}</h2>
                    <p className="ld-body-muted">
                      {t('Every served ad mints a short-lived HMAC token validated against bot signatures and a single-use KV lock.')}
                    </p>

                    <ul className="ld-checklist">
                      <li>
                        <CheckIcon />
                        <span>{t('HMAC-SHA256 signed payload bound to tenant + campaign + expiry')}</span>
                      </li>
                      <li>
                        <CheckIcon />
                        <span>{t('Bot User-Agent & velocity signal check before billing')}</span>
                      </li>
                      <li>
                        <CheckIcon />
                        <span>{t('Single-use KV lock rejects duplicate replays at $0 cost')}</span>
                      </li>
                    </ul>

                    <div className="ld-subcard">
                      <strong style={{ fontSize: '0.9375rem' }}>{t('Funding open Business OS for everyone')}</strong>
                      <p className="ad-tile__desc">
                        {t('B2B partner spend is the only revenue. It sustains Cloudflare deployments, core ledgers, and every product module.')}
                      </p>
                      <div className="ad-cta-row">
                        <Button
                          variant="primary"
                          tone="accent"
                          onClick={() => navigate('/dashboard')}
                        >
                          {t('Open advertiser console')}
                        </Button>
                        <a className="ld-ghost-btn" href="https://chth.xyz" target="_blank" rel="noreferrer">
                          {t('Visit chth.xyz')}
                        </a>
                      </div>
                    </div>
                  </div>

                  {/* Dark Carbon Code Snippet Block */}
                  <div className="ld-code-panel">
                    <div className="ld-code-bar">
                      <div className="ld-code-tabs" role="tablist">
                        {([
                          ['serve', 'GET /serve'],
                          ['click', 'track/click'],
                          ['widget', 'B2BAdSlot.tsx'],
                        ] as const).map(([key, label]) => (
                          <button
                            key={key}
                            type="button"
                            role="tab"
                            aria-selected={codeTab === key}
                            className={`ld-code-tab ${codeTab === key ? 'ld-code-tab--active' : ''}`}
                            onClick={() => setCodeTab(key)}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      <button type="button" className="ld-copy-btn" onClick={copySnippet}>
                        {copied ? t('Copied') : t('Copy')}
                      </button>
                    </div>

                    {codeTab === 'serve' && (
                      <pre className="ld-code-pre">
                        <code>
                          <span className="tok-cm">{'// Zero customer tracking edge auction\n'}</span>
                          <span className="tok-kw">const</span> res = <span className="tok-kw">await</span> fetch(
                          {'\n  '}<span className="tok-str">{"`https://ad.chth.xyz/serve?vertical="}{demo.vertical}&amp;city={demo.city}{"`"}</span>
                          {'\n'});
                          {'\n'}<span className="tok-kw">const</span> {'{ filled, ad }'} = <span className="tok-kw">await</span> res.json();
                        </code>
                      </pre>
                    )}

                    {codeTab === 'click' && (
                      <pre className="ld-code-pre">
                        <code>
                          <span className="tok-cm">{'// Single-use KV lock blocks replays at $0\n'}</span>
                          <span className="tok-kw">if</span> (<span className="tok-kw">await</span> kv.get(<span className="tok-str">{'`clk:${token}`'}</span>)) {'{\n  '}
                          <span className="tok-kw">return</span> redirect(ad.destination, <span className="tok-lit">302</span>);
                          {'\n}'}
                          {'\n'}<span className="tok-kw">await</span> kv.put(<span className="tok-str">{'`clk:${token}`'}</span>, <span className="tok-str">"1"</span>);
                        </code>
                      </pre>
                    )}

                    {codeTab === 'widget' && (
                      <pre className="ld-code-pre">
                        <code>
                          <span className="tok-cm">{'// Renders strictly on owner /admin route\n'}</span>
                          &lt;<span className="tok-kw">B2BAdSlot</span>
                          {'\n  '}vertical=<span className="tok-str">"{demo.vertical}"</span>
                          {'\n  '}city=<span className="tok-str">"{demo.city}"</span>
                          {'\n  '}surface=<span className="tok-str">"/admin"</span>
                          {'\n'}/&gt;
                        </code>
                      </pre>
                    )}
                  </div>
                </div>
              </div>
            </section>

            {/* 3-Column Surface Boundaries & Ecosystem Cards */}
            <section className="ld-section" id="boundaries">
              <div className="chth-wrap" style={{ display: 'grid', gap: '3rem' }}>
                <div style={{ display: 'grid', gap: '1.75rem' }}>
                  <div style={{ maxWidth: '46rem', display: 'grid', gap: '0.75rem' }}>
                    <h2 className="ld-heading">{t('One surface only. Never on customer screens.')}</h2>
                    <p className="ld-body-muted">
                      {t('Public menus and daily POS counters remain completely clean and tracker-free. One native card lives exclusively inside the owner /admin dashboard.')}
                    </p>
                  </div>

                  <div className="ld-card-grid">
                    <div className="ld-card" style={{ cursor: 'default' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <code dir="ltr" style={{ fontFamily: 'var(--mono)', fontSize: '0.875rem' }}>/</code>
                        <span className="ld-tag">{t('No ads')}</span>
                      </div>
                      <strong style={{ fontSize: '1.125rem', fontWeight: 500 }}>{t('Customer storefront')}</strong>
                      <p className="ad-tile__desc">{t('Customer storefront, QR menus & booking flows')}</p>
                    </div>

                    <div className="ld-card" style={{ cursor: 'default' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <code dir="ltr" style={{ fontFamily: 'var(--mono)', fontSize: '0.875rem' }}>/desk</code>
                        <span className="ld-tag">{t('No ads')}</span>
                      </div>
                      <strong style={{ fontSize: '1.125rem', fontWeight: 500 }}>{t('Daily POS & KDS desk')}</strong>
                      <p className="ad-tile__desc">{t('Daily POS desk & kitchen tickets')}</p>
                    </div>

                    <div className="ld-card ld-card--selected" style={{ cursor: 'default' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <code dir="ltr" style={{ fontFamily: 'var(--mono)', fontSize: '0.875rem', color: 'var(--accent-ink)' }}>/admin</code>
                        <span className="ld-tag">{t('1 native slot')}</span>
                      </div>
                      <strong style={{ fontSize: '1.125rem', fontWeight: 500 }}>{t('Owner back-office')}</strong>
                      <p className="ad-tile__desc">{t('Back-office ledger, inventory & payroll')}</p>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'grid', gap: '1.75rem' }}>
                  <h2 className="ld-heading">{t('Integrate across the CHTH platform')}</h2>
                  <div className="ld-card-grid">
                    <a href="https://chth.xyz" target="_blank" rel="noreferrer" className="ld-card">
                      <span style={{ fontFamily: 'var(--mono)', color: 'var(--accent-ink)', fontSize: '0.875rem' }} dir="ltr">chth.xyz</span>
                      <strong style={{ fontSize: '1.125rem', fontWeight: 500 }}>{t('CHTH Business OS')}</strong>
                      <p className="ad-tile__desc">{t('Deploy all six free modules on Cloudflare Workers.')}</p>
                    </a>

                    <a href="https://chth.wtf/docs" target="_blank" rel="noreferrer" className="ld-card">
                      <span style={{ fontFamily: 'var(--mono)', color: 'var(--accent-ink)', fontSize: '0.875rem' }} dir="ltr">chth.wtf/docs</span>
                      <strong style={{ fontSize: '1.125rem', fontWeight: 500 }}>{t('CHTH Docs')}</strong>
                      <p className="ad-tile__desc">{t('Architecture guides and ethical ad documentation.')}</p>
                    </a>

                    <a href="https://chth.xyz/id" target="_blank" rel="noreferrer" className="ld-card">
                      <span style={{ fontFamily: 'var(--mono)', color: 'var(--accent-ink)', fontSize: '0.875rem' }} dir="ltr">chth.xyz/id</span>
                      <strong style={{ fontSize: '1.125rem', fontWeight: 500 }}>{t('CHTH ID PKCE')}</strong>
                      <p className="ad-tile__desc">{t('Zero-tracker OAuth & Telegram identity service.')}</p>
                    </a>
                  </div>
                </div>
              </div>
            </section>
          </MarketingShell>
        ) : unauth ? (
          <ChthIdGate
            title={t('Advertiser Console')}
            description={t('Authenticate with CHTH ID to launch campaigns and manage prepaid spend.')}
            signInLabel={t('Sign in with CHTH ID')}
            signInHref="/api/auth/chth/start"
            backLabel={t('Back to landing')}
            onBack={() => navigate('/')}
          />
        ) : (
          <WorkspaceShell
            kind={t('Advertiser Console')}
            product="ad"
            businessName={me?.advertiser?.company_name || 'CHTH Ads'}
            nav={[
              { id: 'campaigns', label: t('Campaigns'), icon: Megaphone },
              { id: 'wallet', label: t('Wallet'), icon: Wallet },
              { id: 'analytics', label: t('Analytics'), icon: BarChart3 },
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
              void fetch('/api/auth/logout', { method: 'POST' }).then(() => {
                setMe(null);
                setUnauth(true);
                navigate('/');
              });
            }}
          >
          <div className="chth-wrap" style={{ paddingBlock: 'clamp(1.5rem, 4vw, 2.5rem)', display: 'grid', gap: '1.25rem' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <div>
                <span className="ad-kicker">{me?.advertiser?.company_name || 'CHTH.ad'}</span>
                <h1 className="ad-display" style={{ margin: '6px 0 0', fontSize: 'var(--chth-type-2xl)' }}>{t('Advertiser Console')}</h1>
              </div>
            </div>

            {tab === 'campaigns' && (
              <div className="ad-bento">
                <Card title={t('Create Campaign')} className="span-3">
                  <form
                    style={{ display: 'grid', gap: 12 }}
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
                    <Field label={t('Campaign Name')} required>
                      {(id, describedBy) => (
                        <Input id={id} aria-describedby={describedBy} name="c_name" value={form.name} required onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
                      )}
                    </Field>
                    <Field label={t('Headline')} required>
                      {(id, describedBy) => (
                        <Input id={id} aria-describedby={describedBy} name="c_head" value={form.headline} required onChange={(e) => setForm((f) => ({ ...f, headline: e.target.value }))} />
                      )}
                    </Field>
                    <Field label={t('Body')} required>
                      {(id, describedBy) => (
                        <Input id={id} aria-describedby={describedBy} name="c_body" value={form.body} required onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))} />
                      )}
                    </Field>
                    <Field label={t('Destination URL')} required>
                      {(id, describedBy) => (
                        <Input id={id} aria-describedby={describedBy} name="c_url" type="url" dir="ltr" spellCheck={false} value={form.destination_url} required onChange={(e) => setForm((f) => ({ ...f, destination_url: e.target.value }))} />
                      )}
                    </Field>
                    <Field label="Vertical">
                      {(id, describedBy) => (
                        <ChthSelect
                          id={id}
                          aria-describedby={describedBy}
                          name="c_vert"
                          value={form.verticals}
                          onChange={(v) => setForm((f) => ({ ...f, verticals: v }))}
                          options={[
                            { value: 'cafe', label: 'cafe' },
                            { value: 'gym', label: 'gym' },
                            { value: 'salon', label: 'salon' },
                            { value: 'retail', label: 'retail' },
                            { value: '', label: 'All' },
                          ]}
                        />
                      )}
                    </Field>
                    <Field label={t('Target Cities (optional)')}>
                      {(id, describedBy) => (
                        <Input id={id} aria-describedby={describedBy} name="c_cities" value={form.cities} placeholder="Austin, Berlin" onChange={(e) => setForm((f) => ({ ...f, cities: e.target.value }))} />
                      )}
                    </Field>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                      <Field label="CPC (¢)">
                        {(id, describedBy) => (
                          <Input id={id} aria-describedby={describedBy} name="c_bid" type="number" dir="ltr" value={form.bid_cents} onChange={(e) => setForm((f) => ({ ...f, bid_cents: e.target.value }))} />
                        )}
                      </Field>
                      <Field label="Daily (¢)">
                        {(id, describedBy) => (
                          <Input id={id} aria-describedby={describedBy} name="c_budget" type="number" dir="ltr" value={form.daily_budget_cents} onChange={(e) => setForm((f) => ({ ...f, daily_budget_cents: e.target.value }))} />
                        )}
                      </Field>
                    </div>
                    <Button type="submit" variant="primary" tone="accent">{t('Create Campaign')}</Button>
                  </form>
                </Card>

                <Card title={t('Active Campaigns')} className="span-3">
                  <DataTable<Record<string, any>>
                    caption={t('Active Campaigns')}
                    rowKey={(c) => String(c.id)}
                    rows={me?.campaigns ?? []}
                    empty={<EmptyState title={t('No campaigns yet')} description={t('Launch your first B2B partner campaign on the left.')} />}
                    columns={[
                      {
                        key: 'name',
                        header: t('Campaign Name'),
                        sortable: true,
                        sortValue: (c) => String(c.name || ''),
                        render: (c) => <strong>{c.name}</strong>,
                      },
                      {
                        key: 'status',
                        header: 'Status',
                        sortable: true,
                        sortValue: (c) => String(c.status || ''),
                        render: (c) => <Badge tone={c.status === 'active' ? 'positive' : 'neutral'} dot>{c.status}</Badge>,
                      },
                      {
                        key: 'bid',
                        header: 'CPC',
                        numeric: true,
                        sortable: true,
                        sortValue: (c) => Number(c.bid_cents || 0),
                        render: (c) => (
                          <strong className="tabular" style={{ color: 'var(--accent-ink)' }} dir="ltr">
                            ${formatNumber(Number((Number(c.bid_cents || 0) / 100).toFixed(2)), locale)}
                          </strong>
                        ),
                      },
                    ]}
                  />
                </Card>
              </div>
            )}

            {tab === 'wallet' && (
              <Card title={t('Wallet')} style={{ maxInlineSize: '30rem' }}>
                <div style={{ display: 'grid', gap: 12 }}>
                  <strong className="tabular" style={{ fontSize: 'var(--chth-type-2xl)', fontFamily: 'var(--mono)' }} dir="ltr">
                    ${formatNumber(Number((((me?.wallet?.balance_cents ?? 0) as number) / 100).toFixed(2)), locale)}
                  </strong>
                  <div>
                    <Button
                      variant="primary"
                      tone="accent"
                      onClick={() => {
                        void fetch('/api/advertiser/wallet/topup', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ amount_cents: 5000, provider: 'stripe', confirm_immediate: true }),
                        }).then(() => loadMe());
                      }}
                    >
                      {t('Add $50.00 Credits')}
                    </Button>
                  </div>
                </div>
              </Card>
            )}

            {tab === 'analytics' && (() => {
              const impressions = Number(me?.stats?.impressions ?? 0);
              const clicks = Number(me?.stats?.clicks ?? 0);
              const spendCents = Number(me?.stats?.spend_cents ?? 0);
              const ctr = impressions > 0 ? ((clicks / impressions) * 100).toFixed(2) : '0.00';
              return (
                <Card title={t('Analytics')}>
                  <StatGrid columns={4}>
                    <Stat label={t('Impressions')} value={formatNumber(impressions, locale)} />
                    <Stat label={t('Valid Clicks')} value={formatNumber(clicks, locale)} tone="positive" />
                    <Stat label={t('Total Spend')} value={`$${formatNumber(Number((spendCents / 100).toFixed(2)), locale)}`} tone="accent" />
                    <Stat label="CTR" value={`${formatNumber(Number(ctr), locale)}%`} />
                  </StatGrid>
                </Card>
              );
            })()}
          </div>
          </WorkspaceShell>
        )}
      </main>

      {!(path.startsWith('/dashboard') && !unauth) && <ChthFooter product="ad" />}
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
