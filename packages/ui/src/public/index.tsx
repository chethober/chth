import React, { useLayoutEffect, useRef } from 'react';
import { BookOpen, Check, Coffee, Home, Info, MapPin, Minus, Plus, ShoppingBag, Sparkles, Store } from 'lucide-react';
import {
  Badge as HeroBadge,
  Button as HeroButton,
  Card as HeroCard,
  Chip as HeroChip,
  Drawer as HeroDrawer,
  Input as HeroInput,
  ToggleButton as HeroToggle,
} from '@heroui/react';
import {
  ChthFooter,
  ChthNavbar,
  ChthTabs,
  type ChthFooterTenant,
  type ChthNavbarPanelLink,
} from '../ChthChrome.tsx';
import { useLocale } from '../i18n.tsx';
import { PUBLIC_COPY, publicLang } from './copy.ts';
import { FavoriteButton } from './experience.tsx';

export interface StorefrontNavLink {
  path: string;
  label: string;
  active?: boolean;
  icon?: React.ReactNode;
}

function isShopPath(path: string): boolean {
  return (
    path === '/store' || path.startsWith('/store/') ||
    path === '/menu' || path.startsWith('/menu/') ||
    path === '/gym' || path.startsWith('/gym/') ||
    path === '/book' || path.startsWith('/book/')
  );
}

function isAboutPath(path: string): boolean {
  return (
    path === '/about' ||
    path === '/contact' ||
    path === '/feedback' ||
    path === '/partnership'
  );
}

/** Single shared source of public navigation items for all verticals (cafe, gym, store, service). */
export function buildPublicNavItems(locale: string, activePath: string): StorefrontNavLink[] {
  const copy = PUBLIC_COPY[publicLang(locale)];
  const path = activePath || '/';
  return [
    { path: '/', label: copy.navHome, active: path === '/', icon: <Home width={18} height={18} /> },
    { path: '/store', label: copy.navStore, active: isShopPath(path), icon: <Store width={18} height={18} /> },
    { path: '/journal', label: copy.navJournal, active: path === '/journal' || path.startsWith('/journal/'), icon: <BookOpen width={18} height={18} /> },
    { path: '/about', label: copy.navAbout, active: isAboutPath(path), icon: <Info width={18} height={18} /> },
  ];
}

export interface StorefrontFooterModel {
  businessName: string;
  tagline?: string;
  hoursSummary?: string;
  links?: { label: string; path?: string; href?: string }[];
  address?: string;
  phone?: string;
  mapHref?: string;
  social?: { label: string; href: string }[];
  contactLabel?: string;
  linksLabel?: string;
  mapLabel?: string;
}

function tenantFooter(model: StorefrontFooterModel): ChthFooterTenant {
  return {
    name: model.businessName,
    tagline: model.tagline,
    hours: model.hoursSummary,
    links: model.links?.map((link) => ({ label: link.label, href: link.path || link.href || '/' })),
    address: model.address,
    phone: model.phone,
    mapHref: model.mapHref,
    social: model.social,
    contactLabel: model.contactLabel,
    linksLabel: model.linksLabel,
    mapLabel: model.mapLabel,
  };
}

