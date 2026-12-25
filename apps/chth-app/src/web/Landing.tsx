import React, { useState } from 'react';
import type { BusinessVertical, ModuleId, ModuleMetadata } from '@chth/types';
import {
  CtaBand,
  FeatureGrid,
  formatNumber,
  KitButton,
  KitCheckbox,
  KitProgress,
  KitSegmented,
  MarketingShell,
  MetricStrip,
  useLocale,
  useTranslator,
} from '@chth/ui';
import { APP_STRINGS } from './i18n.ts';
import { ModuleIcon, VerticalIcon } from './Graphics.tsx';

export interface VerticalPresetView {
  id: BusinessVertical;
  name: string;
  tagline: string;
  defaultModules: ModuleId[];
}

interface WorkbenchPreset {
  script: string;
  domain: string;
  venue: string;
  subtitleKey: string;
  items: { nameKey: string; meta: string; price: number }[];
  tickets: { code: string; descKey: string }[];
  adTitle: string;
  adNote: string;
}

const WORKBENCH_DATA: Record<BusinessVertical, WorkbenchPreset> = {
  cafe: {
    script: 'chth-corner-beans',
    domain: 'cornerbeans.cafe',
    venue: 'Corner Beans',
    subtitleKey: 'Table 4 · open now',
    items: [
      { nameKey: 'Flat white', meta: '220ml · double ristretto', price: 4.2 },
      { nameKey: 'Cortado', meta: '120ml · single origin', price: 3.8 },
      { nameKey: 'Cardamom bun', meta: 'oven batch 08:30', price: 3.5 },
    ],
    tickets: [
      { code: 'T4', descKey: '2x Cortado · Bun' },
      { code: 'T2', descKey: '1x Matcha Tonic' },
    ],
    adTitle: 'Single-Origin Wholesale Beans',
    adNote: 'roastsupply.example',
  },
  gym: {
    script: 'chth-ironworks',
    domain: 'ironworks.fit',
    venue: 'Ironworks',
    subtitleKey: 'Push Day B · 52 min',
    items: [
      { nameKey: 'Barbell Squat', meta: '4 × 6 @ RPE 8', price: 0 },
      { nameKey: 'Strength Block A', meta: '6-week hypertrophy', price: 49 },
      { nameKey: 'Mobility Recovery', meta: 'Wed 18:30 · Studio 2', price: 18 },
    ],
    tickets: [
      { code: '#412', descKey: 'Coaching Check-In' },
      { code: '#415', descKey: 'Strength Block A' },
    ],
    adTitle: 'IronHardware Commercial Racks',
    adNote: 'ironhardware.example',
  },
  salon: {
    script: 'chth-atelier-spa',
    domain: 'atelierspa.co',
    venue: 'Atelier Spa',
    subtitleKey: 'Stylist Time Slots',
    items: [
      { nameKey: 'Haircut & Styling', meta: '45 min slot', price: 55 },
      { nameKey: 'Botanical Treatment', meta: '60 min keratin care', price: 75 },
      { nameKey: 'Express Blowout', meta: '30 min wash + style', price: 38 },
    ],
    tickets: [
      { code: 'CH-1', descKey: 'Haircut & Styling' },
      { code: 'CH-3', descKey: 'Botanical Treatment' },
    ],
    adTitle: 'Botanica Salon Backbar Supply',
    adNote: 'botanica.example',
  },
  retail: {
    script: 'chth-goods-market',
    domain: 'goodsmarket.shop',
    venue: 'Goods Market',
    subtitleKey: 'Catalog & Checkout',
    items: [
      { nameKey: 'Linen Tote', meta: 'In stock · 28 units', price: 32 },
      { nameKey: 'Ceramic Vessel', meta: 'Batch #14', price: 46 },
      { nameKey: 'Cold-Pressed Oil', meta: '250ml amber bottle', price: 24 },
    ],
    tickets: [
      { code: 'PK-92', descKey: 'Linen Tote' },
      { code: 'PK-93', descKey: 'Ceramic Vessel' },
    ],
    adTitle: 'SmartPack Kraft Pouches',
    adNote: 'smartpack.example',
  },
  clinic: {
    script: 'chth-north-clinic',
    domain: 'northpractice.med',
    venue: 'North Practice',
    subtitleKey: 'Stylist Time Slots',
    items: [
      { nameKey: 'Initial Consultation', meta: '40 min · Dr. Vega', price: 90 },
      { nameKey: 'Follow-up Review', meta: '20 min · Portal sync', price: 45 },
      { nameKey: 'Lab Diagnostics', meta: 'Morning panel', price: 65 },
    ],
    tickets: [
      { code: 'RM-2', descKey: 'Initial Consultation' },
      { code: 'RM-4', descKey: 'Follow-up Review' },
    ],
    adTitle: 'MedSupply Sterile Packs',
    adNote: 'medsupply.example',
  },
  general: {
    script: 'chth-custom-node',
    domain: 'studio-node.org',
    venue: 'Studio Node',
    subtitleKey: 'Single domain',
    items: [
      { nameKey: 'Consultation', meta: '60 min session', price: 80 },
      { nameKey: 'Service Package', meta: 'Monthly retainer', price: 140 },
      { nameKey: 'Custom Product', meta: 'Catalog SKU-09', price: 29 },
    ],
    tickets: [
      { code: 'OP-1', descKey: 'Consultation' },
      { code: 'OP-2', descKey: 'Service Package' },
    ],
    adTitle: 'Edge Ledger Accounting Sync',
    adNote: 'ledgerpartner.example',
  },
};

