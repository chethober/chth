import React from 'react';
import {
  Alert,
  Avatar as HeroAvatar,
  Button as HeroButton,
  Card as HeroCard,
  Checkbox as HeroCheckbox,
  Chip,
  EmptyState as HeroEmptyState,
  Input as HeroInput,
  Label as HeroLabel,
  ProgressBar as HeroProgressBar,
  Switch as HeroSwitch,
  Table,
  Tabs,
  TextArea as HeroTextArea,
} from '@heroui/react';
import { buttonVariants } from '@heroui/react/button';
import { AlertCircle, AlertTriangle, ArrowDown, ArrowUp, ArrowUpDown, CheckCircle2, Info, Minus, Plus, X } from 'lucide-react';
import {
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table';
import { formatNumber } from '../kit/locales.js';
import { tr, useUiLocale } from './locale.tsx';

const cx = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(' ');

/** Shared validation state context populated by Field and read by child controls. */
export const FieldInvalid = React.createContext(false);

export type ButtonVariant = 'solid' | 'soft' | 'outline' | 'ghost' | 'primary' | 'secondary' | 'accent' | 'tonal' | 'danger' | 'danger-ghost';
export type ButtonTone = 'neutral' | 'accent' | 'danger' | 'success' | 'warning' | 'info';

type HeroButtonVariant = 'primary' | 'secondary' | 'tertiary' | 'outline' | 'ghost' | 'danger' | 'danger-soft';

function mapButtonVariant(variant: ButtonVariant = 'secondary', tone?: ButtonTone): HeroButtonVariant {
  if (variant === 'danger' || (tone === 'danger' && (variant === 'solid' || variant === 'primary'))) return 'danger';
  if (variant === 'soft' && tone === 'danger') return 'danger-soft';
  if (variant === 'danger-ghost' || (variant === 'ghost' && tone === 'danger')) return 'ghost';
  if (variant === 'primary' || variant === 'solid' || variant === 'accent') return 'primary';
  if (variant === 'outline') return 'outline';
  if (variant === 'ghost') return 'ghost';
  if (variant === 'soft' || variant === 'tonal' || variant === 'secondary') return 'secondary';
  return 'secondary';
}

function resolveButtonToneAttr(variant: ButtonVariant = 'secondary', tone?: ButtonTone): ButtonTone | undefined {
  if (variant === 'danger-ghost' || (variant === 'ghost' && tone === 'danger')) return 'danger';
  if (tone) return tone;
  if (variant === 'tonal') return 'accent';
  return undefined;
}

export interface ButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'disabled'> {
  variant?: ButtonVariant;
  tone?: ButtonTone;
  size?: 'sm' | 'md' | 'lg';
  icon?: React.ReactNode;
  iconEnd?: React.ReactNode;
  label?: React.ReactNode;
  block?: boolean;
  loading?: boolean;
  disabled?: boolean;
  href?: string;
  target?: string;
  rel?: string;
  download?: string | boolean;
}

export const Button = React.forwardRef<HTMLButtonElement | HTMLAnchorElement, ButtonProps>(function Button(
  {
    variant = 'secondary',
    tone,
    size = 'md',
    icon,
    iconEnd,
    label,
    block,
    loading,
    className,
    children,
    type = 'button',
    disabled,
    onClick,
    href,
    target,
    rel,
    download,
    style,
    ...rest
  },
  ref,
) {
  const content = children ?? label;
  const hasContent = content !== undefined && content !== null && content !== false && content !== '';
  const iconOnly = Boolean(icon) && !hasContent && !iconEnd;
  const heroVariant = mapButtonVariant(variant, tone);
  const dataTone = resolveButtonToneAttr(variant, tone);

  if (href) {
    const classes = cx(
      buttonVariants({ variant: heroVariant, size, fullWidth: block, isIconOnly: iconOnly || undefined }),
      className,
    );
    return (
      <a
        ref={ref as React.Ref<HTMLAnchorElement>}
        href={disabled ? undefined : href}
        target={target}
        rel={rel}
        download={download}
        data-tone={dataTone}
        aria-disabled={disabled || undefined}
        aria-busy={loading || undefined}
        tabIndex={disabled ? -1 : rest.tabIndex}
        className={classes}
        style={{ textDecoration: 'none', ...style }}
        onClick={disabled ? (e) => e.preventDefault() : (onClick as unknown as React.MouseEventHandler<HTMLAnchorElement>)}
        {...(rest as React.AnchorHTMLAttributes<HTMLAnchorElement>)}
      >
        {icon}
        {hasContent && content}
        {iconEnd}
      </a>
    );
  }

  return (
    <HeroButton
      ref={ref as React.Ref<HTMLButtonElement>}
      type={type}
      variant={heroVariant}
      size={size}
      fullWidth={block}
      isIconOnly={iconOnly}
      isDisabled={disabled}
      isPending={loading}
      data-tone={dataTone}
      className={className}
      style={style}
      onPress={onClick ? (event) => onClick(event as unknown as React.MouseEvent<HTMLButtonElement>) : undefined}
      {...(rest as Record<string, unknown>)}
    >
      {icon}
      {!iconOnly && content}
      {!iconOnly && iconEnd}
    </HeroButton>
  );
});

export interface IconButtonProps extends Omit<ButtonProps, 'icon' | 'children'> {
  label: string;
  children: React.ReactNode;
}
export const IconButton = React.forwardRef<HTMLButtonElement | HTMLAnchorElement, IconButtonProps>(function IconButton(
  { label, children, variant = 'ghost', size = 'sm', className, ...rest },
  ref,
) {
  return (
    <Button
      ref={ref}
      variant={variant}
      size={size}
      aria-label={label}
      title={label}
      className={className}
      icon={children}
      {...rest}
    />
  );
});

export interface CardProps extends Omit<React.HTMLAttributes<HTMLElement>, 'title'> {
  title?: React.ReactNode;
  description?: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  action?: React.ReactNode;
  footer?: React.ReactNode;
  flush?: boolean;
  compact?: boolean;
  variant?: 'default' | 'secondary' | 'tertiary' | 'transparent';
  as?: 'section' | 'div' | 'article';
}
export function Card({
  title,
  description,
  subtitle,
  actions,
  action,
  footer,
  flush,
  compact,
  variant = 'default',
  as: _as = 'section',
  children,
  className,
  ...rest
}: CardProps) {
  description = description ?? subtitle;
  actions = actions ?? action;
  return (
    <HeroCard
      variant={variant}
      className={cx('ws-card', variant !== 'default' && `ws-card--${variant}`, compact && 'ws-card--compact', className)}
      {...(rest as Record<string, unknown>)}
    >
      {(title || actions) && (
        <HeroCard.Header className="ws-card-head">
          <div style={{ minWidth: 0 }}>
            {title && <HeroCard.Title>{title}</HeroCard.Title>}
            {description && <HeroCard.Description>{description}</HeroCard.Description>}
          </div>
          {actions && <div className="ws-card-actions">{actions}</div>}
        </HeroCard.Header>
      )}
      <HeroCard.Content className={cx('ws-card-body', flush && 'flush')}>{children}</HeroCard.Content>
      {footer && <HeroCard.Footer className="ws-card-foot">{footer}</HeroCard.Footer>}
    </HeroCard>
  );
}

type Tone = 'neutral' | 'positive' | 'danger' | 'warning' | 'info' | 'accent';
const CHIP_COLOR: Record<Tone | 'solid' | 'success', 'default' | 'accent' | 'success' | 'warning' | 'danger'> = {
  neutral: 'default',
  positive: 'success',
  success: 'success',
  danger: 'danger',
  warning: 'warning',
  info: 'default',
  accent: 'accent',
  solid: 'accent',
};

export interface BadgeProps {
  tone?: Tone | 'solid' | 'success';
  variant?: 'soft' | 'primary' | 'secondary' | 'tertiary';
  size?: 'sm' | 'md' | 'lg';
  dot?: boolean;
  icon?: React.ReactNode;
  className?: string;
  dir?: 'ltr' | 'rtl';
  children: React.ReactNode;
}
export function Badge({ tone = 'neutral', variant, size = 'sm', dot, icon, className, dir, children }: BadgeProps) {
  const resolvedVariant = variant ?? (tone === 'solid' ? 'primary' : 'soft');
  return (
    <Chip size={size} color={CHIP_COLOR[tone]} variant={resolvedVariant} className={className} dir={dir}>
      {dot && <span className="chth-badge__dot" aria-hidden="true" />}
      {icon}
      <Chip.Label>{children}</Chip.Label>
    </Chip>
  );
}

const NOTICE_STATUS: Record<Tone | 'success', 'default' | 'accent' | 'success' | 'warning' | 'danger'> = {
  neutral: 'default',
  info: 'accent',
  positive: 'success',
  success: 'success',
  danger: 'danger',
  warning: 'warning',
  accent: 'accent',
};
const NOTICE_ICONS = { neutral: Info, info: Info, positive: CheckCircle2, success: CheckCircle2, danger: AlertCircle, warning: AlertTriangle, accent: Info };

export interface NoticeProps {
  tone?: Tone | 'success';
  title?: React.ReactNode;
  children: React.ReactNode;
  action?: React.ReactNode;
  role?: 'status' | 'alert';
  className?: string;
  onDismiss?: () => void;
  dismissLabel?: string;
}
export function Notice({ tone = 'info', title, children, action, role, className, onDismiss, dismissLabel }: NoticeProps) {
  const Icon = NOTICE_ICONS[tone];
  return (
    <Alert status={NOTICE_STATUS[tone]} className={cx('ws-notice', className)} role={role ?? (tone === 'danger' || tone === 'warning' ? 'alert' : 'status')}>
      <Alert.Indicator>
        <Icon aria-hidden="true" />
      </Alert.Indicator>
      <Alert.Content>
        {title && <Alert.Title>{title}</Alert.Title>}
        <Alert.Description>{children}</Alert.Description>
      </Alert.Content>
      {action && <div className="ws-notice-action">{action}</div>}
      {onDismiss && (
        <IconButton
          label={dismissLabel ?? tr('Close')}
          variant="ghost"
          size="sm"
          className="ws-notice-dismiss"
          onClick={onDismiss}
        >
          <X width={16} height={16} aria-hidden="true" />
        </IconButton>
      )}
    </Alert>
  );
}

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  compact?: boolean;
  className?: string;
}
export function EmptyState({ icon, title, description, action, compact, className }: EmptyStateProps) {
  return (
    <HeroEmptyState className={cx('chth-empty', compact && 'chth-empty--compact', className)}>
      {icon && <div className="chth-empty__icon" aria-hidden="true">{icon}</div>}
      <p className="chth-empty__title">{title}</p>
      {description && <p className="chth-empty__text">{description}</p>}
      {action && <div className="chth-empty__actions">{action}</div>}
    </HeroEmptyState>
  );
}

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...rest }, ref) {
  return <HeroInput ref={ref} fullWidth className={cx('chth-input', className)} {...(rest as Record<string, unknown>)} />;
});

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...rest }, ref) {
  return <HeroTextArea ref={ref} fullWidth className={cx('chth-textarea', className)} {...(rest as Record<string, unknown>)} />;
});

export interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children?: React.ReactNode;
  label?: React.ReactNode;
  description?: React.ReactNode;
  name?: string;
  id?: string;
  disabled?: boolean;
  invalid?: boolean;
  indeterminate?: boolean;
  className?: string;
}
export function Checkbox({
  checked,
  onChange,
  children,
  label,
  description,
  name,
  id,
  disabled,
  invalid,
  indeterminate,
  className,
}: CheckboxProps) {
  const ctxInvalid = React.useContext(FieldInvalid);
  const isInvalid = invalid ?? ctxInvalid;
  const text = children ?? label;
  return (
    <HeroCheckbox
      id={id}
      name={name}
      isSelected={checked}
      onChange={onChange}
      isDisabled={disabled}
      isInvalid={isInvalid || undefined}
      isIndeterminate={indeterminate}
      className={cx('chth-checkbox', className)}
    >
      <HeroCheckbox.Control>
        <HeroCheckbox.Indicator />
      </HeroCheckbox.Control>
      {(text !== undefined && text !== null) || description ? (
        <HeroCheckbox.Content>
          {text !== undefined && text !== null && <HeroLabel>{text}</HeroLabel>}
          {description && <span className="chth-field__hint">{description}</span>}
        </HeroCheckbox.Content>
      ) : null}
    </HeroCheckbox>
  );
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (checked: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <HeroSwitch isSelected={checked} onChange={onChange} isDisabled={disabled} aria-label={label} size="sm">
      <HeroSwitch.Control>
        <HeroSwitch.Thumb />
      </HeroSwitch.Control>
    </HeroSwitch>
  );
}

