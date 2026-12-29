import React, { useId, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical, Settings } from 'lucide-react';
import { Drawer as HeroDrawer, Tabs as HeroTabs } from '@heroui/react';
import {
  DropIndicator,
  ListBox,
  ListBoxItem,
  useDragAndDrop,
} from 'react-aria-components';
import { Button, Card, Field, IconButton, Input, Select, Switch, Textarea, ToggleRow } from './primitives.tsx';
import { tr } from './locale.tsx';

const move = (ids: string[], from: number, to: number) => {
  if (to < 0 || to >= ids.length || from === to) return ids;
  const next = [...ids];
  next.splice(to, 0, next.splice(from, 1)[0]!);
  return next;
};

/**
 * Reorderable list using React Aria drag-and-drop (pointer, touch, and keyboard)
 * plus explicit up/down IconButtons. Each list only accepts its own rows so nested
 * groups inside ModuleLayoutEditor stay isolated.
 */
export function SortableList({ ids, label, render, onChange, nested }: {
  ids: string[];
  label: string;
  render: (id: string) => { title: React.ReactNode; name: string; extra?: React.ReactNode; aside?: React.ReactNode };
  onChange: (ids: string[]) => void;
  nested?: boolean;
}) {
  const listId = useId();
  const dragType = `application/x-chth-sort-${listId}`;
  const [liveMsg, setLiveMsg] = useState('');

  const items = useMemo(() => ids.map((id) => ({ id })), [ids]);

  const { dragAndDropHooks } = useDragAndDrop({
    acceptedDragTypes: [dragType],
    getAllowedDropOperations: () => ['move'],
    getItems: (keys) =>
      [...keys].map((key) => ({
        [dragType]: String(key),
        'text/plain': String(key),
      })),
    renderDropIndicator: (target) => (
      <DropIndicator target={target} className="ws-sortable-drop-indicator" />
    ),
    onReorder: (e) => {
      const movedIds = [...e.keys].map(String);
      const movingId = movedIds[0];
      if (!movingId) return;
      const from = ids.indexOf(movingId);
      const targetId = String(e.target.key);
      const targetIdx = ids.indexOf(targetId);
      if (from < 0 || targetIdx < 0) return;

      const without = ids.filter((x) => x !== movingId);
      let insertAt = without.indexOf(targetId);
      if (e.target.dropPosition === 'after') insertAt += 1;
      const next = [...without];
      next.splice(Math.max(0, Math.min(next.length, insertAt)), 0, movingId);
      onChange(next);
      setLiveMsg(tr('Moved to position {pos}', { pos: insertAt + 1 }));
    },
  });

  const handleMove = (index: number, delta: number, name: string) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= ids.length) return;
    onChange(move(ids, index, nextIdx));
    setLiveMsg(`${name}: ${nextIdx + 1}/${ids.length}`);
  };

  return (
    <div className="ws-sortable-wrap" data-nested={nested || undefined}>
      <ListBox
        aria-label={label}
        items={items}
        selectionMode="none"
        dragAndDropHooks={dragAndDropHooks}
        className="ws-sortable"
        data-nested={nested || undefined}
      >
        {(item) => {
          const index = ids.indexOf(item.id);
          const row = render(item.id);
          return (
            <ListBoxItem
              id={item.id}
              textValue={row.name}
              className="ws-sortable-row"
            >
              <div className="ws-sortable-head">
                <span className="ws-sortable-grip-btn" slot="drag" aria-label={row.name} title={label}>
                  <GripVertical className="ws-sortable-grip" aria-hidden="true" />
                </span>
                <span className="ws-sortable-title">{row.title}</span>
                {row.aside}
                <span className="ws-sortable-moves">
                  <IconButton
                    label={tr('Move {name} up', { name: row.name })}
                    disabled={index <= 0}
                    onClick={() => handleMove(index, -1, row.name)}
                  >
                    <ArrowUp />
                  </IconButton>
                  <IconButton
                    label={tr('Move {name} down', { name: row.name })}
                    disabled={index >= ids.length - 1}
                    onClick={() => handleMove(index, 1, row.name)}
                  >
                    <ArrowDown />
                  </IconButton>
                </span>
              </div>
              {row.extra}
            </ListBoxItem>
          );
        }}
      </ListBox>
      <span className="sr-only" aria-live="polite">{liveMsg}</span>
    </div>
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
  const rtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
  return (
    <HeroDrawer isOpen={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <HeroDrawer.Backdrop>
        <HeroDrawer.Content placement={rtl ? 'left' : 'right'}>
          <HeroDrawer.Dialog>
            <HeroDrawer.CloseTrigger />
            <HeroDrawer.Header>
              <HeroDrawer.Heading>{title}</HeroDrawer.Heading>
            </HeroDrawer.Header>
            <HeroDrawer.Body>{children}</HeroDrawer.Body>
            {footer && <HeroDrawer.Footer>{footer}</HeroDrawer.Footer>}
          </HeroDrawer.Dialog>
        </HeroDrawer.Content>
      </HeroDrawer.Backdrop>
    </HeroDrawer>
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
  return (
    <HeroTabs selectedKey={value} onSelectionChange={(key) => onChange(String(key) as T)} className="ws-hero-tabs" aria-label={label}>
      <HeroTabs.ListContainer>
        <HeroTabs.List aria-label={label}>
          {tabs.map(tab => (
            <HeroTabs.Tab key={tab.id} id={tab.id}>
              {tab.label}
              <HeroTabs.Indicator />
            </HeroTabs.Tab>
          ))}
        </HeroTabs.List>
      </HeroTabs.ListContainer>
      {tabs.map(tab => (
        <HeroTabs.Panel key={tab.id} id={tab.id}>{tab.panel}</HeroTabs.Panel>
      ))}
    </HeroTabs>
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
