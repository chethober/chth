import { tr, useUiLocale } from './locale.tsx';
import React, { useEffect, useId, useLayoutEffect, useRef } from 'react';
import { AlertCircle, CheckCircle2, Info, AlertTriangle, Search, X } from 'lucide-react';
import { formatTime } from '../kit/contract.js';
import { datePickerHtml } from '../kit/datepicker.js';
import { Avatar as KitAvatar, Checkbox as KitCheckbox, Progress as KitProgress, Stepper as KitStepper } from '../kit/react.js';
import {
  buttonModel, chipModel, emptyStateModel, segmentedModel, stepperModel, switchModel,
} from '../kit/ui.js';

const FieldInvalid = React.createContext(false);

type Tone = 'neutral' | 'positive' | 'danger' | 'warning' | 'info' | 'accent';
const cx = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(' ');

/* ----------------------------------------------------------------- Buttons */

export type ButtonVariant = 'solid' | 'soft' | 'outline' | 'ghost' | 'primary' | 'secondary' | 'accent' | 'tonal' | 'danger' | 'danger-ghost';
export type ButtonTone = 'neutral' | 'accent' | 'danger' | 'success' | 'warning' | 'info';
interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  tone?: ButtonTone;
  size?: 'sm' | 'md' | 'lg';
  icon?: React.ReactNode;
  block?: boolean;
  loading?: boolean;
}

/**
 * The kit button. `buttonModel` is the same contract as `chth-kit/react.js`'s Button.
 * That wrapper only accepts an SVG string for `icon`; café buttons pass Lucide nodes, so the
 * icon slot stays a React child on the classes the model returns (variant + tone, including
 * the café names accent, tonal and danger-ghost).
 */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', tone, size = 'md', icon, block, loading, className, children, type = 'button', disabled, ...rest },
  ref
) {
  const label = typeof children === 'string' || typeof children === 'number' ? String(children) : '';
  const model = buttonModel({
    label: label || (icon ? '' : ' '),
    variant, tone, size, block, loading, disabled,
    className: cx(!label && !!icon && 'chth-btn--icon', className),
    type,
  });
  const showLabel = children !== undefined && children !== null && children !== false && children !== '';
  return (
    <button
      ref={ref}
      type={model.type as 'button' | 'submit' | 'reset'}
      className={model.className}
      disabled={model.disabled || undefined}
      aria-busy={model.loading || undefined}
      {...rest}
    >
      {icon && <span className="chth-btn__icon" aria-hidden="true">{icon}</span>}
      {showLabel && <span className="chth-btn__label">{children}</span>}
    </button>
  );
});

interface IconButtonProps extends Omit<ButtonProps, 'icon' | 'children'> {
  label: string;
  children: React.ReactNode;
}
export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton({ label, children, variant = 'ghost', size = 'sm', className, ...rest }, ref) {
  return <Button ref={ref} variant={variant} size={size} aria-label={label} title={label} className={cx('chth-btn--icon', className)} icon={children} {...rest} />;
});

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

/* -------------------------------------------------------------------- Card */

