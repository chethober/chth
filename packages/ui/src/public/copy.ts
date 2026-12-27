export type PublicLang = 'fa' | 'en';

export function publicLang(locale: string | undefined): PublicLang {
  return locale === 'en' ? 'en' : 'fa';
}

const TAG_LABELS: Record<string, { fa: string; en: string }> = {
  vegan: { fa: 'وگان', en: 'Vegan' },
  vegetarian: { fa: 'گیاهی', en: 'Vegetarian' },
  'gluten-free': { fa: 'بدون گلوتن', en: 'Gluten-free' },
  milk: { fa: 'شیر', en: 'Milk' },
  nuts: { fa: 'آجیل', en: 'Nuts' },
  gluten: { fa: 'گلوتن', en: 'Gluten' },
  egg: { fa: 'تخم‌مرغ', en: 'Egg' },
  soy: { fa: 'سویا', en: 'Soy' },
};

export function localizePublicTag(tag: string, locale: string | undefined): string {
  const key = tag.trim().toLowerCase();
  const row = TAG_LABELS[key];
  if (!row) return tag;
  return publicLang(locale) === 'fa' ? row.fa : row.en;
}

export const PUBLIC_COPY = {
  fa: {
    cantDecide: 'نمی‌دونی چی سفارش بدی؟',
    spin: 'بچرخون',
    spinning: 'در حال چرخیدن…',
    spinAgain: 'دوباره بچرخون',
    letMenuChoose: 'بذار منو انتخاب کنه',
    addIt: 'اضافه کن',
    makeItYours: 'شخصی‌سازی کن',
    landed: 'گردونه روی این آیتم ایستاد.',
    saved: 'ذخیره‌شده',
    availableNow: 'موجود الان',
    filtersAllergens: 'فیلترها و آلرژن‌ها',
    save: 'ذخیره',
    unsave: 'حذف از ذخیره‌شده‌ها',
    savedToast: 'به علاقه‌مندی‌ها اضافه شد',
    unsavedToast: 'از علاقه‌مندی‌ها حذف شد',
    pickupTime: 'زمان تحویل',
    asap: 'هرچه سریع‌تر',
    events: 'رویدادها',
    eventsEmpty: 'رویداد پیش‌رویی ثبت نشده است.',
    noPickup: 'امروز زمان تحویل دیگری نیست.',
    dietary: 'رژیم غذایی',
    excludeAllergen: 'حذف آلرژن',
    vegan: 'وگان',
    vegetarian: 'گیاهی',
    glutenFree: 'بدون گلوتن',
    milk: 'شیر',
    nuts: 'آجیل',
    gluten: 'گلوتن',
    egg: 'تخم‌مرغ',
    soy: 'سویا',
    allergens: 'آلرژن‌ها',
    dietaryTags: 'برچسب رژیم',
    unknownAllergens: 'تأیید نشده — از کارکنان بپرسید',
    resetFilters: 'پاک کردن فیلترها',
    addToCart: 'افزودن به سبد',
    soldOut: 'ناموجود',
    decrease: 'کم کردن',
    increase: 'زیاد کردن',
    note: 'یادداشت سفارش (اختیاری)',
    close: 'بستن',
  },
  en: {
    cantDecide: "Can't decide?",
    spin: 'Spin',
    spinning: 'Spinning…',
    spinAgain: 'Spin again',
    letMenuChoose: 'Let the menu choose',
    addIt: 'Add it',
    makeItYours: 'Make it yours',
    landed: 'The reel landed on this item.',
    saved: 'Saved',
    availableNow: 'Available now',
    filtersAllergens: 'Filters & allergens',
    save: 'Save',
    unsave: 'Remove from saved',
    savedToast: 'Saved for later',
    unsavedToast: 'Removed from saved',
    pickupTime: 'Pickup time',
    asap: 'As soon as possible',
    events: 'Events',
    eventsEmpty: 'No upcoming events right now.',
    noPickup: 'No more pickup times today.',
    dietary: 'Dietary',
    excludeAllergen: 'Exclude allergen',
    vegan: 'Vegan',
    vegetarian: 'Vegetarian',
    glutenFree: 'Gluten-free',
    milk: 'Milk',
    nuts: 'Nuts',
    gluten: 'Gluten',
    egg: 'Egg',
    soy: 'Soy',
    allergens: 'Allergens',
    dietaryTags: 'Dietary',
    unknownAllergens: 'Not confirmed — ask staff',
    resetFilters: 'Reset filters',
    addToCart: 'Add to cart',
    soldOut: 'Sold out',
    decrease: 'Decrease quantity',
    increase: 'Increase quantity',
    note: 'Order note (optional)',
    close: 'Close',
  },
} as const;

export type PublicCopy = (typeof PUBLIC_COPY)[PublicLang];
