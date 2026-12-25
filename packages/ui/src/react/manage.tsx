import React, { useId, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical, Settings } from 'lucide-react';
import { Button, Card, Field, IconButton, Input, Select, Switch, Textarea, ToggleRow } from './primitives.tsx';
import { tr } from './locale.tsx';

const move = (ids: string[], from: number, to: number) => {
  if (to < 0 || to >= ids.length || from === to) return ids;
  const next = [...ids];
  next.splice(to, 0, next.splice(from, 1)[0]!);
  return next;
};

/**
 * Drag rows, with up and down buttons for touch and keyboards.
 * Each list only accepts its own rows.
 */
export function SortableList({ ids, label, render, onChange, nested }: {
  ids: string[];
  label: string;
  render: (id: string) => { title: React.ReactNode; name: string; extra?: React.ReactNode; aside?: React.ReactNode };
  onChange: (ids: string[]) => void;
  nested?: boolean;
}) {
  const dragging = useRef<string | null>(null);
  const [active, setActive] = useState<string | null>(null);
  return (
    <ol className="ws-sortable" data-nested={nested || undefined} aria-label={label}>
      {ids.map((id, index) => {
        const row = render(id);
        return (
          <li
            key={id}
            className="ws-sortable-row"
            data-dragging={active === id || undefined}
            draggable
            onDragStart={e => { e.stopPropagation(); dragging.current = id; setActive(id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', id); }}
            onDragOver={e => {
              const from = dragging.current ? ids.indexOf(dragging.current) : -1;
              if (from < 0) return;
              e.preventDefault();
              e.stopPropagation();
              if (from === index) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const depth = Math.min(rect.height / 2, 28);
              const past = from < index ? e.clientY >= rect.top + depth : e.clientY <= rect.bottom - depth;
              if (past) onChange(move(ids, from, index));
            }}
            onDrop={e => { if (dragging.current && ids.includes(dragging.current)) { e.preventDefault(); e.stopPropagation(); } }}
            onDragEnd={e => { e.stopPropagation(); dragging.current = null; setActive(null); }}
          >
            <div className="ws-sortable-head">
              <GripVertical className="ws-sortable-grip" aria-hidden="true" />
              <span className="ws-sortable-title">{row.title}</span>
              {row.aside}
              <span className="ws-sortable-moves">
                <IconButton label={tr('Move {name} up', { name: row.name })} disabled={index === 0} onClick={() => onChange(move(ids, index, index - 1))}><ArrowUp /></IconButton>
                <IconButton label={tr('Move {name} down', { name: row.name })} disabled={index === ids.length - 1} onClick={() => onChange(move(ids, index, index + 1))}><ArrowDown /></IconButton>
              </span>
            </div>
            {row.extra}
          </li>
        );
      })}
    </ol>
  );
}

/** A public or daily module block: title, on/off, and a settings button. */
export function BlockCard({
  title,
  description,
  enabled,
  onEnabledChange,
  onSettings,
  settingsLabel,
  children,
}: {
  title: string;
  description?: React.ReactNode;
  enabled: boolean;
  onEnabledChange: (enabled: boolean) => void;
  onSettings?: () => void;
  settingsLabel?: string;
  children?: React.ReactNode;
}) {
  return (
    <Card
      title={title}
      description={description}
      actions={
        <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
          {onSettings && (
            <IconButton label={settingsLabel || tr('Settings')} onClick={onSettings}><Settings /></IconButton>
          )}
          <Switch checked={enabled} onChange={onEnabledChange} label={title} />
        </span>
      }
    >
      {children}
    </Card>
  );
}

export type SettingField =
  | { type: 'string' | 'text'; name: string; label: string; hint?: string; required?: boolean; placeholder?: string }
  | { type: 'number'; name: string; label: string; hint?: string; min?: number; max?: number }
  | { type: 'boolean'; name: string; label: string; hint?: string }
  | { type: 'select'; name: string; label: string; hint?: string; options: { value: string; label: string }[] };

/** Renders a typed settings schema. Values are a flat record keyed by `name`. */
export function SchemaForm({
  schema,
  value,
  onChange,
}: {
  schema: SettingField[];
  value: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
}) {
  const set = (name: string, next: unknown) => onChange({ ...value, [name]: next });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {schema.map(field => {
        if (field.type === 'boolean') {
          return (
            <ToggleRow key={field.name} title={field.label} description={field.hint} checked={Boolean(value[field.name])} onChange={checked => set(field.name, checked)} />
          );
        }
        return (
          <Field key={field.name} label={field.label} hint={field.hint} optional={!('required' in field && field.required)}>
            {(id, described) => {
              if (field.type === 'text') {
                return <Textarea id={id} aria-describedby={described} value={String(value[field.name] ?? '')} onChange={e => set(field.name, e.target.value)} />;
              }
              if (field.type === 'select') {
                return (
                  <Select id={id} aria-describedby={described} value={String(value[field.name] ?? '')} onChange={e => set(field.name, e.target.value)}>
                    {field.options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </Select>
                );
              }
              if (field.type === 'number') {
                return (
                  <Input id={id} aria-describedby={described} type="number" min={field.min} max={field.max} value={value[field.name] == null ? '' : String(value[field.name])} onChange={e => set(field.name, e.target.value === '' ? '' : Number(e.target.value))} />
                );
              }
              return (
                <Input id={id} aria-describedby={described} required={field.required} placeholder={field.placeholder} value={String(value[field.name] ?? '')} onChange={e => set(field.name, e.target.value)} />
              );
            }}
          </Field>
        );
      })}
    </div>
  );
}

/** A live preview of a public or daily page. `src` loads a URL; otherwise children are the preview. */
export function PreviewFrame({
  title,
  src,
  children,
}: {
  title?: string;
  src?: string;
  children?: React.ReactNode;
}) {
  const label = title || tr('Preview');
  return (
    <figure className="ws-card" style={{ margin: 0, overflow: 'hidden' }}>
      <figcaption className="ws-card-head"><h3>{label}</h3></figcaption>
      {src ? (
        <iframe title={label} src={src} sandbox="" style={{ inlineSize: '100%', blockSize: 420, border: 0, background: 'var(--ws-bg, var(--chth-surface))' }} />
      ) : (
        <div className="ws-card-body" style={{ minBlockSize: 180 }}>{children}</div>
      )}
    </figure>
  );
}

/** Settings drawer. Slides in from the inline-end edge. */
export function Drawer({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children?: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const titleId = useId();
  const drawerRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  React.useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => drawerRef.current?.focus());
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      if (prevFocus?.isConnected) prevFocus.focus();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 70 }}>
      <div
        aria-hidden="true"
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          background: 'var(--ws-scrim, color-mix(in srgb, #0d0a07 48%, transparent))',
        }}
      />
      <div
        ref={drawerRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-state="open"
        className="chth-dialog chth-drawer ws-drawer chth-glass"
        style={{
          position: 'fixed',
          insetBlock: 0,
          zIndex: 71,
          display: 'flex',
          flexDirection: 'column',
          background: 'var(--ws-surface, var(--chth-surface))',
          color: 'var(--ws-ink, var(--chth-fg))',
          outline: 'none',
        }}
        onClick={e => e.stopPropagation()}
      >
        <header className="chth-dialog__head" style={{ borderBlockEnd: '1px solid var(--chth-line)', padding: '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <h2 id={titleId} className="chth-dialog__title" style={{ margin: 0, fontWeight: 800 }}>{title}</h2>
          <Button variant="ghost" size="sm" onClick={onClose}>{tr('Close')}</Button>
        </header>
        <div className="chth-dialog__body" style={{ padding: 20, overflowY: 'auto', overscrollBehavior: 'contain', flex: 1 }}>{children}</div>
        {footer && <footer className="chth-dialog__actions" style={{ borderBlockStart: '1px solid var(--chth-line)', padding: '14px 20px' }}>{footer}</footer>}
      </div>
    </div>
  );
}

export function Tabs<T extends string>({
  label,
  value,
  onChange,
  tabs,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  tabs: { id: T; label: string; panel: React.ReactNode }[];
}) {
  const base = useId();
  return (
    <div className="chth-tabset" data-chth-tabset>
      <div className="chth-tabset__list" role="tablist" aria-label={label}>
        <span className="chth-tabset__line" aria-hidden="true" />
        {tabs.map(tab => (
          <button
            key={tab.id}
            type="button"
            className="chth-tabset__tab"
            role="tab"
            id={`${base}-${tab.id}`}
            aria-selected={tab.id === value}
            aria-controls={`${base}-${tab.id}-panel`}
            tabIndex={tab.id === value ? 0 : -1}
            onClick={() => onChange(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map(tab => (
        <div key={tab.id} role="tabpanel" id={`${base}-${tab.id}-panel`} aria-labelledby={`${base}-${tab.id}`} hidden={tab.id !== value} className="chth-tabset__panel">
          {tab.id === value ? tab.panel : null}
        </div>
      ))}
    </div>
  );
}

export function Tooltip({ label, children }: { label: string; children: React.ReactNode }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <span style={{ position: 'relative', display: 'inline-flex' }} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}>
      <span aria-describedby={open ? id : undefined}>{children}</span>
      {open && <span role="tooltip" id={id} className="chth-tooltip chth-glass" style={{ position: 'absolute', insetBlockEnd: '100%', insetInlineStart: 0, marginBlockEnd: 6 }}>{label}</span>}
    </span>
  );
}

export function Popover({ label, children, content }: { label: string; children: React.ReactNode; content: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <span style={{ position: 'relative', display: 'inline-flex' }}>
      <Button variant="ghost" size="sm" aria-expanded={open} aria-controls={id} onClick={() => setOpen(v => !v)}>{children || label}</Button>
      {open && (
        <div id={id} className="chth-popover chth-glass" style={{ position: 'absolute', insetBlockStart: '100%', insetInlineStart: 0, zIndex: 5, marginBlockStart: 6, padding: 8 }}>
          {content}
        </div>
      )}
    </span>
  );
}

export function Rating({
  value,
  max = 5,
  onChange,
  label,
  readOnly,
  size = 'md',
}: {
  value: number;
  max?: number;
  onChange?: (value: number) => void;
  label: string;
  readOnly?: boolean;
  size?: 'sm' | 'md' | 'lg';
}) {
  const name = useId();
  const stars = Array.from({ length: max }, (_, i) => i + 1);
  return (
    <fieldset className={`chth-rating chth-rating--${size}`} aria-label={label} disabled={readOnly}>
      <span className="chth-rating__input">
        {stars.slice().reverse().map(star => (
          <React.Fragment key={star}>
            <input className="chth-sr-only" type="radio" name={name} value={star} checked={value === star} onChange={() => onChange?.(star)} />
            <label>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.5L12 17.3 6.1 20.5l1.3-6.5L2.5 9.4l6.6-.8z" /></svg>
              <span className="chth-sr-only">{star}</span>
            </label>
          </React.Fragment>
        ))}
      </span>
    </fieldset>
  );
}

export function Skeleton({ lines = 3, shape }: { lines?: number; shape?: 'text' | 'circle' | 'block' }) {
  if (shape === 'circle' || shape === 'block') {
    return <span className={`chth-skeleton chth-skeleton--${shape}`} role="status"><span className="chth-sr-only">{tr('Loading…')}</span></span>;
  }
  return (
    <div className="chth-skeleton-lines" role="status">
      <span className="chth-sr-only">{tr('Loading…')}</span>
      {Array.from({ length: lines }, (_, i) => <span key={i} className="chth-skeleton" aria-hidden="true" />)}
    </div>
  );
}
