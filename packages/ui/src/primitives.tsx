import React from 'react';

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  block = false,
  children,
  style,
  disabled,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  block?: boolean;
}) {
  const pad = size === 'sm' ? '6px 10px' : size === 'lg' ? '12px 18px' : '8px 14px';
  const fontSize = size === 'sm' ? '12px' : size === 'lg' ? '15px' : '13px';
  const palette: Record<string, React.CSSProperties> = {
    primary: {
      background: 'var(--chth-accent, #f59e0b)',
      color: 'var(--chth-on-accent, #111827)',
      border: '1px solid transparent',
    },
    secondary: {
      background: 'var(--chth-surface, rgba(255,255,255,0.06))',
      color: 'inherit',
      border: '1px solid var(--chth-line, rgba(255,255,255,0.16))',
    },
    ghost: {
      background: 'transparent',
      color: 'inherit',
      border: '1px solid transparent',
    },
    danger: {
      background: 'var(--chth-danger, #ef4444)',
      color: '#ffffff',
      border: '1px solid transparent',
    },
  };

  return (
    <button
      disabled={disabled || loading}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '6px',
        width: block ? '100%' : undefined,
        padding: pad,
        fontSize,
        fontWeight: 600,
        borderRadius: 'var(--chth-radius-sm, 8px)',
        cursor: disabled || loading ? 'not-allowed' : 'pointer',
        opacity: disabled || loading ? 0.65 : 1,
        transition: 'opacity 150ms ease, transform 120ms ease',
        ...palette[variant],
        ...style,
      }}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Card({
  title,
  subtitle,
  action,
  children,
  style,
}: {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  style?: React.CSSProperties;
}) {
  return (
    <section
      style={{
        borderRadius: 'var(--chth-radius-lg, 14px)',
        border: '1px solid var(--chth-line, rgba(255,255,255,0.12))',
        background: 'var(--chth-surface, rgba(255,255,255,0.03))',
        padding: '16px',
        ...style,
      }}
    >
      {(title || action) && (
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '12px',
            marginBottom: '12px',
          }}
        >
          <div>
            {title && <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 600 }}>{title}</h3>}
            {subtitle && <p style={{ margin: '2px 0 0', fontSize: '12px', opacity: 0.7 }}>{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Badge({
  tone = 'neutral',
  children,
}: {
  tone?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger';
  children: React.ReactNode;
}) {
  const tones: Record<string, { bg: string; fg: string }> = {
    neutral: { bg: 'rgba(148,163,184,0.15)', fg: 'inherit' },
    accent: { bg: 'var(--chth-product-accent-soft, rgba(245,158,11,0.16))', fg: 'var(--chth-product-accent, #f59e0b)' },
    success: { bg: 'var(--chth-success-soft, rgba(16,185,129,0.16))', fg: 'var(--chth-success, #10b981)' },
    warning: { bg: 'var(--chth-warning-soft, rgba(245,158,11,0.16))', fg: 'var(--chth-warning, #f59e0b)' },
    danger: { bg: 'var(--chth-danger-soft, rgba(239,68,68,0.16))', fg: 'var(--chth-danger, #ef4444)' },
  };
  const c = tones[tone] ?? tones.neutral;
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: '2px 8px',
        borderRadius: '999px',
        fontSize: '11px',
        fontWeight: 600,
        background: c.bg,
        color: c.fg,
      }}
    >
      {children}
    </span>
  );
}

export function Notice({
  tone = 'info',
  children,
  action,
}: {
  tone?: 'info' | 'warning' | 'danger' | 'success';
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  const borderColors: Record<string, string> = {
    info: 'var(--chth-line, rgba(148,163,184,0.35))',
    warning: 'var(--chth-warning, #f59e0b)',
    danger: 'var(--chth-danger, #ef4444)',
    success: 'var(--chth-success, #10b981)',
  };
  return (
    <div
      role="status"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '12px',
        padding: '10px 14px',
        borderRadius: 'var(--chth-radius-md, 10px)',
        border: `1px solid ${borderColors[tone]}`,
        background: 'var(--chth-surface, rgba(255,255,255,0.04))',
        fontSize: '13px',
      }}
    >
      <div>{children}</div>
      {action}
    </div>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '13px' }}>
      <span style={{ fontWeight: 500 }}>{label}</span>
      {children}
      {hint && <span style={{ fontSize: '11px', opacity: 0.65 }}>{hint}</span>}
    </label>
  );
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      style={{
        width: '100%',
        padding: '8px 10px',
        borderRadius: 'var(--chth-radius-sm, 8px)',
        border: '1px solid var(--chth-line, rgba(255,255,255,0.18))',
        background: 'transparent',
        color: 'inherit',
        fontSize: '13px',
        ...props.style,
      }}
    />
  );
}

export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      style={{
        width: '100%',
        padding: '8px 10px',
        borderRadius: 'var(--chth-radius-sm, 8px)',
        border: '1px solid var(--chth-line, rgba(255,255,255,0.18))',
        background: 'var(--chth-bg, #09090b)',
        color: 'inherit',
        fontSize: '13px',
        ...props.style,
      }}
    />
  );
}
