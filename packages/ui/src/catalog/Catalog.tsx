import React, { useEffect, useState } from 'react';
import {
  Badge, BlockCard, Button, Card, Drawer, Field, Input, Notice, PageHeader, PreviewFrame,
  Rating, SchemaForm, SearchInput, Segmented, Skeleton, Stat, StatGrid, Switch, Tabs,
} from '../index.ts';

const SCHEMA = [
  { type: 'string' as const, name: 'title', label: 'Title', required: true },
  { type: 'boolean' as const, name: 'visible', label: 'Visible on the public page' },
  { type: 'select' as const, name: 'tone', label: 'Tone', options: [
    { value: 'accent', label: 'Accent' },
    { value: 'neutral', label: 'Neutral' },
  ] },
];

/** Dev-only component catalog. Do not link it from production navigation. */
export default function Catalog() {
  const [theme, setTheme] = useState<'light' | 'dark'>('dark');
  const [locale, setLocale] = useState<'en' | 'fa'>('fa');
  const [variant, setVariant] = useState<'solid' | 'soft' | 'outline' | 'ghost'>('solid');
  const [enabled, setEnabled] = useState(true);
  const [query, setQuery] = useState('');
  const [drawer, setDrawer] = useState(false);
  const [settings, setSettings] = useState<Record<string, unknown>>({ title: 'Menu', visible: true, tone: 'accent' });
  const [stars, setStars] = useState(4);
  const [tab, setTab] = useState<'one' | 'two'>('one');

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === 'fa' ? 'rtl' : 'ltr';
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.classList.toggle('light', theme === 'light');
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [locale, theme]);

  return (
    <div className="ws" data-theme={theme} lang={locale} dir={locale === 'fa' ? 'rtl' : 'ltr'} style={{ padding: 24 }}>
      <PageHeader
        title={locale === 'fa' ? 'کاتالوگ رابط' : 'UI catalog'}
        description={locale === 'fa' ? 'فقط برای توسعه. در محصول عمومی نیست.' : 'Development only. Not a public showcase.'}
        actions={
          <>
            <Button variant="outline" onClick={() => setLocale(locale === 'fa' ? 'en' : 'fa')}>{locale === 'fa' ? 'English' : 'فارسی'}</Button>
            <Button variant="ghost" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme}</Button>
          </>
        }
      />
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
      <StatGrid>
        <Stat label={locale === 'fa' ? 'سفارش' : 'Orders'} value={locale === 'fa' ? '۱۲' : '12'} hint="today" />
        <Stat label={locale === 'fa' ? 'فروش' : 'Sales'} value={locale === 'fa' ? '۱۸:۳۰' : '18:30'} />
      </StatGrid>
      <Card title={locale === 'fa' ? 'جستجو' : 'Search'}>
        <SearchInput value={query} onChange={setQuery} label="Search" />
        <Field label={locale === 'fa' ? 'نام' : 'Name'}>{(id) => <Input id={id} value={query} onChange={e => setQuery(e.target.value)} />}</Field>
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
    </div>
  );
}
