import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, Coffee, MapPin, Minus, Plus, Search, ShoppingBag, Sparkles } from 'lucide-react';
import { Dialog } from '../react/Dialog.tsx';
import { Button, Field, Input } from '../react/primitives.tsx';

export interface StorefrontNavLink {
  path: string;
  label: string;
  active?: boolean;
  icon?: React.ReactNode;
}

export interface StorefrontFooterLink {
  label: string;
  path?: string;
  href?: string;
}

export interface StorefrontFooterModel {
  businessName: string;
  tagline?: string;
  hoursSummary?: string;
  links?: StorefrontFooterLink[];
  address?: string;
  phone?: string;
  mapHref?: string;
  social?: { label: string; href: string }[];
  attribution?: string;
  attributionHref?: string;
  copyright?: string;
  contactLabel?: string;
  linksLabel?: string;
  mapLabel?: string;
}

export function StorefrontFooter({
  model,
  onNavigate,
}: {
  model: StorefrontFooterModel;
  onNavigate?: (path: string) => void;
}) {
  const year = new Date().getFullYear();
  return (
    <footer className="sf-footer">
      <div className="sf-footer-grid">
        <div className="sf-footer-brand">
          <strong>{model.businessName}</strong>
          {model.tagline && <p>{model.tagline}</p>}
          {model.hoursSummary && <p className="sf-footer-hours">{model.hoursSummary}</p>}
        </div>
        {model.links && model.links.length > 0 && (
          <nav className="sf-footer-col" aria-label={model.linksLabel || 'Links'}>
            <h2>{model.linksLabel || 'Links'}</h2>
            <ul>
              {model.links.map((link) => (
                <li key={`${link.path || link.href}-${link.label}`}>
                  {link.path ? (
                    <button type="button" onClick={() => onNavigate?.(link.path!)}>{link.label}</button>
                  ) : (
                    <a href={link.href} target={link.href?.startsWith('http') ? '_blank' : undefined} rel={link.href?.startsWith('http') ? 'noopener noreferrer' : undefined}>
                      {link.label}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        )}
        {(model.address || model.phone || model.mapHref || (model.social && model.social.length > 0)) && (
          <div className="sf-footer-col">
            <h2>{model.contactLabel || 'Contact'}</h2>
            <ul>
              {model.address && <li>{model.address}</li>}
              {model.phone && (
                <li>
                  <a href={`tel:${model.phone}`} dir="ltr">{model.phone}</a>
                </li>
              )}
              {model.mapHref && (
                <li>
                  <a href={model.mapHref} target="_blank" rel="noopener noreferrer">{model.mapLabel || 'Map'}</a>
                </li>
              )}
              {model.social?.map((item) => (
                <li key={item.href}>
                  <a href={item.href} target="_blank" rel="noopener noreferrer">{item.label}</a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <div className="sf-footer-meta">
        <a href={model.attributionHref || 'https://chth.app'}>{model.attribution || 'Powered by CHTH'}</a>
        <span>{model.copyright || `© ${year} ${model.businessName}`}</span>
      </div>
    </footer>
  );
}

export function StorefrontShell({
  businessName,
  logoUrl,
  nav = [],
  tabs,
  onNavigate,
  controls,
  skipLabel = 'Skip to content',
  isOpen,
  openLabel,
  closedLabel,
  cartCount = 0,
  cartCountLabel,
  cartLabel = 'Cart',
  onCartClick,
  searchLabel = 'Search',
  onSearch,
  footer,
  children,
}: {
  businessName: string;
  logoUrl?: string;
  nav?: StorefrontNavLink[];
  tabs?: StorefrontNavLink[];
  onNavigate?: (path: string) => void;
  controls?: React.ReactNode;
  skipLabel?: string;
  isOpen?: boolean;
  openLabel?: string;
  closedLabel?: string;
  cartCount?: number;
  cartCountLabel?: string;
  cartLabel?: string;
  onCartClick?: () => void;
  searchLabel?: string;
  onSearch?: () => void;
  footer?: StorefrontFooterModel;
  children: React.ReactNode;
}) {
  const [scrolled, setScrolled] = useState(false);
  const tabItems = tabs && tabs.length > 0 ? tabs : nav.slice(0, 4);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <div className={`sf${cartCount > 0 ? ' has-cart' : ''}`}>
      <a href="#sf-main" className="sf-skip-link">{skipLabel}</a>
      <header className={`sf-navbar${scrolled ? ' is-scrolled' : ''}`}>
        <div className="sf-navbar-inner">
          <button type="button" className="sf-brand" onClick={() => onNavigate?.('/')}>
            {logoUrl ? (
              <img src={logoUrl} alt="" width={40} height={40} />
            ) : (
              <span className="sf-brand-mark" aria-hidden="true">
                {businessName.trim().slice(0, 1) || 'C'}
              </span>
            )}
            <span className="sf-brand-text">
              <span>{businessName}</span>
              {isOpen !== undefined && (
                <span className={`sf-nav-status${isOpen ? ' is-open' : ''}`}>
                  <i className="sf-open-dot" aria-hidden="true" />
                  {isOpen ? openLabel : closedLabel}
                </span>
              )}
            </span>
          </button>

          {nav.length > 0 && (
            <nav className="sf-nav" aria-label="Site">
              {nav.map((item) => (
                <button
                  key={item.path}
                  type="button"
                  className="sf-nav-link"
                  aria-current={item.active ? 'page' : undefined}
                  onClick={() => onNavigate?.(item.path)}
                >
                  {item.label}
                </button>
              ))}
            </nav>
          )}

          <div className="sf-controls">
            {onSearch && (
              <button type="button" className="sf-icon-btn" aria-label={searchLabel} onClick={onSearch}>
                <Search width={18} height={18} aria-hidden="true" />
              </button>
            )}
            {controls}
            {onCartClick && (
              <button type="button" className="sf-icon-btn sf-cart-btn" aria-label={cartLabel} onClick={onCartClick}>
                <ShoppingBag width={18} height={18} aria-hidden="true" />
                {cartCount > 0 && <span className="sf-cart-badge">{cartCountLabel ?? String(cartCount)}</span>}
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="sf-inner">
        <main id="sf-main" className="sf-main">
          {children}
        </main>
        {footer && <StorefrontFooter model={footer} onNavigate={onNavigate} />}
      </div>

      {tabItems.length > 0 && (
        <nav className="sf-tabbar" aria-label="Primary">
          {tabItems.map((item) => (
            <button
              key={item.path}
              type="button"
              className="sf-tab"
              aria-current={item.active ? 'page' : undefined}
              onClick={() => (item.path === '#cart' ? onCartClick?.() : onNavigate?.(item.path))}
            >
              <span className="sf-tab-icon" aria-hidden="true">{item.icon}</span>
              <span>{item.label}</span>
              {item.path === '#cart' && cartCount > 0 && (
                <span className="sf-tab-badge">{cartCountLabel ?? String(cartCount)}</span>
              )}
            </button>
          ))}
        </nav>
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
    <section className="sf-hero">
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
              <span className={`sf-open-pill ${isOpen ? 'is-open' : ''}`}>
                <i className="sf-open-dot" aria-hidden="true" />
                <span>{isOpen ? openLabel : closedLabel}</span>
              </span>
            )}
            {extraMeta}
          </div>
        )}
        {actions && <div className="sf-hero-actions">{actions}</div>}
      </div>

      <div className="sf-hero-media">
        {logoUrl ? (
          <img className="sf-hero-logo" src={logoUrl} alt={businessName} width={156} height={156} fetchPriority="high" />
        ) : (
          <div className="sf-hero-monogram" aria-hidden="true">
            {businessName.trim().slice(0, 1) || 'C'}
          </div>
        )}
      </div>
    </section>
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
        <div key={p.id} className="sf-promo-card">
          <span className="sf-promo-badge">{p.badge}</span>
          <span>{p.title}</span>
        </div>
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
      const selected = rail.querySelector<HTMLElement>('[aria-pressed="true"]');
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
      <button
        type="button"
        className="sf-rail-chip"
        aria-pressed={selectedId === 'all'}
        onClick={() => onSelect('all')}
      >
        {allLabel}
      </button>
      {categories.map((cat) => (
        <button
          key={cat.id}
          type="button"
          className="sf-rail-chip"
          aria-pressed={selectedId === cat.id}
          onClick={() => onSelect(cat.id)}
        >
          {cat.name}
        </button>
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
    <article className={`sf-card ${soldOut ? 'is-sold-out' : ''}`}>
      <div className="sf-card-media">
        {onOpen ? (
          <button
            type="button"
            className="sf-card-media-btn"
            aria-label={name}
            onClick={onOpen}
          >
            {mediaInner}
          </button>
        ) : (
          mediaInner
        )}
        {badge && !soldOut && <span className="sf-card-badge">{badge}</span>}
        {soldOut && <span className="sf-card-soldout">{soldOutLabel || 'Sold out'}</span>}
      </div>
      <div className="sf-card-body">
        <h3 className="sf-card-title">
          {onOpen ? (
            <button type="button" className="sf-card-title-btn" onClick={onOpen}>
              {name}
            </button>
          ) : (
            name
          )}
        </h3>
        {description && <p className="sf-card-desc">{description}</p>}
        <div className="sf-card-foot">
          <span className="sf-price">{priceLabel}</span>
          {quantity > 0 && onQuantityChange ? (
            <div className="sf-qty" role="group" aria-label={addLabel}>
              <button type="button" className="sf-qty-btn" aria-label={decreaseLabel} onClick={() => onQuantityChange(quantity - 1)}>
                <Minus width={15} height={15} aria-hidden="true" />
              </button>
              <span className="sf-qty-value">{quantityLabel ?? String(quantity)}</span>
              <button type="button" className="sf-qty-btn" aria-label={increaseLabel} disabled={soldOut} onClick={() => onQuantityChange(quantity + 1)}>
                <Plus width={15} height={15} aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="sf-add-btn"
              disabled={soldOut}
              onClick={onAdd}
              aria-label={`${addLabel}: ${name}`}
            >
              <Plus width={16} height={16} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export function ItemDetailSheet({
  open,
  onClose,
  name,
  description,
  imageUrl,
  priceLabel,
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
}: {
  open: boolean;
  onClose: () => void;
  name: string;
  description?: string;
  imageUrl?: string;
  priceLabel: string;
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
}) {
  const groups = new Map<string, typeof variants>();
  for (const v of variants) {
    const arr = groups.get(v.group_name) ?? [];
    arr.push(v);
    groups.set(v.group_name, arr);
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={name}
      size="md"
      footer={
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, inlineSize: '100%', flexWrap: 'wrap' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
            <Button size="sm" variant="secondary" aria-label="Decrease quantity" onClick={() => onQuantityChange(Math.max(1, quantity - 1))}>
              <Minus width={14} height={14} aria-hidden="true" />
            </Button>
            <strong style={{ minInlineSize: 24, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{quantityLabel}</strong>
            <Button size="sm" variant="secondary" aria-label="Increase quantity" onClick={() => onQuantityChange(quantity + 1)}>
              <Plus width={14} height={14} aria-hidden="true" />
            </Button>
          </div>
          <Button variant="primary" disabled={disabled} onClick={onAddToCart}>
            {addLabel} · {priceLabel}
          </Button>
        </div>
      }
    >
      <div className="sf-sheet" style={{ display: 'grid', gap: 14 }}>
        {imageUrl && (
          <img
            src={imageUrl}
            alt={name}
            width={640}
            height={400}
            style={{
              inlineSize: '100%',
              aspectRatio: '16 / 10',
              objectFit: 'cover',
              borderRadius: 16,
            }}
          />
        )}
        {description && <p style={{ margin: 0, color: 'var(--sf-muted)', lineHeight: 1.65 }}>{description}</p>}

        {[...groups.entries()].map(([groupName, opts]) => (
          <div key={groupName} className="sf-option-group">
            <strong style={{ fontSize: 13 }}>{groupName}</strong>
            <div className="sf-option-row">
              {opts.map((opt) => {
                const active = selectedVariantIds.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    className="sf-option-pill"
                    aria-pressed={active}
                    onClick={() => onToggleVariant?.(opt.id)}
                  >
                    <span>{opt.name}</span>
                    {opt.priceLabel && <span style={{ opacity: 0.88 }}>{opt.priceLabel}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        {forPersonLabel && onForPersonChange && (
          <Field label={forPersonLabel}>
            {(id) => <Input id={id} value={forPerson} onChange={(e) => onForPersonChange(e.target.value)} />}
          </Field>
        )}
      </div>
    </Dialog>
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
      <button type="button" className="sf-cart-bar-btn" onClick={onClick}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
          <span className="sf-cart-count">{countLabel}</span>
          <ShoppingBag width={17} height={17} aria-hidden="true" />
          <span>{label}</span>
        </span>
        <span style={{ fontVariantNumeric: 'tabular-nums' }}>{totalLabel}</span>
      </button>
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
    <Dialog open={open} onClose={onClose} title={title} size="lg">
      <div className="sf-sheet">{children}</div>
    </Dialog>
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
    <section className="sf-section">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <h2>{title}</h2>
        <span className="sf-code-pill" dir="ltr">{code}</span>
      </div>
      <div className="sf-steps" role="list">
        {steps.map((s) => (
          <span key={s.label} role="listitem" className={`sf-step ${s.active ? 'is-active' : ''}`}>
            {s.active && <Check width={13} height={13} aria-hidden="true" />}
            <span>{s.label}</span>
          </span>
        ))}
      </div>
      <div style={{ display: 'grid', gap: 2 }}>
        {items.map((item) => (
          <div key={item.key} className="sf-receipt-row">
            <span>{item.qtyLabel}× {item.name}</span>
            <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 700 }}>{item.totalLabel}</span>
          </div>
        ))}
        {totalLabel && (
          <div style={{ display: 'flex', justifyContent: 'space-between', paddingBlockStart: 10, fontWeight: 800, fontSize: 16 }}>
            <span>{totalLabel}</span>
          </div>
        )}
      </div>
      {children}
    </section>
  );
}
