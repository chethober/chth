import React, { useEffect, useState } from 'react';
import {
  Button,
  Card,
  ChthSelect,
  Field,
  ImageUpload,
  Input,
  Notice,
  ToggleRow,
  useUiTranslator,
} from '@chth/ui';
import type { BusinessSettings } from '@chth/types';
import { apiJson } from '../../../offline.ts';
import { ModuleLayoutEditor } from './ModuleLayoutEditor.tsx';

export function SettingsAdminSection({
  settings,
  onSettingsChange,
}: {
  settings: BusinessSettings;
  onSettingsChange: (s: BusinessSettings) => void;
}) {
  const tr = useUiTranslator();
  const [form, setForm] = useState<BusinessSettings>(settings);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    setErrorMsg(null);
    try {
      const payload = {
        business_name: form.business_name,
        tagline: form.tagline || '',
        shout_out: form.shout_out || '',
        logo_url: form.logo_url || '',
        brand_primary: form.brand_primary || '#d97706',
        contact_phone: form.contact_phone || '',
        address: form.address || '',
        city: form.city || '',
        currency: form.currency || 'IRT',
        tax_rate: Number(form.tax_rate || 0),
        time_zone: form.time_zone || 'Asia/Tehran',
        calendar_system: form.calendar_system || 'jalali',
        notify_sales: form.notify_sales ? 1 : 0,
        notify_shifts: form.notify_shifts ? 1 : 0,
        notify_low_stock: form.notify_low_stock ? 1 : 0,
        notify_bookings: form.notify_bookings ? 1 : 0,
        notify_daily_report: form.notify_daily_report ? 1 : 0,
      };
      await apiJson('/api/settings', { method: 'PUT', body: JSON.stringify(payload) });
      const reloaded = await apiJson<{ data: BusinessSettings }>('/api/settings');
      if (reloaded.data) {
        onSettingsChange(reloaded.data);
      }
      setSavedMsg(tr('Settings saved.'));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : tr('Could not save changes.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <Card
        title={tr('Business settings')}
        subtitle={tr('Public, Daily team app, and Admin app share these details')}
      >
        <form onSubmit={(e) => void saveSettings(e)} style={{ display: 'grid', gap: 14 }}>
          {savedMsg && <Notice tone="success">{savedMsg}</Notice>}
          {errorMsg && <Notice tone="danger">{errorMsg}</Notice>}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
            <Field label={tr('Business name')}>
              <Input value={form.business_name} onChange={(e) => setForm((f) => ({ ...f, business_name: e.target.value }))} required />
            </Field>
            <Field label={tr('Tagline')}>
              <Input value={form.tagline || ''} onChange={(e) => setForm((f) => ({ ...f, tagline: e.target.value }))} />
            </Field>
            <Field label={tr('Shout-out / announcement')}>
              <Input value={form.shout_out || ''} onChange={(e) => setForm((f) => ({ ...f, shout_out: e.target.value }))} />
            </Field>
            <Field label={tr('Phone')}>
              <Input dir="ltr" value={form.contact_phone || ''} onChange={(e) => setForm((f) => ({ ...f, contact_phone: e.target.value }))} />
            </Field>
            <Field label={tr('City')}>
              <Input value={form.city || ''} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} />
            </Field>
            <Field label={tr('Address')}>
              <Input value={form.address || ''} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} />
            </Field>
            <Field label={tr('Currency')}>
              <ChthSelect
                value={form.currency || 'IRT'}
                onChange={(v) => setForm((f) => ({ ...f, currency: v }))}
                options={[
                  { value: 'IRT', label: 'IRT (تومان)' },
                  { value: 'IRR', label: 'IRR (ریال)' },
                  { value: 'USD', label: 'USD' },
                  { value: 'EUR', label: 'EUR' },
                ]}
              />
            </Field>
            <Field label={tr('Tax rate (%)')}>
              <Input type="number" step="0.1" min="0" max="100" value={String(form.tax_rate ?? 0)} onChange={(e) => setForm((f) => ({ ...f, tax_rate: Number(e.target.value || 0) }))} />
            </Field>
            <Field label={tr('Time zone')}>
              <Input dir="ltr" value={form.time_zone || 'Asia/Tehran'} onChange={(e) => setForm((f) => ({ ...f, time_zone: e.target.value }))} />
            </Field>
            <Field label={tr('Calendar system')}>
              <ChthSelect
                value={form.calendar_system || 'jalali'}
                onChange={(v) => setForm((f) => ({ ...f, calendar_system: v as 'jalali' | 'gregorian' }))}
                options={[
                  { value: 'jalali', label: tr('Calendar: jalali') },
                  { value: 'gregorian', label: tr('Calendar: gregorian') },
                ]}
              />
            </Field>
            <Field label={tr('Brand color')}>
              <Input type="color" value={form.brand_primary || '#d97706'} onChange={(e) => setForm((f) => ({ ...f, brand_primary: e.target.value }))} />
            </Field>
          </div>

          <ImageUpload
            label={tr('Business logo')}
            value={form.logo_url || ''}
            onChange={(url) => setForm((f) => ({ ...f, logo_url: url }))}
          />

          <div style={{ borderTop: 'var(--chth-border-ink) dashed var(--chth-ink-border)', paddingTop: 12, display: 'grid', gap: 8 }}>
            <strong style={{ fontSize: 14 }}>{tr('Notifications (Telegram)')}</strong>
            <ToggleRow title={tr('Notify on sales')} checked={Boolean(form.notify_sales)} onChange={(v) => setForm((f) => ({ ...f, notify_sales: v ? 1 : 0 }))} />
            <ToggleRow title={tr('Notify on shifts')} checked={Boolean(form.notify_shifts)} onChange={(v) => setForm((f) => ({ ...f, notify_shifts: v ? 1 : 0 }))} />
            <ToggleRow title={tr('Notify on low stock')} checked={Boolean(form.notify_low_stock)} onChange={(v) => setForm((f) => ({ ...f, notify_low_stock: v ? 1 : 0 }))} />
            <ToggleRow title={tr('Notify on bookings')} checked={Boolean(form.notify_bookings)} onChange={(v) => setForm((f) => ({ ...f, notify_bookings: v ? 1 : 0 }))} />
            <ToggleRow title={tr('Notify on daily report')} checked={Boolean(form.notify_daily_report)} onChange={(v) => setForm((f) => ({ ...f, notify_daily_report: v ? 1 : 0 }))} />
          </div>

          <div>
            <Button variant="primary" type="submit" loading={saving} disabled={saving}>
              {tr('Save settings')}
            </Button>
          </div>
        </form>
      </Card>

      <ModuleLayoutEditor settings={settings} onSettingsChange={onSettingsChange} />
    </div>
  );
}
