import { tr, useUiLocale } from './locale.tsx';
import React, { useEffect, useId, useLayoutEffect, useRef } from 'react';
import { Search, X } from 'lucide-react';
import { ChthTimePicker } from './hero-forms.tsx';
import { datePickerHtml } from '../kit/datepicker.js';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Checkbox,
  Chips,
  ChthIdGate,
  DataTable,
  EmptyState,
  FieldInvalid,
  IconButton,
  Input,
  Notice,
  Progress,
  Segmented,
  Stepper,
  Switch,
  Textarea,
  ToggleRow,
  WorkspaceTabs,
  type BadgeProps,
  type ButtonProps,
  type ButtonTone,
  type ButtonVariant,
  type CardProps,
  type CheckboxProps,
  type Column,
  type EmptyStateProps,
  type IconButtonProps,
  type NoticeProps,
  type SegmentOption,
} from './hero-workspace.tsx';

export {
  Avatar,
  Badge,
  Button,
  Card,
  Checkbox,
  Chips,
  ChthIdGate,
  DataTable,
  EmptyState,
  FieldInvalid,
  IconButton,
  Input,
  Notice,
  Progress,
  Segmented,
  Stepper,
  Switch,
  Textarea,
  ToggleRow,
  WorkspaceTabs,
  type BadgeProps,
  type ButtonProps,
  type ButtonTone,
  type ButtonVariant,
  type CardProps,
  type CheckboxProps,
  type Column,
  type EmptyStateProps,
  type IconButtonProps,
  type NoticeProps,
  type SegmentOption,
};

type Tone = 'neutral' | 'positive' | 'danger' | 'warning' | 'info' | 'accent';
const cx = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(' ');

/* -------------------------------------------------------------------- Page */

export function Page({ children }: { children: React.ReactNode }) {
  return <div className="ws-page">{children}</div>;
}

/** The shell's current section, so page headers can carry the menu-style eyebrow without each page passing it. */
export const PageContext = React.createContext<{ icon: React.ComponentType<{ className?: string }>; eyebrow: string } | null>(null);

export function PageHeader({ title, description, actions }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode }) {
  const page = React.useContext(PageContext);
  return (
    <header className="ws-page-header">
      <div>
        {page && <span className="ws-eyebrow"><span aria-hidden="true" style={{ display: 'contents' }}><page.icon /></span>{page.eyebrow}</span>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="ws-page-actions">{actions}</div>}
    </header>
  );
}

