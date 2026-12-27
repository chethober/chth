import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Coffee, GlassWater, Leaf, Cake, Utensils, Search, Plus, Minus, ShoppingBag, X, MapPin, Phone, ChevronRight, Heart, SlidersHorizontal, Sparkles, Shuffle, BadgePercent, Award, Star, Milk, Nut, Egg, Bean, Wheat, type LucideIcon } from 'lucide-react';
import { CategorySelect, MenuItemSelect, MenuVariantSelect, SettingsSelect } from '../db/schema';
import { store } from '../db/store';
import { getOpeningStatus } from '../utils/openingHours';
import { OrderTracking, OrderReceipt } from './OrderTracking';
import { AccountButton, AccountDialog, useCustomerAccount } from './CustomerAccount';
import { LanguageMenu } from './LanguageMenu';
import { Modal } from './Modal';
import { formatMoney } from '../utils/money';
import { PublicEvents } from './PublicEvents';
import { reducedMotion } from '../ui';
import { bestPromotion, describePromotion, promotionLineDiscount, promotionLive, type Promotion } from '../utils/promotions';
import { parseLoyalty, pointsOn, stampsOn } from '../utils/loyalty';
import { matchesPublicMenuFilters, resolveTagline, type MenuCourse } from '../utils/menuFilters';
import {
  formatOptionDelta, pushRecentItem, readFilterMemory, readRecentItems, readWaitlist,
  tableFromSearch, writeFilterMemory, writeWaitlist
} from '../utils/menuExperience';
import { api } from '../services/api';
import { usePickupSlots } from './usePickupSlots';
import { applyDocumentLocale, detectLocale, isolateNumber, localizeMenu, setLocale, useLocale, useT, type Locale } from '../i18n';
import { footerModel } from '@chth/ui/footer';
import { themeToggleModel, toast } from '@chth/ui/html-shell';

const DIETARY_OPTIONS: { value: string; label: string; Icon: LucideIcon }[] = [
  { value: 'vegan', label: 'Vegan', Icon: Leaf },
  { value: 'vegetarian', label: 'Vegetarian', Icon: Leaf },
  { value: 'gluten-free', label: 'Gluten-free', Icon: Wheat },
  { value: 'decaf', label: 'Decaf', Icon: Coffee },
  { value: 'caffeine-free', label: 'Caffeine-free', Icon: Coffee }
];
const ALLERGEN_OPTIONS: { value: string; label: string; Icon: LucideIcon }[] = [
  { value: 'milk', label: 'Milk', Icon: Milk },
  { value: 'nuts', label: 'Nuts', Icon: Nut },
  { value: 'gluten', label: 'Gluten', Icon: Wheat },
  { value: 'egg', label: 'Egg', Icon: Egg },
  { value: 'soy', label: 'Soy', Icon: Bean }
];
const COURSE_OPTIONS: { value: MenuCourse; label: string; Icon: LucideIcon }[] = [
  { value: 'drink', label: 'Drinks', Icon: Coffee },
  { value: 'food', label: 'Food', Icon: Utensils }
];

interface PublicMenuProps {
  settings: SettingsSelect;
  categories: CategorySelect[];
  menuItems: MenuItemSelect[];
  menuVariants: MenuVariantSelect[];
  /** Running promotions come off each item's price; the server checks them again. */
  promotions?: Promotion[];
  onOrderCreated?: () => void;
  theme: 'dark' | 'light';
  /** Switches the theme; the change spreads out from the button that was pressed. */
}

interface CartItem {
  id: string;
  item: MenuItemSelect;
  variants: MenuVariantSelect[];
  quantity: number;
  unitPrice: number;
  forPerson?: string;
}

type UsualOrder = {
  id: string;
  number: string;
  items: Array<{ menuItemId: string; itemName: string; quantity: number; variants: string[]; forPerson?: string }>;
};

const CATEGORY_ICONS: Record<string, LucideIcon> = { Coffee, GlassWater, Leaf, Cake, Utensils };
const categoryIcon = (name?: string | null) => CATEGORY_ICONS[name || 'Coffee'] || Coffee;

const SAVED_ITEMS_KEY = 'chth_menu_saved_items';

// The public menu picks its language once, before its first render (?lang= is remembered).
let localeChosen = false;
function chooseLocale() {
  if (localeChosen || typeof window === 'undefined') return;
  localeChosen = true;
  setLocale(detectLocale(), new URLSearchParams(window.location.search).has('lang'));
}

/**
 * The shared CHTH footer: the call to CHTH and the app's source and docs. No privacy or terms
 * links: this menu is the café's, and so are its policies.
 */
function ChthFooter({ locale }: { locale: Locale }) {
  const m = footerModel(locale, 'cafe', { legal: false });
  return <footer className="chth-footer" data-chth-footer>
    <div className="chth-footer__cta">
      <span className="chth-footer__mark" aria-hidden="true" dangerouslySetInnerHTML={{ __html: m.logoSvg }} />
      <p className="chth-footer__pitch"><strong>{m.partOf}</strong><span>{m.pitch}</span></p>
      <a className="chth-footer__btn" href={m.infoUrl}>{m.explore} <span aria-hidden="true">→</span></a>
    </div>
    <nav className="chth-footer__links" aria-label={m.partOf}>
      {m.links.map(l => <a key={l.id} href={l.href}>{l.label}</a>)}
      <span className="chth-footer__year">© {m.year} CHTH</span>
    </nav>
  </footer>;
}

function readSavedItems(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(SAVED_ITEMS_KEY) || '[]');
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

// A stable hue per item, so photo-less items still get their own colour swatch.
const hueFor = (text: string) => [...text].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) % 360, 17);

function greetingFor(now: Date, timeZone: string) {
  let hour = now.getHours();
  try { hour = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone }).format(now)); } catch { /* Fall back to device time. */ }
  if (hour < 5) return 'Up late?';
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function ItemArt({ item, Icon, large = false }: { item: MenuItemSelect; Icon: LucideIcon; large?: boolean }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (item.imageUrl && failedUrl !== item.imageUrl) {
    return <img src={item.imageUrl} alt="" loading="lazy" decoding="async" onError={() => setFailedUrl(item.imageUrl)} className="pm-art-photo" />;
  }
  return <div className="pm-art-swatch" style={{ '--pm-hue': hueFor(item.name) } as React.CSSProperties} aria-hidden="true">
    <Icon size={large ? 56 : 34} />
    <span>{item.name.split(/\s+/).slice(0, 2).map(word => word[0]).join('')}</span>
  </div>;
}

function SteamingCup() {
  return <svg viewBox="0 0 160 150" fill="none" aria-hidden="true" className="pm-cup">
    <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path className="pm-steam" d="M57 36c-13-12 12-17 1-30" />
      <path className="pm-steam" d="M79 37c-13-12 12-17 1-30" />
      <path className="pm-steam" d="M98 36c-11-9 8-14 2-24" />
      <path d="M32 57c8-8 70-8 80 0l-7 45c-2 22-65 23-67 0l-6-45Z" />
      <ellipse cx="72" cy="57" rx="40" ry="9" />
      <path d="M111 66c38-12 39 39-4 32M25 118c18 15 79 16 102-1" />
      <path d="m68 80 4 5 4-5M55 76v3M89 76v3" />
    </g>
  </svg>;
}

function Confetti({ burst }: { burst: number }) {
  if (!burst) return null;
  return <div key={burst} className="pm-confetti" aria-hidden="true">
    {Array.from({ length: 28 }, (_, index) => {
      const angle = (index / 28) * Math.PI * 2;
      const distance = 120 + (index % 5) * 34;
      return <i key={index} style={{
        '--x': `${Math.cos(angle) * distance}px`, '--y': `${Math.sin(angle) * distance - 80}px`,
        '--r': `${(index * 47) % 360}deg`, '--h': `${(index * 53) % 360}`
      } as React.CSSProperties} />;
    })}
  </div>;
}

