import React from 'react';
import {
  Alert,
  Button as HeroButton,
  Card as HeroCard,
  Chip,
  EmptyState as HeroEmptyState,
  Input as HeroInput,
  Switch as HeroSwitch,
  Table,
  Tabs,
  TextArea as HeroTextArea,
  ToggleButton,
} from '@heroui/react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';

const cx = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(' ');

export type ButtonVariant = 'solid' | 'soft' | 'outline' | 'ghost' | 'primary' | 'secondary' | 'accent' | 'tonal' | 'danger' | 'danger-ghost';
export type ButtonTone = 'neutral' | 'accent' | 'danger' | 'success' | 'warning' | 'info';

type HeroButtonVariant = 'primary' | 'secondary' | 'tertiary' | 'outline' | 'ghost' | 'danger' | 'danger-soft';

function mapButtonVariant(variant: ButtonVariant = 'secondary', tone?: ButtonTone): HeroButtonVariant {
  if (variant === 'danger' || tone === 'danger' && (variant === 'solid' || variant === 'primary')) return 'danger';
  if (variant === 'danger-ghost') return 'ghost';
  if (variant === 'primary' || variant === 'solid' || variant === 'accent') return 'primary';
  if (variant === 'outline') return 'outline';
  if (variant === 'ghost') return 'ghost';
  if (variant === 'soft' || variant === 'tonal') return 'secondary';
  return 'secondary';
}

interface ButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'disabled'> {
  variant?: ButtonVariant;
  tone?: ButtonTone;
  size?: 'sm' | 'md' | 'lg';
  icon?: React.ReactNode;
  block?: boolean;
  loading?: boolean;
  disabled?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', tone, size = 'md', icon, block, loading, className, children, type = 'button', disabled, onClick, ...rest },
  ref,
) {
  const iconOnly = Boolean(icon) && (children === undefined || children === null || children === false || children === '');
  return (
    <HeroButton
      ref={ref}
      type={type}
      variant={mapButtonVariant(variant, tone)}
      size={size}
      fullWidth={block}
      isIconOnly={iconOnly}
      isDisabled={disabled}
      isPending={loading}
      className={className}
      onPress={onClick ? (event) => onClick(event as unknown as React.MouseEvent<HTMLButtonElement>) : undefined}
      {...(rest as Record<string, unknown>)}
    >
      {icon}
      {!iconOnly && children}
    </HeroButton>
  );
});

interface IconButtonProps extends Omit<ButtonProps, 'icon' | 'children'> {
  label: string;
  children: React.ReactNode;
}
export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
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

interface CardProps extends Omit<React.HTMLAttributes<HTMLElement>, 'title'> {
  title?: React.ReactNode;
  description?: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  action?: React.ReactNode;
  footer?: React.ReactNode;
  flush?: boolean;
  as?: 'section' | 'div' | 'article';
}
export function Card({ title, description, subtitle, actions, action, footer, flush, as: _as = 'section', children, className, ...rest }: CardProps) {
  description = description ?? subtitle;
  actions = actions ?? action;
  return (
    <HeroCard className={cx('ws-card', className)} {...(rest as Record<string, unknown>)}>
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

export function Badge({ tone = 'neutral', dot, icon, children }: { tone?: Tone | 'solid' | 'success'; dot?: boolean; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Chip size="sm" color={CHIP_COLOR[tone]} variant={tone === 'solid' ? 'primary' : 'soft'}>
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

export function Notice({ tone = 'info', children, action, role }: { tone?: Tone | 'success'; children: React.ReactNode; action?: React.ReactNode; role?: 'status' | 'alert' }) {
  const Icon = NOTICE_ICONS[tone];
  return (
    <Alert status={NOTICE_STATUS[tone]} className="ws-notice" role={role ?? (tone === 'danger' || tone === 'warning' ? 'alert' : 'status')}>
      <Alert.Indicator>
        <Icon aria-hidden="true" />
      </Alert.Indicator>
      <Alert.Content>
        <Alert.Description>{children}</Alert.Description>
      </Alert.Content>
      {action}
    </Alert>
  );
}

export function EmptyState({ icon, title, description, action }: { icon?: React.ReactNode; title: string; description?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <HeroEmptyState className="chth-empty">
      {icon && <div className="chth-empty__icon" aria-hidden="true">{icon}</div>}
      <p className="chth-empty__title">{title}</p>
      {description && <p className="chth-empty__text">{description}</p>}
      {action}
    </HeroEmptyState>
  );
}

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...rest }, ref) {
  return <HeroInput ref={ref} fullWidth className={cx('chth-input', className)} {...(rest as Record<string, unknown>)} />;
});

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...rest }, ref) {
  return <HeroTextArea ref={ref} fullWidth className={cx('chth-textarea', className)} {...(rest as Record<string, unknown>)} />;
});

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