export function Section({ id, title, description, actions, children }: {
  id?: string; title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode;
}) {
  const headingId = useId();
  return (
    <section id={id} aria-labelledby={headingId} className="ws-section">
      <div className="ws-section-head">
        <div>
          <h2 id={headingId}>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

/* ------------------------------------------------------------------- Stats */

export function StatGrid({ children, columns = 4 }: { children: React.ReactNode; columns?: number }) {
  return <div className="ws-stats" style={{ '--cols': columns } as React.CSSProperties}>{children}</div>;
}

interface StatProps {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: Tone;
  active?: boolean;
  onClick?: () => void;
}
function splitStatValue(value: React.ReactNode): { figure: React.ReactNode; unit: string | null } {
  if (typeof value !== 'string') return { figure: value, unit: null };
  const match = value.match(/^(.*\S)\s+(تومان|Toman|ریال|﷼)$/);
  if (!match) return { figure: value, unit: null };
  return { figure: match[1], unit: match[2] };
}

export function Stat({ label, value, hint, icon, tone = 'neutral', active, onClick }: StatProps) {
  const parts = splitStatValue(value);
  const content = (
    <>
      <span className="ws-stat-label">{label}{icon}</span>
      <span className="ws-stat-value" title={typeof value === 'string' || typeof value === 'number' ? String(value) : undefined}>
        <span className="ws-stat-figure">{parts.figure}</span>
        {parts.unit && <span className="ws-stat-unit">{parts.unit}</span>}
      </span>
      {hint && <span className="ws-stat-hint">{hint}</span>}
    </>
  );
  return onClick ? (
    <button type="button" className="ws-stat" data-tone={tone} data-active={active || undefined} aria-pressed={active} onClick={onClick}>{content}</button>
  ) : (
    <div className="ws-stat" data-tone={tone}>{content}</div>
  );
}

/* ------------------------------------------------------------------ Fields */

export interface FieldProps {
  label: React.ReactNode;
  hint?: React.ReactNode;
  error?: string;
  optional?: boolean;
  required?: boolean;
  aside?: React.ReactNode;
  className?: string;
  children: React.ReactNode | ((id: string, describedBy?: string) => React.ReactNode);
}
/** Label + control + hint/error with HeroUI v3 semantics. A function child receives the generated id so the label always associates. */
export function Field({ label, hint, error, optional, required, aside, className, children }: FieldProps) {
  const id = useId();
  const hintId = hint || error ? `${id}-hint` : undefined;
  const control = typeof children === 'function' ? children(id, hintId) : children;
  return (
    <FieldInvalid.Provider value={!!error}>
      <div className={cx('chth-field', error && 'is-invalid', className)} data-invalid={error ? 'true' : undefined}>
        <label htmlFor={id} className="label chth-field__label ws-label">
          <span>
            {label}
            {required && <span className="chth-field__required" aria-hidden="true">{' '}*</span>}
            {optional && <span className="chth-field__optional">{' '}{tr('(optional)')}</span>}
          </span>
          {aside}
        </label>
        {control}
        {error ? (
          <p id={hintId} role="alert" className="field-error chth-field__error">{error}</p>
        ) : hint ? (
          <p id={hintId} className="description chth-field__hint">{hint}</p>
        ) : null}
      </div>
    </FieldInvalid.Provider>
  );
}

function invalidProp(explicit: React.AriaAttributes['aria-invalid'], fromField: boolean) {
  if (explicit != null) return explicit;
  return fromField ? true : undefined;
}

// Date and time use the kit pickers (Jalali on fa, locale week start, 24h digits).

export const DatePickerInput = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function DatePickerInput({ className, value, onChange, id, min, max, required, disabled, name, 'aria-label': ariaLabel, 'aria-describedby': describedBy, 'aria-invalid': ariaInvalid }, ref) {
  const locale = useUiLocale();
  const invalid = React.useContext(FieldInvalid);
  const hostRef = useRef<HTMLDivElement>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const valueStr = typeof value === 'string' ? value : '';
  const stamp = [locale, id, min, max, required ? 1 : 0, disabled ? 1 : 0, className, name, ariaLabel, describedBy, invalid ? 1 : 0].join('\n');
  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    host.innerHTML = datePickerHtml(locale, {
      name: typeof name === 'string' && name ? name : (id || 'date'),
      id, value: valueStr, min: typeof min === 'string' ? min : undefined, max: typeof max === 'string' ? max : undefined,
      required: !!required, disabled: !!disabled, className: className || undefined,
      label: typeof ariaLabel === 'string' ? ariaLabel : undefined,
    });
    const input = host.querySelector('input.chth-date__native');
    if (input instanceof HTMLInputElement) {
      if (describedBy) input.setAttribute('aria-describedby', String(describedBy));
      if (invalidProp(ariaInvalid, invalid)) input.setAttribute('aria-invalid', 'true');
      if (typeof ref === 'function') ref(input);
      else if (ref) ref.current = input;
    }
    window.chthUi?.scan(host);
    // The open calendar is appended by the kit script; rebuilding on every value change would close it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stamp]);
  useLayoutEffect(() => {
    const input = hostRef.current?.querySelector('input.chth-date__native');
    if (!(input instanceof HTMLInputElement) || input.value === valueStr) return;
    input.value = valueStr;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, [valueStr]);
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const handler = (event: Event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement) || !target.classList.contains('chth-date__native')) return;
      onChangeRef.current?.({ target, currentTarget: target } as React.ChangeEvent<HTMLInputElement>);
    };
    host.addEventListener('change', handler);
    return () => host.removeEventListener('change', handler);
  }, []);
  return <div ref={hostRef} style={{ display: 'contents' }} />;
});

