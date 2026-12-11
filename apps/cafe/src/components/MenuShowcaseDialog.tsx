import React, { useEffect, useState } from 'react';
import { Plus, Star, X } from 'lucide-react';
import { CategorySelect, MenuItemSelect, SettingsSelect } from '../db/schema';
import { store } from '../db/store';
import { Button, Dialog, EmptyState, IconButton, List, ListItem, Notice, SearchInput, money } from '../ui';
import { SortableList } from './MenuArrangeDialog';
import { tr } from '../i18n';

/** The most items the public menu's showcase can hold; the Worker enforces the same number. */
export const SHOWCASE_LIMIT = 12;

/** Pick which items the public menu features at the top, and drag them into the order guests see. */
export function MenuShowcaseDialog({ open, onClose, categories, menuItems, settings, onSaved }: {
  open: boolean; onClose: () => void; categories: CategorySelect[]; menuItems: MenuItemSelect[]; settings: SettingsSelect; onSaved: () => void;
}) {
  const [ids, setIds] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setIds(store.getShowcaseItems().map(item => item.id));
    setSearch(''); setError('');
  }, [open]);

  const byId = new Map(menuItems.map(item => [item.id, item]));
  const categoryName = new Map(categories.map(category => [category.id, category.name]));
  const isFull = ids.length >= SHOWCASE_LIMIT;
  const query = search.trim().toLocaleLowerCase();
  const candidates = [...categories]
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .flatMap(category => menuItems.filter(item => item.categoryId === category.id))
    .filter(item => !ids.includes(item.id) && (!query || [item.name, categoryName.get(item.categoryId)].some(text => text?.toLocaleLowerCase().includes(query))));

  const save = async () => {
    setSaving(true); setError('');
    try {
      await store.saveMenuShowcase(ids.filter(id => byId.has(id)));
      onSaved();
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : tr('The showcase could not be saved.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      busy={saving}
      size="lg"
      title={tr('Menu showcase')}
      description={tr('Feature your favourites at the top of the public menu. Drag them into order, or use the arrows.')}
      footer={<><Button variant="ghost" onClick={onClose} disabled={saving}>{tr('Cancel')}</Button><Button variant="primary" onClick={save} disabled={saving}>{saving ? tr('Saving…') : tr('Save showcase')}</Button></>}
    >
      <div className="ws-showcase">
        {error && <Notice tone="danger">{error}</Notice>}
        <section className="ws-showcase-block" aria-label={tr('Featured now')}>
          <h3 className="ws-showcase-title"><Star aria-hidden="true" />{tr('Featured now')}<span>{ids.length} / {SHOWCASE_LIMIT}</span></h3>
          {ids.length === 0
            ? <EmptyState icon={<Star />} title={tr('Nothing is featured')} description={tr('The public menu shows no showcase until you add items below.')} />
            : <SortableList
                ids={ids}
                label={tr('Featured items')}
                onChange={setIds}
                render={id => {
                  const item = byId.get(id);
                  const name = item?.name || '';
                  return {
                    name,
                    title: <><strong className="ws-truncate">{name}</strong><small className="muted ws-truncate">{categoryName.get(item?.categoryId || '')}</small></>,
                    aside: <IconButton label={tr('Remove {name} from the showcase', { name })} onClick={() => setIds(list => list.filter(other => other !== id))}><X /></IconButton>
                  };
                }}
              />}
        </section>
        <section className="ws-showcase-block" aria-label={tr('Add to the showcase')}>
          <h3 className="ws-showcase-title">{tr('Add to the showcase')}</h3>
          {isFull && <Notice tone="warning">{tr('The showcase holds {count} items. Remove one to add another.', { count: SHOWCASE_LIMIT })}</Notice>}
          <SearchInput value={search} onChange={setSearch} label={tr('Search items')} placeholder={tr('Search items')} />
          {candidates.length === 0
            ? <p className="muted">{menuItems.length === ids.length ? tr('Every item is already featured.') : tr('No items match.')}</p>
            : <List maxHeight={280} label={tr('Items you can add')}>
                {candidates.map(item => (
                  <ListItem
                    key={item.id}
                    title={item.name}
                    subtitle={categoryName.get(item.categoryId)}
                    trail={money(item.basePrice, settings.currency)}
                    actions={<IconButton label={tr('Add {name} to the showcase', { name: item.name })} disabled={isFull} onClick={() => setIds(list => [...list, item.id])}><Plus /></IconButton>}
                  />
                ))}
              </List>}
        </section>
      </div>
    </Dialog>
  );
}