export interface SegmentOption<T extends string> { value: T; label: React.ReactNode; count?: number; icon?: React.ReactNode }

export function Segmented<T extends string>({ options, value, onChange, label, block }: {
  options: SegmentOption<T>[]; value: T; onChange: (value: T) => void; label: string; block?: boolean;
}) {
  return (
    <Tabs
      selectedKey={value}
      onSelectionChange={(key) => onChange(String(key) as T)}
      className={cx('ws-hero-tabs', block && 'is-block')}
      aria-label={label}
    >
      <Tabs.ListContainer>
        <Tabs.List aria-label={label}>
          {options.map((option) => (
            <Tabs.Tab key={option.value} id={option.value}>
              {option.icon}
              {option.label}
              {option.count !== undefined && <span className="chth-chip__count">{option.count}</span>}
              <Tabs.Indicator />
            </Tabs.Tab>
          ))}
        </Tabs.List>
      </Tabs.ListContainer>
    </Tabs>
  );
}

export function Chips<T extends string>({ options, value, onChange, label }: {
  options: SegmentOption<T>[]; value: T; onChange: (value: T) => void; label: string;
}) {
  return (
    <div className="ws-chips" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <ToggleButton
          key={option.value}
          size="sm"
          isSelected={option.value === value}
          onChange={() => onChange(option.value)}
        >
          {option.icon}
          {option.label}
          {option.count !== undefined && <span className="chth-chip__count">{option.count}</span>}
        </ToggleButton>
      ))}
    </div>
  );
}

export function WorkspaceTabs<T extends string>({
  label,
  value,
  onChange,
  tabs,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  tabs: { id: T; label: React.ReactNode }[];
}) {
  return (
    <Tabs selectedKey={value} onSelectionChange={(key) => onChange(String(key) as T)} className="ws-hero-tabs" aria-label={label}>
      <Tabs.ListContainer>
        <Tabs.List aria-label={label}>
          {tabs.map((tab) => (
            <Tabs.Tab key={tab.id} id={tab.id}>
              {tab.label}
              <Tabs.Indicator />
            </Tabs.Tab>
          ))}
        </Tabs.List>
      </Tabs.ListContainer>
    </Tabs>
  );
}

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
      <Table className="ws-table-wrap" style={maxHeight ? ({ '--max-h': `${maxHeight}px` } as React.CSSProperties) : undefined}>
        <Table.ScrollContainer>
          <Table.Content aria-label={caption || 'Table'}>
            <Table.Header>
              {columns.map((column, index) => (
                <Table.Column key={column.key} isRowHeader={index === 0} data-align={column.align}>
                  {column.header}
                </Table.Column>
              ))}
            </Table.Header>
            <Table.Body>
              {rows.map((row) => (
                <Table.Row key={rowKey(row)} id={rowKey(row)}>
                  {columns.map((column) => (
                    <Table.Cell key={column.key} data-align={column.align}>{column.render(row)}</Table.Cell>
                  ))}
                </Table.Row>
              ))}
            </Table.Body>
          </Table.Content>
        </Table.ScrollContainer>
      </Table>
      {note && <div className="ws-table-note">{note}</div>}
    </>
  );
}