interface CardProps extends Omit<React.HTMLAttributes<HTMLElement>, 'title'> {
  title?: React.ReactNode;
  description?: React.ReactNode;
  /** Older call sites. Shown under the title when description is absent. */
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  /** Older call sites. Same slot as actions. */
  action?: React.ReactNode;
  footer?: React.ReactNode;
  flush?: boolean;
  as?: 'section' | 'div' | 'article';
}
export function Card({ title, description, subtitle, actions, action, footer, flush, as = 'section', children, className, ...rest }: CardProps) {
  description = description ?? subtitle;
  actions = actions ?? action;
  const Tag = as;
  return (
    <Tag className={cx('ws-card', className)} {...rest}>
      {(title || actions) && (
        <div className="ws-card-head">
          <div style={{ minWidth: 0 }}>
            {title && <h3>{title}</h3>}
            {description && <p>{description}</p>}
          </div>
          {actions && <div className="ws-card-actions">{actions}</div>}
        </div>
      )}
      <div className={cx('ws-card-body', flush && 'flush')}>{children}</div>
      {footer && <div className="ws-card-foot">{footer}</div>}
    </Tag>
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

/* ------------------------------------------------------------------- Badge */

// The kit's badge tones; 'solid' is the café's ink badge (the kit's accent, solid).
const BADGE_TONE: Record<Tone | 'solid' | 'success', string> = { neutral: 'neutral', positive: 'success', success: 'success', danger: 'danger', warning: 'warning', info: 'info', accent: 'accent', solid: 'accent chth-badge--solid' };
export function Badge({ tone = 'neutral', dot, icon, children }: { tone?: Tone | 'solid' | 'success'; dot?: boolean; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <span className={`chth-badge chth-badge--${BADGE_TONE[tone]}`}>
      {dot && <span className="chth-badge__dot" aria-hidden="true" />}
      {icon}
      {children}
    </span>
  );
}

/* ------------------------------------------------------------------ Notice */

const NOTICE_ICONS = { neutral: Info, info: Info, positive: CheckCircle2, danger: AlertCircle, warning: AlertTriangle, accent: Info };
const NOTICE_KIT: Record<Tone, string> = { neutral: '', positive: 'success', danger: 'danger', warning: 'warning', info: 'info', accent: 'accent' };
export function Notice({ tone = 'info', children, action, role }: { tone?: Tone | 'success'; children: React.ReactNode; action?: React.ReactNode; role?: 'status' | 'alert' }) {
  const mapped = tone === 'success' ? 'positive' : tone;
  const Icon = NOTICE_ICONS[mapped];
  const kit = NOTICE_KIT[mapped];
  return (
    <div className={cx('chth-notice', 'ws-notice', kit && `chth-notice--${kit}`)} data-tone={tone} role={role ?? (tone === 'danger' || tone === 'warning' ? 'alert' : 'status')}>
      <Icon aria-hidden="true" />
      <div className="chth-notice__body">{children}</div>
      {action}
    </div>
  );
}

/* ------------------------------------------------------------------- Empty */

export function EmptyState({ icon, title, description, action }: { icon?: React.ReactNode; title: string; description?: React.ReactNode; action?: React.ReactNode }) {
  const model = emptyStateModel({ title, text: typeof description === 'string' ? description : undefined });
  return (
    <div className={model.className}>
      {icon && <div className="chth-empty__icon" aria-hidden="true">{icon}</div>}
      <p className="chth-empty__title">{model.title}</p>
      {description && <p className="chth-empty__text">{description}</p>}
      {action}
    </div>
  );
}

/* ------------------------------------------------------------------ Fields */

interface FieldProps {
  label: React.ReactNode;
  hint?: React.ReactNode;
  error?: string;
  optional?: boolean;
  aside?: React.ReactNode;
  className?: string;
  children: React.ReactNode | ((id: string, describedBy?: string) => React.ReactNode);
}
/** Label + control + hint/error. A function child receives the generated id so the label always associates. */
export function Field({ label, hint, error, optional, aside, className, children }: FieldProps) {
  const id = useId();
  const hintId = hint || error ? `${id}-hint` : undefined;
  const control = typeof children === 'function' ? children(id, hintId) : children;
  return (
    <FieldInvalid.Provider value={!!error}>
      <div className={cx('chth-field', error && 'is-invalid', className)}>
        <label htmlFor={id} className="chth-field__label ws-label">
          <span>{label}{optional && <span className="chth-field__optional">{' '}{tr('(optional)')}</span>}</span>
          {aside}
        </label>
        {control}
        {error ? <p id={hintId} className="chth-field__error">{error}</p> : hint ? <p id={hintId} className="chth-field__hint">{hint}</p> : null}
      </div>
    </FieldInvalid.Provider>
  );
}

function invalidProp(explicit: React.AriaAttributes['aria-invalid'], fromField: boolean) {
  if (explicit != null) return explicit;
  return fromField ? true : undefined;
}

// The kit's fields. Date and time use the kit pickers (Jalali on fa, locale week start, 24h digits).
export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input({ className, 'aria-invalid': ariaInvalid, ...rest }, ref) {
  const invalid = React.useContext(FieldInvalid);
  return <input ref={ref} className={cx('chth-input', className)} aria-invalid={invalidProp(ariaInvalid, invalid)} {...rest} />;
});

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

export const TimePickerInput = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function TimePickerInput({ className, value, onChange, id, required, disabled, 'aria-label': ariaLabel, 'aria-describedby': describedBy, 'aria-invalid': ariaInvalid, ...rest }, ref) {
  const locale = useUiLocale();
  const invalid = React.useContext(FieldInvalid);
  const valueStr = typeof value === 'string' ? value.slice(0, 5) : '';
  const text = formatTime(valueStr, locale);
  const label = typeof ariaLabel === 'string' ? ariaLabel : tr('Time');
  const open = (input: HTMLInputElement | null) => {
    if (!input || input.disabled) return;
    try { input.showPicker(); } catch { input.focus(); }
  };
  return (
    <div className={cx('chth-date', 'chth-time', 'is-enhanced', className)}>
      <input
        ref={ref}
        type="time"
        className="chth-input chth-date__time"
        id={id}
        value={valueStr}
        required={required}
        disabled={disabled}
        aria-label={label}
        aria-describedby={describedBy}
        aria-invalid={invalidProp(ariaInvalid, invalid)}
        onChange={onChange}
        onFocus={event => open(event.currentTarget)}
        {...rest}
      />
      <button type="button" className={cx('chth-input', 'chth-date__time-face', !text && 'is-empty')} dir="ltr" disabled={disabled} onClick={event => open(event.currentTarget.parentElement?.querySelector('input') ?? null)}>
        <span className="chth-date__time-text">{text || label}</span>
      </button>
    </div>
  );
});
export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, 'aria-invalid': ariaInvalid, ...rest }, ref) {
  const invalid = React.useContext(FieldInvalid);
  return <span className="chth-select-wrap"><select ref={ref} className={cx('chth-select', className)} aria-invalid={invalidProp(ariaInvalid, invalid)} {...rest} /></span>;
});
export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, 'aria-invalid': ariaInvalid, ...rest }, ref) {
  const invalid = React.useContext(FieldInvalid);
  return <textarea ref={ref} className={cx('chth-textarea', className)} aria-invalid={invalidProp(ariaInvalid, invalid)} {...rest} />;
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

/** The kit's switch, without a visible label (the row around it says what it is). */
export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (checked: boolean) => void; label: string; disabled?: boolean }) {
  const model = switchModel({ label, checked, disabled });
  return (
    <label className={model.className}>
      <input type="checkbox" role="switch" className="chth-switch__input" id={model.id} aria-label={label} checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)} />
      <span className="chth-switch__track" aria-hidden="true"><span className="chth-switch__thumb" /></span>
    </label>
  );
}

