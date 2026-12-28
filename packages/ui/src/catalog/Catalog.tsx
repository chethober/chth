import React, { useEffect, useState } from 'react';
import { CalendarDays, Dumbbell, History, Languages, LayoutDashboard, Sparkles } from 'lucide-react';
import {
  Badge,
  BlockCard,
  Button,
  Card,
  Drawer,
  Field,
  GymActivationCard,
  GymCardSkeletons,
  GymCheckinModal,
  GymInstallBanner,
  GymInstallCard,
  GymMobileBottomNav,
  GymMuscleMap,
  GymNotifyCard,
  GymOfflineBanner,
  GymPresetsExplorer,
  GymProfileSuggestionsBanner,
  GymProgressionHint,
  GymPublicFooter,
  GymPublicNav,
  GymRestTimer,
  GymShareCard,
  GymSmartSuggestions,
  GymSyncIndicator,
  GymToastStack,
  GymTopNavbar,
  GymWeeklyPlanGrid,
  Input,
  Notice,
  PageHeader,
  PreviewFrame,
  Rating,
  SchemaForm,
  SearchInput,
  Segmented,
  Skeleton,
  Stat,
  StatGrid,
  Switch,
  Tabs,
  suggestNextSet,
  type GymProgramSummary,
  type GymToastItem,
  type GymWeeklySlot,
} from '../index.ts';

import { BookingShowcase, StoreShowcase } from './BookingStoreShowcase.tsx';
import {
  CategoryRail,
  CtaBand,
  FaqAccordion,
  FeatureGrid,
  ItemDetailSheet,
  LandingHero,
  MarketingShell,
  MetricStrip,
  OrderTrackingView,
  PromotionsStrip,
  StepsRow,
  StickyCartBar,
  StorefrontHero,
  StorefrontItemCard,
  StorefrontShell,
  WorkspaceShell,
} from '../index.ts';
import { LayoutGrid, Store } from 'lucide-react';

const SCHEMA = [
  { type: 'string' as const, name: 'title', label: 'Title', required: true },
  { type: 'boolean' as const, name: 'visible', label: 'Visible on the public page' },
  {
    type: 'select' as const,
    name: 'tone',
    label: 'Tone',
    options: [
      { value: 'accent', label: 'Accent' },
      { value: 'neutral', label: 'Neutral' },
    ],
  },
];

type CatalogSection = 'core' | 'workspace' | 'public' | 'marketing' | 'gym' | 'booking' | 'store';

function initialSection(): CatalogSection {
  if (typeof window === 'undefined') return 'core';
  const params = new URLSearchParams(window.location.search);
  const tab = params.get('tab');
  if (tab === 'gym' || tab === 'booking' || tab === 'store' || tab === 'workspace' || tab === 'public' || tab === 'marketing') return tab;
  return 'core';
}

function initialTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'dark';
  const params = new URLSearchParams(window.location.search);
  return params.get('theme') === 'light' ? 'light' : 'dark';
}

function initialLocale(): 'en' | 'fa' {
  if (typeof window === 'undefined') return 'fa';
  const params = new URLSearchParams(window.location.search);
  return params.get('lang') === 'en' ? 'en' : 'fa';
}