export function StorefrontShell({
  businessName,
  logoUrl,
  nav,
  tabs,
  onNavigate,
  skipLabel = 'Skip to content',
  isOpen,
  openLabel,
  closedLabel,
  cartCount = 0,
  cartCountLabel,
  cartLabel,
  onCartClick,
  account,
  footer,
  children,
}: {
  businessName: string;
  logoUrl?: string;
  nav?: StorefrontNavLink[];
  tabs?: StorefrontNavLink[];
  onNavigate?: (path: string) => void;
  skipLabel?: string;
  isOpen?: boolean;
  openLabel?: string;
  closedLabel?: string;
  cartCount?: number;
  cartCountLabel?: string;
  cartLabel?: string;
  onCartClick?: () => void;
  account?: {
    signedIn?: boolean;
    loginHref: string;
    loginLabel?: string;
    logoutLabel?: string;
    onLogout?: () => void;
    daily?: ChthNavbarPanelLink | null;
    admin?: ChthNavbarPanelLink | null;
  };
  footer?: StorefrontFooterModel;
  children: React.ReactNode;
}) {
  const { locale } = useLocale();
  const copy = PUBLIC_COPY[publicLang(locale)];
  const defaultNav = buildPublicNavItems(locale, '/');
  const resolvedNav = nav && nav.length > 0 ? nav : defaultNav;
  const tabItems = tabs && tabs.length > 0 ? tabs : resolvedNav.slice(0, 4);
  const resolvedCartLabel = cartLabel ?? copy.cart;
  const status = isOpen === undefined ? undefined : (isOpen ? openLabel : closedLabel);
  const countBadge = cartCount > 0 ? (cartCountLabel ?? String(cartCount)) : undefined;

  return (
    <div className={`sf${cartCount > 0 ? ' has-cart' : ''}`}>
      <a href="#sf-main" className="sf-skip-link">{skipLabel}</a>
      <ChthNavbar
        product="cafe"
        flagBase=""
        home="/"
        brand={{ name: businessName, logoUrl, status, statusOpen: isOpen }}
        onNavigate={onNavigate}
        account={
          account
            ? {
                signedIn: Boolean(account.signedIn),
                loginHref: account.loginHref,
                loginLabel: account.loginLabel,
                logoutLabel: account.logoutLabel,
                onLogout: account.onLogout,
                daily: account.daily,
                admin: account.admin,
              }
            : null
        }
      />

      <div className="sf-inner">
        <main id="sf-main" className="sf-main">
          {children}
        </main>
      </div>

      {footer && (
        <ChthFooter
          product="cafe"
          legal={false}
          tenant={tenantFooter(footer)}
          onNavigate={onNavigate}
        />
      )}

      {(tabItems.length > 0 || onCartClick) && (
        <div className="sf-dock">
          {tabItems.length > 0 && (
            <ChthTabs
              className="sf-tabs"
              ariaLabel={copy.primaryNav}
              onSelect={(id) => onNavigate?.(id)}
              items={[
                ...tabItems.map((item) => ({
                  id: item.path,
                  label: item.label,
                  icon: item.icon,
                  active: item.active,
                })),
                ...(onCartClick
                  ? [
                      {
                        id: '__cart__',
                        label: resolvedCartLabel,
                        icon: <ShoppingBag width={18} height={18} />,
                        className: 'sf-tab--cart',
                        ariaLabel: resolvedCartLabel,
                        onClick: onCartClick,
                        badge: countBadge ? <span className="sf-tab-badge">{countBadge}</span> : undefined,
                      },
                    ]
                  : []),
              ]}
            />
          )}
          {onCartClick && (
            <button
              type="button"
              className="sf-cart-fab"
              aria-label={resolvedCartLabel}
              title={resolvedCartLabel}
              onClick={onCartClick}
            >
              <ShoppingBag width={20} height={20} aria-hidden="true" />
              {countBadge && <span className="chth-nav__badge">{countBadge}</span>}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function StorefrontHero({
  businessName,
  eyebrow,
  locationLabel,
  tagline,
  shoutOut,
  logoUrl,
  isOpen,
  openLabel,
  closedLabel,
  extraMeta,
  actions,
}: {
  businessName: string;
  eyebrow?: string;
  locationLabel?: string;
  tagline?: string;
  shoutOut?: string;
  logoUrl?: string;
  isOpen?: boolean;
  openLabel?: string;
  closedLabel?: string;
  extraMeta?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <HeroCard className="sf-hero">
      <div className="sf-hero-content">
        {(eyebrow || locationLabel) && (
          <div className="sf-hero-top-meta">
            {eyebrow && <span className="sf-hero-eyebrow">{eyebrow}</span>}
            {locationLabel && (
              <span className="sf-hero-location">
                <MapPin width={14} height={14} aria-hidden="true" />
                <span>{locationLabel}</span>
              </span>
            )}
          </div>
        )}
        <h1>{businessName}</h1>
        {tagline && <p className="sf-tagline">{tagline}</p>}
        {shoutOut && (
          <div className="sf-shout">
            <Sparkles width={15} height={15} aria-hidden="true" />
            <span>{shoutOut}</span>
          </div>
        )}
        {(isOpen !== undefined || extraMeta) && (
          <div className="sf-hero-status">
            {isOpen !== undefined && (
              <HeroChip size="sm" color={isOpen ? 'success' : 'default'} variant="soft" className={`sf-open-pill ${isOpen ? 'is-open' : ''}`}>
                <i className="sf-open-dot" aria-hidden="true" />
                <HeroChip.Label>{isOpen ? openLabel : closedLabel}</HeroChip.Label>
              </HeroChip>
            )}
            {extraMeta}
          </div>
        )}
        {actions && <div className="sf-hero-actions">{actions}</div>}
      </div>

      <div className="sf-hero-media">
        {logoUrl ? (
          <img className="sf-hero-logo" src={logoUrl} alt={businessName} width={112} height={112} fetchPriority="high" />
        ) : (
          <div className="sf-hero-monogram" aria-hidden="true">
            {businessName.trim().slice(0, 1) || 'C'}
          </div>
        )}
      </div>
    </HeroCard>
  );
}

export function PromotionsStrip({
  promos,
}: {
  promos: { id: string; title: string; badge: string }[];
}) {
  if (!promos.length) return null;
  return (
    <div className="sf-promos" role="region" aria-label="Promotions">
      {promos.map((p) => (
        <HeroCard key={p.id} className="sf-promo-card">
          <HeroChip size="sm" color="accent" variant="soft">{p.badge}</HeroChip>
          <span>{p.title}</span>
        </HeroCard>
      ))}
    </div>
  );
}

export function CategoryRail({
  categories,
  selectedId,
  allLabel,
  onSelect,
}: {
  categories: { id: string; name: string }[];
  selectedId: string;
  allLabel: string;
  onSelect: (id: string) => void;
}) {
  const railRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const rail = railRef.current;
    if (!rail) return;

    const update = () => {
      const selected = rail.querySelector<HTMLElement>('[aria-pressed="true"], [data-selected="true"]');
      if (!selected) return;
      const railBox = rail.getBoundingClientRect();
      const chipBox = selected.getBoundingClientRect();
      const rtl = getComputedStyle(rail).direction === 'rtl';
      const start = rtl
        ? (railBox.right - chipBox.right) + Math.abs(rail.scrollLeft)
        : (chipBox.left - railBox.left) + rail.scrollLeft;
      rail.style.setProperty('--sf-rail-x', `${start}px`);
      rail.style.setProperty('--sf-rail-w', `${chipBox.width}px`);
      rail.classList.add('is-ready');
    };

    update();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    ro?.observe(rail);
    rail.addEventListener('scroll', update, { passive: true });
    return () => {
      ro?.disconnect();
      rail.removeEventListener('scroll', update);
    };
  }, [selectedId, categories, allLabel]);

  return (
    <div className="sf-rail" role="tablist" ref={railRef}>
      <span className="sf-rail-indicator" aria-hidden="true" />
      <HeroToggle size="sm" isSelected={selectedId === 'all'} onChange={() => onSelect('all')}>
        {allLabel}
      </HeroToggle>
      {categories.map((cat) => (
        <HeroToggle key={cat.id} size="sm" isSelected={selectedId === cat.id} onChange={() => onSelect(cat.id)}>
          {cat.name}
        </HeroToggle>
      ))}
    </div>
  );
}

export function StorefrontItemCard({
  name,
  description,
  imageUrl,
  priceLabel,
  badge,
  soldOut,
  soldOutLabel,
  addLabel,
  quantity = 0,
  quantityLabel,
  decreaseLabel = 'Decrease quantity',
  increaseLabel = 'Increase quantity',
  saved,
  saveLabel,
  unsaveLabel,
  onToggleSaved,
  onOpen,
  onAdd,
  onQuantityChange,
}: {
  name: string;
  description?: string;
  imageUrl?: string;
  priceLabel: string;
  badge?: string;
  soldOut?: boolean;
  soldOutLabel?: string;
  addLabel: string;
  quantity?: number;
  quantityLabel?: string;
  decreaseLabel?: string;
  increaseLabel?: string;
  saved?: boolean;
  saveLabel?: string;
  unsaveLabel?: string;
  onToggleSaved?: () => void;
  onOpen?: () => void;
  onAdd: () => void;
  onQuantityChange?: (next: number) => void;
}) {
  const mediaInner = imageUrl ? (
    <img src={imageUrl} alt={name} loading="lazy" width={400} height={300} />
  ) : (
    <span className="sf-card-fallback" aria-hidden="true">
      <span className="sf-card-fallback-mark">{name.trim().slice(0, 1) || 'C'}</span>
      <Coffee width={22} height={22} />
    </span>
  );

  return (
    <HeroCard className={`sf-card ${soldOut ? 'is-sold-out' : ''}`}>
      <div className="sf-card-media">
        {onOpen ? (
          <button type="button" className="sf-card-media-btn" aria-label={name} onClick={onOpen}>
            {mediaInner}
          </button>
        ) : (
          mediaInner
        )}
        {badge && !soldOut && (
          <HeroBadge className="sf-card-badge" color="accent" size="sm">
            <HeroBadge.Label>{badge}</HeroBadge.Label>
          </HeroBadge>
        )}
        {soldOut && <span className="sf-card-soldout">{soldOutLabel || 'Sold out'}</span>}
        {onToggleSaved && (
          <span className="sf-card-heart">
            <FavoriteButton
              saved={Boolean(saved)}
              label={saved ? (unsaveLabel || name) : (saveLabel || name)}
              onToggle={onToggleSaved}
            />
          </span>
        )}
      </div>
      <HeroCard.Content className="sf-card-body">
        <HeroCard.Title className="sf-card-title">
          {onOpen ? (
            <button type="button" className="sf-card-title-btn" onClick={onOpen}>
              {name}
            </button>
          ) : (
            name
          )}
        </HeroCard.Title>
        {description && <HeroCard.Description className="sf-card-desc">{description}</HeroCard.Description>}
        <div className="sf-card-foot">
          <span className="sf-price">{priceLabel}</span>
          {quantity > 0 && onQuantityChange ? (
            <div className="sf-qty" role="group" aria-label={addLabel}>
              <HeroButton isIconOnly size="sm" variant="secondary" aria-label={decreaseLabel} onPress={() => onQuantityChange(quantity - 1)}>
                <Minus width={15} height={15} aria-hidden="true" />
              </HeroButton>
              <span className="sf-qty-value">{quantityLabel ?? String(quantity)}</span>
              <HeroButton isIconOnly size="sm" variant="secondary" aria-label={increaseLabel} isDisabled={soldOut} onPress={() => onQuantityChange(quantity + 1)}>
                <Plus width={15} height={15} aria-hidden="true" />
              </HeroButton>
            </div>
          ) : (
            <HeroButton
              isIconOnly
              size="sm"
              variant="primary"
              isDisabled={soldOut}
              onPress={onAdd}
              aria-label={`${addLabel}: ${name}`}
            >
              <Plus width={16} height={16} aria-hidden="true" />
            </HeroButton>
          )}
        </div>
      </HeroCard.Content>
    </HeroCard>
  );
}

export function ItemDetailSheet({
  open,
  onClose,
  name,
  description,
  imageUrl,
  priceLabel,
  badge,
  tags = [],
  variants = [],
  selectedVariantIds = [],
  onToggleVariant,
  forPerson = '',
  forPersonLabel,
  onForPersonChange,
  quantity,
  quantityLabel,
  onQuantityChange,
  addLabel,
  onAddToCart,
  disabled,
  saved,
  saveLabel,
  onToggleSaved,
}: {
  open: boolean;
  onClose: () => void;
  name: string;
  description?: string;
  imageUrl?: string;
  priceLabel: string;
  badge?: string;
  tags?: string[];
  variants?: { id: string; group_name: string; name: string; priceLabel?: string }[];
  selectedVariantIds?: string[];
  onToggleVariant?: (id: string) => void;
  forPerson?: string;
  forPersonLabel?: string;
  onForPersonChange?: (val: string) => void;
  quantity: number;
  quantityLabel: string;
  onQuantityChange: (next: number) => void;
  addLabel: string;
  onAddToCart: () => void;
  disabled?: boolean;
  saved?: boolean;
  saveLabel?: string;
  onToggleSaved?: () => void;
}) {
  const groups = new Map<string, typeof variants>();
  for (const v of variants) {
    const arr = groups.get(v.group_name) ?? [];
    arr.push(v);
    groups.set(v.group_name, arr);
  }

  return (
    <HeroDrawer isOpen={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <HeroDrawer.Backdrop>
        <HeroDrawer.Content placement="bottom">
          <HeroDrawer.Dialog>
            <HeroDrawer.Handle />
            <HeroDrawer.CloseTrigger />
            <HeroDrawer.Header>
              <HeroDrawer.Heading>{name}</HeroDrawer.Heading>
            </HeroDrawer.Header>
            <HeroDrawer.Body>
              <div className="sf-sheet sf-item-drawer">
                {imageUrl && (
                  <img src={imageUrl} alt={name} width={640} height={400} className="sf-item-drawer-art" />
                )}
                <div className="sf-item-drawer-meta">
                  {badge && <HeroChip size="sm" color="accent" variant="soft">{badge}</HeroChip>}
                  {tags.map((tag) => (
                    <HeroChip key={tag} size="sm" variant="soft">{tag}</HeroChip>
                  ))}
                  {onToggleSaved && (
                    <FavoriteButton saved={Boolean(saved)} label={saveLabel || name} onToggle={onToggleSaved} />
                  )}
                </div>
                {description && <p className="sf-item-drawer-desc">{description}</p>}

                {[...groups.entries()].map(([groupName, opts]) => (
                  <div key={groupName} className="sf-option-group">
                    <strong>{groupName}</strong>
                    <div className="sf-option-row">
                      {opts.map((opt) => {
                        const active = selectedVariantIds.includes(opt.id);
                        return (
                          <HeroToggle
                            key={opt.id}
                            size="sm"
                            isSelected={active}
                            onChange={() => onToggleVariant?.(opt.id)}
                          >
                            <span>{opt.name}</span>
                            {opt.priceLabel && <span>{opt.priceLabel}</span>}
                          </HeroToggle>
                        );
                      })}
                    </div>
                  </div>
                ))}

                {forPersonLabel && onForPersonChange && (
                  <label className="sf-item-note">
                    <span>{forPersonLabel}</span>
                    <HeroInput
                      fullWidth
                      value={forPerson}
                      onChange={(e) => onForPersonChange(e.target.value)}
                    />
                  </label>
                )}
              </div>
            </HeroDrawer.Body>
            <HeroDrawer.Footer>
              <div className="sf-item-drawer-foot">
                <div className="sf-qty" role="group">
                  <HeroButton isIconOnly size="sm" variant="secondary" aria-label="Decrease quantity" onPress={() => onQuantityChange(Math.max(1, quantity - 1))}>
                    <Minus width={14} height={14} aria-hidden="true" />
                  </HeroButton>
                  <strong className="sf-qty-value">{quantityLabel}</strong>
                  <HeroButton isIconOnly size="sm" variant="secondary" aria-label="Increase quantity" onPress={() => onQuantityChange(quantity + 1)}>
                    <Plus width={14} height={14} aria-hidden="true" />
                  </HeroButton>
                </div>
                <HeroButton variant="primary" isDisabled={disabled} onPress={onAddToCart}>
                  {addLabel} · {priceLabel}
                </HeroButton>
              </div>
            </HeroDrawer.Footer>
          </HeroDrawer.Dialog>
        </HeroDrawer.Content>
      </HeroDrawer.Backdrop>
    </HeroDrawer>
  );
}

export function StickyCartBar({
  countLabel,
  label,
  totalLabel,
  onClick,
}: {
  countLabel: string;
  label: string;
  totalLabel: string;
  onClick: () => void;
}) {
  return (
    <div className="sf-cart-bar">
      <HeroButton variant="primary" fullWidth className="sf-cart-bar-btn" onPress={onClick}>
        <span className="sf-cart-bar-inner">
          <span className="sf-cart-count">{countLabel}</span>
          <ShoppingBag width={17} height={17} aria-hidden="true" />
          <span>{label}</span>
        </span>
        <span className="sf-cart-bar-total">{totalLabel}</span>
      </HeroButton>
    </div>
  );
}

export function CheckoutSheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <HeroDrawer isOpen={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <HeroDrawer.Backdrop>
        <HeroDrawer.Content placement="bottom">
          <HeroDrawer.Dialog>
            <HeroDrawer.Handle />
            <HeroDrawer.CloseTrigger />
            <HeroDrawer.Header>
              <HeroDrawer.Heading>{title}</HeroDrawer.Heading>
            </HeroDrawer.Header>
            <HeroDrawer.Body>
              <div className="sf-sheet">{children}</div>
            </HeroDrawer.Body>
          </HeroDrawer.Dialog>
        </HeroDrawer.Content>
      </HeroDrawer.Backdrop>
    </HeroDrawer>
  );
}

export function OrderTrackingView({
  title,
  code,
  steps,
  items,
  totalLabel,
  children,
}: {
  title: string;
  code: string;
  steps: { label: string; active?: boolean }[];
  items: { key: string; name: string; qtyLabel: string; totalLabel: string }[];
  totalLabel?: string;
  children?: React.ReactNode;
}) {
  return (
    <HeroCard className="sf-section">
      <div className="sf-track-head">
        <h2>{title}</h2>
        <HeroChip size="sm" variant="soft"><span dir="ltr">{code}</span></HeroChip>
      </div>
      <div className="sf-steps" role="list">
        {steps.map((s) => (
          <span key={s.label} role="listitem" className={`sf-step ${s.active ? 'is-active' : ''}`}>
            {s.active && <Check width={13} height={13} aria-hidden="true" />}
            <span>{s.label}</span>
          </span>
        ))}
      </div>
      <div className="sf-track-lines">
        {items.map((item) => (
          <div key={item.key} className="sf-receipt-row">
            <span>{item.qtyLabel}× {item.name}</span>
            <span className="sf-price">{item.totalLabel}</span>
          </div>
        ))}
        {totalLabel && (
          <div className="sf-track-total">
            <span>{totalLabel}</span>
          </div>
        )}
      </div>
      {children}
    </HeroCard>
  );
}

export {
  PUBLIC_COPY,
  publicLang,
  localizePublicTag,
} from './copy.ts';
export {
  SAVED_ITEMS_KEY,
  readSavedItemIds,
  writeSavedItemIds,
  toggleSavedItemId,
  subscribeSavedItems,
} from './favorites.ts';
export {
  parseItemAttributes,
  matchesPublicMenuFilters,
  pickSpinWinner,
  itemFilterFields,
  DIETARY_FILTERS,
  ALLERGEN_FILTERS,
} from './filters.ts';
export { buildPickupSlots, pickupAtIso } from './pickup.ts';
export {
  useSavedItems,
  FavoriteButton,
  PublicFilterChips,
  SpinReelCard,
  PickupTimeSelector,
  PublicEventsSection,
  publicCopyFor,
} from './experience.tsx';
export type { PublicEventCard, SpinItem } from './experience.tsx';
export type { PublicMenuFilters, PublicFilterItem } from './filters.ts';
