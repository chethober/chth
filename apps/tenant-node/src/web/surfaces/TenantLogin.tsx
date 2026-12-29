import React from 'react';
import { ChthNavbar, HeroUiButton, HeroUiCard, HeroUiInput, Notice, useLocale } from '@chth/ui';

export function TenantLogin({
  businessName,
  logoUrl,
  title,
  subtitle,
  nextPath,
  staff,
  error,
  password,
  pin,
  onPasswordChange,
  onPinChange,
  onPasswordSubmit,
  onPinSubmit,
  setup,
}: {
  businessName: string;
  logoUrl?: string;
  title: string;
  subtitle: string;
  nextPath: string;
  staff?: 'admin' | 'desk';
  error?: string | null;
  password?: string;
  pin?: string;
  onPasswordChange?: (value: string) => void;
  onPinChange?: (value: string) => void;
  onPasswordSubmit?: (event: React.FormEvent) => void;
  onPinSubmit?: (event: React.FormEvent) => void;
  setup?: React.ReactNode;
}) {
  const { locale } = useLocale();
  const fa = locale === 'fa';
  const startHref = `/api/auth/chth/start?next=${encodeURIComponent(nextPath || '/')}`;

  return (
    <div className="chth-auth tn-login">
      <ChthNavbar product="cafe" flagBase="" home="/" brand={{ name: businessName, logoUrl }} account={null} />
      <div className="chth-auth__stage">
        <div className="chth-auth__wash" aria-hidden="true" />
        <div className="chth-auth__col">
          <header className="chth-auth__head">
            {logoUrl ? (
              <img src={logoUrl} alt="" width={56} height={56} style={{ borderRadius: 16, objectFit: 'cover' }} />
            ) : (
              <span className="chth-nav__mark" style={{ width: 56, height: 56, fontSize: 22 }}>
                {businessName.trim().slice(0, 1) || 'C'}
              </span>
            )}
            <p className="chth-auth__caller">{businessName}</p>
            <h1 className="chth-auth__title">{title}</h1>
            <p className="chth-auth__sub">{subtitle}</p>
          </header>

          <HeroUiCard className="chth-auth__card sf-login-card">
            {error && <Notice tone="danger">{error}</Notice>}
            <HeroUiButton
              variant="primary"
              size="lg"
              fullWidth
              onPress={() => {
                window.location.href = startHref;
              }}
            >
              {fa ? 'ورود با CHTH ID' : 'Continue with CHTH ID'}
            </HeroUiButton>
            <p className="chth-auth__hint">
              {fa
                ? 'با Google یا Telegram وارد شوید. حساب CHTH همان ورود امن این کسب‌وکار است.'
                : 'Sign in with Google or Telegram. CHTH ID is the secure account for this business.'}
            </p>

            {staff && onPasswordSubmit && (
              <form onSubmit={onPasswordSubmit} className="tn-login__staff">
                <label className="sf-item-note">
                  <span>{staff === 'admin' ? (fa ? 'یا رمز مدیر' : 'Or admin password') : (fa ? 'یا رمز روزانه' : 'Or Daily password')}</span>
                  <HeroUiInput
                    fullWidth
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password || ''}
                    onChange={(e) => onPasswordChange?.(e.target.value)}
                  />
                </label>
                <HeroUiButton type="submit" variant="secondary" fullWidth>
                  {fa ? 'ورود با رمز' : 'Sign in with password'}
                </HeroUiButton>
              </form>
            )}

            {staff === 'desk' && onPinSubmit && (
              <form onSubmit={onPinSubmit} className="tn-login__staff">
                <label className="sf-item-note">
                  <span>{fa ? 'یا پین سریع کارکنان' : 'Or staff quick PIN'}</span>
                  <HeroUiInput
                    fullWidth
                    className="ws-pin"
                    dir="ltr"
                    type="password"
                    inputMode="numeric"
                    autoComplete="off"
                    value={pin || ''}
                    onChange={(e) => onPinChange?.(e.target.value)}
                    placeholder={fa ? 'پین ۴ رقمی' : '4-digit PIN'}
                  />
                </label>
                <HeroUiButton type="submit" variant="outline" fullWidth>
                  {fa ? 'ورود با پین' : 'Sign in with PIN'}
                </HeroUiButton>
              </form>
            )}

            {setup}
          </HeroUiCard>
        </div>
      </div>
    </div>
  );
}
