import React, { useEffect, useState } from 'react';
import { ChevronDown, Coffee } from 'lucide-react';
import { SortableList } from '@chth/ui';
import { CategorySelect, MenuItemSelect } from '../db/schema';
import { store } from '../db/store';
import { Button, Dialog } from '../ui';
import { CATEGORY_ICONS } from './shared';
import { tr } from '../i18n';

export { SortableList };

/**
 * Drag categories, and the items within each, into the order the public menu and the till show them.
 * With `categoryId` it arranges just that category's items.
 */
export function MenuArrangeDialog({ open, onClose, categories, menuItems, onSaved, categoryId }: {
  open: boolean; onClose: () => void; categories: CategorySelect[]; menuItems: MenuItemSelect[]; onSaved: () => void; categoryId?: string | null;
}) {
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [itemIds, setItemIds] = useState<Record<string, string[]>>({});
  const [expanded, setExpanded] = useState<string[]>([]);
  useEffect(() => {
    if (!open) return;
    setCategoryIds(categories.map(c => c.id));
    setItemIds(Object.fromEntries(categories.map(c => [c.id, menuItems.filter(i => i.categoryId === c.id).map(i => i.id)])));
    setExpanded([]);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = () => {
    const before = categories.map(c => c.id).join();
    const changedItems = Object.fromEntries(Object.entries(itemIds).filter(([categoryId, ids]) =>
      ids.join() !== menuItems.filter(i => i.categoryId === categoryId).map(i => i.id).join()));
    if (categoryIds.join() !== before || Object.keys(changedItems).length) store.saveMenuOrder(categoryIds.join() !== before ? categoryIds : null, changedItems);
    onSaved();
    onClose();
  };

  const byId = new Map(categories.map(c => [c.id, c]));
  const itemName = new Map(menuItems.map(i => [i.id, i.name]));
  const only = categoryId ? byId.get(categoryId) : undefined;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title={only ? tr('Arrange {name}', { name: only.name }) : tr('Arrange the menu')}
      description={only
        ? tr('Drag items into place, or use the arrows. The public menu, the till and the kitchen show them in this order.')
        : tr('Drag categories and items into place, or use the arrows. The public menu, the till and the kitchen show them in this order.')}
      footer={<><Button variant="ghost" onClick={onClose}>{tr('Cancel')}</Button><Button variant="primary" onClick={save}>{tr('Save order')}</Button></>}
    >
      {only ? (
        <SortableList ids={itemIds[only.id] || []} label={tr('{name} items', { name: only.name })}
          onChange={next => setItemIds(all => ({ ...all, [only.id]: next }))}
          render={itemId => ({ name: itemName.get(itemId) || '', title: <span className="ws-truncate">{itemName.get(itemId)}</span> })} />
      ) : <SortableList
        ids={categoryIds}
        label={tr('Categories')}
        onChange={setCategoryIds}
        render={id => {
          const cat = byId.get(id)!;
          const items = itemIds[id] || [];
          const isOpen = expanded.includes(id);
          return {
            name: cat.name,
            title: <><span className="muted" style={{ display: 'inline-flex', width: 18 }}>{CATEGORY_ICONS[cat.icon || '']?.icon || <Coffee />}</span><strong className="ws-truncate">{cat.name}</strong></>,
            aside: items.length > 1 && (
              <Button size="sm" variant="ghost" aria-expanded={isOpen} onClick={() => setExpanded(open => isOpen ? open.filter(c => c !== id) : [...open, id])}
                icon={<ChevronDown style={{ transform: isOpen ? 'rotate(180deg)' : undefined }} />}>
                {tr('{count} items', { count: items.length })}
              </Button>
            ),
            extra: isOpen && (
              <SortableList nested ids={items} label={tr('{name} items', { name: cat.name })}
                onChange={next => setItemIds(all => ({ ...all, [id]: next }))}
                render={itemId => ({ name: itemName.get(itemId) || '', title: <span className="ws-truncate">{itemName.get(itemId)}</span> })} />
            )
          };
        }}
      />}
    </Dialog>
  );
}