export const TimePickerInput = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function TimePickerInput({ className, value, onChange, id, required, disabled, name, 'aria-label': ariaLabel, 'aria-describedby': describedBy, 'aria-invalid': ariaInvalid }, _ref) {
  const invalid = React.useContext(FieldInvalid);
  const valueStr = typeof value === 'string' ? value.slice(0, 5) : '';
  return (
    <ChthTimePicker
      id={id}
      name={typeof name === 'string' ? name : undefined}
      value={valueStr}
      required={required}
      disabled={disabled}
      invalid={Boolean(invalidProp(ariaInvalid, invalid)) || undefined}
      aria-label={typeof ariaLabel === 'string' ? ariaLabel : tr('Time')}
      aria-describedby={describedBy}
      className={className}
      onChange={(next) => {
        const fakeTarget = { value: next } as HTMLInputElement;
        onChange?.({ target: fakeTarget, currentTarget: fakeTarget } as React.ChangeEvent<HTMLInputElement>);
      }}
    />
  );
});
export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, 'aria-invalid': ariaInvalid, ...rest }, ref) {
  const invalid = React.useContext(FieldInvalid);
  return <span className="chth-select-wrap"><select ref={ref} className={cx('chth-select', className)} aria-invalid={invalidProp(ariaInvalid, invalid)} {...rest} /></span>;
});

/** Text field with a leading symbol (e.g. currency). */
export function AffixInput({ affix, ...rest }: React.InputHTMLAttributes<HTMLInputElement> & { affix: React.ReactNode }) {
  return (
    <div className="ws-input-affix">
      <span className="ws-affix" aria-hidden="true">{affix}</span>
      <Input {...rest} />
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder = 'Search', label = 'Search', className }: {
  value: string; onChange: (value: string) => void; placeholder?: string; label?: string; className?: string;
}) {
  return (
    <div className={cx('ws-input-wrap', className)}>
      <Search aria-hidden="true" />
      <Input type="search" aria-label={label} placeholder={placeholder} value={value} onChange={e => onChange(e.target.value)} />
      {value && (
        <span className="ws-input-suffix">
          <IconButton label={tr('Clear search')} onClick={() => onChange('')}><X /></IconButton>
        </span>
      )}
    </div>
  );
}


/* -------------------------------------------------------------------- List */

export function List({ children, maxHeight, label }: { children: React.ReactNode; maxHeight?: number; label?: string }) {
  return (
    <ul className="ws-list" aria-label={label} data-scroll={maxHeight ? '' : undefined} style={maxHeight ? ({ '--max-h': `${maxHeight}px` } as React.CSSProperties) : undefined}>
      {children}
    </ul>
  );
}

interface ListItemProps {
  lead?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  badges?: React.ReactNode;
  meta?: React.ReactNode;
  trail?: React.ReactNode;
  actions?: React.ReactNode;
  onClick?: () => void;
  dim?: boolean;
  done?: boolean;
  className?: string;
  label?: string;
}
/** A row: lead visual, title + badges + meta, trailing value, row actions. Clickable rows are keyboard reachable. */
export function ListItem({ lead, title, subtitle, badges, meta, trail, actions, onClick, dim, done, className, label }: ListItemProps) {
  return (
    <li
      className={cx('ws-list-item', done && 'ws-list-item--done', className)}
      data-interactive={onClick ? '' : undefined}
      data-dim={dim || done || undefined}
      onClick={onClick}
      onKeyDown={onClick ? e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); onClick(); } } : undefined}
      tabIndex={onClick ? 0 : undefined}
      role={onClick ? 'button' : undefined}
      aria-label={label}
    >
      {lead && <div className="ws-list-lead">{lead}</div>}
      <div className="ws-list-main">
        <div className="ws-list-title">
          {title}
          {badges && <span className="ws-list-badges">{badges}</span>}
        </div>
        {subtitle && <div className="ws-list-sub">{subtitle}</div>}
        {meta && <div className="ws-list-meta">{meta}</div>}
      </div>
      {trail && <div className="ws-list-trail">{trail}</div>}
      {actions && <div className="ws-list-actions" onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>{actions}</div>}
    </li>
  );
}

