import React, { useState } from 'react';
import type { BusinessVertical, ModuleId, ModuleMetadata, PlanTier } from '@chth/types';
import {
  formatNumber,
  KitButton,
  KitCheckbox,
  KitField,
  KitNotice,
  KitProgress,
  KitSegmented,
  toast,
  useLocale,
  useTranslator,
} from '@chth/ui';
import { APP_STRINGS } from './i18n.ts';
import type { VerticalPresetView } from './Landing.tsx';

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
        <div className="bento-tile">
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
    <div className="chth-wrap" style={{ paddingBlock: 'var(--chth-space-32)', maxWidth: '52rem', display: 'grid', gap: 'var(--chth-space-20)' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <div>
          <span className="chth-kicker">{t('Step {n} of {total}', { n: formatNumber(step, locale), total: formatNumber(3, locale) })}</span>
          <h1 className="chth-display" style={{ margin: '6px 0 0', fontSize: 'var(--chth-type-2xl)' }}>
            {t('Launch your node')}
          </h1>
        </div>
        <KitButton locale={locale} variant="ghost" size="sm" label={t('Back to landing')} onClick={onBackLanding} />
      </div>

      <KitProgress locale={locale} value={step} max={3} label={t('Launch your node')} />

      {step === 1 && (
        <div className="bento-tile">
          <h3>{t('Step 1: Select your vertical')}</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 'var(--chth-space-10)' }}>
            {verticals.map((v) => {
              const active = vertical === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => { setVertical(v.id); setSelectedModules(v.defaultModules); setTier(v.recommendedTier); }}
                  style={{
                    textAlign: 'start',
                    padding: 'var(--chth-space-14)',
                    borderRadius: 'var(--chth-radius-lg)',
                    border: active ? '2px solid var(--chth-accent)' : '1px solid var(--line)',
                    background: active ? 'var(--chth-product-accent-soft)' : 'var(--soft)',
                    color: 'inherit',
                    cursor: 'pointer',
                  }}
                >
                  <strong style={{ display: 'block' }}>{t(v.name)}</strong>
                  <span className="bento-tile__desc" style={{ display: 'block', marginTop: 4 }}>{t(v.tagline)}</span>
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
        <div className="bento-tile">
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <h3 style={{ margin: 0 }}>{t('Step 2: Customize modules')}</h3>
            <KitSegmented
              locale={locale}
              name="wizard-tier"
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
            {modules.map((m) => (
              <div className="module-row" key={m.id}>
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
                <span style={{ fontFamily: 'var(--mono)', fontSize: 'var(--chth-type-xs)', fontWeight: 700, color: 'var(--accent-ink)' }}>
                  ${formatNumber(m.monthlyPriceCents / 100, locale)} {t('per mo')}
                </span>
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
        <div className="bento-tile">
          <h3>{t('Step 3: Connect Cloudflare & deploy')}</h3>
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
                            toast.success('Cloudflare connected');
                            setDeployStatus({ tone: 'success', text: 'Cloudflare account connected.' });
                          } else {
                            setDeployStatus({ tone: 'danger', text: d.error || 'Could not save Cloudflare token.' });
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
                setDeployStatus({ tone: 'info', text: 'Provisioning D1, KV, and deploying tenant Worker...' });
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
                      setDeployStatus({ tone: 'danger', text: d.error || 'Provisioning endpoint not connected yet.' });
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