export const PublicMenu: React.FC<PublicMenuProps> = ({ settings, categories: allCategories, menuItems: allItems, menuVariants, promotions = [], onOrderCreated, theme }) => {
  chooseLocale();
  const locale = useLocale();
  // Guests never see private (staff-only) categories, even on a device signed in to the admin;
  // names and descriptions come in the guest's language where the café wrote one.
  const categories = useMemo(() => allCategories.filter(cat => !cat.isPrivate).map(cat => localizeMenu(cat, locale)), [allCategories, locale]);
  const menuItems = useMemo(() => {
    const visible = new Set(categories.map(cat => cat.id));
    return allItems.filter(item => visible.has(item.categoryId)).map(item => localizeMenu(item, locale));
  }, [allItems, categories, locale]);
  const toggle = themeToggleModel(locale);
  const t = useT();
  useLayoutEffect(() => applyDocumentLocale(locale), [locale]);
  const [receipt, setReceipt] = useState<OrderReceipt | null>(() => {
    try { const saved = JSON.parse(localStorage.getItem('chth_order_receipt') || 'null'); return saved?.id && saved?.token && saved?.number ? saved : null; } catch { return null; }
  });
  const remembered = useMemo(() => readFilterMemory(), []);
  const [dietaryFilter, setDietaryFilter] = useState(remembered.dietary || '');
  const [excludedAllergen, setExcludedAllergen] = useState(remembered.allergen || '');
  const [courseFilter, setCourseFilter] = useState<'' | MenuCourse>(remembered.course || '');
  const [activeSectionId, setActiveSectionId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [savedItemIds, setSavedItemIds] = useState<string[]>(readSavedItems);
  const [recentItemIds, setRecentItemIds] = useState<string[]>(readRecentItems);
  const [waitlistIds, setWaitlistIds] = useState<string[]>(readWaitlist);
  const [heartBurst, setHeartBurst] = useState<{ id: string; n: number } | null>(null);
  const [spin, setSpin] = useState<{ phase: 'idle' | 'spinning' | 'landed'; itemId: string | null; tick: number }>({ phase: 'idle', itemId: null, tick: 0 });
  const [lastAdded, setLastAdded] = useState<{ id: string; n: number } | null>(null);
  const [activeItem, setActiveItem] = useState<MenuItemSelect | null>(null);
  const [detailQuantity, setDetailQuantity] = useState(1);
  const [selectedVariants, setSelectedVariants] = useState<Record<string, MenuVariantSelect>>({});
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [tableNumber, setTableNumber] = useState(() => tableFromSearch());
  const [tablePrefill] = useState(() => tableFromSearch());
  const [orderType, setOrderType] = useState<'dine_in' | 'takeout' | 'pickup'>(() => tableFromSearch() ? 'dine_in' : 'dine_in');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card'>('card');
  const [pickupAt, setPickupAt] = useState('');
  const [pickupWheel, setPickupWheel] = useState<{ hour: string; minute: string; period: 'AM' | 'PM' }>({ hour: '', minute: '', period: 'AM' });
  const [clubPhone, setClubPhone] = useState('');
  const [guestNote, setGuestNote] = useState('');
  const [usual, setUsual] = useState<UsualOrder | null>(null);
  const { account, refresh: refreshAccount } = useCustomerAccount();
  const [accountOpen, setAccountOpen] = useState(false);
  const signedIn = !!account?.signedIn;
  useEffect(() => { if (account?.name && !customerName) setCustomerName(account.name); }, [account?.name, isCartOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  const [orderError, setOrderError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confetti, setConfetti] = useState(0);
  const [listRefreshing, setListRefreshing] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const submittingRef = useRef(false);
  const submissionRef = useRef<{ signature: string; id: string } | null>(null);
  const addedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const spinTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const confettiTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const railRef = useRef<HTMLElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const cartBarRef = useRef<HTMLButtonElement>(null);
  const previousCartCount = useRef(0);
  // While a rail tap scrolls the page, scroll-spy would flick through every section on the way; hold it on the target.
  const jumpTarget = useRef<{ id: string; until: number } | null>(null);

  useEffect(() => {
    try { localStorage.setItem(SAVED_ITEMS_KEY, JSON.stringify(savedItemIds)); } catch { /* Saving still works for this visit. */ }
  }, [savedItemIds]);

  useEffect(() => {
    writeFilterMemory({ dietary: dietaryFilter, allergen: excludedAllergen, course: courseFilter });
  }, [dietaryFilter, excludedAllergen, courseFilter]);

  useEffect(() => { writeWaitlist(waitlistIds); }, [waitlistIds]);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    const updateTime = () => setNow(new Date());
    window.addEventListener('focus', updateTime);
    document.addEventListener('visibilitychange', updateTime);
    return () => {
      clearInterval(timer);
      clearTimeout(addedTimer.current);
      clearTimeout(confettiTimer.current);
      spinTimers.current.forEach(clearTimeout);
      window.removeEventListener('focus', updateTime);
      document.removeEventListener('visibilitychange', updateTime);
    };
  }, []);

  useEffect(() => {
    if (!signedIn) { setUsual(null); return; }
    let active = true;
    Promise.all([
      api<{ data: UsualOrder | null }>('/api/public/me/usual').catch(() => ({ data: null })),
      api<{ data: string[] }>('/api/public/me/waitlist').catch(() => ({ data: [] as string[] }))
    ]).then(([usualResult, waitlistResult]) => {
      if (!active) return;
      setUsual(usualResult.data);
      if (Array.isArray(waitlistResult.data) && waitlistResult.data.length) {
        setWaitlistIds(previous => [...new Set([...previous, ...waitlistResult.data])]);
      }
    });
    return () => { active = false; };
  }, [signedIn]);

  // Refresh an existing cart after menu changes, while keeping it fixed during submission.
  useEffect(() => {
    if (isSubmitting) return;
    setCart(previous => previous.map(line => {
      const item = menuItems.find(candidate => candidate.id === line.item.id);
      if (!item) return line;
      const variants = line.variants.map(selected => menuVariants.find(candidate => candidate.id === selected.id && candidate.menuItemId === item.id) || selected);
      const unitPrice = Number((item.basePrice + variants.reduce((sum, variant) => sum + variant.priceModifier, 0)).toFixed(2));
      return { ...line, item, variants, unitPrice };
    }));
  }, [menuItems, menuVariants, isSubmitting]);

  const opening = getOpeningStatus(settings.openHours, now, settings.timeZone || 'Asia/Tehran');
  const timeZone = settings.timeZone || 'Asia/Tehran';
  const promoFor = (item: MenuItemSelect, unitPrice: number) => bestPromotion(promotions, item, unitPrice, now, timeZone);
  const livePromotions = promotions.filter(p => promotionLive(p, now, timeZone));
  const loyalty = parseLoyalty(settings.loyalty);
  const clubOn = loyalty.enabled && (stampsOn(loyalty) || pointsOn(loyalty));
  const pickup = usePickupSlots(isCartOpen && orderType === 'pickup');
  const nextPickupSlot = pickup.slots.find(slot => slot.remaining > 0);
  const pickupChoices = useMemo(() => pickup.slots
    .filter(slot => slot.remaining > 0)
    .map(slot => {
      const local = new Date(slot.at);
      const hour24 = local.getHours();
      const minuteNum = local.getMinutes();
      return {
        ...slot,
        period: hour24 >= 12 ? 'PM' as const : 'AM' as const,
        hour: String(hour24 % 12 || 12).padStart(2, '0'),
        minute: String(minuteNum).padStart(2, '0')
      };
    }), [pickup.slots]);
  const pickupHours = useMemo(() => [...new Set(pickupChoices.map(slot => slot.hour))], [pickupChoices]);
  const pickupMinutes = useMemo(() => [...new Set(pickupChoices.map(slot => slot.minute))], [pickupChoices]);
  const pickupPeriods = useMemo(() => [...new Set(pickupChoices.map(slot => slot.period))], [pickupChoices]);
  useEffect(() => {
    setListRefreshing(true);
    const timer = window.setTimeout(() => setListRefreshing(false), 180);
    return () => window.clearTimeout(timer);
  }, [searchQuery, dietaryFilter, excludedAllergen, courseFilter, onlyInStock]);
  useEffect(() => { if (pickupAt && pickup.enabled && !pickup.slots.some(slot => slot.at === pickupAt && slot.remaining > 0)) setPickupAt(''); }, [pickup.slots, pickup.enabled, pickupAt]);
  useEffect(() => {
    if (!pickupChoices.length) return;
    const selected = pickupChoices.find(slot => slot.at === pickupAt);
    if (selected) {
      setPickupWheel({ hour: selected.hour, minute: selected.minute, period: selected.period });
      return;
    }
    if (!pickupWheel.hour) {
      const first = pickupChoices[0];
      setPickupWheel({ hour: first.hour, minute: first.minute, period: first.period });
    }
  }, [pickupAt, pickupChoices]); // eslint-disable-line react-hooks/exhaustive-deps
  const greeting = t(greetingFor(now, settings.timeZone || 'Asia/Tehran'));
  const money = (amount: number) => isolateNumber(formatMoney(amount, settings.currency, { trimZeros: true }));
  const query = searchQuery.trim().toLocaleLowerCase();
  const categoryIconById = useMemo(() => new Map(categories.map(category => [category.id, category.icon])), [categories]);
  const matchingItems = menuItems.filter(item =>
    matchesPublicMenuFilters({
      ...item,
      categoryIcon: categoryIconById.get(item.categoryId) || categories.find(category => category.id === item.categoryId)?.icon
    }, { dietary: dietaryFilter, allergen: excludedAllergen, course: courseFilter, onlyInStock, query })
  );
  const orderedCategories = [...categories].sort((a, b) => a.displayOrder - b.displayOrder);
  const sections = orderedCategories
    .map(category => ({ id: category.id, name: category.name, Icon: categoryIcon(category.icon), items: matchingItems.filter(item => item.categoryId === category.id) }))
    .filter(section => section.items.length > 0);
  const uncategorizedItems = matchingItems.filter(item => !categories.some(category => category.id === item.categoryId));
  if (uncategorizedItems.length) sections.push({ id: 'uncategorized', name: t('More from our menu'), Icon: Utensils, items: uncategorizedItems });
  const showcaseItems = query ? [] : matchingItems.filter(item => (item.showcaseOrder ?? 0) > 0).sort((a, b) => a.showcaseOrder! - b.showcaseOrder!);
  const showcase = showcaseItems.length ? { id: 'showcase', name: t('Featured'), Icon: Star, items: showcaseItems } : null;
  const navSections = showcase ? [showcase, ...sections] : sections;
  const sectionKey = navSections.map(section => section.id).join('|');
  const currentSectionId = navSections.some(section => section.id === activeSectionId) ? activeSectionId : navSections[0]?.id || '';

  const pickableItems = matchingItems.filter(item => item.isInStock);
  const spinItem = menuItems.find(item => item.id === spin.itemId);
  const activeFilterCount = (dietaryFilter ? 1 : 0) + (excludedAllergen ? 1 : 0) + (courseFilter ? 1 : 0);
  const resetFilters = () => { setSearchQuery(''); setOnlyInStock(false); setDietaryFilter(''); setExcludedAllergen(''); setCourseFilter(''); };
  const toggleExclusive = <T extends string>(current: T | '', next: T, set: (value: T | '') => void) => set(current === next ? '' : next);
  const tagline = resolveTagline(settings.tagline);
  const shoutOut = settings.shoutOut?.trim() || '';
  const canOrder = opening.isOpen;
  const itemIcon = (item: MenuItemSelect) => sections.find(section => section.items.includes(item))?.Icon || categoryIcon(categories.find(category => category.id === item.categoryId)?.icon);
  const hasVariants = (item: MenuItemSelect) => menuVariants.some(variant => variant.menuItemId === item.id);
  const variantGroups = (item: MenuItemSelect) => {
    const variants = menuVariants.filter(variant => variant.menuItemId === item.id);
    const groups = [...new Set(variants.map(variant => variant.groupName))];
    return { variants, groups };
  };
  const yoursItems = useMemo(() => {
    const ids = [...savedItemIds, ...recentItemIds.filter(id => !savedItemIds.includes(id))];
    return ids.map(id => menuItems.find(item => item.id === id)).filter((item): item is MenuItemSelect => !!item).slice(0, 10);
  }, [savedItemIds, recentItemIds, menuItems]);
  const defaultVariantForGroup = (variants: MenuVariantSelect[], group: string) =>
    variants.filter(variant => variant.groupName === group).sort((a, b) => a.priceModifier - b.priceModifier)[0];

  // Scroll-spy: the active chip follows whichever section sits under the sticky rail.
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const railBottom = railRef.current?.getBoundingClientRect().bottom ?? 0;
      const held = jumpTarget.current;
      if (held && Date.now() < held.until) {
        const top = document.getElementById(`section-${held.id}`)?.getBoundingClientRect().top;
        if (top === undefined || Math.abs(top - railBottom) > 24) return;
      }
      jumpTarget.current = null;
      let current = navSections[0]?.id || '';
      for (const section of navSections) {
        const top = document.getElementById(`section-${section.id}`)?.getBoundingClientRect().top;
        if (top !== undefined && top - railBottom <= 48) current = section.id;
      }
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) current = navSections[navSections.length - 1]?.id || current;
      setActiveSectionId(current);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => { cancelAnimationFrame(frame); window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionKey]);

  // Slide the rail indicator under the active chip, and keep that chip in view.
  useLayoutEffect(() => {
    const rail = railRef.current;
    const indicator = indicatorRef.current;
    const chip = rail?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!rail || !indicator) return;
    if (!chip) { indicator.style.opacity = '0'; return; }
    indicator.style.opacity = '1';
    indicator.style.width = `${chip.offsetWidth}px`;
    indicator.style.transform = `translateX(${chip.offsetLeft}px)`;
    const scroller = chip.parentElement;
    if (scroller) scroller.scrollTo({ left: chip.offsetLeft - (scroller.clientWidth - chip.offsetWidth) / 2, behavior: reducedMotion() || !indicator.dataset.ready ? 'auto' : 'smooth' });
    // The first placement snaps; later moves glide.
    requestAnimationFrame(() => { indicator.dataset.ready = 'true'; });
  }, [currentSectionId, sectionKey]);

  // The order bar gives a small bounce whenever something new lands in it.
  const cartCount = cart.reduce((sum, line) => sum + line.quantity, 0);
  useEffect(() => {
    if (cartCount > previousCartCount.current && previousCartCount.current > 0 && !reducedMotion()) {
      cartBarRef.current?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.05)' }, { transform: 'scale(1)' }], { duration: 320, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' });
    }
    previousCartCount.current = cartCount;
  }, [cartCount]);

  const jumpTo = (sectionId: string) => {
    const target = document.getElementById(`section-${sectionId}`);
    const railBottom = railRef.current?.getBoundingClientRect().bottom ?? 0;
    if (!target) return;
    jumpTarget.current = { id: sectionId, until: Date.now() + 1200 };
    setActiveSectionId(sectionId);
    window.scrollTo({ top: window.scrollY + target.getBoundingClientRect().top - railBottom - 8, behavior: reducedMotion() ? 'auto' : 'smooth' });
  };

  const announce = (message: string) => { toast.success(message); };
  const toggleSaved = async (item: MenuItemSelect) => {
    const wasSaved = savedItemIds.includes(item.id);
    setSavedItemIds(previous => previous.includes(item.id) ? previous.filter(id => id !== item.id) : [...previous, item.id]);
    if (!wasSaved) setHeartBurst(previous => ({ id: item.id, n: (previous?.n || 0) + 1 }));
    if (!item.isInStock) {
      const onWaitlist = waitlistIds.includes(item.id);
      if (!wasSaved && !onWaitlist) {
        setWaitlistIds(previous => [...previous, item.id]);
        if (signedIn) {
          try {
            await api('/api/public/me/waitlist', { menuItemId: item.id });
            if (account?.notify?.promo) announce(t('{name} saved for later', { name: item.name }));
            else announce(t('We’ll ping you on Telegram when it’s back (turn on offer updates in your account).'));
          } catch {
            announce(t('{name} saved for later', { name: item.name }));
          }
        } else {
          announce(t('We’ll ping you on Telegram when it’s back (turn on offer updates in your account).'));
        }
        return;
      }
      if (wasSaved && onWaitlist) {
        setWaitlistIds(previous => previous.filter(id => id !== item.id));
        if (signedIn) {
          try {
            await fetch(`/api/public/me/waitlist/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
          } catch { /* local list already updated */ }
        }
      }
    }
    announce(t(wasSaved ? '{name} removed from your favorites' : '{name} saved for later', { name: item.name }));
  };
  const spinForMe = () => {
    if (!canOrder) { announce(`${opening.label}. ${opening.detail}`); return; }
    if (spin.phase === 'spinning' || !pickableItems.length) return;
    const alternatives = pickableItems.filter(item => item.id !== spin.itemId);
    const pool = alternatives.length ? alternatives : pickableItems;
    const winner = pool[Math.floor(Math.random() * pool.length)];
    spinTimers.current.forEach(clearTimeout);
    spinTimers.current = [];
    const land = () => {
      setSpin(previous => ({ phase: 'landed', itemId: winner.id, tick: previous.tick + 1 }));
      announce(t('The reel landed on {name}. Add it or spin again.', { name: winner.name }));
    };
    if (reducedMotion() || pickableItems.length < 2) { land(); return; }
    // The reel slows like a real one: each tick waits a little longer than the last.
    let elapsed = 0;
    for (let index = 0; index < 11; index++) {
      elapsed += 45 * Math.pow(1.2, index);
      const shown = pickableItems[Math.floor(Math.random() * pickableItems.length)];
      spinTimers.current.push(setTimeout(() => setSpin(previous => ({ phase: 'spinning', itemId: shown.id, tick: previous.tick + 1 })), elapsed));
    }
    setSpin(previous => ({ ...previous, phase: 'spinning' }));
    spinTimers.current.push(setTimeout(land, elapsed + 160));
  };
  const addItem = (item: MenuItemSelect, variants: MenuVariantSelect[], quantity = 1, forPerson = '') => {
    if (submittingRef.current || !canOrder || !menuItems.find(current => current.id === item.id)?.isInStock) {
      if (!canOrder) announce(`${opening.label}. ${opening.detail}`);
      return;
    }
    const personKey = forPerson.trim();
    const id = `${item.id}-${variants.map(variant => variant.id).sort().join('-') || 'default'}-${personKey || 'any'}`;
    const unitPrice = Number((item.basePrice + variants.reduce((sum, variant) => sum + variant.priceModifier, 0)).toFixed(2));
    setCart(previous => previous.some(line => line.id === id)
      ? previous.map(line => line.id === id ? { ...line, quantity: line.quantity + quantity } : line)
      : [...previous, { id, item, variants, quantity, unitPrice, ...(personKey ? { forPerson: personKey } : {}) }]);
    setRecentItemIds(pushRecentItem(item.id));
    setOrderError('');
    clearTimeout(addedTimer.current);
    setLastAdded(previous => ({ id: item.id, n: (previous?.n || 0) + 1 }));
    addedTimer.current = setTimeout(() => setLastAdded(null), 900);
    announce(quantity > 1 ? t('{count} × {name} added to your order', { count: quantity, name: item.name }) : t('{name} added to your order', { name: item.name }));
  };
  const updateQuantity = (id: string, delta: number) => {
    if (submittingRef.current) return;
    setCart(previous => previous.map(line => line.id === id ? { ...line, quantity: line.quantity + delta } : line).filter(line => line.quantity > 0));
    setOrderError('');
  };
  const setLinePerson = (id: string, forPerson: string) => {
    // Keep a stable line id so the person input does not remount (and lose focus) on each keystroke.
    setCart(previous => previous.map(line => line.id === id ? { ...line, forPerson: forPerson.slice(0, 40) || undefined } : line));
  };
  const openDetail = (item: MenuItemSelect) => {
    if (submittingRef.current) return;
    const selections: Record<string, MenuVariantSelect> = {};
    menuVariants.filter(variant => variant.menuItemId === item.id).forEach(variant => {
      if (!selections[variant.groupName]) selections[variant.groupName] = variant;
    });
    setSelectedVariants(selections);
    setDetailQuantity(1);
    setActiveItem(item);
  };
  const quickAdd = (item: MenuItemSelect) => {
    if (!canOrder) { announce(`${opening.label}. ${opening.detail}`); return; }
    const { variants, groups } = variantGroups(item);
    if (groups.length === 0) { addItem(item, []); return; }
    if (groups.length === 1) {
      const defaults = groups.map(group => defaultVariantForGroup(variants, group)).filter(Boolean) as MenuVariantSelect[];
      addItem(item, defaults);
      return;
    }
    openDetail(item);
  };
  const addUsual = () => {
    if (!usual?.items?.length || !canOrder) {
      if (!canOrder) announce(`${opening.label}. ${opening.detail}`);
      return;
    }
    let added = 0;
    for (const line of usual.items) {
      const item = menuItems.find(candidate => candidate.id === line.menuItemId && candidate.isInStock);
      if (!item) continue;
      const variants = (Array.isArray(line.variants) ? line.variants : [])
        .map(id => menuVariants.find(variant => variant.id === id && variant.menuItemId === item.id))
        .filter((variant): variant is MenuVariantSelect => !!variant);
      const { groups } = variantGroups(item);
      if (groups.length && variants.length < groups.length) continue;
      addItem(item, variants, Math.max(1, line.quantity || 1), line.forPerson || '');
      added += 1;
    }
    if (added) announce(t('Order your usual'));
    else announce(t('Nothing on this page yet.'));
  };
  const customizedPrice = activeItem
    ? activeItem.basePrice + Object.values(selectedVariants).reduce((sum, variant) => sum + variant.priceModifier, 0) : 0;
  const pricedCart = cart.map(line => {
    const promo = promoFor(line.item, line.unitPrice);
    return { line, promo, discount: promo ? promotionLineDiscount(promo.unitDiscount, line.quantity) : 0 };
  });
  const subtotal = Number(cart.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0).toFixed(2));
  const savings = Number(Math.min(subtotal, pricedCart.reduce((sum, p) => sum + p.discount, 0)).toFixed(2));
  const tax = Number(((subtotal - savings) * settings.taxRate / 100).toFixed(2));
  const total = Number((subtotal - savings + tax).toFixed(2));
  const unavailableInCart = cart.some(line => !menuItems.find(item => item.id === line.item.id)?.isInStock || line.variants.some(selected => !menuVariants.some(variant => variant.id === selected.id && variant.menuItemId === line.item.id)) || menuVariants.some(variant => variant.menuItemId === line.item.id && !line.variants.some(selected => selected.groupName === variant.groupName)));

  const handlePlaceOrder = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submittingRef.current || !cart.length) return;
    const currentOpening = getOpeningStatus(settings.openHours, new Date(), settings.timeZone || 'Asia/Tehran');
    setNow(new Date());
    if (!currentOpening.isOpen) { setOrderError(currentOpening.detail); return; }
    if (unavailableInCart) { setOrderError(t('Please remove unavailable items or options before placing your order.')); return; }
    const identity = orderType === 'dine_in' ? tableNumber.trim() : customerName.trim();
    if (!identity) { setOrderError(t(orderType === 'dine_in' ? 'Please enter your table number.' : 'Please enter your name.')); return; }
    const input = {
      customerName: orderType === 'dine_in' ? `Table ${identity}` : identity,
      orderType, paymentMethod,
      ...(orderType === 'pickup' && pickupAt ? { pickupAt } : {}),
      ...(clubOn && !signedIn && clubPhone.trim() ? { clubPhone: clubPhone.trim() } : {}),
      ...(guestNote.trim() ? { guestNote: guestNote.trim() } : {}),
      items: pricedCart.map(({ line, promo, discount }) => ({
        menuItemId: line.item.id, itemName: line.item.name,
        quantity: line.quantity, unitPrice: line.unitPrice,
        variants: line.variants.map(variant => variant.id),
        ...(line.forPerson ? { forPerson: line.forPerson } : {}),
        ...(promo ? { discountAmount: discount, promotionId: promo.promotion.id } : {})
      }))
    };
    const signature = JSON.stringify(input);
    if (submissionRef.current?.signature !== signature) submissionRef.current = { signature, id: `public-${crypto.randomUUID()}` };
    submittingRef.current = true;
    setIsSubmitting(true);
    setOrderError('');
    try {
      const order = await store.submitPublicOrder(input, submissionRef.current.id);
      if (order.trackingToken) {
        const savedReceipt = { id: order.id, token: order.trackingToken, number: order.orderNumber };
        setReceipt(savedReceipt);
        try { localStorage.setItem('chth_order_receipt', JSON.stringify(savedReceipt)); } catch {}
      }
      setCart([]);
      setIsCartOpen(false);
      setCustomerName('');
      setTableNumber(tablePrefill);
      setGuestNote('');
      setPickupAt('');
      submissionRef.current = null;
      if (!reducedMotion()) {
        setConfetti(previous => previous + 1);
        clearTimeout(confettiTimer.current);
        confettiTimer.current = setTimeout(() => setConfetti(0), 1400);
      }
      announce(t('Order {number} received. Please pay at the café.', { number: order.orderNumber }));
      onOrderCreated?.();
    } catch (error) {
      void store.syncFromAPI();
      setOrderError(error instanceof Error ? error.message : t('We couldn’t confirm your order. Please try again.'));
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const renderCard = (item: MenuItemSelect, index: number, Icon: LucideIcon) => {
    const { variants, groups } = variantGroups(item);
    const singleGroup = groups.length === 1 ? groups[0] : null;
    const singleGroupOptions = singleGroup ? variants.filter(variant => variant.groupName === singleGroup) : [];
    const simpleLine = cart.find(line => line.item.id === item.id && line.variants.length === 0 && !line.forPerson);
    const quantity = cart.filter(line => line.item.id === item.id).reduce((sum, line) => sum + line.quantity, 0);
    const minimumModifiers = groups.reduce((sum, group) => sum + Math.min(...variants.filter(variant => variant.groupName === group).map(variant => variant.priceModifier)), 0);
    const saved = savedItemIds.includes(item.id);
    const waiting = waitlistIds.includes(item.id);
    const labels = item.dietaryLabels?.split(',').map(label => label.trim()).filter(Boolean) || [];
    const fromPrice = item.basePrice + minimumModifiers;
    const promo = promoFor(item, fromPrice);
    return <article key={item.id} className={`pm-card ${!item.isInStock ? 'is-sold-out' : ''} ${quantity > 0 ? 'is-in-order' : ''}`} style={{ '--pm-i': Math.min(index, 8) } as React.CSSProperties}>
      <button type="button" className="pm-card-open" onClick={() => openDetail(item)} aria-label={t('{name}, {price}. View details', { name: item.name, price: money(item.basePrice + minimumModifiers) })}>
        <div className="pm-art">
          <ItemArt item={item} Icon={Icon} />
          {item.badge && <span className="chth-badge chth-badge--accent pm-badge">{item.badge}</span>}
          {promo && item.isInStock && <span className="pm-promo-badge"><BadgePercent size={13} aria-hidden="true" />{describePromotion(promo.promotion, money)}</span>}
          {!item.isInStock && <span className="pm-sold-out">{t('Sold out')}</span>}
        </div>
        <div className="pm-card-body">
          <h3 className="pm-own">{item.name}</h3>
          {item.description && <p className="pm-own">{item.description}</p>}
          {labels.length > 0 && <ul className="pm-tags">{labels.map(label => <li key={label}>{label}</li>)}</ul>}
          {item.fewLeft && item.isInStock && <p className="pm-few-left">{t('Only a few left')}</p>}
        </div>
      </button>
      <button type="button" className={`pm-heart ${saved || waiting ? 'is-saved' : ''}`} aria-label={t(saved ? 'Unsave {name}' : 'Save {name}', { name: item.name })} aria-pressed={saved || waiting} onClick={() => void toggleSaved(item)}>
        <Heart size={18} fill={saved || waiting ? 'currentColor' : 'none'} />
        {heartBurst?.id === item.id && <span key={heartBurst.n} className="pm-heart-burst" aria-hidden="true" />}
      </button>
      <div className="pm-card-foot">
        <span className="pm-price">{variants.length > 0 && <small>{t('from')}</small>}{promo ? <>
          <s className="pm-price-was">{money(fromPrice)}</s>{money(fromPrice - promo.unitDiscount)}
        </> : money(fromPrice)}</span>
        {lastAdded?.id === item.id && <span key={lastAdded.n} className="pm-plus-one" aria-hidden="true">+1</span>}
        {simpleLine ? <div className="pm-stepper">
          <button type="button" aria-label={t('Remove one {name}', { name: item.name })} disabled={isSubmitting} onClick={() => updateQuantity(simpleLine.id, -1)}><Minus size={16} /></button>
          <span>{simpleLine.quantity}</span>
          <button type="button" aria-label={t('Add one {name}', { name: item.name })} disabled={!item.isInStock || !canOrder || isSubmitting} onClick={() => updateQuantity(simpleLine.id, 1)}><Plus size={16} /></button>
        </div> : <button type="button" className="pm-add" aria-label={t(variants.length ? 'Customize {name}' : 'Add {name}', { name: item.name })} disabled={!item.isInStock || !canOrder || isSubmitting} onClick={() => groups.length > 1 ? openDetail(item) : quickAdd(item)}>
          <Plus size={20} />{quantity > 0 && <b>{quantity}</b>}
        </button>}
      </div>
      {singleGroup && item.isInStock && <div className="pm-option-chips" role="group" aria-label={singleGroup}>
        {singleGroupOptions.map(option => (
          <button key={option.id} type="button" className="pm-chip" disabled={!canOrder || isSubmitting}
            onClick={() => addItem(item, [option])}
            aria-label={`${item.name}, ${option.name}${option.priceModifier ? ` ${formatOptionDelta(option.priceModifier, money)}` : ''}`}>
            {option.name}{option.priceModifier ? <span className="pm-delta">{formatOptionDelta(option.priceModifier, money)}</span> : null}
          </button>
        ))}
      </div>}
    </article>;
  };

  return (
    <div className={`public-menu pm ${cartCount > 0 ? 'has-cart' : ''}`} id="menu-top">
      <Confetti burst={confetti} />
      {account?.signedIn && <AccountDialog account={account} refresh={refreshAccount} open={accountOpen} onClose={() => setAccountOpen(false)} cafeName={settings.cafeName} />}

      <section aria-label={t('Café information')} className="pm-hero">
        <div className="pm-hero-controls">
          <AccountButton account={account} onOpen={() => setAccountOpen(true)} />
          <LanguageMenu className="pm-lang-kit" />
          <button type="button" className="chth-theme pm-theme-toggle" data-chth-theme-toggle aria-pressed={theme === 'dark'}
            aria-label={toggle.label} title={toggle.label} dangerouslySetInnerHTML={{ __html: toggle.iconsSvg }} />
        </div>
        <div className="pm-hero-copy">
          <p className="pm-eyebrow"><Sparkles size={14} />{greeting}</p>
          <h1>{settings.cafeName}</h1>
          <p className="pm-tagline pm-own">{settings.tagline?.trim() ? tagline : t(tagline)}</p>
          {shoutOut ? <p className="pm-shout pm-own">{shoutOut}</p> : null}
          <div className="pm-status">
            <span className={`pm-open-pill ${opening.isOpen ? 'is-open' : ''}`}><i />{opening.label}</span>
            <span>{opening.detail}</span>
          </div>
          {!canOrder && <div className="pm-quiet-banner" role="status">
            <strong>{t('We’re closed right now')}</strong>
            <span>{opening.detail}. {t('You can browse, then order when we open.')}</span>
          </div>}
          {signedIn && usual?.items?.length ? <button type="button" className="pm-button" disabled={!canOrder || isSubmitting} onClick={addUsual}>{t('Order your usual')}</button> : null}
          <div className="pm-contact">
            {settings.address && <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(settings.address)}`} target="_blank" rel="noreferrer"><MapPin size={15} /><bdi>{settings.address}</bdi></a>}
            {settings.contactPhone && <a href={`tel:${settings.contactPhone.replace(/[^+\d]/g, '')}`}><Phone size={15} /><bdi dir="ltr">{settings.contactPhone}</bdi></a>}
          </div>
        </div>

        <div className="pm-hero-side">
          {settings.logoUrl ? <img src={settings.logoUrl} alt={settings.cafeName} className="pm-logo" /> : <SteamingCup />}
          <div className={`pm-spin is-${spin.phase}`}>
            <p className="pm-spin-label">{t('Can’t decide?')}</p>
            <div className="pm-reel" aria-hidden={spin.phase === 'spinning'}>
              <span key={spin.tick} className="pm-reel-name">{spinItem ? spinItem.name : t('Let the menu choose')}</span>
            </div>
            {spin.phase === 'landed' && spinItem ? <div className="pm-spin-actions">
              <span className="pm-spin-price">{money(spinItem.basePrice)}</span>
              <button type="button" className="pm-button" disabled={isSubmitting || !canOrder} onClick={() => quickAdd(spinItem)}>{t(hasVariants(spinItem) ? 'Make it yours' : 'Add it')}<Plus size={16} /></button>
              <button type="button" className="pm-icon-button" onClick={spinForMe} aria-label={t('Spin again')}><Shuffle size={18} /></button>
            </div> : <button type="button" className="pm-button pm-spin-button" onClick={spinForMe} disabled={!pickableItems.length || spin.phase === 'spinning' || isSubmitting}>
              <Shuffle size={16} />{t(spin.phase === 'spinning' ? 'Spinning…' : 'Spin for me')}
            </button>}
          </div>
        </div>
      </section>

      {receipt && <OrderTracking receipt={receipt} timeZone={timeZone} account={account} clubOn={clubOn} onClaimed={() => void refreshAccount()} onDismiss={() => { setReceipt(null); try { localStorage.removeItem('chth_order_receipt'); } catch {} }} />}

      <PublicEvents settings={settings} />

      {livePromotions.length > 0 && <section className="pm-promos" aria-label={t('Offers running now')}>
        {livePromotions.map(p => <p key={p.id} className="pm-promo">
          <BadgePercent size={18} aria-hidden="true" />
          <b className="pm-own">{p.name}</b>
          <span>{describePromotion(p, money)}{p.endTime ? ` · ${t('until {time}', { time: p.endTime })}` : ''}</span>
        </p>)}
      </section>}

      <div className="pm-tools">
        <div className="pm-search">
          <Search size={18} aria-hidden="true" />
          <label htmlFor="menu-search" className="sr-only">{t('Search the menu')}</label>
          <input id="menu-search" type="search" enterKeyHint="search" placeholder={t('What are you craving?')} value={searchQuery}
            onChange={event => setSearchQuery(event.target.value)}
            onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
          {searchQuery && <button type="button" aria-label={t('Clear search')} onClick={() => setSearchQuery('')}><X size={18} /></button>}
        </div>
        <div className="pm-toggles">
          <button type="button" className="pm-chip" aria-pressed={onlyInStock} onClick={() => setOnlyInStock(value => !value)}>{t('Available now')}</button>
          <button type="button" className={`pm-chip ${activeFilterCount ? 'has-filters' : ''}`} aria-expanded={filtersOpen} aria-controls="menu-filters" onClick={() => setFiltersOpen(open => !open)}><SlidersHorizontal size={15} />{t('Filters')}{activeFilterCount > 0 && <b>{activeFilterCount}</b>}</button>
        </div>
      </div>

      {filtersOpen && <div id="menu-filters" className="pm-filters">
        <div className="pm-filter-group" role="group" aria-label={t('Food or drink')}>
          <span className="pm-filter-label">{t('Food or drink')}</span>
          <div className="pm-filter-chips">
            {COURSE_OPTIONS.map(({ value, label, Icon }) => (
              <button key={value} type="button" className="pm-filter-chip" aria-pressed={courseFilter === value}
                onClick={() => toggleExclusive(courseFilter, value, setCourseFilter)}>
                <Icon size={16} aria-hidden="true" /><span>{t(label)}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="pm-filter-group" role="group" aria-label={t('Dietary preference')}>
          <span className="pm-filter-label">{t('Dietary preference')}</span>
          <div className="pm-filter-chips">
            {DIETARY_OPTIONS.map(({ value, label, Icon }) => (
              <button key={value} type="button" className="pm-filter-chip" aria-pressed={dietaryFilter === value}
                onClick={() => toggleExclusive(dietaryFilter, value, setDietaryFilter)}>
                <Icon size={16} aria-hidden="true" /><span>{t(label)}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="pm-filter-group" role="group" aria-label={t('Exclude allergen')}>
          <span className="pm-filter-label">{t('Exclude allergen')}</span>
          <div className="pm-filter-chips">
            {ALLERGEN_OPTIONS.map(({ value, label, Icon }) => (
              <button key={value} type="button" className="pm-filter-chip" aria-pressed={excludedAllergen === value}
                onClick={() => toggleExclusive(excludedAllergen, value, setExcludedAllergen)}>
                <Icon size={16} aria-hidden="true" /><span>{t(label)}</span>
              </button>
            ))}
          </div>
        </div>
        <p>{t('Labels are supplied by café staff. Ask staff about substitutions and cross-contact. Allergen exclusions hide items with unconfirmed labels.')}</p>
      </div>}

      {excludedAllergen && <p className="pm-allergen-legend" role="note">{t('Ask staff about substitutions and cross-contact.')}</p>}

      {yoursItems.length > 0 && !query && <section className="pm-section pm-showcase pm-yours" aria-labelledby="yours-heading">
        <header className="pm-section-head">
          <span className="pm-section-icon"><Heart size={22} /></span>
          <h2 id="yours-heading">{t('Yours')}</h2>
        </header>
        <div className="pm-showcase-row">
          {yoursItems.map((item, index) => renderCard(item, index, itemIcon(item)))}
        </div>
      </section>}

      {navSections.length > 0 && <nav ref={railRef} aria-label={t('Menu categories')} className="pm-rail">
        <div className="pm-rail-scroller">
          <span ref={indicatorRef} className="pm-rail-indicator" aria-hidden="true" />
          {navSections.map(section => <a key={section.id} href={`#section-${section.id}`} aria-current={currentSectionId === section.id ? 'true' : undefined}
            onClick={event => { event.preventDefault(); jumpTo(section.id); }} className="pm-rail-chip">
            <span className="pm-rail-icon"><section.Icon size={16} /></span>{section.name}<small>{section.items.length}</small>
          </a>)}
        </div>
      </nav>}

      {sections.length === 0 ? <div className="chth-empty pm-empty">
        <div className="chth-empty__icon" aria-hidden="true"><Coffee size={24} /></div>
        <h2 className="chth-empty__title">{query ? t('Nothing matches “{query}”.', { query: searchQuery.trim() }) : t('Nothing on this page yet.')}</h2>
        <p className="chth-empty__text">{t(query ? 'Try a shorter word, or clear your search and filters.' : 'Try resetting your filters.')}</p>
        <button type="button" className="chth-btn chth-btn--primary pm-button" onClick={resetFilters}>{t('Reset filters')}</button>
      </div> : <div className={`pm-sections ${listRefreshing ? 'is-refreshing' : ''}`}>
        {showcase && <section id="section-showcase" aria-labelledby="category-showcase" className="pm-section pm-showcase">
          <header className="pm-section-head">
            <span className="pm-section-icon"><Star size={22} /></span>
            <h2 id="category-showcase" className="pm-own">{showcase.name}</h2>
            <span className="pm-section-count">{t('Chosen by the café')}</span>
          </header>
          <div className="pm-showcase-row">
            {showcase.items.map((item, index) => renderCard(item, index, categoryIcon(categories.find(category => category.id === item.categoryId)?.icon)))}
          </div>
        </section>}
        {sections.map(section => <section key={section.id} id={`section-${section.id}`} aria-labelledby={`category-${section.id}`} className="pm-section">
          <header className="pm-section-head">
            <span className="pm-section-icon"><section.Icon size={22} /></span>
            <h2 id={`category-${section.id}`} className="pm-own">{section.name}</h2>
            <span className="pm-section-count">{t('{count} to try', { count: section.items.length })}</span>
          </header>
          <div className="pm-grid">
            {section.items.map((item, index) => renderCard(item, index, section.Icon))}
          </div>
        </section>)}
      </div>}

<ChthFooter locale={locale} />

      {cartCount > 0 && <div className="pm-cart-bar">
        <button ref={cartBarRef} type="button" onClick={() => setIsCartOpen(true)}>
          <span className="pm-cart-count"><ShoppingBag size={18} /><b>{cartCount}</b></span>
          <span className="pm-cart-label">{t('Your order')}</span>
          <span className="pm-cart-total">{money(total)}<ChevronRight size={18} /></span>
        </button>
      </div>}

      <Modal isOpen={!!activeItem} onClose={() => setActiveItem(null)} appearance="paper" maxWidth="max-w-lg" title={<span className="text-lg font-semibold pm-own">{activeItem?.name}</span>}>
        {activeItem && <div className="public-menu pm-detail space-y-5 text-sm">
          <div className="pm-detail-art"><ItemArt item={activeItem} Icon={itemIcon(activeItem)} large /></div>
          {activeItem.badge && <span className="pm-detail-badge">{activeItem.badge}</span>}
          {activeItem.description && <p className="text-zinc-400 leading-relaxed pm-own">{activeItem.description}</p>}
          <dl className="pm-detail-facts">
            <div><dt>{t('Allergens')}</dt><dd>{activeItem.allergens || t('Not confirmed — ask staff')}</dd></div>
            {activeItem.dietaryLabels && <div><dt>{t('Dietary')}</dt><dd>{activeItem.dietaryLabels}</dd></div>}
          </dl>
          {[...new Set(menuVariants.filter(variant => variant.menuItemId === activeItem.id).map(variant => variant.groupName))].map(group => <fieldset key={group}>
            <legend className="font-semibold text-zinc-100 mb-3">{group}</legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {menuVariants.filter(variant => variant.menuItemId === activeItem.id && variant.groupName === group).map(variant => {
                const baseline = Math.min(...menuVariants.filter(option => option.menuItemId === activeItem.id && option.groupName === group).map(option => option.priceModifier));
                const delta = Number((variant.priceModifier - baseline).toFixed(2));
                return <label key={variant.id} className={`flex min-h-12 items-center gap-3 p-3 rounded-xl border cursor-pointer ${selectedVariants[group]?.id === variant.id ? 'border-amber-500 brand-text bg-amber-500/20' : 'border-zinc-800 text-zinc-300 bg-zinc-900'}`}>
                  <input type="radio" name={`variant-${group}`} checked={selectedVariants[group]?.id === variant.id} onChange={() => setSelectedVariants(previous => ({ ...previous, [group]: variant }))} className="accent-amber-500" />
                  <span className="flex-1 pm-own">{variant.name}</span>
                  {delta !== 0 && <span className="pm-delta whitespace-nowrap">{formatOptionDelta(delta, money)}</span>}
                </label>;
              })}
            </div>
          </fieldset>)}
          {(() => { const promo = activeItem.isInStock && promoFor(activeItem, customizedPrice); return promo ? <p className="pm-promo"><BadgePercent size={18} aria-hidden="true" /><b className="pm-own">{promo.promotion.name}</b><span>{describePromotion(promo.promotion, money)}{promo.promotion.endTime ? ` · ${t('until {time}', { time: promo.promotion.endTime })}` : ''}</span></p> : null; })()}
          {!activeItem.isInStock ? <>
            <p className="pm-detail-soldout">{t('Sold out for now — check back soon.')}</p>
            <button type="button" className="pm-button" onClick={() => void toggleSaved(activeItem)}>{t(savedItemIds.includes(activeItem.id) || waitlistIds.includes(activeItem.id) ? 'Unsave {name}' : 'Save {name}', { name: activeItem.name })}</button>
          </> : !canOrder ? <p className="pm-detail-soldout">{t('We’re closed right now')} · {opening.detail}</p> : <div className="pm-detail-foot">
            <div className="pm-stepper">
              <button type="button" aria-label={t('One fewer')} disabled={detailQuantity <= 1} onClick={() => setDetailQuantity(value => Math.max(1, value - 1))}><Minus size={16} /></button>
              <span>{detailQuantity}</span>
              <button type="button" aria-label={t('One more')} disabled={detailQuantity >= 20} onClick={() => setDetailQuantity(value => Math.min(20, value + 1))}><Plus size={16} /></button>
            </div>
            <div className="pm-detail-price-run" aria-live="polite">
              <span>{t('Base {price}', { price: money(activeItem.basePrice) })}</span>
              {customizedPrice - activeItem.basePrice !== 0 && <span className="pm-delta">{formatOptionDelta(customizedPrice - activeItem.basePrice, money)}</span>}
              <span>{t('Total {price}', { price: money(customizedPrice) })}</span>
            </div>
            <button type="button" disabled={isSubmitting || !menuItems.find(item => item.id === activeItem.id)?.isInStock} onClick={() => { addItem(activeItem, Object.values(selectedVariants), detailQuantity); setActiveItem(null); }} className="pm-button pm-detail-add">
              {t('Add · {price}', { price: money((customizedPrice - (promoFor(activeItem, customizedPrice)?.unitDiscount || 0)) * detailQuantity) })}
            </button>
          </div>}
        </div>}
      </Modal>

      <Modal appearance="paper" isOpen={isCartOpen} closeDisabled={isSubmitting} onClose={() => { if (!submittingRef.current) setIsCartOpen(false); }} title={<span className="text-lg font-semibold flex items-center gap-2"><ShoppingBag size={20} />{t('Your order')}</span>} maxWidth="max-w-lg">
        {!cart.length ? <div className="chth-empty chth-empty--compact pm-checkout-empty"><div className="chth-empty__icon" aria-hidden="true"><ShoppingBag /></div><p className="chth-empty__text">{t('Your order is empty. Choose something from the menu.')}</p></div> : <form onSubmit={handlePlaceOrder} className="public-menu pm-checkout">
          <fieldset disabled={isSubmitting} className="pm-checkout-fields">
            <legend className="sr-only">{t('Order details')}</legend>
            <ul className="pm-checkout-lines">
              {pricedCart.map(({ line, promo, discount }) => {
                const available = menuItems.find(item => item.id === line.item.id)?.isInStock;
                return <li key={line.id} className="pm-checkout-line" data-unavailable={!available || undefined}>
                  <div className="pm-checkout-line-text">
                    <b className="pm-own">{menuItems.find(item => item.id === line.item.id)?.name ?? line.item.name}</b>
                    {!!line.variants.length && <small>{line.variants.map(variant => `${variant.groupName}: ${variant.name}`).join(', ')}</small>}
                    {!available && <small className="pm-checkout-warn">{t('Sold out · please remove this item')}</small>}
                    {promo && <small className="pm-checkout-promo"><BadgePercent size={13} aria-hidden="true" />{promo.promotion.name}</small>}
                    <span className="pm-price">{discount > 0 && <s className="pm-price-was">{money(line.unitPrice * line.quantity)}</s>}{money(line.unitPrice * line.quantity - discount)}</span>
                  </div>
                  <label className="pm-checkout-person"><span className="sr-only">{t('For whom?')}</span>
                    <input type="text" maxLength={40} placeholder={t('For whom?')} value={line.forPerson || ''} onChange={event => setLinePerson(line.id, event.target.value)} />
                  </label>
                  <div className="pm-stepper">
                    <button type="button" aria-label={t('Remove one {name}', { name: line.item.name })} onClick={() => updateQuantity(line.id, -1)}><Minus size={16} /></button>
                    <span>{line.quantity}</span>
                    <button type="button" disabled={!available || !canOrder} aria-label={t('Add one {name}', { name: line.item.name })} onClick={() => updateQuantity(line.id, 1)}><Plus size={16} /></button>
                  </div>
                </li>;
              })}
            </ul>
            <input className="pm-checkout-note-input" type="text" maxLength={280} value={guestNote} placeholder={t('Note for the café')} aria-label={t('Note for the café')} onChange={event => setGuestNote(event.target.value)} />
            <fieldset className="pm-checkout-group"><legend>{t('Order type')}</legend>
              <div className="pm-checkout-choices" style={{ '--cols': 3 } as React.CSSProperties}>{([['dine_in', 'Dine-in'], ['takeout', 'Takeaway'], ['pickup', 'Pickup']] as const).map(([value, label]) => <button type="button" key={value} aria-pressed={orderType === value} onClick={() => { setOrderType(value); setOrderError(''); }} className="pm-chip">{t(label)}</button>)}</div>
            </fieldset>
            {!(orderType === 'dine_in' && tablePrefill && tableNumber.trim()) && <label className="pm-checkout-field"><span>{t(orderType === 'dine_in' ? 'Table number' : 'Your name')}</span>
              <input id="order-identity" type="text" autoComplete={orderType === 'dine_in' ? 'off' : 'name'} required maxLength={100} placeholder={t(orderType === 'dine_in' ? 'e.g. 04' : 'Your name')} value={orderType === 'dine_in' ? tableNumber : customerName} onChange={event => { if (orderType === 'dine_in') setTableNumber(event.target.value); else setCustomerName(event.target.value); setOrderError(''); }} />
            </label>}
            {orderType === 'dine_in' && tablePrefill ? <p className="pm-checkout-fine">{t('Table number')}: <bdi>{tablePrefill}</bdi></p> : null}
            {orderType === 'pickup' && pickup.enabled && <fieldset className="pm-checkout-group"><legend>{t('Pickup time')}</legend>
              <div className="pm-checkout-choices pm-slot-choices">
                <button type="button" aria-pressed={!pickupAt} onClick={() => setPickupAt('')} className="pm-chip">{t('As soon as possible')}</button>
              </div>
              {!!pickupChoices.length && <div className="pm-time-wheel-wrap">
                <div className={`pm-time-wheel ${pickupAt ? 'is-active' : ''}`}>
                  <label className="sr-only" htmlFor="pickup-hour">{t('Hour')}</label>
                  <select id="pickup-hour" value={pickupWheel.hour} onChange={event => {
                    const hour = event.target.value;
                    setPickupWheel(previous => ({ ...previous, hour }));
                    const slot = pickupChoices.find(candidate => candidate.hour === hour && candidate.minute === pickupWheel.minute && candidate.period === pickupWheel.period) || pickupChoices.find(candidate => candidate.hour === hour);
                    if (slot) setPickupAt(slot.at);
                  }}>
                    {pickupHours.map(hour => <option key={hour} value={hour}>{hour}</option>)}
                  </select>
                  <span aria-hidden="true">:</span>
                  <label className="sr-only" htmlFor="pickup-minute">{t('Minute')}</label>
                  <select id="pickup-minute" value={pickupWheel.minute} onChange={event => {
                    const minute = event.target.value;
                    setPickupWheel(previous => ({ ...previous, minute }));
                    const slot = pickupChoices.find(candidate => candidate.hour === pickupWheel.hour && candidate.minute === minute && candidate.period === pickupWheel.period) || pickupChoices.find(candidate => candidate.minute === minute);
                    if (slot) setPickupAt(slot.at);
                  }}>
                    {pickupMinutes.map(minute => <option key={minute} value={minute}>{minute}</option>)}
                  </select>
                  <label className="sr-only" htmlFor="pickup-period">{t('AM/PM')}</label>
                  <select id="pickup-period" value={pickupWheel.period} onChange={event => {
                    const period = event.target.value as 'AM' | 'PM';
                    setPickupWheel(previous => ({ ...previous, period }));
                    const slot = pickupChoices.find(candidate => candidate.hour === pickupWheel.hour && candidate.minute === pickupWheel.minute && candidate.period === period) || pickupChoices.find(candidate => candidate.period === period);
                    if (slot) setPickupAt(slot.at);
                  }}>
                    {pickupPeriods.map(period => <option key={period} value={period}>{period}</option>)}
                  </select>
                </div>
                <p className="pm-checkout-fine">
                  {pickupAt ? t('Selected: {time}', { time: pickupChoices.find(slot => slot.at === pickupAt)?.label || pickupAt }) : t('Choose a time only if you need it')}
                </p>
              </div>}
              {pickup.slots.length === 0 && !pickup.loading && <p className="pm-checkout-fine">{t('No more pickup times today. We’ll have it ready as soon as we can.')}</p>}
              {!!nextPickupSlot && !pickupAt && <p className="pm-checkout-fine">{t('Next available: {time} ({count} left)', { time: nextPickupSlot.label, count: nextPickupSlot.remaining })}</p>}
            </fieldset>}
            {clubOn && signedIn && <p className="pm-checkout-fine pm-checkout-club"><Award size={15} aria-hidden="true" /> {t('Signed in: this order counts toward your club balance.')}</p>}
            {clubOn && !signedIn && <label className="pm-checkout-field"><span><Award size={15} aria-hidden="true" /> {t('Club member? Your phone number')}</span>
              <input type="tel" inputMode="tel" autoComplete="tel" maxLength={30} placeholder={t('Optional')} value={clubPhone} onChange={event => setClubPhone(event.target.value)} />
              <small className="pm-checkout-fine">{t(stampsOn(loyalty) ? 'Collect stamps on this order. Not a member yet? Ask at the counter.' : 'Collect points on this order. Not a member yet? Ask at the counter.')}</small>
            </label>}
            <fieldset className="pm-checkout-group"><legend>{t('Pay at the café')}</legend>
              <div className="pm-checkout-choices">{(['card', 'cash'] as const).map(value => <button type="button" key={value} aria-pressed={paymentMethod === value} onClick={() => setPaymentMethod(value)} className="pm-chip">{t(value === 'card' ? 'Card' : 'Cash')}</button>)}</div>
              <p className="pm-checkout-fine">{t('Payment is collected at the café when you receive your order.')}</p>
            </fieldset>
          </fieldset>
          <dl className="pm-checkout-totals">
            <div><dt>{t('Subtotal')}</dt><dd>{money(subtotal)}</dd></div>
            {savings > 0 && <div className="is-saving"><dt>{t('Offers')}</dt><dd>−{money(savings)}</dd></div>}
            {settings.taxRate > 0 && <div><dt>{t('Tax ({rate}%)', { rate: settings.taxRate })}</dt><dd>{money(tax)}</dd></div>}
            <div className="is-total"><dt>{t('Total')}</dt><dd>{money(total)}</dd></div>
          </dl>
          {!opening.isOpen && <p className="pm-checkout-note">{opening.label}. {opening.detail} {t('You can keep browsing and order when we’re open.')}</p>}
          {unavailableInCart && <p className="pm-checkout-error">{t('Please remove unavailable items or options before placing your order.')}</p>}
          {orderError && <p role="alert" className="pm-checkout-error">{orderError}</p>}
          <button type="submit" disabled={isSubmitting || !opening.isOpen || unavailableInCart} aria-busy={isSubmitting} className="pm-button pm-checkout-submit">{isSubmitting ? t('Sending your order…') : t('Place order · {price}', { price: money(total) })}</button>
        </form>}
      </Modal>
    </div>
  );
};