export function ToggleRow({ title, description, icon, checked, onChange, disabled }: {
  title: string; description?: string; icon?: React.ReactNode; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean;
}) {
  const model = switchModel({ label: title, hint: description, checked, disabled, className: 'ws-toggle-row' });
  return (
    <label className={model.className} htmlFor={model.id}>
      <span style={{ display: 'flex', gap: 12, alignItems: 'flex-start', minWidth: 0 }}>
        {icon && <span style={{ color: 'var(--ws-muted)', marginTop: 2 }}>{icon}</span>}
        <span className="chth-switch__text">
          <span className="chth-switch__label">{model.label}</span>
          {model.hint && <span className="chth-switch__hint" id={model.hint.id}>{model.hint.text}</span>}
        </span>
      </span>
      <input type="checkbox" role="switch" className="chth-switch__input" id={model.id} checked={checked} disabled={disabled} aria-describedby={model.hint?.id} onChange={e => onChange(e.target.checked)} />
      <span className="chth-switch__track" aria-hidden="true"><span className="chth-switch__thumb" /></span>
    </label>
  );
}

export function Checkbox({ checked, onChange, children }: { checked: boolean; onChange: (checked: boolean) => void; children: React.ReactNode }) {
  const locale = useUiLocale();
  const invalid = React.useContext(FieldInvalid);
  if (typeof children === 'string' || typeof children === 'number') {
    return <KitCheckbox locale={locale} label={String(children)} checked={checked} onChange={onChange} invalid={invalid || undefined} />;
  }
  return (
    <label className={cx('chth-check', invalid && 'is-invalid')}>
      <input type="checkbox" className="chth-check__input" checked={checked} aria-invalid={invalid || undefined} onChange={e => onChange(e.target.checked)} />
      <span className="chth-check__box" aria-hidden="true" />
      <span className="chth-check__text"><span className="chth-check__label">{children}</span></span>
    </label>
  );
}