function CheckIcon() {
  return (
    <svg className="ld-check-ico" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="10" cy="10" r="8.5" stroke="currentColor" strokeWidth="1.5" />
      <path d="m6.5 10.2 2.3 2.3 4.8-5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Landing({
  verticals,
  modules,
  onLaunch,
  onOpenDashboard,
}: {
  verticals: VerticalPresetView[];
  modules: ModuleMetadata[];
  onLaunch: (vertical: BusinessVertical, pickedModules: ModuleId[]) => void;
  onOpenDashboard: () => void;
}) {
  const { locale } = useLocale();
  const t = useTranslator(APP_STRINGS);

  const [domainInput, setDomainInput] = useState('');
  const [activeVertical, setActiveVertical] = useState<BusinessVertical>('cafe');
  const [pickedModules, setPickedModules] = useState<ModuleId[]>(['cafe']);
  const [surfaceTab, setSurfaceTab] = useState<'/' | '/desk' | '/admin'>('/');
  const [codeTab, setCodeTab] = useState<'wrangler' | 'jwt' | 'deploy'>('wrangler');
  const [copied, setCopied] = useState(false);
  const [bagCount, setBagCount] = useState(1);
  const [ticketStages, setTicketStages] = useState<[number, number]>([0, 1]);

  const stageNames = ['Queued', 'Preparing', 'Ready'] as const;
  const wb = WORKBENCH_DATA[activeVertical];

  const selectVertical = (id: BusinessVertical, defaultMods?: ModuleId[]) => {
    setActiveVertical(id);
    const found = verticals.find((v) => v.id === id);
    if (defaultMods) {
      setPickedModules(defaultMods);
    } else if (found) {
      setPickedModules(found.defaultModules);
    }
    setBagCount(1);
    setTicketStages([0, 1]);
  };

  const toggleModule = (id: ModuleId, next: boolean) => {
    setPickedModules((prev) => (next ? [...new Set([...prev, id])] : prev.filter((m) => m !== id)));
  };

  const advanceTicket = (idx: 0 | 1) => {
    setTicketStages((prev) => {
      const next: [number, number] = [prev[0], prev[1]];
      next[idx] = (next[idx] + 1) % 3;
      return next;
    });
  };

  const currencyLabel = (cents: number) => `$${formatNumber(Number((cents / 100).toFixed(2)), locale)}`;

  const plainSnippet =
    codeTab === 'wrangler'
      ? `{\n  "name": "${wb.script}",\n  "routes": [{ "pattern": "${domainInput.trim() || wb.domain}", "custom_domain": true }],\n  "vars": { "COST_PER_MONTH": "$0", "AUTH": "/id" }\n}`
      : codeTab === 'jwt'
        ? `{\n  "iss": "/id",\n  "vertical": "${activeVertical}",\n  "modules": ${JSON.stringify(pickedModules)}\n}`
        : `await chth.deployNode({\n  vertical: "${activeVertical}",\n  domain: "${domainInput.trim() || wb.domain}",\n  modules: ${JSON.stringify(pickedModules)}\n});`;

  const copySnippet = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(plainSnippet).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <MarketingShell product="app">
      {/* Neon Control Room Hero */}
      <section className="ld-hero">
        <div className="ld-hero__wash" aria-hidden="true" />
        <div className="chth-wrap ld-hero__inner">
          <h1 className="ld-hero__title">
            <span className="ld-hero__line1">{t('Run your business.')}</span>
            <span className="ld-hero__line2">{t('Own your cloud.')}</span>
          </h1>

          <p className="ld-hero__lede">
            {t('Core Engine plus all six modules—menus, coaching, bookings, storefront, recipe stock, and accounting—deploy to your Cloudflare account for $0/mo.')}
          </p>

          <form
            className="ld-console-form"
            onSubmit={(e) => {
              e.preventDefault();
              onLaunch(activeVertical, pickedModules);
            }}
          >
            <input
              type="text"
              value={domainInput}
              onChange={(e) => setDomainInput(e.target.value)}
              placeholder={t('Your domain (e.g. mycafe.com)')}
              aria-label={t('Custom Domain (optional)')}
              dir="ltr"
            />
            <button type="submit" className="ld-console-cta">
              {t('Launch your node')}
            </button>
          </form>

          <div className="ld-hero__actions">
            <button type="button" className="ld-ghost-btn" onClick={onOpenDashboard}>
              {t('Control Plane')}
            </button>
            <span className="ld-tag">{t('All 6 modules $0 forever')}</span>
          </div>
        </div>
      </section>

      {/* Grayscale Ecosystem & Stack Strip */}
      <div className="ld-logo-strip">
        <div className="chth-wrap ld-logo-strip__row" dir="ltr">
          <a href="/id">/id</a>
          <a href="https://ad.chth.xyz" target="_blank" rel="noreferrer">ad.chth.xyz</a>
          <span>Cloudflare Workers</span>
          <span>D1 &amp; KV</span>
          <span>Ed25519 PKCE</span>
        </div>
      </div>

      <MetricStrip
        metrics={[
          { value: t('All 6 modules $0 forever'), label: t('Launch your node') },
          { value: '/id', label: t('CHTH ID PKCE') },
          { value: 'ad.chth.xyz', label: t('CHTH B2B Ads') },
        ]}
      />
      <FeatureGrid
        items={[
          { title: t('Customer'), body: t('Serve guests on /, run shift operations on /desk, and reconcile accounting on /admin from a single deployment.') },
          { title: t('Daily Ops'), body: t('Live KDS and shift queue synchronized at the edge') },
          { title: t('Owner Admin'), body: t('Zero admin bundle shipped to public guests') },
        ]}
      />

      {/* Tabbed 2-Column Live Workspace Showcase */}
      <section className="ld-section" id="inside">
        <div className="chth-wrap">
          <div className="ld-tabs-wrap">
            <div className="seg-scroll">
              <div className="ld-tabs" role="tablist" aria-label={t('Single domain')}>
                {([
                  ['/', t('Customer')],
                  ['/desk', t('Daily Ops')],
                  ['/admin', t('Owner Admin')],
                ] as const).map(([route, label]) => {
                  const active = surfaceTab === route;
                  return (
                    <button
                      key={route}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      className={`ld-tab ${active ? 'ld-tab--active' : ''}`}
                      onClick={() => setSurfaceTab(route)}
                    >
                      {active && <span className="ld-tab__dot" aria-hidden="true" />}
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="ld-split">
            <div className="ld-split__copy">
              <h2 className="ld-heading">{t('One Worker. Three live workspaces.')}</h2>
              <p className="ld-body-muted">
                {t('Serve guests on /, run shift operations on /desk, and reconcile accounting on /admin from a single deployment.')}
              </p>

              <ul className="ld-checklist">
                <li>
                  <CheckIcon />
                  <span>{t('Zero admin bundle shipped to public guests')}</span>
                </li>
                <li>
                  <CheckIcon />
                  <span>{t('Live KDS and shift queue synchronized at the edge')}</span>
                </li>
                <li>
                  <CheckIcon />
                  <span>{t('Single domain on your own Cloudflare account')}</span>
                </li>
              </ul>

              <div className="ld-subcard">
                <span style={{ fontSize: '0.8125rem', color: 'var(--muted)' }}>
                  {t('Business preset')}
                </span>
                <div className="seg-scroll">
                  <KitSegmented
                    locale={locale}
                    name="wb-vertical"
                    label={t('Business preset')}
                    size="sm"
                    value={activeVertical}
                    options={[
                      { value: 'cafe', label: t('Café') },
                      { value: 'gym', label: t('Gym') },
                      { value: 'salon', label: t('Salon') },
                      { value: 'retail', label: t('Retail') },
                      { value: 'clinic', label: t('Clinic') },
                      { value: 'general', label: t('Custom') },
                    ]}
                    onChange={(v) => selectVertical(v as BusinessVertical)}
                  />
                </div>
              </div>
            </div>

            {/* Pure White Product UI Panel contrasting Midnight Ink */}
            <figure className="ld-white-panel" aria-label={t('Deploying node')}>
              <div className="ld-wp-head">
                <div className="ld-wp-domain">
                  <span className="ld-wp-live" aria-hidden="true" />
                  <span dir="ltr">{wb.domain}{surfaceTab}</span>
                </div>
                <span className="ld-wp-badge" dir="ltr">{wb.script}</span>
              </div>

              {surfaceTab === '/' && (
                <div key={`${activeVertical}-root`} className="chth-step-enter" style={{ display: 'grid', gap: '0.75rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.875rem' }}>
                    <strong>{wb.venue}</strong>
                    <span style={{ color: '#58595b' }}>{t(wb.subtitleKey)}</span>
                  </div>
                  <div className="ld-wp-rows">
                    {wb.items.map((item) => (
                      <div className="ld-wp-row" key={item.nameKey}>
                        <div style={{ minWidth: 0 }}>
                          <strong>{t(item.nameKey)}</strong>
                          <span className="ld-wp-meta">{item.meta}</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          {item.price > 0 && (
                            <span className="tabular" style={{ fontFamily: 'var(--mono)', fontSize: '0.8125rem' }} dir="ltr">
                              ${formatNumber(item.price, locale)}
                            </span>
                          )}
                          <button type="button" className="ld-wp-btn" onClick={() => setBagCount((c) => c + 1)}>
                            + {t('Add')}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="ld-wp-foot">
                    <span>
                      {t('Selected items')}: <strong className="tabular">{formatNumber(bagCount, locale)}</strong>
                    </span>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      {bagCount > 0 && (
                        <button type="button" className="ld-wp-btn" onClick={() => setBagCount(0)}>
                          {t('Clear')}
                        </button>
                      )}
                      <button
                        type="button"
                        className="ld-wp-btn"
                        style={{ background: 'var(--chth-product-accent)', color: 'var(--chth-product-on-accent)', borderColor: 'var(--chth-product-accent)' }}
                        onClick={() => onLaunch(activeVertical, pickedModules)}
                      >
                        {t('Deploy this preset')}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {surfaceTab === '/desk' && (
                <div key={`${activeVertical}-desk`} className="chth-step-enter" style={{ display: 'grid', gap: '0.75rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.875rem' }}>
                    <strong>{t('Live order queue')}</strong>
                    <span style={{ color: 'var(--chth-product-accent)', fontWeight: 600 }}>● {t('Active')}</span>
                  </div>
                  <div className="ld-wp-rows">
                    {wb.tickets.map((ticket, i) => {
                      const idx = i as 0 | 1;
                      const stage = stageNames[ticketStages[idx]];
                      return (
                        <div className="ld-wp-row" key={ticket.code}>
                          <div style={{ minWidth: 0 }}>
                            <strong>{t(ticket.descKey)}</strong>
                            <span className="ld-wp-meta" dir="ltr">
                              {ticket.code} · {t(stage)}
                            </span>
                          </div>
                          <button type="button" className="ld-wp-btn" onClick={() => advanceTicket(idx)}>
                            {t('Advance stage')}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {surfaceTab === '/admin' && (
                <div key={`${activeVertical}-admin`} className="chth-step-enter" style={{ display: 'grid', gap: '0.75rem' }}>
                  <div className="ld-wp-rows">
                    <div className="ld-wp-row">
                      <span>{t('Cash / Clearing DR')}</span>
                      <strong className="tabular" style={{ fontFamily: 'var(--mono)', color: 'var(--chth-product-accent)' }} dir="ltr">
                        +{currencyLabel(128400)}
                      </strong>
                    </div>
                    <div className="ld-wp-row">
                      <span>{t('Sales Revenue CR')}</span>
                      <strong className="tabular" style={{ fontFamily: 'var(--mono)' }} dir="ltr">
                        +{currencyLabel(128400)}
                      </strong>
                    </div>
                    <div className="ld-wp-row" style={{ display: 'grid', gap: '0.35rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8125rem' }}>
                        <span>{t('Espresso beans')}</span>
                        <span className="tabular">{formatNumber(4.1, locale)} kg</span>
                      </div>
                      <KitProgress locale={locale} value={72} max={100} label={t('Espresso beans')} />
                    </div>
                  </div>
                  <div className="ld-wp-partner">
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--chth-product-accent)', fontWeight: 600 }}>
                      <span>{t('Quiet partner card (ad.chth.xyz)')}</span>
                      <span dir="ltr">{wb.adNote}</span>
                    </div>
                    <strong style={{ fontSize: '0.875rem', color: '#0e0e0e' }}>{wb.adTitle}</strong>
                    <span style={{ fontSize: '0.75rem', color: '#58595b' }}>
                      {t('Shown only here inside /admin. Never shown to guests on / or staff on /desk.')}
                    </span>
                  </div>
                </div>
              )}
            </figure>
          </div>
        </div>
      </section>

      {/* Code Snippet + Zero-Subscription Modules Split */}
      <section className="ld-section" id="pricing">
        <div className="chth-wrap" id="modules">
          <div className="ld-split" style={{ alignItems: 'start' }}>
            <div className="ld-split__copy">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                <h2 className="ld-heading">{t('Copy, deploy, own.')}</h2>
                <span className="ld-tag" dir="ltr">$0 / mo</span>
              </div>
              <p className="ld-body-muted">
                {t('Core Engine plus every product module. Revenue is ads only.')}
              </p>

              <div className="module-list">
                {modules.map((m) => (
                  <div className="module-row" key={m.id}>
                    <div className="module-row__lead">
                      <ModuleIcon moduleId={m.id} />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <KitCheckbox
                          locale={locale}
                          name={`mod-${m.id}`}
                          label={t(m.name)}
                          checked={pickedModules.includes(m.id)}
                          onChange={(next) => toggleModule(m.id, next)}
                        />
                        <div className="bento-tile__desc" style={{ paddingInlineStart: '1.75rem', marginTop: 2 }}>
                          {t(m.description)}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="ld-subcard">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                  <strong style={{ fontSize: '0.9375rem' }}>{t('How CHTH stays free')}</strong>
                  <span className="ld-tag" dir="ltr">ad.chth.xyz</span>
                </div>
                <p className="bento-tile__desc">
                  {t('Each tenant /admin panel reserves one quiet, verified B2B supplier slot funded by partners on ad.chth.xyz. Customer QR menus and /desk counters never show ads or cross-site trackers.')}
                </p>
              </div>

              <div className="chth-cta-row">
                <KitButton
                  locale={locale}
                  variant="solid"
                  tone="accent"
                  label={t('Continue with selected modules')}
                  onClick={() => onLaunch(activeVertical, pickedModules)}
                />
                <a className="ld-ghost-btn" href="https://ad.chth.xyz" target="_blank" rel="noreferrer">
                  {t('Explore ad.chth.xyz')}
                </a>
              </div>
            </div>

            {/* Dark Carbon Code Snippet Block */}
            <div className="ld-code-panel">
              <div className="ld-code-bar">
                <div className="ld-code-tabs" role="tablist">
                  {([
                    ['wrangler', 'wrangler.jsonc'],
                    ['jwt', 'session.json'],
                    ['deploy', 'deploy.ts'],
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

              {codeTab === 'wrangler' && (
                <pre className="ld-code-pre">
                  <code>
                    <span className="tok-cm">{'// Deploys directly to your Cloudflare account\n'}</span>
                    {'{\n  '}
                    <span className="tok-str">"name"</span>: <span className="tok-str">"{wb.script}"</span>,{'\n  '}
                    <span className="tok-str">"routes"</span>: [{' { '}
                    <span className="tok-str">"pattern"</span>: <span className="tok-str">"{domainInput.trim() || wb.domain}"</span>, <span className="tok-str">"custom_domain"</span>: <span className="tok-lit">true</span>
                    {' } '}],{'\n  '}
                    <span className="tok-str">"vars"</span>: {'{\n    '}
                    <span className="tok-str">"AUTH"</span>: <span className="tok-str">"/id"</span>,{'\n    '}
                    <span className="tok-str">"PRICE"</span>: <span className="tok-str">"$0 / mo"</span>
                    {'\n  }\n}'}
                  </code>
                </pre>
              )}

              {codeTab === 'jwt' && (
                <pre className="ld-code-pre">
                  <code>
                    <span className="tok-cm">{'// Ed25519 signed capability token\n'}</span>
                    {'{\n  '}
                    <span className="tok-str">"iss"</span>: <span className="tok-str">"/id"</span>,{'\n  '}
                    <span className="tok-str">"vertical"</span>: <span className="tok-str">"{activeVertical}"</span>,{'\n  '}
                    <span className="tok-str">"modules"</span>: <span className="tok-kw">{JSON.stringify(pickedModules)}</span>,{'\n  '}
                    <span className="tok-str">"freeForever"</span>: <span className="tok-lit">true</span>
                    {'\n}'}
                  </code>
                </pre>
              )}

              {codeTab === 'deploy' && (
                <pre className="ld-code-pre">
                  <code>
                    <span className="tok-kw">await</span> chth.deployNode({'{'}
                    {'\n  '}vertical: <span className="tok-str">"{activeVertical}"</span>,
                    {'\n  '}domain: <span className="tok-str">"{domainInput.trim() || wb.domain}"</span>,
                    {'\n  '}modules: <span className="tok-str">{JSON.stringify(pickedModules)}</span>,
                    {'\n  '}subscriptionCents: <span className="tok-lit">0</span>
                    {'\n}'});
                  </code>
                </pre>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 3-Column Carbon Vertical Cards */}
      <section className="ld-section" id="verticals">
        <div className="chth-wrap" style={{ display: 'grid', gap: '2rem' }}>
          <div style={{ maxWidth: '46rem', display: 'grid', gap: '0.75rem' }}>
            <h2 className="ld-heading">{t('Deploy the tools your business actually uses.')}</h2>
            <p className="ld-body-muted">
              {t('Selecting a sector configures the live preview above and preloads all recommended free modules.')}
            </p>
          </div>

          <div className="ld-card-grid">
            {verticals.map((v) => {
              const selected = activeVertical === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  aria-pressed={selected}
                  className={`ld-card ${selected ? 'ld-card--selected' : ''}`}
                  onClick={() => selectVertical(v.id, v.defaultModules)}
                >
                  <div className="ld-card__head">
                    <VerticalIcon vertical={v.id} />
                    <span className="ld-tag">{selected ? t('Active') : t('Free')}</span>
                  </div>
                  <strong style={{ fontSize: '1.125rem', fontWeight: 500 }}>{t(v.name)}</strong>
                  <p className="bento-tile__desc">{t(v.tagline)}</p>
                  <span style={{ fontFamily: 'var(--mono)', fontSize: '0.75rem', color: 'var(--dim)' }} dir="ltr">
                    {v.defaultModules.join(' · ')}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3-Column Ecosystem Resources + FAQ */}
      <section className="ld-section" id="faq">
        <div className="chth-wrap" style={{ display: 'grid', gap: '3rem' }}>
          <div style={{ display: 'grid', gap: '1.75rem' }}>
            <h2 className="ld-heading">{t('Integrate across the CHTH platform')}</h2>
            <div className="ld-card-grid">
              <a href="https://chth.wtf/docs" target="_blank" rel="noreferrer" className="ld-card">
                <div className="ld-card__head">
                  <span style={{ fontFamily: 'var(--mono)', color: 'var(--accent-ink)', fontSize: '0.875rem' }} dir="ltr">chth.wtf/docs</span>
                </div>
                <strong style={{ fontSize: '1.125rem', fontWeight: 500 }}>{t('CHTH Hub & Docs')}</strong>
                <p className="bento-tile__desc">{t('Architecture docs and open-source code.')}</p>
              </a>

              <a href="/id" className="ld-card">
                <div className="ld-card__head">
                  <span style={{ fontFamily: 'var(--mono)', color: 'var(--accent-ink)', fontSize: '0.875rem' }} dir="ltr">/id</span>
                </div>
                <strong style={{ fontSize: '1.125rem', fontWeight: 500 }}>{t('CHTH ID PKCE')}</strong>
                <p className="bento-tile__desc">{t('Passwordless OAuth & Telegram identity with zero trackers.')}</p>
              </a>

              <a href="https://ad.chth.xyz" target="_blank" rel="noreferrer" className="ld-card">
                <div className="ld-card__head">
                  <span style={{ fontFamily: 'var(--mono)', color: 'var(--accent-ink)', fontSize: '0.875rem' }} dir="ltr">ad.chth.xyz</span>
                </div>
                <strong style={{ fontSize: '1.125rem', fontWeight: 500 }}>{t('CHTH B2B Ads')}</strong>
                <p className="bento-tile__desc">{t('Partner placements in /admin that keep every tool free.')}</p>
              </a>
            </div>
          </div>

          <div style={{ maxWidth: '52rem', display: 'grid', gap: '1.25rem' }}>
            <h2 className="ld-heading">{t('Common questions')}</h2>
            <div className="faq-list">
              <details className="faq-item" open>
                <summary>{t('How is everything completely free?')}</summary>
                <p>{t('Your tenant Worker runs on your own Cloudflare free plan, while open-source development is funded by one privacy-safe B2B partner card shown exclusively inside /admin via ad.chth.xyz. Customers and checkout flows stay completely ad-free.')}</p>
              </details>
              <details className="faq-item">
                <summary>{t('Can I combine Café Menu, Gym Coaching, and E-Commerce in one business?')}</summary>
                <p>{t('Yes. Every tenant node ships one unified D1 schema. Turning a product on or off is a setting for that business, and no purchase is required.')}</p>
              </details>
              <details className="faq-item">
                <summary>{t('Why does CHTH App authenticate through CHTH ID?')}</summary>
                <p>{t('CHTH ID issues short-lived Ed25519 identity tokens across CHTH services without tracking cookies or third-party ad brokers.')}</p>
              </details>
            </div>
          </div>
        </div>
      </section>
      <CtaBand
        title={t('Launch your node')}
        body={t('Core Engine plus all six modules—menus, coaching, bookings, storefront, recipe stock, and accounting—deploy to your Cloudflare account for $0/mo.')}
        actions={<KitButton locale={locale} variant="solid" tone="accent" label={t('Launch your node')} onClick={() => onLaunch(activeVertical, pickedModules)} />}
      />
    </MarketingShell>
  );
}