export interface OrderCardProps {
  status?: string;
  headerLead: React.ReactNode;
  headerTrail?: React.ReactNode;
  badges?: React.ReactNode;
  lines?: React.ReactNode;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  late?: boolean;
  lateLabel?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}

/** Shared high-contrast order / KDS ticket card built on HeroUI Card for Daily and Admin workspaces. */
export function OrderCard({
  status,
  headerLead,
  headerTrail,
  badges,
  lines,
  meta,
  actions,
  late,
  lateLabel,
  className,
  children,
}: OrderCardProps) {
  return (
    <Card
      as="article"
      compact
      className={cx('ws-order-card', late && 'ws-order-card--late', className)}
      data-status={status}
      data-late={late ? 'true' : undefined}
    >
      <div className="ws-order-head">
        <div className="ws-order-head-lead">
          {headerLead}
          {badges}
          {late && lateLabel && <span className="ws-kds-late-badge">{lateLabel}</span>}
        </div>
        {headerTrail && <div className="ws-order-head-trail">{headerTrail}</div>}
      </div>
      {lines && <div className="ws-order-lines">{lines}</div>}
      {children}
      {(meta || actions) && (
        <div className="ws-order-foot">
          {meta ? <div className="ws-order-meta">{meta}</div> : <span />}
          {actions && <div className="ws-order-actions">{actions}</div>}
        </div>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------- Meter */

export function Meter({ segments, size, label }: { segments: { value: number; tone: Tone | 'muted' | 'ink'; label?: string }[]; size?: 'lg'; label: string }) {
  const total = Math.max(segments.reduce((sum, s) => sum + s.value, 0), 1);
  return (
    <div className="ws-meter" data-size={size} role="img" aria-label={label}>
      {segments.map((s, i) => s.value > 0 && (
        <span key={i} data-tone={s.tone} title={s.label} style={{ width: `${(s.value / total) * 100}%` }} />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ Misc */

export function KeyValue({ items, total }: { items: { label: React.ReactNode; value: React.ReactNode; tone?: 'positive' | 'danger' }[]; total?: { label: React.ReactNode; value: React.ReactNode } }) {
  return (
    <>
      <dl className="ws-kv">
        {items.map((item, i) => (
          <React.Fragment key={i}><dt>{item.label}</dt><dd data-tone={item.tone}>{item.value}</dd></React.Fragment>
        ))}
      </dl>
      {total && <dl className="ws-kv ws-kv-total"><dt>{total.label}</dt><dd>{total.value}</dd></dl>}
    </>
  );
}

export function Amount({ children, tone }: { children: React.ReactNode; tone?: 'positive' | 'danger' }) {
  return <span className="ws-amount" data-tone={tone}>{children}</span>;
}

export function Legend({ items }: { items: { label: string; color: string; line?: boolean; value?: React.ReactNode }[] }) {
  return (
    <div className="ws-legend">
      {items.map(item => (
        <span key={item.label}>
          <span className={item.line ? 'ws-swatch-line' : 'ws-swatch'} style={{ background: item.color }} aria-hidden="true" />
          {item.label}
          {item.value !== undefined && <strong style={{ color: 'var(--ws-ink)' }}>{item.value}</strong>}
        </span>
      ))}
    </div>
  );
}
