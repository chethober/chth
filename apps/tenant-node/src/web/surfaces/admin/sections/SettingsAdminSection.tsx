import React, { useEffect, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  Field,
  ImageUpload,
  Input,
  Notice,
  Select,
  SortableList,
  Switch,
  ToggleRow,
  useUiTranslator,
} from '@chth/ui';
import type { BusinessSettings, ModuleId } from '@chth/types';
import { apiJson } from '../../../offline.ts';
import {
  parseCafeModuleConfig,
  parseEnabledModules,
  serializeCafeModuleConfig,
  type CafeDailyTabId,
  type CafeModuleConfig,
  type CafePublicSectionId,
} from '../../../cafeConfig.ts';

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

  const [cafeConfig, setCafeConfig] = useState<CafeModuleConfig>(() =>
    parseCafeModuleConfig(settings.module_configs_json),
  );
  const [enabledModules, setEnabledModules] = useState<string[]>(() =>
    parseEnabledModules(settings.enabled_modules_json),
  );
  const [layoutSaved, setLayoutSaved] = useState(false);
  const [layoutErr, setLayoutErr] = useState<string | null>(null);

  useEffect(() => {
    setForm(settings);
    setCafeConfig(parseCafeModuleConfig(settings.module_configs_json));
    setEnabledModules(parseEnabledModules(settings.enabled_modules_json));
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

  const saveModuleLayout = async () => {
    setLayoutSaved(false);
    setLayoutErr(null);
    try {
      const module_configs_json = serializeCafeModuleConfig(form.module_configs_json, cafeConfig);
      const enabled_modules_json = JSON.stringify(enabledModules);
      await apiJson('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({ module_configs_json, enabled_modules_json }),
      });
      const reloaded = await apiJson<{ data: BusinessSettings }>('/api/settings');
      if (reloaded.data) {
        onSettingsChange(reloaded.data);
      }
      setLayoutSaved(true);
    } catch (err) {
      setLayoutErr(err instanceof Error ? err.message : tr('Could not save changes.'));
    }
  };

  const toggleModule = (m: ModuleId, on: boolean) => {
    setEnabledModules((prev) => {
      const set = new Set(prev);
      if (on) set.add(m);
      else if (set.size > 1) set.delete(m);
      return [...set];
    });
  };

  const reorderPublic = (ids: string[]) => {
    const map = new Map(cafeConfig.publicSections.map((s) => [s.id, s]));
    setCafeConfig((cfg) => ({
      ...cfg,
      publicSections: ids.map((id) => map.get(id as CafePublicSectionId)!).filter(Boolean),
    }));
  };

  const reorderDaily = (ids: string[]) => {
    const map = new Map(cafeConfig.dailyTabs.map((t) => [t.id, t]));
    setCafeConfig((cfg) => ({
      ...cfg,
      dailyTabs: ids.map((id) => map.get(id as CafeDailyTabId)!).filter(Boolean),
    }));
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
              <Select value={form.currency || 'IRT'} onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value }))}>
                <option value="IRT">IRT (تومان)</option>
                <option value="IRR">IRR (ریال)</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
              </Select>
            </Field>
            <Field label={tr('Tax rate (%)')}>
              <Input type="number" step="0.1" min="0" max="100" value={String(form.tax_rate ?? 0)} onChange={(e) => setForm((f) => ({ ...f, tax_rate: Number(e.target.value || 0) }))} />
            </Field>
            <Field label={tr('Time zone')}>
              <Input dir="ltr" value={form.time_zone || 'Asia/Tehran'} onChange={(e) => setForm((f) => ({ ...f, time_zone: e.target.value }))} />
            </Field>
            <Field label={tr('Calendar system')}>
              <Select value={form.calendar_system || 'jalali'} onChange={(e) => setForm((f) => ({ ...f, calendar_system: e.target.value as 'jalali' | 'gregorian' }))}>
                <option value="jalali">{tr('Calendar: jalali')}</option>
                <option value="gregorian">{tr('Calendar: gregorian')}</option>
              </Select>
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

          <div style={{ borderTop: '1px solid var(--chth-line)', paddingTop: 12, display: 'grid', gap: 8 }}>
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

      <Card
        title={tr('Modules')}
        subtitle={tr('All four modules are free — choose what appears on your public and Daily apps')}
        action={
          <Button variant="primary" size="sm" onClick={() => void saveModuleLayout()}>
            {tr('Save module layout')}
          </Button>
        }
      >
        {layoutSaved && <div style={{ marginBottom: 12 }}><Notice tone="success">{tr('Module layout saved.')}</Notice></div>}
        {layoutErr && <div style={{ marginBottom: 12 }}><Notice tone="danger">{layoutErr}</Notice></div>}

        <div style={{ display: 'grid', gap: 18 }}>
          <div>
            <div style={{ fontWeight: 600, marginBottom: 8 }}>{tr('Active modules')}</div>
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
              {(['cafe', 'gym', 'service', 'store'] as ModuleId[]).map((m) => (
                <div key={m} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <Switch
                    label={tr(`Module: ${m}`)}
                    checked={enabledModules.includes(m)}
                    onChange={(on) => toggleModule(m, on)}
                  />
                  <Badge tone={enabledModules.includes(m) ? 'accent' : 'neutral'}>{tr(`Module: ${m}`)}</Badge>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>{tr('Cafe Public Page Sections')}</div>
            <p style={{ margin: '0 0 10px', fontSize: 13, color: 'var(--ws-muted)' }}>
              {tr('Choose which sections appear on the cafe home page and drag or move them to set their order')}
            </p>
            <SortableList
              ids={cafeConfig.publicSections.map((s) => s.id)}
              label={tr('Cafe Public Page Sections')}
              onChange={reorderPublic}
              render={(id) => {
                const sec = cafeConfig.publicSections.find((s) => s.id === id)!;
                const label = tr(`Cafe section: ${sec.id}`);
                return {
                  name: label,
                  title: label,
                  aside: (
                    <Switch
                      label={label}
                      checked={sec.enabled}
                      onChange={(enabled) =>
                        setCafeConfig((cfg) => ({
                          ...cfg,
                          publicSections: cfg.publicSections.map((s) => (s.id === sec.id ? { ...s, enabled } : s)),
                        }))
                      }
                    />
                  ),
                };
              }}
            />
          </div>

          <div>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>{tr('Cafe Daily Tabs')}</div>
            <p style={{ margin: '0 0 10px', fontSize: 13, color: 'var(--ws-muted)' }}>
              {tr('Choose which Daily tabs appear for your cafe team and set their order')}
            </p>
            <SortableList
              ids={cafeConfig.dailyTabs.map((t) => t.id)}
              label={tr('Cafe Daily Tabs')}
              onChange={reorderDaily}
              render={(id) => {
                const tab = cafeConfig.dailyTabs.find((t) => t.id === id)!;
                const label = tr(`Daily tab: ${tab.id}`);
                return {
                  name: label,
                  title: label,
                  aside: (
                    <Switch
                      label={label}
                      checked={tab.enabled}
                      onChange={(enabled) =>
                        setCafeConfig((cfg) => ({
                          ...cfg,
                          dailyTabs: cfg.dailyTabs.map((t) => (t.id === tab.id ? { ...t, enabled } : t)),
                        }))
                      }
                    />
                  ),
                };
              }}
            />
          </div>
        </div>
      </Card>
    </div>
  );
}