export function ToggleRow({ title, description, icon, checked, onChange, disabled }: {
  title: string; description?: string; icon?: React.ReactNode; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean;
}) {
  return (
    <HeroSwitch isSelected={checked} onChange={onChange} isDisabled={disabled} className="ws-toggle-row">
      <HeroSwitch.Content>
        <span style={{ display: 'flex', gap: 12, alignItems: 'flex-start', minWidth: 0 }}>
          {icon && <span style={{ color: 'var(--ws-muted)', marginTop: 2 }}>{icon}</span>}
          <span className="chth-switch__text">
            <span className="chth-switch__label">{title}</span>
            {description && <span className="chth-switch__hint">{description}</span>}
          </span>
        </span>
        <HeroSwitch.Control>
          <HeroSwitch.Thumb />
        </HeroSwitch.Control>
      </HeroSwitch.Content>
    </HeroSwitch>
  );
}

const PROGRESS_COLOR: Record<Tone | 'muted' | 'ink', 'default' | 'accent' | 'success' | 'warning' | 'danger'> = {
  neutral: 'default',
  muted: 'default',
  ink: 'default',
  info: 'accent',
  accent: 'accent',
  positive: 'success',
  danger: 'danger',
  warning: 'warning',
};

/** Accessible progress bar on HeroUI v3 ProgressBar. If `max` is omitted, `value` is normalized as 0–1. */
export function Progress({
  value,
  max,
  tone = 'accent',
  label,
  className,
}: {
  value: number;
  max?: number;
  tone?: Tone | 'muted' | 'ink';
  label: string;
  className?: string;
}) {
  const pct = max !== undefined
    ? (max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0)
    : Math.max(0, Math.min(1, value)) * 100;
  return (
    <HeroProgressBar
      aria-label={label}
      value={Math.round(pct)}
      minValue={0}
      maxValue={100}
      color={PROGRESS_COLOR[tone]}
      className={cx('ws-bar', `ws-bar--${tone}`, className)}
    >
      <HeroProgressBar.Track>
        <HeroProgressBar.Fill />
      </HeroProgressBar.Track>
    </HeroProgressBar>
  );
}

