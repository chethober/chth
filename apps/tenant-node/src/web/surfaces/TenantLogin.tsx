import React from 'react';
import { Button, Field, Input, Notice, useLocale } from '@chth/ui';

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

          <div className="chth-auth__card">
            {error && <Notice tone="danger">{error}</Notice>}
            <Button
              variant="primary"
              size="lg"
              type="button"
              onClick={() => {
                window.location.href = startHref;
              }}
            >
              {fa ? 'ورود با CHTH ID' : 'Continue with CHTH ID'}
            </Button>
            <p className="chth-auth__hint">
              {fa
                ? 'با Google یا Telegram وارد شوید. حساب CHTH همان ورود امن این کسب‌وکار است.'
                : 'Sign in with Google or Telegram. CHTH ID is the secure account for this business.'}
            </p>

            {staff && onPasswordSubmit && (
              <form onSubmit={onPasswordSubmit} className="tn-login__staff">
                <Field label={staff === 'admin' ? (fa ? 'یا رمز مدیر' : 'Or admin password') : (fa ? 'یا رمز روزانه' : 'Or Daily password')}>
                  {(id) => (
                    <Input
                      id={id}
                      type="password"
                      autoComplete="current-password"
                      required
                      value={password || ''}
                      onChange={(e) => onPasswordChange?.(e.target.value)}
                    />
                  )}
                </Field>
                <Button type="submit" variant="secondary">
                  {fa ? 'ورود با رمز' : 'Sign in with password'}
                </Button>
              </form>
            )}

            {staff === 'desk' && onPinSubmit && (
              <form onSubmit={onPinSubmit} className="tn-login__staff">
                <Field label={fa ? 'یا پین سریع کارکنان' : 'Or staff quick PIN'}>
                  {(id) => (
                    <Input
                      id={id}
                      className="ws-pin"
                      dir="ltr"
                      type="password"
                      inputMode="numeric"
                      autoComplete="off"
                      value={pin || ''}
                      onChange={(e) => onPinChange?.(e.target.value)}
                      placeholder={fa ? 'پین ۴ رقمی' : '4-digit PIN'}
                    />
                  )}
                </Field>
                <Button type="submit" variant="outline">
                  {fa ? 'ورود با پین' : 'Sign in with PIN'}
                </Button>
              </form>
            )}

            {setup}
          </div>
        </div>
      </div>
    </div>
  );
}
