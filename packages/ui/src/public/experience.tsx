import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, Heart, Shuffle, SlidersHorizontal } from 'lucide-react';
import {
  Button as HeroButton,
  Card as HeroCard,
  Chip as HeroChip,
  Drawer as HeroDrawer,
  Modal as HeroModal,
  ToggleButton as HeroToggle,
} from '@heroui/react';
import { PUBLIC_COPY, publicLang, type PublicCopy } from './copy.ts';
import { readSavedItemIds, subscribeSavedItems, toggleSavedItemId } from './favorites.ts';
import {
  ALLERGEN_FILTERS,
  DIETARY_FILTERS,
  type PublicMenuFilters,
} from './filters.ts';
import { pickSpinWinner } from './filters.ts';

export function useSavedItems() {
  const [ids, setIds] = useState<string[]>(() => readSavedItemIds());
  useEffect(() => subscribeSavedItems(() => setIds(readSavedItemIds())), []);
  const toggle = (id: string) => {
    const next = toggleSavedItemId(id, ids);
    setIds(next);
    return next.includes(id);
  };
  return { ids, toggle, has: (id: string) => ids.includes(id) };
}

export function FavoriteButton({
  saved,
  label,
  onToggle,
}: {
  saved: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <HeroButton
      isIconOnly
      size="sm"
      variant={saved ? 'primary' : 'secondary'}
      aria-label={label}
      aria-pressed={saved}
      className={`sf-heart${saved ? ' is-saved' : ''}`}
      onPress={onToggle}
    >
      <Heart width={16} height={16} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
    </HeroButton>
  );
}

export function PublicFilterChips({
  locale,
  filters,
  onChange,
}: {
  locale: string;
  filters: PublicMenuFilters;
  onChange: (next: PublicMenuFilters) => void;
}) {
  const copy = PUBLIC_COPY[publicLang(locale)];
  const [open, setOpen] = useState(false);
  const activeCount = (filters.dietary ? 1 : 0) + (filters.allergen ? 1 : 0);

  return (
    <div className="sf-filter-bar">
      <div className="sf-filter-scroll" role="toolbar" aria-label={copy.filtersAllergens}>
        <HeroToggle
          size="sm"
          isSelected={Boolean(filters.onlyInStock)}
          onChange={(next) => onChange({ ...filters, onlyInStock: next })}
        >
          {copy.availableNow}
        </HeroToggle>
        <HeroToggle
          size="sm"
          isSelected={Boolean(filters.onlySaved)}
          onChange={(next) => onChange({ ...filters, onlySaved: next })}
        >
          {copy.saved}
        </HeroToggle>
        <HeroButton size="sm" variant={activeCount ? 'primary' : 'secondary'} onPress={() => setOpen(true)}>
          <SlidersHorizontal width={14} height={14} aria-hidden="true" />
          {copy.filtersAllergens}
          {activeCount > 0 ? ` · ${activeCount}` : ''}
        </HeroButton>
      </div>

      <HeroDrawer isOpen={open} onOpenChange={setOpen}>
        <HeroDrawer.Backdrop>
          <HeroDrawer.Content placement="bottom">
            <HeroDrawer.Dialog>
              <HeroDrawer.Handle />
              <HeroDrawer.CloseTrigger />
              <HeroDrawer.Header>
                <HeroDrawer.Heading>{copy.filtersAllergens}</HeroDrawer.Heading>
              </HeroDrawer.Header>
              <HeroDrawer.Body>
                <div className="sf-filter-sheet">
                  <p className="sf-filter-label">{copy.dietary}</p>
                  <div className="sf-filter-scroll">
                    {DIETARY_FILTERS.map((value) => (
                      <HeroToggle
                        key={value}
                        size="sm"
                        isSelected={filters.dietary === value}
                        onChange={(next) => onChange({ ...filters, dietary: next ? value : '' })}
                      >
                        {copy[value === 'gluten-free' ? 'glutenFree' : value]}
                      </HeroToggle>
                    ))}
                  </div>
                  <p className="sf-filter-label">{copy.excludeAllergen}</p>
                  <div className="sf-filter-scroll">
                    {ALLERGEN_FILTERS.map((value) => (
                      <HeroToggle
                        key={value}
                        size="sm"
                        isSelected={filters.allergen === value}
                        onChange={(next) => onChange({ ...filters, allergen: next ? value : '' })}
                      >
                        {copy[value]}
                      </HeroToggle>
                    ))}
                  </div>
                  <HeroButton
                    variant="outline"
                    onPress={() => onChange({ ...filters, dietary: '', allergen: '', onlyInStock: false, onlySaved: false })}
                  >
                    {copy.resetFilters}
                  </HeroButton>
                </div>
              </HeroDrawer.Body>
            </HeroDrawer.Dialog>
          </HeroDrawer.Content>
        </HeroDrawer.Backdrop>
      </HeroDrawer>
    </div>
  );
}