/* --------------------------------------------------------------- Segmented */

export interface SegmentOption<T extends string> { value: T; label: React.ReactNode; count?: number; icon?: React.ReactNode }
/** The kit's segmented control. Counts and icons are café extras on the same markup the kit's React wrapper renders. */
export function Segmented<T extends string>({ options, value, onChange, label, block }: {
  options: SegmentOption<T>[]; value: T; onChange: (value: T) => void; label: string; block?: boolean;
}) {
  const locale = useUiLocale();
  const name = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const model = segmentedModel({
    name, label, value, block,
    options: options.map(option => ({ value: option.value, label: typeof option.label === 'string' ? option.label : option.value })),
  });
  useLayoutEffect(() => { if (rootRef.current) window.chthUi?.scan(rootRef.current); }, [value, options.length, locale, label]);
  return (
    <div ref={rootRef} className={model.className} role="radiogroup" aria-label={model.label} data-chth-seg>
      <span className="chth-seg__thumb" aria-hidden="true" />
      {options.map(option => (
        <label key={option.value} className="chth-seg__item">
          <input type="radio" name={model.name} value={option.value} checked={option.value === value} onChange={() => onChange(option.value)} />
          <span>
            {option.icon && <span className="chth-seg__icon" aria-hidden="true">{option.icon}</span>}
            {option.label}
            {option.count !== undefined && <span className="chth-chip__count">{option.count}</span>}
          </span>
        </label>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------- Chips */

export function Chips<T extends string>({ options, value, onChange, label }: {
  options: SegmentOption<T>[]; value: T; onChange: (value: T) => void; label: string;
}) {
  const locale = useUiLocale();
  const name = useId();
  return (
    <div className="ws-chips" role="radiogroup" aria-label={label}>
      {options.map(option => {
        const chip = chipModel(locale, {
          label: typeof option.label === 'string' ? option.label : option.value,
          value: option.value, selected: option.value === value, count: option.count,
        });
        return (
          <label key={option.value} className={chip.className}>
            <input type="radio" className="chth-sr-only" name={name} value={option.value} checked={option.value === value} onChange={() => onChange(option.value)} />
            {option.icon && <span className="chth-chip__icon" aria-hidden="true">{option.icon}</span>}
            <span className="chth-chip__label">{option.label}</span>
            {option.count !== undefined && <span className="chth-chip__count">{option.count}</span>}
          </label>
        );
      })}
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
  trail?: React.ReactNode;
  actions?: React.ReactNode;
  onClick?: () => void;
  dim?: boolean;
  label?: string;
}
/** A row: lead visual, title + meta, trailing value, row actions. Clickable rows are keyboard reachable. */
export function ListItem({ lead, title, subtitle, trail, actions, onClick, dim, label }: ListItemProps) {
  return (
    <li
      className="ws-list-item"
      data-interactive={onClick ? '' : undefined}
      data-dim={dim || undefined}
      onClick={onClick}
      onKeyDown={onClick ? e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); onClick(); } } : undefined}
      tabIndex={onClick ? 0 : undefined}
      role={onClick ? 'button' : undefined}
      aria-label={label}
    >
      {lead && <div className="ws-list-lead">{lead}</div>}
      <div className="ws-list-main">
        <div className="ws-list-title">{title}</div>
        {subtitle && <div className="ws-list-sub">{subtitle}</div>}
      </div>
      {trail && <div className="ws-list-trail">{trail}</div>}
      {actions && <div className="ws-list-actions" onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>{actions}</div>}
    </li>
  );
}

/* ------------------------------------------------------------------- Table */

export interface Column<T> {
  key: string;
  header: React.ReactNode;
  align?: 'left' | 'right' | 'center';
  render: (row: T) => React.ReactNode;
}
export function DataTable<T>({ columns, rows, rowKey, caption, maxHeight, empty, note }: {
  columns: Column<T>[]; rows: T[]; rowKey: (row: T) => string; caption?: string; maxHeight?: number; empty?: React.ReactNode; note?: React.ReactNode;
}) {
  if (rows.length === 0 && empty) return <>{empty}</>;
  return (
    <>
      <div className="ws-table-wrap" style={maxHeight ? ({ '--max-h': `${maxHeight}px` } as React.CSSProperties) : undefined}>
        <table className="ws-table">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead><tr>{columns.map(c => <th key={c.key} scope="col" data-align={c.align}>{c.header}</th>)}</tr></thead>
          <tbody>
            {rows.map(row => (
              <tr key={rowKey(row)}>{columns.map(c => <td key={c.key} data-align={c.align}>{c.render(row)}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
      {note && <div className="ws-table-note">{note}</div>}
    </>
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

/** Single-value progress (0–1), the kit bar with the café's status tones. */
export function Progress({ value, tone = 'accent', label }: { value: number; tone?: Tone | 'muted' | 'ink'; label: string }) {
  const locale = useUiLocale();
  const v = Math.max(0, Math.min(1, value));
  return <KitProgress locale={locale} label={label} value={Math.round(v * 100)} max={100} className={`ws-bar ws-bar--${tone}`} />;
}

/* ----------------------------------------------------------------- Stepper */

export function Stepper({ value, onDecrement, onIncrement, label }: { value: React.ReactNode; onDecrement: () => void; onIncrement: () => void; label: string }) {
  const locale = useUiLocale();
  if (typeof value === 'number') {
    return (
      <KitStepper
        locale={locale}
        label={label}
        size="sm"
        value={value}
        onChange={(next) => {
          const parsed = typeof next === 'number' ? next : Number(next);
          if (Number.isNaN(parsed)) return;
          const delta = parsed - value;
          if (delta > 0) for (let i = 0; i < delta; i++) onIncrement();
          else for (let i = 0; i < -delta; i++) onDecrement();
        }}
      />
    );
  }
  // A non-numeric readout (stock adjustments show the step, not a quantity). Same kit buttons.
  const model = stepperModel(locale, { label, size: 'sm', value: 0 });
  return (
    <div className={model.className} role="group" aria-label={label}>
      <button type="button" className="chth-stepper__btn" onClick={onDecrement} aria-label={model.decrease.label} dangerouslySetInnerHTML={{ __html: model.decrease.svg }} />
      <span className="chth-stepper__field"><span className="chth-stepper__input" aria-live="polite">{value}</span></span>
      <button type="button" className="chth-stepper__btn" onClick={onIncrement} aria-label={model.increase.label} dangerouslySetInnerHTML={{ __html: model.increase.svg }} />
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

/** The kit's avatar. 'positive' is the café's green one; the name is already next to it, so it stays hidden from assistive tech. */
export function Avatar({ name, tone, size }: { name: string; tone?: 'positive'; size?: 'lg' }) {
  const locale = useUiLocale();
  return (
    <span aria-hidden="true">
      <KitAvatar locale={locale} name={name} size={size === 'lg' ? 'lg' : 'md'} className={tone === 'positive' ? 'chth-avatar--positive' : undefined} />
    </span>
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
