import React, { useState } from 'react';
import type { BusinessVertical, ModuleId, ModuleMetadata, PlanTier } from '@chth/types';
import {
  formatNumber,
  KitButton,
  KitCheckbox,
  KitChip,
  KitProgress,
  KitSegmented,
  useLocale,
  useTranslator,
} from '@chth/ui';
import { APP_STRINGS } from './i18n.ts';
import {
  ByocWireSvg,
  KdsOrderBoard,
  ModuleIcon,
  SalesSparklineSvg,
  VerticalIcon,
} from './Graphics.tsx';

export interface VerticalPresetView {
  id: BusinessVertical;
  name: string;
  tagline: string;
  defaultModules: ModuleId[];
  recommendedTier: PlanTier;
}

const PRESET_TERMINAL: Record<'cafe' | 'gym' | 'salon' | 'retail', { script: string; db: string; kv: string; domain: string; modules: string; lines: [string, string][] }> = {
  cafe: {
    script: 'chth-corner-beans',
    db: 'corner-beans-d1',
    kv: 'corner-beans-kv',
    domain: 'cornerbeans.cafe',
    modules: 'cafe-menu, inventory, loyalty',
    lines: [
      ['/', 'QR Table Menu · 24 items'],
      ['/desk', 'Bar KDS Tickets & POS'],
      ['/admin', 'BOM Stock & Ledger'],
    ],
  },
  gym: {
    script: 'chth-ironworks',
    db: 'ironworks-d1',
    kv: 'ironworks-kv',
    domain: 'ironworks.fit',
    modules: 'gym, booking, loyalty',
    lines: [
      ['/', 'Class Booking & Store'],
      ['/desk', 'Member Check-In Desk'],
      ['/admin', 'Coaching Programs & PRs'],
    ],
  },
  salon: {
    script: 'chth-atelier-spa',
    db: 'atelier-spa-d1',
    kv: 'atelier-spa-kv',
    domain: 'atelierspa.co',
    modules: 'booking, inventory, loyalty',
    lines: [
      ['/', 'Stylist Time Slots'],
      ['/desk', 'Chair Queue & Deposits'],
      ['/admin', 'Staff Commissions'],
    ],
  },
  retail: {
    script: 'chth-goods-market',
    db: 'goods-market-d1',
    kv: 'goods-market-kv',
    domain: 'goodsmarket.shop',
    modules: 'storefront, inventory, loyalty',
    lines: [
      ['/', 'Catalog & Checkout'],
      ['/desk', 'Pickup & Packing Desk'],
      ['/admin', 'Suppliers & Double-Entry'],
    ],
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

  const [preset, setPreset] = useState<'cafe' | 'gym' | 'salon' | 'retail'>('cafe');
  const [activeVertical, setActiveVertical] = useState<BusinessVertical>('cafe');
  const [phoneMode, setPhoneMode] = useState<'cafe' | 'gym'>('cafe');
  const [pickedModules, setPickedModules] = useState<ModuleId[]>(['cafe-menu', 'inventory', 'loyalty']);

  const term = PRESET_TERMINAL[preset];

  const selectVertical = (v: VerticalPresetView) => {
    setActiveVertical(v.id);
    setPickedModules(v.defaultModules);
    if (v.id === 'cafe' || v.id === 'gym' || v.id === 'salon' || v.id === 'retail') {
      setPreset(v.id);
    }
    if (v.id === 'gym') setPhoneMode('gym');
    if (v.id === 'cafe') setPhoneMode('cafe');
  };

  const toggleModule = (id: ModuleId, next: boolean) => {
    setPickedModules((prev) => (next ? [...new Set([...prev, id])] : prev.filter((m) => m !== id)));
  };

  const currencyLabel = (cents: number) => `$${formatNumber(Number((cents / 100).toFixed(2)), locale)}`;

  return (
    <>
      {/* Editorial Hero + Signature Provisioning Console */}
      <section className="chth-hero">
        <div className="chth-hero__glow" aria-hidden="true" />
        <div className="chth-wrap chth-hero__grid">
          <div>
            <div className="chth-kicker">
              <span className="chth-kicker__dot" aria-hidden="true" />
              <span>{t('Open source')}</span>
              <span>·</span>
              <span>{t('runs on the Cloudflare free plan')}</span>
            </div>

            <h1 className="chth-display chth-hero__title">
              {t('Your business,')} <em>{t('on your own')}</em> {t('Cloudflare.')}
            </h1>

            <p className="chth-hero__lede">
              {t('Menu, bookings, gym coaching, online store, recipe stock, payroll and double-entry books. One Worker deployed to your own Cloudflare account.')}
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
                label={t('See what runs inside')}
                href="#verticals"
              />
            </div>

            <ul className="chth-trust-list">
              <li>{t('MIT licensed on GitHub')}</li>
              <li>{t('All 6 modules 100% free')}</li>
              <li>{t('Essential cookies only')}</li>
            </ul>
          </div>

          {/* Signature Interactive Vignette */}
          <figure className="deploy-window" aria-label={t('Deploying node')}>
            <div className="deploy-window__bar">
              <div className="deploy-window__dots">
                <i /><i /><i />
                <span>{term.script}</span>
              </div>
              <KitSegmented
                locale={locale}
                name="hero-preset"
                label={t('Business preset')}
                size="sm"
                value={preset}
                options={[
                  { value: 'cafe', label: t('Café') },
                  { value: 'gym', label: t('Gym') },
                  { value: 'salon', label: t('Salon') },
                  { value: 'retail', label: t('Retail') },
                ]}
                onChange={(v) => {
                  const next = v as 'cafe' | 'gym' | 'salon' | 'retail';
                  setPreset(next);
                  setActiveVertical(next);
                  const found = verticals.find((item) => item.id === next);
                  if (found) setPickedModules(found.defaultModules);
                }}
              />
            </div>

            <div className="deploy-window__body">
              <div className="deploy-line">
                <span className="deploy-line__ok">✓</span>
                <span className="deploy-line__k">{t('D1 database')}</span>
                <span className="deploy-line__v" dir="ltr">{term.db}</span>
              </div>
              <div className="deploy-line">
                <span className="deploy-line__ok">✓</span>
                <span className="deploy-line__k">{t('KV namespace')}</span>
                <span className="deploy-line__v" dir="ltr">{term.kv}</span>
              </div>
              <div className="deploy-line">
                <span className="deploy-line__ok">✓</span>
                <span className="deploy-line__k">{t('R2 bucket')}</span>
                <span className="deploy-line__v">{t('Graceful fallback ready (optional)')}</span>
              </div>
              <div className="deploy-line">
                <span className="deploy-line__ok">✓</span>
                <span className="deploy-line__k" dir="ltr">LICENSE_JWT</span>
                <span className="deploy-line__v" dir="ltr">{term.modules}</span>
              </div>
              {term.lines.map(([route, desc]) => (
                <div className="deploy-line" key={route}>
                  <span className="deploy-line__ok">→</span>
                  <span className="deploy-line__k" dir="ltr">{route}</span>
                  <span className="deploy-line__v">{t(desc)}</span>
                </div>
              ))}
              <div className="deploy-surface-strip">
                <div>
                  <strong style={{ display: 'block', color: 'var(--fg)' }} dir="ltr">{term.domain}</strong>
                  <span style={{ color: 'var(--muted)' }}>{t('Single domain')}</span>
                </div>
                <span style={{ color: 'var(--chth-success-text)', fontWeight: 700 }}>● {t('Active')}</span>
              </div>
            </div>
          </figure>
        </div>
      </section>

      {/* Interactive Business Verticals Showcase */}
      <section className="chth-band" id="verticals">
        <div className="chth-wrap">
          <div className="chth-kicker">{t('Built for real venues')}</div>
          <h2 className="chth-display chth-band__title">
            {t('Pick your business type. Every tool starts enabled.')}
          </h2>
          <p className="chth-band__sub">
            {t('Selecting a venue configures your preview above and preloads all recommended free modules.')}
          </p>

          <div className="vertical-grid">
            {verticals.map((v) => {
              const selected = activeVertical === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  aria-pressed={selected}
                  className={`vertical-card ${selected ? 'vertical-card--selected' : ''}`}
                  onClick={() => selectVertical(v)}
                >
                  <div className="vertical-card__head">
                    <VerticalIcon vertical={v.id} />
                    <span className="free-pill">{t('Free')}</span>
                  </div>
                  <div>
                    <h3 className="vertical-card__title">{t(v.name)}</h3>
                    <p className="vertical-card__sub" style={{ marginTop: 4 }}>{t(v.tagline)}</p>
                  </div>
                  <div className="vertical-card__modules">
                    {v.defaultModules.map((modId) => {
                      const meta = modules.find((m) => m.id === modId);
                      return (
                        <span
                          key={modId}
                          style={{
                            fontSize: 'var(--chth-type-xs)',
                            padding: '0.15rem 0.5rem',
                            borderRadius: 'var(--chth-radius-sm)',
                            border: '1px solid var(--line)',
                            background: 'var(--soft)',
                            color: 'var(--muted)',
                          }}
                        >
                          {meta ? t(meta.name) : modId}
                        </span>
                      );
                    })}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="chth-cta-row" style={{ marginTop: 'var(--chth-space-20)' }}>
            <KitButton
              locale={locale}
              variant="solid"
              tone="accent"
              label={t('Launch preset')}
              onClick={() => onLaunch(activeVertical, pickedModules, 'starter')}
            />
          </div>
        </div>
      </section>

      {/* Asymmetric 6-Column Product Bento */}
      <section className="chth-band" id="inside">
        <div className="chth-wrap">
          <div className="chth-kicker">{t('Inside every node')}</div>
          <h2 className="chth-display chth-band__title">
            {t('Every surface your business actually uses, in one Worker.')}
          </h2>
          <p className="chth-band__sub">
            {t('Public customers never download admin bundles, and daily staff never dig through accounting ledgers.')}
          </p>

          <div className="chth-bento">
            {/* Tile 1: Phone Customer Surface */}
            <article className="bento-tile span-2 row-2">
              <div>
                <h3>{t('Customer screen (/)')}</h3>
                <p className="bento-tile__desc" style={{ marginTop: 4 }}>
                  {t('Guests scan a QR code to browse menus, book classes, or buy products on your domain.')}
                </p>
              </div>

              <div style={{ display: 'flex', gap: 'var(--chth-space-6)', flexWrap: 'wrap' }}>
                <KitChip
                  locale={locale}
                  name="phone-mode-cafe"
                  value="cafe"
                  label={t('Café QR Menu')}
                  selected={phoneMode === 'cafe'}
                  onChange={() => setPhoneMode('cafe')}
                />
                <KitChip
                  locale={locale}
                  name="phone-mode-gym"
                  value="gym"
                  label={t('Gym Program')}
                  selected={phoneMode === 'gym'}
                  onChange={() => setPhoneMode('gym')}
                />
              </div>

              <div className="phone-mock">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 'var(--chth-type-xs)', color: 'var(--muted)' }}>
                  <strong style={{ color: 'var(--fg)' }}>{phoneMode === 'cafe' ? 'Corner Beans' : 'Ironworks'}</strong>
                  <span>{phoneMode === 'cafe' ? t('Table 4 · open now') : t('Push Day B · 52 min')}</span>
                </div>

                {phoneMode === 'cafe' ? (
                  <div>
                    <div className="phone-mock__row">
                      <span>{t('Flat white')}</span>
                      <strong dir="ltr">${formatNumber(4.2, locale)}</strong>
                    </div>
                    <div className="phone-mock__row">
                      <span>{t('Cortado')}</span>
                      <strong dir="ltr">${formatNumber(3.8, locale)}</strong>
                    </div>
                    <div className="phone-mock__row">
                      <span>{t('Cardamom bun')}</span>
                      <strong dir="ltr">${formatNumber(3.5, locale)}</strong>
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="phone-mock__row">
                      <span>{t('Barbell Squat')}</span>
                      <strong dir="ltr">{formatNumber(4, locale)} × {formatNumber(6, locale)}</strong>
                    </div>
                    <div className="phone-mock__row">
                      <span>{t('Romanian Deadlift')}</span>
                      <strong dir="ltr">{formatNumber(3, locale)} × {formatNumber(8, locale)}</strong>
                    </div>
                    <div className="phone-mock__row">
                      <span>{t('Weighted Pull-up')}</span>
                      <strong dir="ltr">{formatNumber(3, locale)} × {formatNumber(10, locale)}</strong>
                    </div>
                  </div>
                )}

                <KitButton
                  locale={locale}
                  variant="solid"
                  tone="accent"
                  size="sm"
                  block
                  label={phoneMode === 'cafe' ? t('View order') : t('Log set #3')}
                />
              </div>
            </article>

            {/* Tile 2: 3 Surfaces + Animated KDS Board */}
            <article className="bento-tile span-4">
              <div>
                <h3>{t('One custom domain, three distinct surfaces')}</h3>
                <p className="bento-tile__desc" style={{ marginTop: 4 }}>
                  {t('Public customers never download admin bundles, and daily staff never dig through accounting ledgers.')}
                </p>
              </div>
              <div className="surface-rail">
                <div className="surface-card">
                  <code dir="ltr">/</code>
                  <p className="bento-tile__desc">{t('Customer storefront, QR menu, or booking calendar.')}</p>
                </div>
                <div className="surface-card">
                  <code dir="ltr">/desk</code>
                  <p className="bento-tile__desc">{t('Daily POS counter, kitchen tickets, and gym check-ins.')}</p>
                </div>
                <div className="surface-card">
                  <code dir="ltr">/admin</code>
                  <p className="bento-tile__desc">{t('Double-entry ledger, BOM stock, payroll, and module panels.')}</p>
                </div>
              </div>
              <KdsOrderBoard
                labels={{
                  queued: t('Queued'),
                  preparing: t('Preparing'),
                  ready: t('Ready'),
                  itemOne: t('2x Cortado · Bun'),
                  itemTwo: t('1x Matcha Tonic'),
                  itemThree: t('1x Cold Brew'),
                }}
              />
            </article>

            {/* Tile 3: Stock & Recipe BOM */}
            <article className="bento-tile span-2">
              <div>
                <h3>{t('Stock & recipe BOM')}</h3>
                <p className="bento-tile__desc" style={{ marginTop: 4 }}>
                  {t('Every espresso shot or retail SKU updates ingredient balances automatically.')}
                </p>
              </div>
              <div style={{ display: 'grid', gap: 'var(--chth-space-12)' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--chth-type-xs)', marginBottom: 4 }}>
                    <span>{t('Espresso beans')}</span>
                    <span>{formatNumber(4.1, locale)} kg</span>
                  </div>
                  <KitProgress locale={locale} value={72} max={100} label={t('Espresso beans')} />
                </div>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--chth-type-xs)', marginBottom: 4 }}>
                    <span>{t('Oat milk')}</span>
                    <span>{formatNumber(9, locale)} L</span>
                  </div>
                  <KitProgress locale={locale} value={48} max={100} label={t('Oat milk')} />
                </div>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--chth-type-xs)', marginBottom: 4 }}>
                    <span>{t('Cardamom buns')}</span>
                    <span style={{ color: 'var(--chth-danger-text)', fontWeight: 600 }}>
                      {formatNumber(3, locale)} · {t('Reorder')}
                    </span>
                  </div>
                  <KitProgress locale={locale} value={12} max={100} tone="danger" label={t('Cardamom buns')} />
                </div>
              </div>
            </article>

            {/* Tile 4: Double-Entry Ledger & Payroll + Sparkline Chart */}
            <article className="bento-tile span-2">
              <div>
                <h3>{t('Double-entry & payroll')}</h3>
                <p className="bento-tile__desc" style={{ marginTop: 4 }}>
                  {t('Every paid order posts balanced journal lines and staff commissions.')}
                </p>
              </div>
              <div style={{ display: 'grid', gap: 'var(--chth-space-8)', fontFamily: 'var(--mono)', fontSize: 'var(--chth-type-xs)' }}>
                <div className="phone-mock__row">
                  <span>{t('Cash / Clearing DR')}</span>
                  <strong style={{ color: 'var(--chth-success-text)' }} dir="ltr">+{currencyLabel(128400)}</strong>
                </div>
                <div className="phone-mock__row">
                  <span>{t('Sales Revenue CR')}</span>
                  <strong dir="ltr">+{currencyLabel(128400)}</strong>
                </div>
                <div className="phone-mock__row">
                  <span>{t('Barista Commission')}</span>
                  <strong style={{ color: 'var(--accent-ink)' }} dir="ltr">{currencyLabel(9630)}</strong>
                </div>
              </div>
              <SalesSparklineSvg
                todayLabel={t('Today')}
                revenueLabel={currencyLabel(128400)}
                deltaLabel={`+${formatNumber(18, locale)}%`}
              />
            </article>

            {/* Tile 5: BYOC Ownership Schematic */}
            <article className="bento-tile span-4">
              <div>
                <h3>{t('Ownership')}: {t('You own the Worker and D1 database.')}</h3>
                <p className="bento-tile__desc" style={{ marginTop: 4 }}>
                  {t('Your node runs inside your Cloudflare account. If this site disappeared tomorrow, your store keeps serving.')}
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
            </article>
          </div>
        </div>
      </section>

      {/* 100% Free Core + All 6 Modules + Ad-Funded Sustainability */}
      <section className="chth-band" id="pricing">
        <div className="chth-wrap" id="modules">
          <div className="chth-kicker">{t('Completely free.')}</div>
          <h2 className="chth-display chth-band__title">
            {t('Every module is free. Forever.')}
          </h2>
          <p className="chth-band__sub">
            {t('Core Engine plus all 6 industry modules deploy to your Cloudflare account for $0/mo — zero seat fees, zero module paywalls.')}
          </p>

          <div className="pricing-split">
            <div>
              <div className="free-summary-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <div>
                    <h3 style={{ margin: 0 }}>{t('Core Engine')}</h3>
                    <span className="bento-tile__desc">{t('All 6 modules')}</span>
                  </div>
                  <span className="free-pill">{t('100% Free forever')}</span>
                </div>
                <strong style={{ fontFamily: 'var(--mono)', fontSize: 'var(--chth-type-2xl)', color: 'var(--chth-success-text)' }}>
                  {t('$0 / mo forever')}
                </strong>
                <p className="bento-tile__desc" style={{ margin: 0 }}>{t('Included in every deployed Worker:')}</p>
                <ul style={{ margin: 0, paddingInlineStart: '1.15rem', display: 'grid', gap: 'var(--chth-space-8)', fontSize: 'var(--chth-type-sm)', color: 'var(--muted)' }}>
                  <li>{t('Universal Catalog (menu, services, physical SKUs)')}</li>
                  <li>{t('Customer CRM & Order History')}</li>
                  <li>{t('Double-Entry Accounting Ledger')}</li>
                  <li>{t('Staff Roles, Shifts & Commission Payroll')}</li>
                </ul>
              </div>

              <div className="sponsor-callout">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <strong style={{ fontSize: 'var(--chth-type-base)' }}>{t('How CHTH stays free')}</strong>
                  <code dir="ltr" style={{ fontSize: 'var(--chth-type-xs)', color: 'var(--accent-ink)' }}>ad.chth.xyz</code>
                </div>
                <p className="bento-tile__desc" style={{ margin: 0 }}>
                  {t('Each tenant /admin panel reserves one quiet, verified B2B supplier slot funded by partners on ad.chth.xyz. Customer QR menus and /desk counters never show ads or cross-site trackers.')}
                </p>
                <div>
                  <KitButton
                    locale={locale}
                    variant="soft"
                    tone="neutral"
                    size="sm"
                    label={t('Explore ad.chth.xyz')}
                    href="https://ad.chth.xyz"
                  />
                </div>
              </div>
            </div>

            <div className="bento-tile">
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <div>
                  <h3 style={{ margin: 0 }}>{t('Interactive Module Builder')}</h3>
                  <p className="bento-tile__desc" style={{ marginTop: 4 }}>{t('Pick modules to pre-enable on your free Worker')}</p>
                </div>
                <span className="free-pill">{t('All 6 modules 100% free')}</span>
              </div>

              <div style={{ display: 'grid', gap: 'var(--chth-space-8)' }}>
                {modules.map((m) => {
                  const checked = pickedModules.includes(m.id);
                  return (
                    <div className="module-row" key={m.id}>
                      <div className="module-row__lead" style={{ flex: 1 }}>
                        <ModuleIcon moduleId={m.id} className="icon-emblem--sm" />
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
                      <span className="free-pill">{t('Free')}</span>
                    </div>
                  );
                })}
              </div>

              <div className="deploy-surface-strip">
                <div>
                  <span className="bento-tile__desc" style={{ display: 'block' }}>{t('All selected modules are 100% free')}</span>
                  <strong style={{ fontFamily: 'var(--mono)', fontSize: 'var(--chth-type-xl)', color: 'var(--chth-success-text)' }}>
                    {t('$0 / mo forever')}
                  </strong>
                </div>
                <div style={{ display: 'flex', gap: 'var(--chth-space-8)', flexWrap: 'wrap' }}>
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

              <p className="bento-tile__desc">
                {t('Every module uses your own KV / D1 node directly — enable as many as you want without upgrade walls.')}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Honest Concise FAQ */}
      <section className="chth-band" id="faq">
        <div className="chth-wrap" style={{ maxWidth: '54rem' }}>
          <div className="chth-kicker">{t('Common questions')}</div>
          <h2 className="chth-display chth-band__title" style={{ marginBottom: 'var(--chth-space-24)' }}>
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
      </section>
    </>
  );
}