/** Dev-only component catalog. Do not link it from production navigation. */
export default function Catalog() {
  const [section, setSection] = useState<CatalogSection>(initialSection);
  const [rail, setRail] = useState('all');
  const [dashTab, setDashTab] = useState<'home' | 'settings'>('home');
  const [theme, setTheme] = useState<'light' | 'dark'>(initialTheme);
  const [locale, setLocale] = useState<'en' | 'fa'>(initialLocale);
  const [variant, setVariant] = useState<'solid' | 'soft' | 'outline' | 'ghost'>('solid');
  const [enabled, setEnabled] = useState(true);
  const [query, setQuery] = useState('');
  const [drawer, setDrawer] = useState(false);
  const [settings, setSettings] = useState<Record<string, unknown>>({ title: 'Menu', visible: true, tone: 'accent' });
  const [stars, setStars] = useState(4);
  const [tab, setTab] = useState<'one' | 'two'>('one');
  const [demoSheetOpen, setDemoSheetOpen] = useState(false);
  const [demoQty, setDemoQty] = useState(1);

  // Gym catalog demo state
  const [gymNav, setGymNav] = useState('dashboard');
  const [checkinOpen, setCheckinOpen] = useState(false);
  const [restSeconds, setRestSeconds] = useState(45);
  const [notifyEnabled, setNotifyEnabled] = useState(true);
  const [notifyTime, setNotifyTime] = useState('20:00');
  const [showBanner, setShowBanner] = useState(true);
  const [toasts, setToasts] = useState<GymToastItem[]>([]);
  const [slots, setSlots] = useState<GymWeeklySlot[]>([
    { id: 's1', dayIndex: 0, routineId: 'r1', title: locale === 'fa' ? 'بالاتنه قدرتی' : 'Upper Strength', timeLabel: '18:00', status: 'done' },
    { id: 's2', dayIndex: 2, routineId: 'r2', title: locale === 'fa' ? 'پایین‌تنه' : 'Lower Body', timeLabel: '19:30', status: 'scheduled' },
    { id: 's3', dayIndex: 4, routineId: 'r3', title: locale === 'fa' ? 'فول‌بادی' : 'Full Body', timeLabel: '17:00', status: 'missed' },
  ]);

  React.useLayoutEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === 'fa' ? 'rtl' : 'ltr';
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.classList.toggle('light', theme === 'light');
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [locale, theme]);

  const samplePrograms: GymProgramSummary[] = [
    {
      id: 'prog-upper',
      title: locale === 'fa' ? 'بالاتنه هایپرتروفی' : 'Upper Hypertrophy',
      description: locale === 'fa' ? 'تمرکز بر سینه، زیربغل و سرشانه با حجم متعادل.' : 'Balanced volume across chest, back, and shoulders.',
      levelLabel: locale === 'fa' ? 'متوسط' : 'Intermediate',
      durationMinutes: 55,
      exerciseCount: 6,
    },
    {
      id: 'prog-full',
      title: locale === 'fa' ? 'شروع قدرتی سه‌روزه' : '3-Day Starter Strength',
      description: locale === 'fa' ? 'مناسب تازه‌کارها برای یادگیری فرم صحیح حرکات پایه.' : 'Beginner full-body program focused on compound form.',
      levelLabel: locale === 'fa' ? 'مبتدی' : 'Beginner',
      durationMinutes: 45,
      exerciseCount: 5,
    },
  ];

  const progression = suggestNextSet(
    [{ reps: 10, weight_kg: 60 }, { reps: 10, weight_kg: 60 }],
    10,
  );

  const gymNavItems = [
    { id: 'presets', label: locale === 'fa' ? 'پیشنهادها' : 'Presets', icon: <Sparkles width={18} height={18} /> },
    { id: 'movements', label: locale === 'fa' ? 'حرکات' : 'Moves', icon: <Dumbbell width={18} height={18} />, badge: true },
    { id: 'dashboard', label: locale === 'fa' ? 'داشبورد' : 'Home', icon: <LayoutDashboard width={18} height={18} /> },
    { id: 'plan', label: locale === 'fa' ? 'برنامه' : 'Plan', icon: <CalendarDays width={18} height={18} /> },
    { id: 'history', label: locale === 'fa' ? 'تاریخچه' : 'History', icon: <History width={18} height={18} /> },
  ];

  return (
    <div
      className={section === 'gym' ? 'gym-surface' : section === 'public' ? 'sf' : 'ws'}
      data-theme={theme}
      data-chth-product={section === 'gym' ? 'gym' : section === 'marketing' ? 'app' : undefined}
      lang={locale}
      dir={locale === 'fa' ? 'rtl' : 'ltr'}
      style={{ padding: section === 'gym' ? 16 : 24, display: 'grid', gap: 18, paddingBlockEnd: 96 }}
    >
      <PageHeader
        title={locale === 'fa' ? 'کاتالوگ رابط' : 'UI catalog'}
        description={locale === 'fa' ? 'فقط برای توسعه. در محصول عمومی نیست.' : 'Development only. Not a public showcase.'}
        actions={
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <Button variant={section === 'core' ? 'primary' : 'outline'} onClick={() => setSection('core')}>Core</Button>
            <Button variant={section === 'workspace' ? 'primary' : 'outline'} onClick={() => setSection('workspace')}>Workspace</Button>
            <Button variant={section === 'public' ? 'primary' : 'outline'} onClick={() => setSection('public')}>Public</Button>
            <Button variant={section === 'marketing' ? 'primary' : 'outline'} onClick={() => setSection('marketing')}>Marketing</Button>
            <Button variant={section === 'gym' ? 'primary' : 'outline'} onClick={() => setSection('gym')}>Gym UI</Button>
            <Button variant={section === 'booking' ? 'primary' : 'outline'} onClick={() => setSection('booking')}>Booking</Button>
            <Button variant={section === 'store' ? 'primary' : 'outline'} onClick={() => setSection('store')}>Store</Button>
            <Button
              variant="outline"
              aria-label={locale === 'fa' ? 'English' : 'فارسی'}
              title={locale === 'fa' ? 'English' : 'فارسی'}
              onClick={() => setLocale(locale === 'fa' ? 'en' : 'fa')}
            >
              <Languages width={16} height={16} aria-hidden="true" />
            </Button>
            <Button variant="ghost" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme}</Button>
          </div>
        }
      />

      {section === 'booking' ? (
        <BookingShowcase locale={locale} />
      ) : section === 'store' ? (
        <StoreShowcase locale={locale} />
      ) : section === 'workspace' ? (
        <WorkspaceShell
          kind={locale === 'fa' ? 'پنل' : 'Admin'}
          businessName={locale === 'fa' ? 'کسب‌وکار نمونه' : 'Sample business'}
          nav={[
            { id: 'home', label: locale === 'fa' ? 'خانه' : 'Home', icon: LayoutGrid },
            { id: 'settings', label: locale === 'fa' ? 'تنظیمات' : 'Settings', icon: Store },
          ]}
          active={dashTab}
          onNavigate={setDashTab}
          theme={theme}
          onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        >
          <Card title={dashTab === 'home' ? (locale === 'fa' ? 'خانه' : 'Home') : (locale === 'fa' ? 'تنظیمات' : 'Settings')}>
            <p>{locale === 'fa' ? 'پوسته فضای کاری با تم روشن و تیره.' : 'Workspace shell in light and dark.'}</p>
          </Card>
        </WorkspaceShell>
      ) : section === 'public' ? (
        <StorefrontShell
          businessName={locale === 'fa' ? 'کافه نمونه' : 'Sample cafe'}
          nav={[
            { path: '/', label: locale === 'fa' ? 'خانه' : 'Home', active: true },
            { path: '/store', label: locale === 'fa' ? 'فروشگاه' : 'Store' },
            { path: '/journal', label: locale === 'fa' ? 'مجله' : 'Journal' },
            { path: '/about', label: locale === 'fa' ? 'درباره' : 'About' },
          ]}
          account={{
            loginHref: '/api/auth/chth/start',
            loginLabel: locale === 'fa' ? 'ورود' : 'Sign in',
            logoutLabel: locale === 'fa' ? 'خروج' : 'Sign out',
          }}
          isOpen
          openLabel={locale === 'fa' ? 'باز است' : 'Open'}
          closedLabel={locale === 'fa' ? 'بسته است' : 'Closed'}
          cartCount={demoQty}
          cartLabel={locale === 'fa' ? 'سبد خرید' : 'Cart'}
          onCartClick={() => setDemoSheetOpen(true)}
          footer={{
            businessName: locale === 'fa' ? 'کافه نمونه' : 'Sample cafe',
            tagline: locale === 'fa' ? 'قهوه تازه و فضای گرم محله' : 'Fresh coffee and a warm neighborhood counter',
            hoursSummary: locale === 'fa' ? 'امروز ۰۹:۰۰ تا ۲۲:۰۰' : 'Today 09:00–22:00',
            linksLabel: locale === 'fa' ? 'دسترسی سریع' : 'Quick links',
            contactLabel: locale === 'fa' ? 'تماس و نشانی' : 'Contact',
            links: [
              { path: '/', label: locale === 'fa' ? 'خانه' : 'Home' },
              { path: '/menu', label: locale === 'fa' ? 'منو' : 'Menu' },
            ],
            address: locale === 'fa' ? 'تهران، کریمخان' : 'Karimkhan, Tehran',
            phone: '02100000000',
          }}
        >
          <StorefrontHero
            businessName={locale === 'fa' ? 'کافه نمونه' : 'Sample cafe'}
            eyebrow={locale === 'fa' ? 'رستری و کافه محله' : 'Neighborhood roastery'}
            locationLabel={locale === 'fa' ? 'تهران · کریمخان' : 'Tehran · Karimkhan'}
            tagline={locale === 'fa' ? 'قهوه تازه برشت، شیرینی روز و فضای گرم برای گپ‌وگفت.' : 'Freshly roasted coffee, daily bakes, and a warm neighborhood counter.'}
            shoutOut={locale === 'fa' ? 'برشت تازه اتیوپی همین امروز رسید' : 'Fresh Ethiopia roast just dropped'}
            isOpen
            openLabel={locale === 'fa' ? 'همین حالا باز است' : 'Open now'}
            closedLabel={locale === 'fa' ? 'بسته است' : 'Closed'}
            actions={
              <>
                <button type="button" className="sf-pill-btn sf-pill-btn--primary" onClick={() => setDemoSheetOpen(true)}>
                  {locale === 'fa' ? 'مشاهده منوی کامل' : 'Browse full menu'}
                </button>
                <button type="button" className="sf-pill-btn" onClick={() => setRail('drinks')}>
                  {locale === 'fa' ? 'نوشیدنی‌ها' : 'Drinks'}
                </button>
              </>
            }
          />
          <PromotionsStrip
            promos={[
              { id: 'p1', title: locale === 'fa' ? 'ساعات خوش صبحانه' : 'Morning combo', badge: locale === 'fa' ? '۲۰٪' : '20%' },
              { id: 'p2', title: locale === 'fa' ? 'ارسال رایگان محله' : 'Free local delivery', badge: locale === 'fa' ? '۵۰٬۰۰۰ تومان' : '50,000 Toman' },
            ]}
          />
          <CategoryRail
            categories={[
              { id: 'drinks', name: locale === 'fa' ? 'نوشیدنی' : 'Drinks' },
              { id: 'food', name: locale === 'fa' ? 'نان و شیرینی' : 'Bakery' },
            ]}
            selectedId={rail}
            allLabel={locale === 'fa' ? 'همه' : 'All'}
            onSelect={setRail}
          />
          <div className="sf-grid">
            <StorefrontItemCard
              name={locale === 'fa' ? 'قهوه دمی V60' : 'V60 Filter Coffee'}
              description={locale === 'fa' ? 'تازه‌دم با دانه شسته‌شده اتیوپی' : 'Hand-poured washed Ethiopia roast'}
              priceLabel={locale === 'fa' ? '۸۵٬۰۰۰ تومان' : '85,000 Toman'}
              badge={locale === 'fa' ? 'محبوب' : 'Popular'}
              addLabel={locale === 'fa' ? 'افزودن' : 'Add'}
              onOpen={() => setDemoSheetOpen(true)}
              onAdd={() => setDemoQty((q) => q + 1)}
            />
            <StorefrontItemCard
              name={locale === 'fa' ? 'کروسان بادام' : 'Almond Croissant'}
              description={locale === 'fa' ? 'پخت صبح با کره تازه و خلال بادام برشته' : 'Baked daily with toasted almond cream'}
              priceLabel={locale === 'fa' ? '۱۱۰٬۰۰۰ تومان' : '110,000 Toman'}
              addLabel={locale === 'fa' ? 'افزودن' : 'Add'}
              onOpen={() => setDemoSheetOpen(true)}
              onAdd={() => setDemoQty((q) => q + 1)}
            />
            <StorefrontItemCard
              name={locale === 'fa' ? 'کولد برو یوزو' : 'Yuzu Cold Brew'}
              description={locale === 'fa' ? 'سرددم ۱۸ ساعته با عطر مرکبات' : '18-hour cold brew with bright citrus'}
              priceLabel={locale === 'fa' ? '۱۲۵٬۰۰۰ تومان' : '125,000 Toman'}
              soldOut
              soldOutLabel={locale === 'fa' ? 'تمام شد' : 'Sold out'}
              addLabel={locale === 'fa' ? 'افزودن' : 'Add'}
              onAdd={() => {}}
            />
            <StorefrontItemCard
              name={locale === 'fa' ? 'لته کارامل نمکی' : 'Salted Caramel Latte'}
              description={locale === 'fa' ? 'اسپرسو دبل با شیر مخملی و کارامل دست‌ساز' : 'Double shot espresso with house salted caramel'}
              priceLabel={locale === 'fa' ? '۱۳۰٬۰۰۰ تومان' : '130,000 Toman'}
              badge={locale === 'fa' ? 'جدید' : 'New'}
              addLabel={locale === 'fa' ? 'افزودن' : 'Add'}
              onOpen={() => setDemoSheetOpen(true)}
              onAdd={() => setDemoQty((q) => q + 1)}
            />
          </div>
          <OrderTrackingView
            title={locale === 'fa' ? 'وضعیت سفارش نمونه' : 'Sample order status'}
            code="CF-402K"
            steps={[
              { label: locale === 'fa' ? 'ثبت شده' : 'Received', active: true },
              { label: locale === 'fa' ? 'در حال آماده‌سازی' : 'Preparing', active: true },
              { label: locale === 'fa' ? 'آماده تحویل' : 'Ready' },
            ]}
            items={[
              { key: 'i1', name: locale === 'fa' ? 'قهوه دمی V60' : 'V60 Filter Coffee', qtyLabel: locale === 'fa' ? '۲' : '2', totalLabel: locale === 'fa' ? '۱۷۰٬۰۰۰ تومان' : '170,000 Toman' },
            ]}
            totalLabel={locale === 'fa' ? 'جمع کل: ۱۷۰٬۰۰۰ تومان' : 'Total: 170,000 Toman'}
          />
          <div style={{ paddingBlockStart: 24 }}>
            <StickyCartBar
              countLabel={locale === 'fa' ? '۲' : '2'}
              label={locale === 'fa' ? 'مشاهده سبد و ثبت سفارش' : 'View cart & checkout'}
              totalLabel={locale === 'fa' ? '۱۷۰٬۰۰۰ تومان' : '170,000 Toman'}
              onClick={() => setDemoSheetOpen(true)}
            />
          </div>
          <ItemDetailSheet
            open={demoSheetOpen}
            onClose={() => setDemoSheetOpen(false)}
            name={locale === 'fa' ? 'قهوه دمی V60' : 'V60 Filter Coffee'}
            description={locale === 'fa' ? 'تازه‌دم با دانه شسته‌شده اتیوپی، نت‌های گلی و مرکباتی.' : 'Hand-poured washed Ethiopia with floral citrus notes.'}
            priceLabel={locale === 'fa' ? '۸۵٬۰۰۰ تومان' : '85,000 Toman'}
            quantity={demoQty}
            quantityLabel={locale === 'fa' ? String(demoQty).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]!) : String(demoQty)}
            onQuantityChange={setDemoQty}
            addLabel={locale === 'fa' ? 'افزودن به سبد' : 'Add to cart'}
            onAddToCart={() => setDemoSheetOpen(false)}
          />
        </StorefrontShell>
      ) : section === 'marketing' ? (
        <MarketingShell product="app">
          <LandingHero
            kicker="CHTH"
            title={locale === 'fa' ? 'کسب‌وکارت را اجرا کن.' : 'Run your business.'}
            lede={locale === 'fa' ? 'یک سامانه برای همه سطح‌ها.' : 'One system for every surface.'}
            actions={<Button variant="primary">{locale === 'fa' ? 'شروع' : 'Start'}</Button>}
          />
          <FeatureGrid items={[{ title: locale === 'fa' ? 'یک دامنه' : 'One domain', body: locale === 'fa' ? 'اپ، تبلیغ و هویت روی یک پایه.' : 'App, ads, and identity on one base.' }]} />
          <StepsRow steps={[{ title: locale === 'fa' ? 'ورود' : 'Sign in', body: locale === 'fa' ? 'با هویت CHTH' : 'With CHTH identity' }]} />
          <MetricStrip metrics={[{ label: locale === 'fa' ? 'ماژول' : 'Modules', value: locale === 'fa' ? '۴' : '4' }]} />
          <FaqAccordion items={[{ q: locale === 'fa' ? 'هزینه؟' : 'Cost?', a: locale === 'fa' ? 'رایگان برای کسب‌وکار.' : 'Free for the business.' }]} />
          <CtaBand title={locale === 'fa' ? 'آماده استقرار' : 'Ready to deploy'} actions={<Button variant="primary">{locale === 'fa' ? 'داشبورد' : 'Dashboard'}</Button>} />
        </MarketingShell>
      ) : section === 'gym' ? (
        <div className="gym-scope" style={{ display: 'grid', gap: 20, maxInlineSize: 1120, marginInline: 'auto', inlineSize: '100%' }}>
          <GymTopNavbar
            brandName={locale === 'fa' ? 'باشگاه نمونه' : 'Sample Gym'}
            accountSlot={<GymSyncIndicator state="online" pendingCount={2} locale={locale} />}
            actions={
              <button type="button" className="gym-btn gym-btn--primary gym-btn--sm" onClick={() => setCheckinOpen(true)}>
                {locale === 'fa' ? 'ثبت وزن امروز' : 'Check-in modal'}
              </button>
            }
          />

          <GymOfflineBanner
            lastSyncedAt="2026-12-23T18:30:00Z"
            pendingCount={2}
            onRetry={() => setToasts([{ id: 't1', message: locale === 'fa' ? 'همگام‌سازی شروع شد' : 'Sync triggered', tone: 'info' }])}
            locale={locale}
          />

          <GymProfileSuggestionsBanner
            title={locale === 'fa' ? 'پروفایل خود را کامل کنید' : 'Complete your training profile'}
            description={locale === 'fa' ? 'برای پیشنهاد دقیق‌تر، هدف و سابقه تمرینی را وارد کنید.' : 'Add your goal and experience for sharper suggestions.'}
            actionLabel={locale === 'fa' ? 'شروع' : 'Start'}
            onAction={() => setCheckinOpen(true)}
            locale={locale}
          />

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
            <GymProgressionHint suggestion={progression} locale={locale} />
            <GymRestTimer
              remainingSeconds={restSeconds}
              totalSeconds={60}
              onAddSeconds={(d) => setRestSeconds((s) => Math.min(180, s + d))}
              onStop={() => setRestSeconds(60)}
              locale={locale}
            />
          </div>

          <GymWeeklyPlanGrid
            routines={[
              { id: 'r1', title: locale === 'fa' ? 'بالاتنه' : 'Upper', meta: locale === 'fa' ? '۵۵ دقیقه' : '55m' },
              { id: 'r2', title: locale === 'fa' ? 'پایین‌تنه' : 'Lower', meta: locale === 'fa' ? '۵۰ دقیقه' : '50m' },
              { id: 'r3', title: locale === 'fa' ? 'هوازی' : 'Cardio', meta: locale === 'fa' ? '۳۰ دقیقه' : '30m' },
            ]}
            slots={slots}
            todayIndex={2}
            onAssign={(dayIndex, routine) =>
              setSlots((prev) => [...prev, { id: `s-${Date.now()}`, dayIndex, routineId: routine.id, title: routine.title, timeLabel: '18:30', status: 'scheduled' }])
            }
            onRemoveSlot={(id) => setSlots((prev) => prev.filter((s) => s.id !== id))}
            locale={locale}
          />

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
            <div className="gym-card">
              <h3 className="gym-card-title">{locale === 'fa' ? 'نقشه عضلات' : 'Muscle map'}</h3>
              <GymMuscleMap
                muscles={{ chest: 3, deltoids: 2, triceps: 2, abs: 1, 'upper-back': 3, gluteal: 2, hamstring: 1 }}
                locale={locale}
              />
            </div>

            <GymShareCard
              brandName={locale === 'fa' ? 'باشگاه نمونه' : 'Sample Gym'}
              metrics={{
                title: locale === 'fa' ? 'تمرین بالاتنه' : 'Upper Body Session',
                dateLabel: locale === 'fa' ? '۲ دی ۱۴۰۵' : '23 Dec 2026',
                durationMinutes: 52,
                totalSets: 18,
                totalVolumeKg: 6420,
                exercises: [
                  { name: locale === 'fa' ? 'پرس سینه هالتر' : 'Barbell Bench Press', sets: 4 },
                  { name: locale === 'fa' ? 'زیربغل هالتر خم' : 'Barbell Row', sets: 4 },
                ],
                muscles: { chest: 3, triceps: 2, 'upper-back': 2 },
              }}
              onShare={() => setToasts([{ id: 's1', message: locale === 'fa' ? 'آماده اشتراک‌گذاری' : 'Ready to share', tone: 'success' }])}
              onDownload={() => setToasts([{ id: 'd1', message: locale === 'fa' ? 'تصویر ذخیره شد' : 'Image saved', tone: 'success' }])}
              locale={locale}
            />
          </div>

          <GymSmartSuggestions suggestions={samplePrograms} locale={locale} />
          <GymPresetsExplorer presets={samplePrograms} locale={locale} />

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
            <GymActivationCard mode="first" onStartGuided={() => setCheckinOpen(true)} locale={locale} />
            <GymNotifyCard
              enabled={notifyEnabled}
              time24h={notifyTime}
              onToggle={setNotifyEnabled}
              onTimeChange={setNotifyTime}
              locale={locale}
            />
          </div>

          <GymInstallCard appName={locale === 'fa' ? 'باشگاه نمونه' : 'Sample Gym'} onInstall={() => {}} locale={locale} />

          <GymCardSkeletons count={2} height="3.5rem" locale={locale} />

          <GymMobileBottomNav
            items={gymNavItems}
            activeId={gymNav}
            onSelect={setGymNav}
            inline
            locale={locale}
          />

          <GymPublicNav
            brandName={locale === 'fa' ? 'باشگاه نمونه' : 'Sample Gym'}
            links={[
              { label: locale === 'fa' ? 'برنامه‌ها' : 'Programs', href: '/programs', active: true },
              { label: locale === 'fa' ? 'کلاس‌ها' : 'Classes', href: '/classes' },
              { label: locale === 'fa' ? 'تماس' : 'Contact', href: '/contact' },
            ]}
          />
          <GymPublicFooter brandName={locale === 'fa' ? 'باشگاه نمونه' : 'Sample Gym'} locale={locale} />

          {showBanner && (
            <GymInstallBanner
              appName={locale === 'fa' ? 'باشگاه نمونه' : 'Sample Gym'}
              onInstall={() => setShowBanner(false)}
              onDismiss={() => setShowBanner(false)}
              locale={locale}
            />
          )}

          <GymCheckinModal
            open={checkinOpen}
            onClose={() => setCheckinOpen(false)}
            workoutTitle={locale === 'fa' ? 'بالاتنه هایپرتروفی' : 'Upper Hypertrophy'}
            summaryText={locale === 'fa' ? '۶ حرکت · حدود ۵۵ دقیقه' : '6 exercises · ~55 min'}
            lastWeightKg={74.8}
            onStartWorkout={() => setCheckinOpen(false)}
            locale={locale}
          />

          <GymToastStack toasts={toasts} onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))} locale={locale} />
        </div>
      ) : (
        <>
          <Segmented
            label="Variant"
            value={variant}
            onChange={setVariant}
            options={[
              { value: 'solid', label: 'Solid' },
              { value: 'soft', label: 'Soft' },
              { value: 'outline', label: 'Outline' },
              { value: 'ghost', label: 'Ghost' },
            ]}
          />
          <div style={{ display: 'flex', gap: 8, margin: '12px 0' }}>
            <Button variant={variant} tone="accent">Accent</Button>
            <Button variant={variant} tone="danger">Danger</Button>
            <Badge tone="accent">Badge</Badge>
            <Switch checked={enabled} onChange={setEnabled} label="Enabled" />
          </div>
          <StatGrid columns={2}>
            <Stat label={locale === 'fa' ? 'سفارش' : 'Orders'} value={locale === 'fa' ? '۱۲' : '12'} hint={locale === 'fa' ? 'امروز' : 'today'} />
            <Stat label={locale === 'fa' ? 'ساعت اوج' : 'Peak hour'} value={locale === 'fa' ? '۱۸:۳۰' : '18:30'} hint={locale === 'fa' ? 'عصر' : 'evening'} />
          </StatGrid>
          <Card title={locale === 'fa' ? 'جستجو' : 'Search'}>
            <SearchInput value={query} onChange={setQuery} label="Search" />
            <Field label={locale === 'fa' ? 'نام' : 'Name'}>{(id) => <Input id={id} value={query} onChange={(e) => setQuery(e.target.value)} />}</Field>
          </Card>
          <Notice tone="warning">{locale === 'fa' ? 'آفلاین. تغییرات روی همین دستگاه می‌ماند.' : 'Offline. Changes stay on this device.'}</Notice>
          <BlockCard title={locale === 'fa' ? 'منو' : 'Menu'} description="Public module" enabled={enabled} onEnabledChange={setEnabled} onSettings={() => setDrawer(true)} />
          <Tabs
            label="Modules"
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'one', label: locale === 'fa' ? 'تنظیمات' : 'Settings', panel: <SchemaForm schema={SCHEMA} value={settings} onChange={setSettings} /> },
              { id: 'two', label: locale === 'fa' ? 'پیش‌نمایش' : 'Preview', panel: <PreviewFrame title="Preview"><p>{String(settings.title ?? '')}</p></PreviewFrame> },
            ]}
          />
          <Rating label="Rating" value={stars} onChange={setStars} />
          <Skeleton lines={2} />
          <Drawer open={drawer} onClose={() => setDrawer(false)} title={locale === 'fa' ? 'تنظیمات' : 'Settings'}>
            <SchemaForm schema={SCHEMA} value={settings} onChange={setSettings} />
          </Drawer>
        </>
      )}
    </div>
  );
}
