import React, { useState } from 'react';
import type { BusinessVertical, ModuleId, ModuleMetadata, PlanTier } from '@chth/types';
import {
  formatNumber,
  KitButton,
  KitCheckbox,
  KitProgress,
  KitSegmented,
  useLocale,
  useTranslator,
} from '@chth/ui';
import { APP_STRINGS } from './i18n.ts';
import { ByocWireSvg, ModuleIcon, VerticalIcon } from './Graphics.tsx';

export interface VerticalPresetView {
  id: BusinessVertical;
  name: string;
  tagline: string;
  defaultModules: ModuleId[];
  recommendedTier: PlanTier;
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

export function Landing({
  verticals,
  modules,
  onLaunch,
  onOpenDashboard,
}: {
  verticals: VerticalPresetView[];
  modules: ModuleMetadata[];
  onLaunch: (vertical: BusinessVertical, pickedModules: ModuleId[], tier: PlanTier) => void;
  onOpenDashboard: () => void;
}) {
  const { locale } = useLocale();
  const t = useTranslator(APP_STRINGS);

  const [activeVertical, setActiveVertical] = useState<BusinessVertical>('cafe');
  const [pickedModules, setPickedModules] = useState<ModuleId[]>(['cafe-menu', 'inventory', 'loyalty']);
  const [surfaceTab, setSurfaceTab] = useState<'/' | '/desk' | '/admin'>('/');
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

  return (
    <>
      {/* Hero Stage + Interactive Full-Width Tenant Workbench */}
      <section className="hero-stage">
        <div className="chth-wrap hero-inner">
          <div className="hero-header">
            <div>
              <h1 className="chth-display hero-title">
                {t('Run your entire business on your own Cloudflare.')}
              </h1>
            </div>
            <div className="hero-aside">
              <p className="hero-lede">
                {t('Core Engine plus all six modules—menus, coaching, bookings, storefront, recipe stock, and accounting—deploy to your Cloudflare account for $0/mo.')}
              </p>
              <div className="chth-cta-row">
                <KitButton
                  locale={locale}
                  variant="solid"
                  tone="accent"
                  size="lg"
                  label={t('Launch your node')}
                  onClick={() => onLaunch(activeVertical, pickedModules, 'starter')}
                />
                <KitButton
                  locale={locale}
                  variant="outline"
                  tone="neutral"
                  size="lg"
                  label={t('Control Plane')}
                  onClick={onOpenDashboard}
                />
              </div>
              <ul className="hero-facts">
                <li>{t('MIT licensed')}</li>
                <li>{t('All 6 modules $0 forever')}</li>
                <li>{t('No tracking cookies')}</li>
              </ul>
            </div>
          </div>

          {/* Live Interactive Workbench */}
          <figure className="workbench" aria-label={t('Deploying node')}>
            <div className="workbench__top">
              <div className="workbench__host">
                <span className="workbench__dot" aria-hidden="true" />
                <span dir="ltr">{wb.domain}</span>
              </div>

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

              <KitButton
                locale={locale}
                variant="soft"
                tone="accent"
                size="sm"
                label={t('Deploy this preset')}
                onClick={() => onLaunch(activeVertical, pickedModules, 'starter')}
              />
            </div>

            <div className="workbench__routes" role="tablist" aria-label={t('Single domain')}>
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
                    className={`route-tab ${active ? 'route-tab--active' : ''}`}
                    onClick={() => setSurfaceTab(route)}
                  >
                    <code dir="ltr">{route}</code>
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {surfaceTab === '/' && (
              <div key={`${activeVertical}-root`} className="workbench__body chth-step-enter">
                <div className="wb-pane">
                  <div className="wb-pane__head">
                    <strong>{wb.venue}</strong>
                    <span style={{ color: 'var(--muted)' }}>{t(wb.subtitleKey)}</span>
                  </div>
                  <div className="wb-list">
                    {wb.items.map((item) => (
                      <div className="wb-item" key={item.nameKey}>
                        <div style={{ minWidth: 0 }}>
                          <strong>{t(item.nameKey)}</strong>
                          <span className="wb-item__meta">{item.meta}</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
                          {item.price > 0 && (
                            <span className="tabular" style={{ fontFamily: 'var(--mono)', fontSize: 'var(--chth-text-13)' }} dir="ltr">
                              ${formatNumber(item.price, locale)}
                            </span>
                          )}
                          <button
                            type="button"
                            className="wb-action"
                            onClick={() => setBagCount((c) => c + 1)}
                          >
                            + {t('Add')}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <aside className="wb-sidebar">
                  <div className="wb-pane__head">
                    <strong>{t('Selected items')}</strong>
                    <span className="tabular" style={{ fontFamily: 'var(--mono)', color: 'var(--accent-ink)' }}>
                      {formatNumber(bagCount, locale)}
                    </span>
                  </div>
                  <p className="bento-tile__desc">
                    {t('Guests scan a QR code to browse menus, book classes, or buy products on your domain.')}
                  </p>
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <KitButton
                      locale={locale}
                      variant="solid"
                      tone="accent"
                      size="sm"
                      label={t('Deploy this preset')}
                      onClick={() => onLaunch(activeVertical, pickedModules, 'starter')}
                    />
                    {bagCount > 0 && (
                      <button type="button" className="wb-action" onClick={() => setBagCount(0)}>
                        {t('Clear')}
                      </button>
                    )}
                  </div>
                </aside>
              </div>
            )}

            {surfaceTab === '/desk' && (
              <div key={`${activeVertical}-desk`} className="workbench__body chth-step-enter">
                <div className="wb-pane">
                  <div className="wb-pane__head">
                    <strong>{t('Live order queue')}</strong>
                    <span style={{ color: 'var(--chth-success-text)', fontFamily: 'var(--mono)', fontSize: 'var(--chth-text-12)' }}>
                      ● {t('Active')}
                    </span>
                  </div>
                  <div className="wb-list">
                    {wb.tickets.map((ticket, i) => {
                      const idx = i as 0 | 1;
                      const stage = stageNames[ticketStages[idx]];
                      return (
                        <div className="wb-item" key={ticket.code}>
                          <div style={{ minWidth: 0 }}>
                            <strong>{t(ticket.descKey)}</strong>
                            <span className="wb-item__meta" dir="ltr">
                              {ticket.code} · {t(stage)}
                            </span>
                          </div>
                          <button type="button" className="wb-action" onClick={() => advanceTicket(idx)}>
                            {t('Advance stage')}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <aside className="wb-sidebar">
                  <strong style={{ fontSize: 'var(--chth-text-14)' }}>{t('Daily Ops')}</strong>
                  <p className="bento-tile__desc">{t('Station KDS & counter actions sync instantly across tabs.')}</p>
                </aside>
              </div>
            )}

            {surfaceTab === '/admin' && (
              <div key={`${activeVertical}-admin`} className="workbench__body chth-step-enter">
                <div className="wb-pane">
                  <div className="wb-pane__head">
                    <strong>{t('Double-entry & payroll')}</strong>
                    <span style={{ fontFamily: 'var(--mono)', fontSize: 'var(--chth-text-12)', color: 'var(--muted)' }}>
                      <code dir="ltr">/admin</code>
                    </span>
                  </div>
                  <div className="wb-list">
                    <div className="wb-item">
                      <span>{t('Cash / Clearing DR')}</span>
                      <strong className="tabular" style={{ fontFamily: 'var(--mono)', color: 'var(--chth-success-text)' }} dir="ltr">
                        +{currencyLabel(128400)}
                      </strong>
                    </div>
                    <div className="wb-item">
                      <span>{t('Sales Revenue CR')}</span>
                      <strong className="tabular" style={{ fontFamily: 'var(--mono)' }} dir="ltr">
                        +{currencyLabel(128400)}
                      </strong>
                    </div>
                    <div className="wb-item" style={{ display: 'grid', gap: '0.4rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--chth-text-13)' }}>
                        <span>{t('Espresso beans')}</span>
                        <span className="tabular">{formatNumber(4.1, locale)} kg</span>
                      </div>
                      <KitProgress locale={locale} value={72} max={100} label={t('Espresso beans')} />
                    </div>
                  </div>
                </div>

                <aside className="wb-sidebar">
                  <div className="wb-ad-slot">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'var(--accent-ink)', fontWeight: 600 }}>
                      <span>{t('Quiet partner card (ad.chth.xyz)')}</span>
                      <span dir="ltr">{wb.adNote}</span>
                    </div>
                    <strong style={{ fontSize: 'var(--chth-text-14)' }}>{wb.adTitle}</strong>
                    <span style={{ color: 'var(--muted)' }}>
                      {t('Shown only here inside /admin. Never shown to guests on / or staff on /desk.')}
                    </span>
                  </div>
                </aside>
              </div>
            )}

            <figcaption className="workbench__foot">
              <span dir="ltr">{wb.script}</span>
              <span dir="ltr">KV + D1 · LICENSE_JWT: {pickedModules.length}</span>
              <span dir="ltr">SSO: id.chth.wtf (PKCE)</span>
              <span style={{ color: 'var(--chth-success-text)' }}>$0 / mo</span>
            </figcaption>
          </figure>
        </div>
      </section>

      {/* Industry Presets Hairline Matrix */}
      <section className="chth-band" id="verticals">
        <div className="chth-wrap">
          <div className="band-head">
            <h2 className="chth-display band-title">
              {t('Built for six business models, customizable for any.')}
            </h2>
            <p className="band-sub">
              {t('Selecting a sector configures the live preview above and preloads all recommended free modules.')}
            </p>
          </div>

          <div className="hairline-grid hairline-grid--3">
            {verticals.map((v) => {
              const selected = activeVertical === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  aria-pressed={selected}
                  className={`hairline-cell vertical-cell ${selected ? 'vertical-cell--selected' : ''}`}
                  onClick={() => selectVertical(v.id, v.defaultModules)}
                >
                  <div className="vertical-cell__top">
                    <VerticalIcon vertical={v.id} />
                    {selected && (
                      <span style={{ fontFamily: 'var(--mono)', fontSize: 'var(--chth-text-11)', color: 'var(--accent-ink)', fontWeight: 600 }}>
                        ● {t('Active')}
                      </span>
                    )}
                  </div>
                  <strong style={{ fontSize: 'var(--chth-text-16)' }}>{t(v.name)}</strong>
                  <p className="bento-tile__desc">{t(v.tagline)}</p>
                  <div className="vertical-cell__mods" dir="ltr">
                    {v.defaultModules.join(' · ')}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* All Six Modules Free + Ethical Sustainability */}
      <section className="chth-band" id="pricing">
        <div className="chth-wrap" id="modules">
          <div className="band-head">
            <h2 className="chth-display band-title">
              {t('All six modules. Zero subscriptions.')}
            </h2>
            <p className="band-sub">
              {t('Core Engine plus every industry module run on your own Cloudflare free tier for $0/mo forever.')}
            </p>
          </div>

          <div className="pricing-split">
            <div style={{ display: 'grid', gap: '1rem' }}>
              <div className="hairline-grid" style={{ gridTemplateColumns: 'minmax(0, 1fr)' }}>
                <div className="hairline-cell" style={{ gap: '0.85rem' }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.625rem', flexWrap: 'wrap' }}>
                    <span className="free-figure" dir="ltr">$0</span>
                    <span style={{ fontFamily: 'var(--mono)', fontSize: 'var(--chth-text-13)', color: 'var(--muted)' }}>
                      {t('per mo')} · {t('100% Free forever')}
                    </span>
                  </div>
                  <strong style={{ fontSize: 'var(--chth-text-16)' }}>{t('Core Engine')}</strong>
                  <ul style={{ margin: 0, paddingInlineStart: '1.1rem', display: 'grid', gap: '0.45rem', fontSize: 'var(--chth-text-14)', color: 'var(--muted)' }}>
                    <li>{t('Universal Catalog (menu, services, physical SKUs)')}</li>
                    <li>{t('Customer CRM & Order History')}</li>
                    <li>{t('Double-Entry Accounting Ledger')}</li>
                    <li>{t('Staff Roles, Shifts & Commission Payroll')}</li>
                  </ul>
                </div>

                <div className="hairline-cell" style={{ background: 'var(--surface-0)', gap: '0.65rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                    <strong style={{ fontSize: 'var(--chth-text-15)' }}>{t('How CHTH stays free')}</strong>
                    <code dir="ltr" style={{ fontFamily: 'var(--mono)', fontSize: 'var(--chth-text-12)', color: 'var(--accent-ink)' }}>
                      ad.chth.xyz
                    </code>
                  </div>
                  <p className="bento-tile__desc">
                    {t('Each tenant /admin panel reserves one quiet, verified B2B supplier slot funded by partners on ad.chth.xyz. Customer QR menus and /desk counters never show ads or cross-site trackers.')}
                  </p>
                  <div>
                    <KitButton
                      locale={locale}
                      variant="outline"
                      tone="neutral"
                      size="sm"
                      label={t('Explore ad.chth.xyz')}
                      href="https://ad.chth.xyz"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div>
              <div className="module-list">
                {modules.map((m) => {
                  const checked = pickedModules.includes(m.id);
                  return (
                    <div className="module-row" key={m.id}>
                      <div className="module-row__lead">
                        <ModuleIcon moduleId={m.id} />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <KitCheckbox
                            locale={locale}
                            name={`mod-${m.id}`}
                            label={t(m.name)}
                            checked={checked}
                            onChange={(next) => toggleModule(m.id, next)}
                          />
                          <div className="bento-tile__desc" style={{ paddingInlineStart: '1.75rem', marginTop: 2 }}>
                            {t(m.description)}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="free-summary-bar">
                <div>
                  <span style={{ display: 'block', fontSize: 'var(--chth-text-12)', color: 'var(--muted)' }}>
                    {t('All selected modules are 100% free')}
                  </span>
                  <strong className="tabular" style={{ fontFamily: 'var(--mono)', fontSize: 'var(--chth-text-16)', color: 'var(--chth-success-text)' }}>
                    {t('$0 / mo forever')}
                  </strong>
                </div>
                <div className="chth-cta-row">
                  <KitButton
                    locale={locale}
                    variant="solid"
                    tone="accent"
                    label={t('Continue with selected modules')}
                    onClick={() => onLaunch(activeVertical, pickedModules, 'starter')}
                  />
                  <KitButton
                    locale={locale}
                    variant="outline"
                    tone="neutral"
                    label={t('Control Plane')}
                    onClick={onOpenDashboard}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Full-Width BYOC Infrastructure Ownership */}
      <section className="chth-band" id="ownership">
        <div className="chth-wrap">
          <div className="band-head">
            <h2 className="chth-display band-title">
              {t('Your cloud account, your database, your domain.')}
            </h2>
            <p className="band-sub">
              {t('Your node executes inside your own Cloudflare account. CHTH provisions the Worker, KV, D1, and scoped PKCE auth—and steps out of the way.')}
            </p>
          </div>

          <ByocWireSvg
            nodes={{
              identityTitle: t('CHTH ID'),
              identitySub: t('PKCE sign-in, no cookies'),
              edgeTitle: t('Your Cloudflare account'),
              edgeSub: t('Worker, KV & D1 belong to you'),
              domainTitle: t('Single domain'),
              domainSub: '/, /desk, /admin',
            }}
          />

          <div className="hairline-grid hairline-grid--3" style={{ marginTop: '1.25rem' }}>
            <div className="hairline-cell">
              <strong style={{ fontSize: 'var(--chth-text-15)' }}>{t('Zero vendor lock-in')}</strong>
              <p className="bento-tile__desc">{t('Open-source schema and standard Hono + React code. Export or self-host anytime.')}</p>
            </div>
            <div className="hairline-cell">
              <strong style={{ fontSize: 'var(--chth-text-15)' }}>{t('Revocable scoped token')}</strong>
              <p className="bento-tile__desc">{t('Connect via Cloudflare OAuth or narrow API token encrypted with AES-GCM v2.')}</p>
            </div>
            <div className="hairline-cell">
              <strong style={{ fontSize: 'var(--chth-text-15)' }}>{t('Graceful R2 fallback')}</strong>
              <p className="bento-tile__desc">{t('Starts cleanly on KV + D1 with external image support if R2 is inactive on your account.')}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Ecosystem & Concise FAQ */}
      <section className="chth-band" id="faq">
        <div className="chth-wrap" style={{ display: 'grid', gap: '2.5rem' }}>
          <div>
            <div className="band-head">
              <h2 className="chth-display band-title">{t('Part of the CHTH ecosystem')}</h2>
            </div>
            <div className="hairline-grid hairline-grid--4">
              <a href="https://chth.wtf" target="_blank" rel="noreferrer" className="hairline-cell eco-cell">
                <span className="eco-domain" dir="ltr">chth.wtf</span>
                <p className="bento-tile__desc">{t('Open-source engineering portfolio & ecosystem hub')}</p>
              </a>
              <a href="https://id.chth.wtf" target="_blank" rel="noreferrer" className="hairline-cell eco-cell">
                <span className="eco-domain" dir="ltr">id.chth.wtf</span>
                <p className="bento-tile__desc">{t('Passwordless & Ed25519 PKCE SSO across all CHTH nodes')}</p>
              </a>
              <div className="hairline-cell" style={{ background: 'color-mix(in srgb, var(--chth-accent) 7%, var(--surface-1))' }}>
                <span className="eco-domain" dir="ltr">chth.xyz</span>
                <p className="bento-tile__desc">{t('Free modular Business OS deployed to your own Cloudflare')}</p>
              </div>
              <a href="https://ad.chth.xyz" target="_blank" rel="noreferrer" className="hairline-cell eco-cell">
                <span className="eco-domain" dir="ltr">ad.chth.xyz</span>
                <p className="bento-tile__desc">{t('Ethical /admin-only B2B sponsorships funding free tools')}</p>
              </a>
            </div>
          </div>

          <div style={{ maxWidth: '56rem' }}>
            <h2 className="chth-display band-title" style={{ marginBottom: '1.25rem' }}>
              {t('Common questions')}
            </h2>
            <div className="faq-list">
              <details className="faq-item" open>
                <summary>{t('How is everything completely free?')}</summary>
                <p>{t('Your tenant Worker runs on your own Cloudflare free plan, while open-source development is funded by one privacy-safe B2B partner card shown exclusively inside /admin via ad.chth.xyz. Customers and checkout flows stay completely ad-free.')}</p>
              </details>
              <details className="faq-item">
                <summary>{t('Can I combine Café Menu, Gym Coaching, and E-Commerce in one business?')}</summary>
                <p>{t('Yes. Every tenant node ships one unified D1 schema covering all modules. Enabling or removing modules updates your signed LICENSE_JWT and lazy-loads the UI without migrations.')}</p>
              </details>
              <details className="faq-item">
                <summary>{t('Why does CHTH App authenticate through CHTH ID?')}</summary>
                <p>{t('CHTH ID issues short-lived Ed25519 identity tokens across CHTH services without tracking cookies or third-party ad brokers.')}</p>
              </details>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
