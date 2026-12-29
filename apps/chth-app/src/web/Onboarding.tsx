import React, { useState } from 'react';
import type { BusinessVertical, ModuleId, ModuleMetadata } from '@chth/types';
import {
  Badge,
  Button,
  Card,
  Checkbox,
  ChthAffixGroup,
  ChthIdGate,
  Field,
  Input,
  MarketingShell,
  Notice,
  Progress,
  formatNumber,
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
  onBackLanding,
}: {
  verticals: VerticalPresetView[];
  modules: ModuleMetadata[];
  me: Record<string, any> | null;
  unauth: boolean;
  initialVertical: BusinessVertical;
  initialModules: ModuleId[];
  onBackLanding: () => void;
}) {
  const { locale } = useLocale();
  const t = useTranslator(APP_STRINGS);

  const [step, setStep] = useState<1 | 2>(1);
  const [vertical, setVertical] = useState<BusinessVertical>(initialVertical);
  const [selectedModules, setSelectedModules] = useState<ModuleId[]>(initialModules);
  const [businessName, setBusinessName] = useState('');
  const [city, setCity] = useState('');
  const [slug, setSlug] = useState('');
  const [deployStatus, setDeployStatus] = useState<{ tone: 'info' | 'success' | 'danger'; text: string } | null>(null);

  if (unauth) {
    return (
      <ChthIdGate
        title={t('Sign in to continue')}
        description={t('Authenticate with your CHTH ID account to deploy or manage tenant nodes.')}
        signInLabel={t('Sign in with CHTH ID')}
        signInHref="/api/auth/chth/start"
        backLabel={t('Back to landing')}
        onBack={onBackLanding}
      />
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
    <MarketingShell product="app">
    <div className="chth-wrap" style={{ paddingBlock: 'clamp(1.5rem, 4vw, 2.5rem)', maxWidth: '54rem', display: 'grid', gap: '1.25rem' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
        <div>
          <span className="chth-kicker">{t('Step {n} of {total}', { n: formatNumber(step, locale), total: formatNumber(2, locale) })}</span>
          <h1 className="chth-display" style={{ margin: '4px 0 0', fontSize: 'var(--chth-type-2xl)' }}>
            {t('Launch your node')}
          </h1>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Badge tone="accent">{t('Ads-only revenue')}</Badge>
          <Button variant="ghost" size="sm" onClick={onBackLanding}>{t('Back to landing')}</Button>
        </div>
      </div>

      <Progress value={step} max={2} label={t('Launch your node')} />

      {step === 1 && (
        <Card key="step-1" className="chth-step-enter">
          <div style={{ display: 'grid', gap: '1rem' }}>
            <div className="onb-head-row">
              <div>
                <h2 style={{ margin: 0, fontSize: 'var(--chth-type-lg)' }}>{t('Step 1: Name your business')}</h2>
                <p className="bento-tile__desc" style={{ marginTop: 4 }}>
                  {t('Launches immediately on')} <code dir="ltr">{derivedSlug}.chth.app</code> — {t('attach your custom domain + 3 subdomains later in Admin.')}
                </p>
              </div>
              <OnboardingStepGraphic step={1} />
            </div>

            <div style={{ display: 'grid', gap: '0.75rem' }}>
              <Field label={t('Business Name')}>
                {(id, describedBy) => (
                  <Input
                    id={id}
                    aria-describedby={describedBy}
                    name="business_name"
                    placeholder="Botanical Roastery"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                  />
                )}
              </Field>
              <Field label={t('App Address (slug.chth.app)')}>
                {(id, describedBy) => (
                  <ChthAffixGroup
                    id={id}
                    aria-describedby={describedBy}
                    name="slug"
                    dir="ltr"
                    spellCheck={false}
                    autoComplete="off"
                    placeholder={derivedSlug}
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    suffix=".chth.app"
                  />
                )}
              </Field>
              <Field label={t('City')}>
                {(id, describedBy) => (
                  <Input
                    id={id}
                    aria-describedby={describedBy}
                    name="city"
                    placeholder="Austin"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                  />
                )}
              </Field>
            </div>

            <div>
              <Button variant="primary" tone="accent" onClick={() => setStep(2)}>{t('Continue')}</Button>
            </div>
          </div>
        </Card>
      )}

      {step === 2 && (
        <Card key="step-2" className="chth-step-enter">
          <div style={{ display: 'grid', gap: '1rem' }}>
            <div className="onb-head-row">
              <div>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.625rem' }}>
                  <h2 style={{ margin: 0, fontSize: 'var(--chth-type-lg)' }}>{t('Step 2: Pick vertical & products')}</h2>
                  <Badge tone="accent">{t('All 4 products free')}</Badge>
                </div>
                <p className="bento-tile__desc" style={{ marginTop: 4 }}>
                  {t('Includes Core Engine (Catalog+Inventory, CRM+Loyalty, Accounting, HR) + your chosen products.')}
                </p>
              </div>
              <OnboardingStepGraphic step={2} />
            </div>

            {deployStatus && <Notice tone={deployStatus.tone}>{deployStatus.text}</Notice>}

            <div className="hairline-grid hairline-grid--3">
              {verticals.map((v) => {
                const active = vertical === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    aria-pressed={active}
                    className={`hairline-cell vertical-cell ${active ? 'vertical-cell--selected' : ''}`}
                    onClick={() => { setVertical(v.id); setSelectedModules(v.defaultModules); }}
                  >
                    <div className="vertical-cell__top">
                      <VerticalIcon vertical={v.id} />
                      {active && <Badge tone="accent" dot>{t('Active')}</Badge>}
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
                      <Checkbox
                        name={`wiz-${m.id}`}
                        checked={selectedModules.includes(m.id)}
                        onChange={(next) => toggleModule(m.id, next)}
                        description={t(m.description)}
                      >
                        {t(m.name)}
                      </Checkbox>
                    </div>
                  </div>
                  <Badge tone="accent">{t('Free')}</Badge>
                </div>
              ))}
            </div>

            <div className="chth-cta-row">
              <Button variant="outline" onClick={() => setStep(1)}>{t('Back')}</Button>
              <Button
                variant="primary"
                tone="accent"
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
              >
                {t('Launch Business OS')}
              </Button>
            </div>
          </div>
        </Card>
      )}
    </div>
    </MarketingShell>
  );
}
