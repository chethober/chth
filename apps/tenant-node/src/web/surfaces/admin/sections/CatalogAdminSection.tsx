import React, { Suspense, lazy, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Field,
  FormDialog,
  ImageUpload,
  Input,
  Notice,
  ChthSelect,
  Switch,
  Textarea,
  formatMoney,
  useLocale,
  useUiTranslator,
} from '@chth/ui';
import type { CatalogCategory, CatalogItem, CatalogItemType } from '@chth/types';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { apiJson } from '../../../offline.ts';

const InventoryModulePanel = lazy(() => import('../modules/InventoryModulePanel.tsx'));

interface ItemDraft {
  id?: string;
  name: string;
  category_id: string;
  item_type: CatalogItemType;
  base_price: string;
  cost_price: string;
  description: string;
  badge: string;
  image_url: string;
  is_in_stock: boolean;
  is_active: boolean;
}

const EMPTY_DRAFT: ItemDraft = {
  name: '',
  category_id: '',
  item_type: 'menu_item',
  base_price: '120000',
  cost_price: '0',
  description: '',
  badge: '',
  image_url: '',
  is_in_stock: true,
  is_active: true,
};

export function CatalogAdminSection({
  currency,
  categories,
  items,
  onReload,
}: {
  currency?: string;
  categories: CatalogCategory[];
  items: CatalogItem[];
  onReload: () => Promise<void>;
}) {
  const { locale } = useLocale();
  const tr = useUiTranslator();
  const [catName, setCatName] = useState('');
  const [filterCat, setFilterCat] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [draft, setDraft] = useState<ItemDraft>(EMPTY_DRAFT);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CatalogItem | null>(null);

  const ensureCategoryId = async (preferred?: string): Promise<string> => {
    if (preferred) return preferred;
    if (categories[0]?.id) return categories[0].id;
    const res = await apiJson<{ id: string }>('/api/catalog/categories', {
      method: 'POST',
      body: JSON.stringify({ id: 'cat_default', name: tr('General') }),
    }).catch(() => ({ id: 'cat_default' }));
    return res.id || 'cat_default';
  };

  const addCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    setError(null);
    try {
      await apiJson('/api/catalog/categories', {
        method: 'POST',
        body: JSON.stringify({ name: catName.trim(), display_order: categories.length }),
      });
      setCatName('');
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Could not save changes.'));
    }
  };

  const openCreate = () => {
    setError(null);
    setDraft({ ...EMPTY_DRAFT, category_id: categories[0]?.id || '' });
    setDialogOpen(true);
  };

  const openEdit = (item: CatalogItem) => {
    setError(null);
    setDraft({
      id: item.id,
      name: item.name,
      category_id: item.category_id,
      item_type: item.item_type,
      base_price: String(item.base_price ?? 0),
      cost_price: String(item.cost_price ?? 0),
      description: item.description || '',
      badge: item.badge || '',
      image_url: item.image_url || '',
      is_in_stock: Boolean(item.is_in_stock),
      is_active: item.is_active === undefined ? true : Boolean(item.is_active),
    });
    setDialogOpen(true);
  };

  const saveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setMsg(null);
    try {
      const category_id = await ensureCategoryId(draft.category_id);
      const payload = {
        name: draft.name.trim(),
        category_id,
        item_type: draft.item_type,
        base_price: Number(draft.base_price || 0),
        cost_price: Number(draft.cost_price || 0),
        description: draft.description.trim(),
        badge: draft.badge.trim(),
        image_url: draft.image_url,
        is_in_stock: draft.is_in_stock ? 1 : 0,
        is_active: draft.is_active ? 1 : 0,
      };
      if (draft.id) {
        await apiJson(`/api/catalog/items/${encodeURIComponent(draft.id)}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiJson('/api/catalog/items', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setDialogOpen(false);
      setMsg(tr('Saved successfully.'));
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Could not save changes.'));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async (item: CatalogItem) => {
    setError(null);
    try {
      await apiJson(`/api/catalog/items/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : tr('Could not save changes.'));
    }
  };

  const visibleItems = filterCat ? items.filter((i) => i.category_id === filterCat) : items;
  const categoryNameById = new Map(categories.map((c) => [c.id, c.name]));

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <Card
        title={tr('Universal Catalog')}
        subtitle={tr('Supports physical goods, menu items, services, and bookable time slots')}
        action={
          <Button variant="primary" size="sm" icon={<Plus width={15} height={15} />} onClick={openCreate}>
            {tr('Add catalog item')}
          </Button>
        }
      >
        {msg && <div style={{ marginBottom: 10 }}><Notice tone="success">{msg}</Notice></div>}
        {error && !dialogOpen && <div style={{ marginBottom: 10 }}><Notice tone="danger">{error}</Notice></div>}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between', alignItems: 'end', marginBottom: 14 }}>
          <form onSubmit={(e) => void addCategory(e)} style={{ display: 'flex', gap: 8, alignItems: 'end', flexWrap: 'wrap' }}>
            <Field label={tr('Category name')}>
              <Input value={catName} onChange={(e) => setCatName(e.target.value)} placeholder={tr('Categories')} />
            </Field>
            <Button type="submit" variant="secondary" size="sm">{tr('Add category')}</Button>
          </form>

          <Field label={tr('Category')}>
            <ChthSelect
              value={filterCat}
              onChange={setFilterCat}
              options={[
                { value: '', label: tr('All categories') },
                ...categories.map((c) => ({ value: c.id, label: c.name })),
              ]}
            />
          </Field>
        </div>

        <div style={{ display: 'grid', gap: 10 }}>
          {visibleItems.map((item) => (
            <div key={item.id} className="ws-row-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                {item.image_url ? (
                  <img src={item.image_url} alt={item.name} style={{ width: 48, height: 48, borderRadius: 10, objectFit: 'cover', flexShrink: 0, border: 'var(--chth-border-ink) solid var(--chth-ink-border)' }} />
                ) : (
                  <div style={{ width: 48, height: 48, borderRadius: 10, border: 'var(--chth-border-ink) dashed var(--chth-ink-border)', background: 'var(--ws-sunken)', flexShrink: 0 }} aria-hidden="true" />
                )}
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <strong>{item.name}</strong>
                    <Badge tone="accent">{tr(`Item type: ${item.item_type}`)}</Badge>
                    {!item.is_in_stock && <Badge tone="danger">{tr('Out of stock')}</Badge>}
                    {item.is_active === 0 && <Badge>{tr('Hidden')}</Badge>}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--ws-muted)' }}>
                    {categoryNameById.get(item.category_id) || item.category_id}
                    {item.description ? ` · ${item.description}` : ''}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span className="tabular" style={{ fontWeight: 700 }}>
                  {formatMoney(item.base_price, { currency, locale })}
                </span>
                <Button variant="ghost" size="sm" icon={<Pencil width={14} height={14} aria-hidden="true" />} onClick={() => openEdit(item)}>
                  {tr('Edit')}
                </Button>
                <Button variant="danger-ghost" size="sm" icon={<Trash2 width={14} height={14} aria-hidden="true" />} onClick={() => setDeleteTarget(item)}>
                  {tr('Delete')}
                </Button>
              </div>
            </div>
          ))}
          {visibleItems.length === 0 && <p style={{ opacity: 0.75, margin: 0 }}>{tr('No catalog items yet.')}</p>}
        </div>
      </Card>

      <Suspense fallback={<Notice>{tr('Loading inventory…')}</Notice>}>
        <InventoryModulePanel />
      </Suspense>

      <FormDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={draft.id ? tr('Edit catalog item') : tr('Add catalog item')}
        submitLabel={tr('Save')}
        busy={saving}
        onSubmit={(e) => void saveItem(e)}
        size="lg"
      >
        {error && <Notice tone="danger">{error}</Notice>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
          <Field label={tr('Item name')}>
            <Input value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} required />
          </Field>
          <Field label={tr('Category')}>
            <ChthSelect
              value={draft.category_id}
              onChange={(v) => setDraft((d) => ({ ...d, category_id: v }))}
              options={[
                { value: '', label: tr('General') },
                ...categories.map((c) => ({ value: c.id, label: c.name })),
              ]}
            />
          </Field>
          <Field label={tr('Type')}>
            <ChthSelect
              value={draft.item_type}
              onChange={(v) => setDraft((d) => ({ ...d, item_type: v as CatalogItemType }))}
              options={[
                { value: 'menu_item', label: tr('Item type: menu_item') },
                { value: 'physical', label: tr('Item type: physical') },
                { value: 'service', label: tr('Item type: service') },
                { value: 'bookable', label: tr('Item type: bookable') },
              ]}
            />
          </Field>
          <Field label={tr('Price')}>
            <Input type="number" step="1" min="0" value={draft.base_price} onChange={(e) => setDraft((d) => ({ ...d, base_price: e.target.value }))} required />
          </Field>
          <Field label={tr('Cost price')}>
            <Input type="number" step="1" min="0" value={draft.cost_price} onChange={(e) => setDraft((d) => ({ ...d, cost_price: e.target.value }))} />
          </Field>
          <Field label={tr('Badge')}>
            <Input value={draft.badge} onChange={(e) => setDraft((d) => ({ ...d, badge: e.target.value }))} />
          </Field>
        </div>

        <Field label={tr('Description')}>
          <Textarea rows={2} value={draft.description} onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))} />
        </Field>

        <ImageUpload
          label={tr('Item image')}
          value={draft.image_url}
          onChange={(url) => setDraft((d) => ({ ...d, image_url: url }))}
        />

        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <Switch label={tr('In stock')} checked={draft.is_in_stock} onChange={(v) => setDraft((d) => ({ ...d, is_in_stock: v }))} />
          <Switch label={tr('Visible on public site')} checked={draft.is_active} onChange={(v) => setDraft((d) => ({ ...d, is_active: v }))} />
        </div>
      </FormDialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={tr('Delete catalog item')}
        description={tr('Are you sure you want to delete {name}?', { name: deleteTarget?.name || '' })}
        confirmLabel={tr('Delete')}
        onConfirm={() => { if (deleteTarget) void confirmDelete(deleteTarget); }}
      />
    </div>
  );
}