export type SpinItem = {
  id: string;
  name: string;
  priceLabel: string;
  soldOut?: boolean;
  hasOptions?: boolean;
};

export function SpinReelCard({
  locale,
  items,
  onOpenItem,
  onAddItem,
}: {
  locale: string;
  items: SpinItem[];
  onOpenItem?: (id: string) => void;
  onAddItem?: (id: string) => void;
}) {
  const copy = PUBLIC_COPY[publicLang(locale)];
  const pickable = useMemo(() => items.filter((item) => !item.soldOut), [items]);
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'spinning' | 'landed'>('idle');
  const [shownId, setShownId] = useState<string | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const shown = pickable.find((item) => item.id === shownId) || items.find((item) => item.id === shownId) || null;

  useEffect(() => () => { timers.current.forEach(clearTimeout); }, []);

  const spin = () => {
    if (phase === 'spinning' || !pickable.length) return;
    const winner = pickSpinWinner(pickable, shownId);
    if (!winner) return;
    timers.current.forEach(clearTimeout);
    timers.current = [];
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const land = () => {
      setPhase('landed');
      setShownId(winner.id);
    };
    if (reduced || pickable.length < 2) {
      land();
      return;
    }
    let elapsed = 0;
    for (let index = 0; index < 11; index += 1) {
      elapsed += 45 * 1.2 ** index;
      const tick = pickable[Math.floor(Math.random() * pickable.length)]!;
      timers.current.push(setTimeout(() => {
        setPhase('spinning');
        setShownId(tick.id);
      }, elapsed));
    }
    setPhase('spinning');
    timers.current.push(setTimeout(land, elapsed + 160));
  };

  return (
    <>
      <HeroCard className="sf-spin-card">
        <HeroCard.Header>
          <HeroCard.Title>{copy.cantDecide}</HeroCard.Title>
          <HeroCard.Description>{shown?.name || copy.letMenuChoose}</HeroCard.Description>
        </HeroCard.Header>
        <HeroCard.Footer>
          <HeroButton variant="primary" isDisabled={!pickable.length} onPress={() => { setOpen(true); spin(); }}>
            <Shuffle width={15} height={15} aria-hidden="true" />
            {copy.spin}
          </HeroButton>
        </HeroCard.Footer>
      </HeroCard>

      <HeroModal isOpen={open} onOpenChange={setOpen}>
        <HeroModal.Backdrop>
          <HeroModal.Container placement="center" size="sm">
            <HeroModal.Dialog>
              <HeroModal.CloseTrigger />
              <HeroModal.Header>
                <HeroModal.Heading>{copy.cantDecide}</HeroModal.Heading>
              </HeroModal.Header>
              <HeroModal.Body>
                <div className={`sf-spin-reel is-${phase}`} aria-live="polite">
                  <p className="sf-spin-name">{shown?.name || copy.letMenuChoose}</p>
                  {phase === 'landed' && shown && <p className="sf-price">{shown.priceLabel}</p>}
                  {phase === 'landed' && <p className="sf-spin-hint">{copy.landed}</p>}
                </div>
              </HeroModal.Body>
              <HeroModal.Footer>
                {phase === 'landed' && shown ? (
                  <>
                    <HeroButton variant="secondary" onPress={spin}>
                      <Shuffle width={15} height={15} aria-hidden="true" />
                      {copy.spinAgain}
                    </HeroButton>
                    <HeroButton
                      variant="primary"
                      onPress={() => {
                        if (shown.hasOptions) onOpenItem?.(shown.id);
                        else onAddItem?.(shown.id);
                        setOpen(false);
                      }}
                    >
                      {shown.hasOptions ? copy.makeItYours : copy.addIt}
                    </HeroButton>
                  </>
                ) : (
                  <HeroButton variant="primary" isDisabled={!pickable.length || phase === 'spinning'} onPress={spin}>
                    {phase === 'spinning' ? copy.spinning : copy.spin}
                  </HeroButton>
                )}
              </HeroModal.Footer>
            </HeroModal.Dialog>
          </HeroModal.Container>
        </HeroModal.Backdrop>
      </HeroModal>
    </>
  );
}

