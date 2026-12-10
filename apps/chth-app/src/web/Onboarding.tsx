import React, { useState } from 'react';
import type { BusinessVertical, ModuleId, ModuleMetadata, PlanTier } from '@chth/types';
import {
  formatNumber,
  KitButton,
  KitCheckbox,
  KitField,
  KitNotice,
  KitProgress,
  toast,
  useLocale,
  useTranslator,
} from '@chth/ui';
import { APP_STRINGS } from './i18n.ts';
import type { VerticalPresetView } from './Landing.tsx';
import { ModuleIcon, OnboardingStepGraphic, VerticalIcon } from './Graphics.tsx';

export function Onboarding({
  verticals,
  modules,
  me,
  unauth,
  initialVertical,
  initialModules,
  initialTier,
  onBackLanding,
}: {
  verticals: VerticalPresetView[];
  modules: ModuleMetadata[];
  me: Record<string, any> | null;
  unauth: boolean;
  initialVertical: BusinessVertical;
  initialModules: ModuleId[];
  initialTier: PlanTier;
  onBackLanding: () => void;
}) {
  const { locale } = useLocale();
  const t = useTranslator(APP_STRINGS);

  const [step, setStep] = useState<1 | 2>(1);
  const [vertical, setVertical] = useState<BusinessVertical>(initialVertical);
  const [selectedModules, setSelectedModules] = useState<ModuleId[]>(initialModules);
  const [tier, setTier] = useState<PlanTier>(initialTier);
  const [businessName, setBusinessName] = useState('');
  const [city, setCity] = useState('');
  const [slug, setSlug] = useState('');
  const [deployStatus, setDeployStatus] = useState<{ tone: 'info' | 'success' | 'danger'; text: string } | null>(null);

  if (unauth) {
    return (
      <div className="chth-wrap" style={{ paddingBlock: 'clamp(2rem, 6vw, 4rem)', maxWidth: '34rem' }}>
        <div className="bento-tile chth-step-enter">
          <h1 className="chth-display" style={{ margin: 0, fontSize: 'var(--chth-type-2xl)' }}>{t('Sign in to continue')}</h1>
          <p className="bento-tile__desc">{t('Authenticate with your CHTH ID account to deploy or manage tenant nodes.')}</p>
          <div className="chth-cta-row">
            <KitButton
              locale={locale}
              variant="solid"
              tone="accent"
              label={t('Sign in with CHTH ID')}
              onClick={() => { window.location.href = '/api/auth/chth/start'; }}
            />
            <KitButton locale={locale} variant="ghost" label={t('Back to landing')} onClick={onBackLanding} />
          </div>
        </div>
      </div>
    );
  }

  const toggleModule = (id: ModuleId, next: boolean) => {
    setSelectedModules((prev) => (next ? [...new Set([...prev, id])] : prev.filter((m) => m !== id)));
  };

  const derivedSlug = (slug || businessName || 'my-business')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32) || 'my-business';

  return (
    <div className="chth-wrap" style={{ paddingBlock: 'clamp(1.5rem, 4vw, 2.5rem)', maxWidth: '54rem', display: 'grid', gap: '1.25rem' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
        <div>
          <span className="chth-kicker">{t('Step {n} of {total}', { n: formatNumber(step, locale), total: formatNumber(2, locale) })}</span>
          <h1 className="chth-display" style={{ margin: '4px 0 0', fontSize: 'var(--chth-type-2xl)' }}>
            {t('Launch your node')}
          </h1>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <span className="free-pill">{t('100% Free forever')}</span>
          <KitButton locale={locale} variant="ghost" size="sm" label={t('Back to landing')} onClick={onBackLanding} />
        </div>
      </div>

      <KitProgress locale={locale} value={step} max={2} label={t('Launch your node')} />

      {step === 1 && (
        <div key="step-1" className="bento-tile chth-step-enter">
          <div className="onb-head-row">
            <div>
              <h2 style={{ margin: 0, fontSize: 'var(--chth-type-lg)' }}>{t('Step 1: Name your business')}</h2>
              <p className="bento-tile__desc" style={{ marginTop: 4 }}>
                {t('Launches immediately on')} <code>{derivedSlug}.chth.app</code> — {t('attach your custom domain + 3 subdomains later in Admin.')}
              </p>
            </div>
            <OnboardingStepGraphic step={1} />
          </div>

          <div style={{ display: 'grid', gap: '0.75rem' }}>
            <KitField
              locale={locale}
              name="business_name"
              label={t('Business Name')}
              placeholder="Botanical Roastery"
              value={businessName}
              onChange={setBusinessName}
            />
            <KitField
              locale={locale}
              name="slug"
              label={t('App Address (slug.chth.app)')}
              placeholder={derivedSlug}
              value={slug}
              onChange={setSlug}
            />
            <KitField
              locale={locale}
              name="city"
              label={t('City')}
              placeholder="Austin"
              value={city}
              onChange={setCity}
            />
          </div>

          <div>
            <KitButton locale={locale} variant="solid" tone="accent" label={t('Continue')} onClick={() => setStep(2)} />
          </div>
        </div>
      )}

      {step === 2 && (
        <div key="step-2" className="bento-tile chth-step-enter">
          <div className="onb-head-row">
            <div>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.625rem' }}>
                <h2 style={{ margin: 0, fontSize: 'var(--chth-type-lg)' }}>{t('Step 2: Pick vertical & products')}</h2>
                <span className="free-pill">{t('All 4 products free')}</span>
              </div>
              <p className="bento-tile__desc" style={{ marginTop: 4 }}>
                {t('Includes Core Engine (Catalog+Inventory, CRM+Loyalty, Accounting, HR) + your chosen products.')}
              </p>
            </div>
            <OnboardingStepGraphic step={2} />
          </div>

          {deployStatus && <KitNotice locale={locale} tone={deployStatus.tone} text={deployStatus.text} />}

          <div className="hairline-grid hairline-grid--3">
            {verticals.map((v) => {
              const active = vertical === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  aria-pressed={active}
                  className={`hairline-cell vertical-cell ${active ? 'vertical-cell--selected' : ''}`}
                  onClick={() => { setVertical(v.id); setSelectedModules(v.defaultModules); setTier(v.recommendedTier); }}
                >
                  <div className="vertical-cell__top">
                    <VerticalIcon vertical={v.id} />
                    {active && (
                      <span style={{ fontFamily: 'var(--mono)', fontSize: 'var(--chth-text-11)', color: 'var(--accent-ink)', fontWeight: 600 }}>
                        ● {t('Active')}
                      </span>
                    )}
                  </div>
                  <strong style={{ display: 'block', fontSize: 'var(--chth-text-15)' }}>{t(v.name)}</strong>
                  <span className="bento-tile__desc">{t(v.tagline)}</span>
                </button>
              );
            })}
          </div>

          <div className="module-list">
            {modules.map((m) => (
              <div className="module-row" key={m.id}>
                <div className="module-row__lead">
                  <ModuleIcon moduleId={m.id} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <KitCheckbox
                      locale={locale}
                      name={`wiz-${m.id}`}
                      label={t(m.name)}
                      checked={selectedModules.includes(m.id)}
                      onChange={(next) => toggleModule(m.id, next)}
                    />
                    <div className="bento-tile__desc" style={{ paddingInlineStart: '1.75rem', marginTop: 2 }}>{t(m.description)}</div>
                  </div>
                </div>
                <span className="free-pill">{t('Free')}</span>
              </div>
            ))}
          </div>

          <div className="chth-cta-row">
            <KitButton locale={locale} variant="outline" label={t('Back')} onClick={() => setStep(1)} />
            <KitButton
              locale={locale}
              variant="solid"
              tone="accent"
              label={t('Launch Business OS')}
              onClick={() => {
                setDeployStatus({ tone: 'info', text: t('Provisioning your Business OS node and opening Admin...') });
                void fetch('/api/onboarding/deploy', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    name: businessName || 'My CHTH Business',
                    slug: derivedSlug,
                    vertical,
                    city,
                    modules: selectedModules,
                    planTier: tier,
                  }),
                })
                  .then((r) => r.json())
                  .then((d: any) => {
                    if (d.ok) {
                      setDeployStatus({ tone: 'success', text: `Live at ${d.url} — Admin: ${d.adminUrl || `${d.url}/admin`}` });
                      if (d.adminUrl) window.location.href = d.adminUrl;
                    } else {
                      setDeployStatus({ tone: 'danger', text: d.error || t('Provisioning endpoint not connected yet.') });
                    }
                  });
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
