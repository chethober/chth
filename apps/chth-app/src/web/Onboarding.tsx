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

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [vertical, setVertical] = useState<BusinessVertical>(initialVertical);
  const [selectedModules, setSelectedModules] = useState<ModuleId[]>(initialModules);
  const [tier, setTier] = useState<PlanTier>(initialTier);
  const [businessName, setBusinessName] = useState('');
  const [city, setCity] = useState('');
  const [customDomain, setCustomDomain] = useState('');
  const [cfToken, setCfToken] = useState('');
  const [deployStatus, setDeployStatus] = useState<{ tone: 'info' | 'success' | 'danger'; text: string } | null>(null);

  if (unauth) {
    return (
      <div className="chth-wrap" style={{ paddingBlock: 'var(--chth-space-56)', maxWidth: '34rem' }}>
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

  return (
    <div className="chth-wrap" style={{ paddingBlock: 'var(--chth-space-32)', maxWidth: '54rem', display: 'grid', gap: 'var(--chth-space-20)' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <div>
          <span className="chth-kicker">{t('Step {n} of {total}', { n: formatNumber(step, locale), total: formatNumber(3, locale) })}</span>
          <h1 className="chth-display" style={{ margin: '6px 0 0', fontSize: 'var(--chth-type-2xl)' }}>
            {t('Launch your node')}
          </h1>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--chth-space-8)' }}>
          <span className="free-pill">{t('100% Free forever')}</span>
          <KitButton locale={locale} variant="ghost" size="sm" label={t('Back to landing')} onClick={onBackLanding} />
        </div>
      </div>

      <KitProgress locale={locale} value={step} max={3} label={t('Launch your node')} />

      {step === 1 && (
        <div key="step-1" className="bento-tile chth-step-enter">
          <div className="onb-head-row">
            <div>
              <h3 style={{ margin: 0 }}>{t('Step 1: Select your vertical')}</h3>
              <p className="bento-tile__desc" style={{ marginTop: 4 }}>
                {t('Choose a business preset to preload your free modules and workflows.')}
              </p>
            </div>
            <OnboardingStepGraphic step={1} />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 'var(--chth-space-12)' }}>
            {verticals.map((v) => {
              const active = vertical === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  aria-pressed={active}
                  className={`vertical-card ${active ? 'vertical-card--selected' : ''}`}
                  onClick={() => { setVertical(v.id); setSelectedModules(v.defaultModules); setTier(v.recommendedTier); }}
                >
                  <div className="vertical-card__head">
                    <VerticalIcon vertical={v.id} className="icon-emblem--sm" />
                    <span className="free-pill">{t('Free')}</span>
                  </div>
                  <div>
                    <strong style={{ display: 'block' }}>{t(v.name)}</strong>
                    <span className="bento-tile__desc" style={{ display: 'block', marginTop: 4 }}>{t(v.tagline)}</span>
                  </div>
                </button>
              );
            })}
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
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                <h3 style={{ margin: 0 }}>{t('Step 2: Customize modules')}</h3>
                <span className="free-pill">{t('All modules enabled free')}</span>
              </div>
              <p className="bento-tile__desc" style={{ marginTop: 4 }}>
                {t('Enable any combination of modules — every feature is $0 forever.')}
              </p>
            </div>
            <OnboardingStepGraphic step={2} />
          </div>

          <div style={{ display: 'grid', gap: 'var(--chth-space-8)' }}>
            {modules.map((m) => (
              <div className="module-row" key={m.id}>
                <div className="module-row__lead" style={{ flex: 1 }}>
                  <ModuleIcon moduleId={m.id} className="icon-emblem--sm" />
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
            <KitButton locale={locale} variant="solid" tone="accent" label={t('Continue')} onClick={() => setStep(3)} />
          </div>
        </div>
      )}

      {step === 3 && (
        <div key="step-3" className="bento-tile chth-step-enter">
          <div className="onb-head-row">
            <div>
              <h3 style={{ margin: 0 }}>{t('Step 3: Connect Cloudflare & deploy')}</h3>
              <p className="bento-tile__desc" style={{ marginTop: 4 }}>
                {t('Your Worker deploys directly to your Cloudflare account with PKCE SSO ready.')}
              </p>
            </div>
            <OnboardingStepGraphic step={3} />
          </div>

          {deployStatus && <KitNotice locale={locale} tone={deployStatus.tone} text={deployStatus.text} />}

          <div style={{ display: 'grid', gap: 'var(--chth-space-12)' }}>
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
              name="city"
              label={t('City')}
              placeholder="Austin"
              value={city}
              onChange={setCity}
            />
            <KitField
              locale={locale}
              name="custom_domain"
              label={t('Custom Domain (optional)')}
              placeholder="mycafe.com"
              value={customDomain}
              onChange={setCustomDomain}
            />

            {!(me?.connections?.length > 0) && (
              <div style={{ display: 'grid', gap: 'var(--chth-space-10)', padding: 'var(--chth-space-14)', borderRadius: 'var(--chth-radius-lg)', border: '1px solid var(--line)', background: 'var(--soft)' }}>
                <KitField
                  locale={locale}
                  name="cf_token"
                  type="password"
                  label={t('Cloudflare API Token')}
                  value={cfToken}
                  onChange={setCfToken}
                />
                <div className="chth-cta-row">
                  <KitButton
                    locale={locale}
                    variant="outline"
                    label={t('Save API Token')}
                    onClick={() => {
                      void fetch('/api/onboarding/connect-token', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ token: cfToken }),
                      })
                        .then((r) => r.json())
                        .then((d: any) => {
                          if (d.ok) {
                            toast.success(t('Cloudflare connected'));
                            setDeployStatus({ tone: 'success', text: t('Cloudflare account connected.') });
                          } else {
                            setDeployStatus({ tone: 'danger', text: d.error || t('Could not save Cloudflare token.') });
                          }
                        });
                    }}
                  />
                  {me?.oauthAvailable && (
                    <KitButton
                      locale={locale}
                      variant="ghost"
                      label={t('Connect with Cloudflare OAuth')}
                      onClick={() => { window.location.href = '/api/onboarding/cf-oauth'; }}
                    />
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="chth-cta-row">
            <KitButton locale={locale} variant="outline" label={t('Back')} onClick={() => setStep(2)} />
            <KitButton
              locale={locale}
              variant="solid"
              tone="accent"
              label={t('Deploy to My Cloudflare')}
              onClick={() => {
                setDeployStatus({ tone: 'info', text: t('Provisioning KV, Worker, and deploying your node...') });
                void fetch('/api/onboarding/deploy', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    name: businessName || 'My CHTH Business',
                    vertical,
                    city,
                    modules: selectedModules,
                    planTier: tier,
                    customDomain: customDomain || null,
                  }),
                })
                  .then((r) => r.json())
                  .then((d: any) => {
                    if (d.ok) {
                      setDeployStatus({ tone: 'success', text: `Live at ${d.url} (Setup link: ${d.adminUrl}#setup=${d.setupToken})` });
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