export function PickupTimeSelector({
  locale,
  slots,
  value,
  onChange,
  formatSlot,
}: {
  locale: string;
  slots: string[];
  value: string;
  onChange: (next: string) => void;
  formatSlot?: (slot: string) => string;
}) {
  const copy = PUBLIC_COPY[publicLang(locale)];
  return (
    <fieldset className="sf-pickup">
      <legend>{copy.pickupTime}</legend>
      <div className="sf-filter-scroll">
        <HeroToggle size="sm" isSelected={!value} onChange={() => onChange('')}>
          {copy.asap}
        </HeroToggle>
        {slots.map((slot) => (
          <HeroToggle key={slot} size="sm" isSelected={value === slot} onChange={() => onChange(slot)}>
            <span dir="ltr">{formatSlot ? formatSlot(slot) : slot}</span>
          </HeroToggle>
        ))}
      </div>
      {slots.length === 0 && <p className="sf-pickup-empty">{copy.noPickup}</p>}
    </fieldset>
  );
}

export type PublicEventCard = {
  id: string;
  title: string;
  when?: string;
  location?: string;
  actionLabel?: string;
  onAction?: () => void;
};

export function PublicEventsSection({
  locale,
  events,
  heading,
}: {
  locale: string;
  events: PublicEventCard[];
  heading?: string;
}) {
  const copy = PUBLIC_COPY[publicLang(locale)];
  if (!events.length) return null;
  return (
    <section className="sf-events" aria-labelledby="sf-events-title">
      <header className="sf-section-head">
        <div className="sf-section-title-group">
          <span className="sf-section-eyebrow">{copy.events}</span>
          <h2 id="sf-events-title">{heading || copy.events}</h2>
        </div>
        <CalendarDays width={18} height={18} aria-hidden="true" />
      </header>
      <ul className="sf-events-strip">
        {events.map((event) => (
          <li key={event.id}>
            <HeroCard className="sf-event-card">
              <HeroCard.Header>
                <HeroChip size="sm" variant="soft">{event.when || copy.events}</HeroChip>
                <HeroCard.Title>{event.title}</HeroCard.Title>
                {event.location && <HeroCard.Description>{event.location}</HeroCard.Description>}
              </HeroCard.Header>
              {event.onAction && (
                <HeroCard.Footer>
                  <HeroButton size="sm" variant="secondary" onPress={event.onAction}>
                    {event.actionLabel || copy.events}
                  </HeroButton>
                </HeroCard.Footer>
              )}
            </HeroCard>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function publicCopyFor(locale: string): PublicCopy {
  return PUBLIC_COPY[publicLang(locale)];
}
