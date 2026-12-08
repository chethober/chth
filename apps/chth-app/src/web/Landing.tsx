import React, { useMemo, useState } from 'react';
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
  const [phoneMode, setPhoneMode] = useState<'cafe' | 'gym'>('cafe');
  const [pickedModules, setPickedModules] = useState<ModuleId[]>(['cafe-menu', 'inventory', 'loyalty']);
  const [tier, setTier] = useState<PlanTier>('starter');

  const term = PRESET_TERMINAL[preset];

  const monthlyTotalCents = useMemo(() => {
    const sum = pickedModules.reduce(
      (acc, id) => acc + (modules.find((m) => m.id === id)?.monthlyPriceCents ?? 0),
      0,
    );
    const mult = tier === 'enterprise' ? 0.85 : tier === 'pro' ? 0.9 : 1;
    return Math.round(sum * mult);
  }, [pickedModules, tier, modules]);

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
                onClick={() => onLaunch(preset, PRESET_TERMINAL[preset].modules.split(', ') as ModuleId[], 'starter')}
              />
              <KitButton
                locale={locale}
                variant="outline"
                tone="neutral"
                size="lg"
                label={t('See what runs inside')}
                href="#inside"
              />
            </div>

            <ul className="chth-trust-list">
              <li>{t('MIT licensed on GitHub')}</li>
              <li>{t('Core engine is free forever')}</li>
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
                onChange={(v) => setPreset(v as 'cafe' | 'gym' | 'salon' | 'retail')}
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

            {/* Tile 2: 3 Surfaces on Single Domain */}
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

            {/* Tile 4: Double-Entry Ledger & Payroll */}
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
            </article>

            {/* Tile 5: BYOC Ownership */}
            <article className="bento-tile span-4">
              <div>
                <h3>{t('Ownership')}: {t('You own the Worker and D1 database.')}</h3>
                <p className="bento-tile__desc" style={{ marginTop: 4 }}>
                  {t('Your node runs inside your Cloudflare account. If this site disappeared tomorrow, your store keeps serving.')}
                </p>
              </div>
              <div className="byoc-flow">
                <div className="byoc-node">
                  <strong>{t('You')}</strong>
                  <span className="bento-tile__desc">{t('Cloudflare token or OAuth, revocable anytime')}</span>
                </div>
                <span className="byoc-flow__arrow" aria-hidden="true">→</span>
                <div className="byoc-node">
                  <strong dir="ltr">chth.app</strong>
                  <span className="bento-tile__desc">{t('Deploys & issues signed licenses')}</span>
                </div>
                <span className="byoc-flow__arrow" aria-hidden="true">→</span>
                <div className="byoc-node" style={{ borderColor: 'color-mix(in srgb, var(--chth-accent) 45%, var(--line))' }}>
                  <strong>{t('Your Cloudflare account')}</strong>
                  <span className="bento-tile__desc">{t('Orders, catalog, books and customers stay here')}</span>
                </div>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* Core Free + Transparent Add-On Calculator */}
      <section className="chth-band" id="pricing">
        <div className="chth-wrap">
          <div className="chth-kicker">{t('Transparent add-ons')}</div>
          <h2 className="chth-display chth-band__title">
            {t('Core Engine is free. Pay only for add-on modules.')}
          </h2>
          <p className="chth-band__sub">
            {t('Universal Catalog, CRM, Double-Entry Books, HR Payroll, and Custom Domain run at $0/mo on your Cloudflare account.')}
          </p>

          <div className="pricing-split">
            <div className="bento-tile">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
                <h3>{t('Core Engine')}</h3>
                <strong style={{ fontFamily: 'var(--mono)', fontSize: 'var(--chth-type-xl)', color: 'var(--chth-success-text)' }}>
                  {t('$0 / mo')}
                </strong>
              </div>
              <p className="bento-tile__desc">{t('Included in every deployed Worker:')}</p>
              <ul style={{ margin: 0, paddingInlineStart: '1.15rem', display: 'grid', gap: 'var(--chth-space-8)', fontSize: 'var(--chth-type-sm)', color: 'var(--muted)' }}>
                <li>{t('Universal Catalog (menu, services, physical SKUs)')}</li>
                <li>{t('Customer CRM & Order History')}</li>
                <li>{t('Double-Entry Accounting Ledger')}</li>
                <li>{t('Staff Roles, Shifts & Commission Payroll')}</li>
              </ul>
              {verticals.length > 0 && (
                <div style={{ paddingTop: 'var(--chth-space-8)', borderTop: '1px dashed var(--line)', display: 'flex', flexWrap: 'wrap', gap: 'var(--chth-space-6)' }}>
                  {verticals.slice(0, 6).map((v) => (
                    <KitButton
                      key={v.id}
                      locale={locale}
                      variant="ghost"
                      size="sm"
                      label={t(v.name)}
                      onClick={() => onLaunch(v.id, v.defaultModules, v.recommendedTier)}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="bento-tile">
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <h3>{t('Interactive Module Builder')}</h3>
                <KitSegmented
                  locale={locale}
                  name="calc-tier"
                  label={t('Plan tier')}
                  size="sm"
                  value={tier}
                  options={[
                    { value: 'starter', label: t('Starter') },
                    { value: 'pro', label: t('Pro -10%') },
                    { value: 'enterprise', label: t('Enterprise -15%') },
                  ]}
                  onChange={(v) => setTier(v as PlanTier)}
                />
              </div>

              <div style={{ display: 'grid', gap: 'var(--chth-space-8)' }}>
                {modules.map((m) => {
                  const checked = pickedModules.includes(m.id);
                  return (
                    <div className="module-row" key={m.id}>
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
                      <span style={{ fontFamily: 'var(--mono)', fontSize: 'var(--chth-type-xs)', whiteSpace: 'nowrap', color: 'var(--accent-ink)', fontWeight: 700 }}>
                        {currencyLabel(m.monthlyPriceCents)} {t('per mo')}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="deploy-surface-strip">
                <div>
                  <span className="bento-tile__desc" style={{ display: 'block' }}>{t('Estimated monthly license')}</span>
                  <strong style={{ fontFamily: 'var(--mono)', fontSize: 'var(--chth-type-xl)' }}>
                    {currencyLabel(monthlyTotalCents)} {t('per mo')}
                  </strong>
                </div>
                <div style={{ display: 'flex', gap: 'var(--chth-space-8)', flexWrap: 'wrap' }}>
                  <KitButton
                    locale={locale}
                    variant="solid"
                    tone="accent"
                    label={t('Continue with selected modules')}
                    onClick={() => onLaunch(preset, pickedModules, tier)}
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
                {t('If a paid license expires, modules switch to read-only export mode. Core read+write never locks.')}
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
              <summary>{t('What happens if I stop paying or revoke access?')}</summary>
              <p>{t('Your Worker stays running on your own Cloudflare account. Core catalog, CRM, orders, accounting ledger, and payroll continue working read+write. Paid modules move to read-only so you never lose historical records or exports.')}</p>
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