function avatarInitials(name: string): string {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

/** Accessible avatar on HeroUI v3 Avatar with initials fallback (supports Persian & Latin). */
export function Avatar({
  name,
  src,
  tone,
  size = 'md',
  className,
}: {
  name: string;
  src?: string;
  tone?: 'positive' | 'accent';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const color = tone === 'positive' ? 'success' : tone === 'accent' ? 'accent' : 'default';
  return (
    <HeroAvatar
      size={size}
      color={color}
      className={cx(tone === 'positive' && 'chth-avatar--positive', className)}
      aria-label={name}
    >
      {src && <HeroAvatar.Image src={src} alt={name} />}
      <HeroAvatar.Fallback>{avatarInitials(name)}</HeroAvatar.Fallback>
    </HeroAvatar>
  );
}

/** Touch-friendly quantity stepper (>= 44px targets) on HeroUI v3 Buttons with localized digits. */
export function Stepper({
  value,
  onDecrement,
  onIncrement,
  label,
  min,
  max,
  disabled,
  className,
}: {
  value: React.ReactNode;
  onDecrement: () => void;
  onIncrement: () => void;
  label: string;
  min?: number;
  max?: number;
  disabled?: boolean;
  className?: string;
}) {
  const locale = useUiLocale();
  const isNumeric = typeof value === 'number';
  const decDisabled = disabled || (isNumeric && min !== undefined && value <= min);
  const incDisabled = disabled || (isNumeric && max !== undefined && value >= max);
  const display = isNumeric ? formatNumber(value, locale) : value;
  return (
    <div className={cx('ws-stepper', className)} role="group" aria-label={label}>
      <IconButton
        label={tr('Decrease')}
        variant="outline"
        size="sm"
        disabled={decDisabled}
        onClick={onDecrement}
        className="ws-stepper__btn"
      >
        <Minus width={16} height={16} aria-hidden="true" />
      </IconButton>
      <span className="ws-stepper__value tabular" aria-live="polite">{display}</span>
      <IconButton
        label={tr('Increase')}
        variant="outline"
        size="sm"
        disabled={incDisabled}
        onClick={onIncrement}
        className="ws-stepper__btn"
      >
        <Plus width={16} height={16} aria-hidden="true" />
      </IconButton>
    </div>
  );
}

export interface SegmentOption<T extends string> { value: T; label: React.ReactNode; count?: number; icon?: React.ReactNode }

export function Segmented<T extends string>({ options, value, onChange, label, block, size, className }: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  block?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const locale = useUiLocale();
  return (
    <Tabs
      selectedKey={value}
      onSelectionChange={(key) => onChange(String(key) as T)}
      className={cx('ws-hero-tabs', block && 'is-block', size === 'sm' && 'is-sm', className)}
      aria-label={label}
    >
      <Tabs.ListContainer>
        <Tabs.List aria-label={label}>
          {options.map((option) => (
            <Tabs.Tab key={option.value} id={option.value}>
              {option.icon}
              {option.label}
              {option.count !== undefined && <span className="chth-chip__count tabular">{formatNumber(option.count, locale)}</span>}
              <Tabs.Indicator />
            </Tabs.Tab>
          ))}
        </Tabs.List>
      </Tabs.ListContainer>
    </Tabs>
  );
}

export function Chips<T extends string>({ options, value, onChange, label, className }: {
  options: SegmentOption<T>[]; value: T; onChange: (value: T) => void; label: string; className?: string;
}) {
  const locale = useUiLocale();
  return (
    <Tabs
      selectedKey={value}
      onSelectionChange={(key) => onChange(String(key) as T)}
      className={cx('ws-hero-tabs ws-hero-tabs--filter', className)}
      aria-label={label}
    >
      <Tabs.ListContainer>
        <Tabs.List aria-label={label}>
          {options.map((option) => (
            <Tabs.Tab key={option.value} id={option.value}>
              {option.icon}
              {option.label}
              {option.count !== undefined && <span className="chth-chip__count tabular">{formatNumber(option.count, locale)}</span>}
              <Tabs.Indicator />
            </Tabs.Tab>
          ))}
        </Tabs.List>
      </Tabs.ListContainer>
    </Tabs>
  );
}

export function WorkspaceTabs<T extends string>({
  label,
  value,
  onChange,
  tabs,
  className,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  tabs: { id: T; label: React.ReactNode; count?: number; icon?: React.ReactNode }[];
  className?: string;
}) {
  const locale = useUiLocale();
  return (
    <Tabs selectedKey={value} onSelectionChange={(key) => onChange(String(key) as T)} className={cx('ws-hero-tabs', className)} aria-label={label}>
      <Tabs.ListContainer>
        <Tabs.List aria-label={label}>
          {tabs.map((tab) => (
            <Tabs.Tab key={tab.id} id={tab.id}>
              {tab.icon}
              {tab.label}
              {tab.count !== undefined && <span className="chth-chip__count tabular">{formatNumber(tab.count, locale)}</span>}
              <Tabs.Indicator />
            </Tabs.Tab>
          ))}
        </Tabs.List>
      </Tabs.ListContainer>
    </Tabs>
  );
}

/** Shared CHTH ID sign-in gate card for chth-app dashboard/onboarding and chth-ad console. */
export function ChthIdGate({
  title,
  description,
  signInLabel,
  signInHref = '/api/auth/chth/start',
  onSignIn,
  backLabel,
  onBack,
  className,
}: {
  title: React.ReactNode;
  description: React.ReactNode;
  signInLabel: React.ReactNode;
  signInHref?: string;
  onSignIn?: () => void;
  backLabel?: React.ReactNode;
  onBack?: () => void;
  className?: string;
}) {
  return (
    <section className={cx('chth-id-gate', className)}>
      <Card className="chth-id-gate__card" title={title} description={description}>
        <div className="chth-id-gate__actions">
          {onSignIn ? (
            <Button variant="primary" tone="accent" onClick={onSignIn}>
              {signInLabel}
            </Button>
          ) : (
            <Button variant="primary" tone="accent" href={signInHref}>
              {signInLabel}
            </Button>
          )}
          {backLabel && onBack && (
            <Button variant="ghost" onClick={onBack}>
              {backLabel}
            </Button>
          )}
        </div>
      </Card>
    </section>
  );
}

export interface Column<T> {
  key: string;
  header: React.ReactNode;
  align?: 'left' | 'right' | 'center';
  numeric?: boolean;
  sortable?: boolean;
  sortValue?: (row: T) => string | number;
  render: (row: T) => React.ReactNode;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  caption,
  maxHeight,
  empty,
  noResults,
  note,
  loading,
  error,
  stickyHeader,
  filterable,
  filterPlaceholder,
  filterText,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  caption?: string;
  maxHeight?: number;
  empty?: React.ReactNode;
  noResults?: React.ReactNode;
  note?: React.ReactNode;
  loading?: boolean;
  error?: React.ReactNode;
  stickyHeader?: boolean;
  filterable?: boolean;
  filterPlaceholder?: string;
  filterText?: (row: T) => string;
}) {
  const [sorting, setSorting] = React.useState<SortingState>([]);
  const [globalFilter, setGlobalFilter] = React.useState('');

  const columnDefs = React.useMemo<ColumnDef<T>[]>(
    () =>
      columns.map((col) => ({
        id: col.key,
        accessorFn: (row) => (col.sortValue ? col.sortValue(row) : undefined),
        header: () => col.header,
        enableSorting: Boolean(col.sortable),
        cell: (info) => col.render(info.row.original),
        meta: col,
      })),
    [columns],
  );

  const table = useReactTable({
    data: rows,
    columns: columnDefs,
    getRowId: (row) => rowKey(row),
    state: { sorting, globalFilter },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    globalFilterFn: (row, _columnId, value) => {
      const q = String(value || '').trim().toLowerCase();
      if (!q) return true;
      const orig = row.original;
      if (filterText) return filterText(orig).toLowerCase().includes(q);
      return JSON.stringify(orig).toLowerCase().includes(q);
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  if (error) return <Notice tone="danger">{error}</Notice>;
  if (loading) {
    return (
      <div className="ws-table-loading" role="status" aria-live="polite">
        <div className="ws-skel" />
        <div className="ws-skel" />
        <div className="ws-skel" />
      </div>
    );
  }
  if (rows.length === 0 && empty) return <>{empty}</>;

  const renderedRows = table.getRowModel().rows;
  const effectiveSticky = Boolean(stickyHeader || maxHeight);

  return (
    <div className="ws-table-outer">
      {filterable && (
        <div className="ws-table-filter">
          <HeroInput
            type="search"
            aria-label={filterPlaceholder || tr('Search')}
            placeholder={filterPlaceholder || tr('Search')}
            value={globalFilter}
            onChange={(e) => setGlobalFilter(e.target.value)}
          />
        </div>
      )}
      {renderedRows.length === 0 ? (
        <>{noResults ?? empty ?? <p className="ws-hint">{tr('No results found.')}</p>}</>
      ) : (
        <Table
          className={cx('ws-table-wrap', effectiveSticky && 'ws-table-wrap--sticky')}
          style={maxHeight ? ({ '--max-h': `${maxHeight}px` } as React.CSSProperties) : undefined}
        >
          <Table.ScrollContainer>
            <Table.Content
              aria-label={caption || 'Table'}
              sortDescriptor={
                sorting[0]
                  ? { column: sorting[0].id, direction: sorting[0].desc ? 'descending' : 'ascending' }
                  : undefined
              }
            >
              <Table.Header>
                {table.getHeaderGroups()[0]?.headers.map((header, index) => {
                  const col = columns[index]!;
                  const dir = header.column.getIsSorted();
                  const align = col.align ?? (col.numeric ? 'right' : undefined);
                  return (
                    <Table.Column
                      key={col.key}
                      id={col.key}
                      isRowHeader={index === 0}
                      allowsSorting={Boolean(col.sortable)}
                      data-align={align}
                      data-numeric={col.numeric ? 'true' : undefined}
                    >
                      {col.sortable ? (
                        <button
                          type="button"
                          className="ws-table-sort-btn"
                          data-sort={dir || undefined}
                          onClick={header.column.getToggleSortingHandler()}
                        >
                          <span>{col.header}</span>
                          {dir === 'asc' ? (
                            <ArrowUp width={14} height={14} aria-hidden="true" />
                          ) : dir === 'desc' ? (
                            <ArrowDown width={14} height={14} aria-hidden="true" />
                          ) : (
                            <ArrowUpDown width={14} height={14} aria-hidden="true" style={{ opacity: 0.45 }} />
                          )}
                        </button>
                      ) : (
                        col.header
                      )}
                    </Table.Column>
                  );
                })}
              </Table.Header>
              <Table.Body>
                {renderedRows.map((row) => (
                  <Table.Row key={row.id} id={row.id}>
                    {columns.map((column) => {
                      const align = column.align ?? (column.numeric ? 'right' : undefined);
                      return (
                        <Table.Cell
                          key={column.key}
                          data-align={align}
                          className={column.numeric ? 'tabular' : undefined}
                        >
                          {column.render(row.original)}
                        </Table.Cell>
                      );
                    })}
                  </Table.Row>
                ))}
              </Table.Body>
            </Table.Content>
          </Table.ScrollContainer>
        </Table>
      )}
      {note && <div className="ws-table-note">{note}</div>}
    </div>
  );
}
