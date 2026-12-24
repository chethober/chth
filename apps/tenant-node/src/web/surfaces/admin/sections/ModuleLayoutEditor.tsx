import React, { useEffect, useMemo, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  Drawer,
  IconButton,
  Notice,
  PreviewFrame,
  SchemaForm,
  SortableList,
  Switch,
  Tabs,
  type SettingField,
  useLocale,
} from '@chth/ui';
import type { BlockSettingField, ModuleBlockDefinition } from '@chth/module-sdk';
import type { BusinessSettings } from '@chth/types';
import { ExternalLink, Eye, EyeOff, RotateCcw, Save, Send, Settings } from 'lucide-react';
import { apiJson } from '../../../offline.ts';
import {
  ALL_MODULES,
  DAILY_TAB_MAP,
  MULTI_MODULE_PRESETS,
  PUBLIC_BLOCK_MAP,
  VERTICAL_PAGE_SECTIONS,
  parseDraftModuleLayout,
  parseEnabledModules,
  parseTenantModuleLayout,
  type TenantBlockInstance,
  type TenantModuleLayout,
  type VerticalModuleId,
} from '../../../../shared/moduleLayout.ts';

type EditorTab = 'public' | 'verticals' | 'daily';

const MODULE_LABELS: Record<VerticalModuleId, { fa: string; en: string }> = {
  cafe: { fa: 'کافه', en: 'Cafe' },
  gym: { fa: 'باشگاه', en: 'Gym' },
  service: { fa: 'نوبت‌دهی', en: 'Booking' },
  store: { fa: 'فروشگاه', en: 'Store' },
};

const OWNER_LABELS: Record<'core' | VerticalModuleId, { fa: string; en: string }> = {
  core: { fa: 'هسته', en: 'Core' },
  ...MODULE_LABELS,
};

function toSettingFields(schema: readonly BlockSettingField[], lang: 'fa' | 'en'): SettingField[] {
  return schema.map((f) => {
    if (f.type === 'select') {
      return {
        type: 'select',
        name: f.name,
        label: f.label[lang],
        hint: f.hint?.[lang],
        options: f.options.map((o) => ({ value: o.value, label: o.label[lang] })),
      };
    }
    if (f.type === 'number') {
      return {
        type: 'number',
        name: f.name,
        label: f.label[lang],
        hint: f.hint?.[lang],
        min: f.min,
        max: f.max,
      };
    }
    if (f.type === 'boolean') {
      return {
        type: 'boolean',
        name: f.name,
        label: f.label[lang],
        hint: f.hint?.[lang],
      };
    }
    return {
      type: f.type,
      name: f.name,
      label: f.label[lang],
      hint: f.hint?.[lang],
      required: f.required,
    };
  });
}

export function ModuleLayoutEditor({
  settings,
  onSettingsChange,
}: {
  settings: BusinessSettings;
  onSettingsChange: (s: BusinessSettings) => void;
}) {
  const { locale } = useLocale();
  const lang: 'fa' | 'en' = locale === 'en' ? 'en' : 'fa';

  const existingDraft = useMemo(
    () => parseDraftModuleLayout(settings.module_configs_json),
    [settings.module_configs_json],
  );

  const [enabledModules, setEnabledModules] = useState<VerticalModuleId[]>(
    () => existingDraft?.enabledModules ?? parseEnabledModules(settings.enabled_modules_json),
  );
  const [layout, setLayout] = useState<TenantModuleLayout>(
    () => existingDraft?.layout ?? parseTenantModuleLayout(settings.module_configs_json),
  );
  const [hasDraft, setHasDraft] = useState<boolean>(Boolean(existingDraft));
  const [activeTab, setActiveTab] = useState<EditorTab>('public');
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [draftSettings, setDraftSettings] = useState<Record<string, unknown>>({});

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger' | 'info'; text: string } | null>(null);

  useEffect(() => {
    const d = parseDraftModuleLayout(settings.module_configs_json);
    setHasDraft(Boolean(d));
    setEnabledModules(d?.enabledModules ?? parseEnabledModules(settings.enabled_modules_json));
    setLayout(d?.layout ?? parseTenantModuleLayout(settings.module_configs_json));
  }, [settings.module_configs_json, settings.enabled_modules_json]);

  const reloadSettings = async () => {
    const reloaded = await apiJson<{ data: BusinessSettings }>('/api/settings');
    if (reloaded.data) onSettingsChange(reloaded.data);
  };

  const saveLayout = async (mode: 'draft' | 'publish') => {
    setBusy(true);
    setNotice(null);
    try {
      await apiJson('/api/modules/layout', {
        method: 'PUT',
        body: JSON.stringify({ enabledModules, layout, mode }),
      });
      await reloadSettings();
      setHasDraft(mode === 'draft');
      setNotice({
        tone: 'success',
        text:
          mode === 'draft'
            ? lang === 'fa'
              ? 'پیش‌نویس ذخیره شد. می‌توانید پیش‌نمایش را بررسی و سپس منتشر کنید.'
              : 'Draft saved. Preview your changes and publish when ready.'
            : lang === 'fa'
              ? 'چیدمان ماژول‌ها منتشر شد و روی صفحه عمومی و پیشخوان اعمال گردید.'
              : 'Module layout published to Public and Daily surfaces.',
      });
    } catch (err) {
      setNotice({
        tone: 'danger',
        text: err instanceof Error ? err.message : lang === 'fa' ? 'ذخیره ناموفق بود.' : 'Could not save layout.',
      });
    } finally {
      setBusy(false);
    }
  };

  const publishStoredDraft = async () => {
    setBusy(true);
    setNotice(null);
    try {
      await apiJson('/api/modules/layout/publish', { method: 'POST' });
      await reloadSettings();
      setHasDraft(false);
      setNotice({
        tone: 'success',
        text: lang === 'fa' ? 'پیش‌نویس با موفقیت منتشر شد.' : 'Draft published live.',
      });
    } catch (err) {
      setNotice({
        tone: 'danger',
        text: err instanceof Error ? err.message : lang === 'fa' ? 'انتشار ناموفق بود.' : 'Could not publish draft.',
      });
    } finally {
      setBusy(false);
    }
  };

  const discardDraft = async () => {
    setBusy(true);
    setNotice(null);
    try {
      await apiJson('/api/modules/layout/discard-draft', { method: 'POST' });
      await reloadSettings();
      setHasDraft(false);
      setNotice({
        tone: 'info',
        text: lang === 'fa' ? 'پیش‌نویس حذف شد و نسخه منتشرشده بازیابی گردید.' : 'Draft discarded; restored published layout.',
      });
    } catch (err) {
      setNotice({
        tone: 'danger',
        text: err instanceof Error ? err.message : lang === 'fa' ? 'حذف پیش‌نویس ناموفق بود.' : 'Could not discard draft.',
      });
    } finally {
      setBusy(false);
    }
  };

  const toggleModule = (mod: VerticalModuleId, on: boolean) => {
    setEnabledModules((prev) => {
      const next = new Set(prev);
      if (on) next.add(mod);
      else if (next.size > 1) next.delete(mod);
      return ALL_MODULES.filter((id) => next.has(id));
    });
  };

  const applyPreset = (mods: readonly VerticalModuleId[]) => {
    setEnabledModules([...mods]);
  };

  const openBlockSettings = (block: TenantBlockInstance, def: ModuleBlockDefinition) => {
    const initial: Record<string, unknown> = {};
    for (const f of def.settingsSchema) {
      if (block.settings && f.name in block.settings) initial[f.name] = block.settings[f.name];
      else if (f.default !== undefined) initial[f.name] = f.default;
      else if (f.type === 'boolean') initial[f.name] = false;
      else if (f.type === 'select') initial[f.name] = f.options[0]?.value ?? '';
      else initial[f.name] = '';
    }
    setDraftSettings(initial);
    setEditingBlockId(block.id);
  };

  const editingDef = editingBlockId ? PUBLIC_BLOCK_MAP.get(editingBlockId) ?? null : null;

  const commitBlockSettings = () => {
    if (!editingBlockId || !editingDef) return;
    const cleaned: Record<string, unknown> = {};
    for (const f of editingDef.settingsSchema) {
      const v = draftSettings[f.name];
      if (v === '' || v === undefined || v === null) continue;
      if (f.type === 'number') {
        const n = Number(v);
        if (Number.isFinite(n)) cleaned[f.name] = n;
      } else {
        cleaned[f.name] = v;
      }
    }
    setLayout((prev) => ({
      ...prev,
      publicBlocks: prev.publicBlocks.map((b) =>
        b.id === editingBlockId
          ? { ...b, settings: Object.keys(cleaned).length > 0 ? cleaned : undefined }
          : b,
      ),
    }));
    setEditingBlockId(null);
  };

  const reorderPublicBlocks = (ids: string[]) => {
    const map = new Map(layout.publicBlocks.map((b) => [b.id, b]));
    setLayout((prev) => ({
      ...prev,
      publicBlocks: ids.map((id) => map.get(id)!).filter(Boolean),
    }));
  };

  const reorderDailyTabs = (ids: string[]) => {
    const map = new Map(layout.dailyTabs.map((t) => [t.id, t]));
    setLayout((prev) => ({
      ...prev,
      dailyTabs: ids.map((id) => map.get(id)!).filter(Boolean),
    }));
  };

  const reorderVerticalSections = (vId: VerticalModuleId, ids: string[]) => {
    const map = new Map(layout.verticals[vId].map((s) => [s.id, s]));
    setLayout((prev) => ({
      ...prev,
      verticals: {
        ...prev.verticals,
        [vId]: ids.map((id) => map.get(id)!).filter(Boolean),
      },
    }));
  };

  const visiblePublicPreview = layout.publicBlocks.filter((b) => {
    if (!b.enabled) return false;
    const def = PUBLIC_BLOCK_MAP.get(b.id);
    if (!def) return false;
    if (def.owner !== 'core' && !enabledModules.includes(def.owner)) return false;
    return true;
  });

  const visibleDailyPreview = layout.dailyTabs.filter((t) => {
    if (!t.enabled) return false;
    const def = DAILY_TAB_MAP.get(t.id);
    if (!def) return false;
    if (def.owner !== 'core' && !enabledModules.includes(def.owner)) return false;
    return true;
  });

  return (
    <Card
      title={lang === 'fa' ? 'مدیریت ماژول‌ها و صفحه‌ساز' : 'Modules & Page Composer'}
      subtitle={
        lang === 'fa'
          ? 'همه ماژول‌ها رایگان هستند — ترتیب و نمایش بلوک‌های صفحه عمومی و تب‌های پیشخوان را تنظیم کنید'
          : 'All modules are free — enable, order, and configure Public blocks and Daily tabs'
      }
      action={
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <Badge tone={hasDraft ? 'warning' : 'positive'}>
            {hasDraft
              ? lang === 'fa'
                ? 'دارای پیش‌نویس'
                : 'Draft pending'
              : lang === 'fa'
                ? 'منتشرشده'
                : 'Published'}
          </Badge>
        </div>
      }
    >
      <div style={{ display: 'grid', gap: 18 }}>
        {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

        {/* Active Modules + Presets */}
        <div style={{ display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <strong>{lang === 'fa' ? 'ماژول‌های فعال' : 'Active modules'}</strong>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {MULTI_MODULE_PRESETS.map((preset) => (
                <Button
                  key={preset.id}
                  size="sm"
                  variant="ghost"
                  onClick={() => applyPreset(preset.modules)}
                >
                  {preset.label[lang]}
                </Button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
            {ALL_MODULES.map((m) => {
              const active = enabledModules.includes(m);
              return (
                <div
                  key={m}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    paddingBlock: 6,
                    paddingInline: 10,
                    borderRadius: 10,
                    border: '1px solid var(--chth-line)',
                  }}
                >
                  <Switch
                    label={MODULE_LABELS[m][lang]}
                    checked={active}
                    onChange={(on) => toggleModule(m, on)}
                  />
                  <Badge tone={active ? 'accent' : 'neutral'}>{MODULE_LABELS[m][lang]}</Badge>
                </div>
              );
            })}
          </div>
        </div>

        {/* Draft / Publish Toolbar */}
        <div
          style={{
            display: 'flex',
            gap: 8,
            flexWrap: 'wrap',
            alignItems: 'center',
            paddingBlock: 10,
            paddingInline: 12,
            borderRadius: 12,
            border: '1px solid var(--chth-line)',
          }}
        >
          <Button
            variant="secondary"
            size="sm"
            icon={<Save width={14} height={14} />}
            loading={busy}
            disabled={busy}
            onClick={() => void saveLayout('draft')}
          >
            {lang === 'fa' ? 'ذخیره پیش‌نویس' : 'Save draft'}
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={<Send width={14} height={14} />}
            loading={busy}
            disabled={busy}
            onClick={() => void saveLayout('publish')}
          >
            {lang === 'fa' ? 'انتشار زنده' : 'Publish live'}
          </Button>
          {hasDraft && (
            <>
              <Button
                variant="secondary"
                size="sm"
                loading={busy}
                disabled={busy}
                onClick={() => void publishStoredDraft()}
              >
                {lang === 'fa' ? 'انتشار پیش‌نویس ذخیره‌شده' : 'Publish saved draft'}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                icon={<RotateCcw width={14} height={14} />}
                disabled={busy}
                onClick={() => void discardDraft()}
              >
                {lang === 'fa' ? 'لغو پیش‌نویس' : 'Discard draft'}
              </Button>
            </>
          )}
          <a
            href="/?preview=draft"
            target="_blank"
            rel="noopener noreferrer"
            className="chth-btn chth-btn--ghost chth-btn--sm"
            style={{ textDecoration: 'none', marginInlineStart: 'auto' }}
          >
            <ExternalLink width={14} height={14} />{' '}
            {lang === 'fa' ? 'پیش‌نمایش در تب جدید' : 'Preview draft'}
          </a>
        </div>

        {/* Editor Tabs + Live Preview */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: 16, alignItems: 'start', minWidth: 0 }}>
          <div style={{ minWidth: 0, maxWidth: '100%' }}>
            <Tabs<EditorTab>
              label={lang === 'fa' ? 'بخش‌های چیدمان' : 'Layout sections'}
              value={activeTab}
              onChange={setActiveTab}
              tabs={[
                {
                  id: 'public',
                  label: lang === 'fa' ? 'صفحه عمومی (/)' : 'Public Home (/)',
                  panel: (
                    <div style={{ display: 'grid', gap: 10, paddingBlockStart: 12 }}>
                      <p style={{ margin: 0, fontSize: 13, color: 'var(--ws-muted)' }}>
                        {lang === 'fa'
                          ? 'بلوک‌ها را برای تغییر ترتیب جابه‌جا کنید و برای تنظیمات هر بلوک روی چرخ‌دنده بزنید.'
                          : 'Drag or move blocks to reorder the public home page. Use the gear icon for block settings.'}
                      </p>
                      <SortableList
                        ids={layout.publicBlocks.map((b) => b.id)}
                        label={lang === 'fa' ? 'بلوک‌های صفحه عمومی' : 'Public home blocks'}
                        onChange={reorderPublicBlocks}
                        render={(id) => {
                          const block = layout.publicBlocks.find((b) => b.id === id)!;
                          const def = PUBLIC_BLOCK_MAP.get(id)!;
                          const moduleOff = def.owner !== 'core' && !enabledModules.includes(def.owner);
                          const headingOverride =
                            typeof block.settings?.heading === 'string' && block.settings.heading.trim()
                              ? ` · «${block.settings.heading.trim()}»`
                              : '';
                          return {
                            name: def.title[lang],
                            title: (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                <span>{def.title[lang]}{headingOverride}</span>
                                <Badge tone={moduleOff ? 'warning' : def.owner === 'core' ? 'neutral' : 'accent'}>
                                  {OWNER_LABELS[def.owner][lang]}
                                </Badge>
                                {moduleOff && (
                                  <Badge tone="danger">
                                    {lang === 'fa' ? 'ماژول غیرفعال' : 'Module off'}
                                  </Badge>
                                )}
                              </span>
                            ),
                            extra: (
                              <span style={{ fontSize: 12, color: 'var(--ws-muted)' }}>
                                {def.description[lang]}
                              </span>
                            ),
                            aside: (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                {def.settingsSchema.length > 0 && (
                                  <IconButton
                                    label={lang === 'fa' ? `تنظیمات ${def.title.fa}` : `${def.title.en} settings`}
                                    onClick={() => openBlockSettings(block, def)}
                                  >
                                    <Settings width={15} height={15} />
                                  </IconButton>
                                )}
                                <Switch
                                  label={def.title[lang]}
                                  checked={block.enabled}
                                  onChange={(enabled) =>
                                    setLayout((prev) => ({
                                      ...prev,
                                      publicBlocks: prev.publicBlocks.map((b) =>
                                        b.id === id ? { ...b, enabled } : b,
                                      ),
                                    }))
                                  }
                                />
                              </span>
                            ),
                          };
                        }}
                      />
                    </div>
                  ),
                },
                {
                  id: 'verticals',
                  label: lang === 'fa' ? 'صفحات تخصصی' : 'Vertical Pages',
                  panel: (
                    <div style={{ display: 'grid', gap: 16, paddingBlockStart: 12 }}>
                      {enabledModules.map((vId) => {
                        const defs = VERTICAL_PAGE_SECTIONS[vId];
                        const defMap = new Map(defs.map((d) => [d.id, d]));
                        const items = layout.verticals[vId];
                        return (
                          <div key={vId} style={{ display: 'grid', gap: 8 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <strong>{MODULE_LABELS[vId][lang]}</strong>
                              <Badge tone="accent">
                                {vId === 'cafe' ? '/menu' : vId === 'gym' ? '/gym' : vId === 'store' ? '/store' : '/book'}
                              </Badge>
                            </div>
                            <SortableList
                              ids={items.map((s) => s.id)}
                              label={MODULE_LABELS[vId][lang]}
                              onChange={(ids) => reorderVerticalSections(vId, ids)}
                              render={(secId) => {
                                const sec = items.find((s) => s.id === secId)!;
                                const label = defMap.get(secId)?.label[lang] ?? secId;
                                return {
                                  name: label,
                                  title: label,
                                  aside: (
                                    <Switch
                                      label={label}
                                      checked={sec.enabled}
                                      onChange={(enabled) =>
                                        setLayout((prev) => ({
                                          ...prev,
                                          verticals: {
                                            ...prev.verticals,
                                            [vId]: prev.verticals[vId].map((s) =>
                                              s.id === secId ? { ...s, enabled } : s,
                                            ),
                                          },
                                        }))
                                      }
                                    />
                                  ),
                                };
                              }}
                            />
                          </div>
                        );
                      })}
                    </div>
                  ),
                },
                {
                  id: 'daily',
                  label: lang === 'fa' ? 'پیشخوان تیم (Daily)' : 'Daily Team App',
                  panel: (
                    <div style={{ display: 'grid', gap: 10, paddingBlockStart: 12 }}>
                      <p style={{ margin: 0, fontSize: 13, color: 'var(--ws-muted)' }}>
                        {lang === 'fa'
                          ? 'ترتیب و نمایش همه تب‌های پیشخوان (Daily) برای تیم خود را تنظیم کنید.'
                          : 'Order and toggle all nine tabs in the Daily team sidebar.'}
                      </p>
                      <SortableList
                        ids={layout.dailyTabs.map((t) => t.id)}
                        label={lang === 'fa' ? 'تب‌های پیشخوان' : 'Daily tabs'}
                        onChange={reorderDailyTabs}
                        render={(id) => {
                          const tabItem = layout.dailyTabs.find((t) => t.id === id)!;
                          const def = DAILY_TAB_MAP.get(id)!;
                          const moduleOff = def.owner !== 'core' && !enabledModules.includes(def.owner);
                          return {
                            name: def.title[lang],
                            title: (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                <span>{def.title[lang]}</span>
                                <Badge tone={moduleOff ? 'warning' : def.owner === 'core' ? 'neutral' : 'accent'}>
                                  {OWNER_LABELS[def.owner][lang]}
                                </Badge>
                              </span>
                            ),
                            extra: (
                              <span style={{ fontSize: 12, color: 'var(--ws-muted)' }}>
                                {def.description[lang]}
                              </span>
                            ),
                            aside: (
                              <Switch
                                label={def.title[lang]}
                                checked={tabItem.enabled}
                                onChange={(enabled) =>
                                  setLayout((prev) => ({
                                    ...prev,
                                    dailyTabs: prev.dailyTabs.map((t) =>
                                      t.id === id ? { ...t, enabled } : t,
                                    ),
                                  }))
                                }
                              />
                            ),
                          };
                        }}
                      />
                    </div>
                  ),
                },
              ]}
            />
          </div>

          <PreviewFrame
            title={
              activeTab === 'daily'
                ? lang === 'fa'
                  ? 'پیش‌نمایش منوی پیشخوان'
                  : 'Daily Sidebar Preview'
                : lang === 'fa'
                  ? 'پیش‌نمایش زنده صفحه عمومی'
                  : 'Public Layout Preview'
            }
          >
            {activeTab === 'daily' ? (
              <div style={{ display: 'grid', gap: 6 }}>
                {visibleDailyPreview.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 13, color: 'var(--ws-muted)' }}>
                    {lang === 'fa' ? 'هیچ تب فعالی انتخاب نشده است.' : 'No active tabs selected.'}
                  </p>
                ) : (
                  visibleDailyPreview.map((t, idx) => {
                    const def = DAILY_TAB_MAP.get(t.id)!;
                    return (
                      <div
                        key={t.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          paddingBlock: 8,
                          paddingInline: 10,
                          borderRadius: 10,
                          border: '1px solid var(--chth-line)',
                          fontSize: 13,
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <Eye width={13} height={13} aria-hidden="true" />
                          <strong>{idx + 1}. {def.title[lang]}</strong>
                        </span>
                        <Badge tone={def.owner === 'core' ? 'neutral' : 'accent'}>
                          {OWNER_LABELS[def.owner][lang]}
                        </Badge>
                      </div>
                    );
                  })
                )}
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 8 }}>
                {visiblePublicPreview.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 13, color: 'var(--ws-muted)' }}>
                    <EyeOff width={14} height={14} style={{ display: 'inline' }} />{' '}
                    {lang === 'fa' ? 'هیچ بلوک فعالی وجود ندارد.' : 'No enabled blocks.'}
                  </p>
                ) : (
                  visiblePublicPreview.map((b, idx) => {
                    const def = PUBLIC_BLOCK_MAP.get(b.id)!;
                    const customHeading = typeof b.settings?.heading === 'string' ? b.settings.heading : '';
                    return (
                      <div
                        key={b.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 8,
                          paddingBlock: 10,
                          paddingInline: 12,
                          borderRadius: 12,
                          border: '1px solid var(--chth-line)',
                          background: 'var(--ws-surface-2, var(--chth-surface))',
                          fontSize: 13,
                        }}
                      >
                        <div style={{ display: 'grid', gap: 2 }}>
                          <strong>{idx + 1}. {customHeading || def.title[lang]}</strong>
                          <span style={{ fontSize: 11, color: 'var(--ws-muted)' }}>{b.id}</span>
                        </div>
                        <Badge tone={def.owner === 'core' ? 'neutral' : 'accent'}>
                          {OWNER_LABELS[def.owner][lang]}
                        </Badge>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </PreviewFrame>
        </div>
      </div>

      <Drawer
        open={Boolean(editingDef)}
        onClose={() => setEditingBlockId(null)}
        title={
          editingDef
            ? lang === 'fa'
              ? `تنظیمات: ${editingDef.title.fa}`
              : `Settings: ${editingDef.title.en}`
            : ''
        }
        footer={
          <div style={{ display: 'flex', gap: 8 }}>
            <Button variant="ghost" onClick={() => setEditingBlockId(null)}>
              {lang === 'fa' ? 'انصراف' : 'Cancel'}
            </Button>
            <Button variant="primary" onClick={commitBlockSettings}>
              {lang === 'fa' ? 'اعمال تغییرات' : 'Apply settings'}
            </Button>
          </div>
        }
      >
        {editingDef && (
          <SchemaForm
            schema={toSettingFields(editingDef.settingsSchema, lang)}
            value={draftSettings}
            onChange={setDraftSettings}
          />
        )}
      </Drawer>
    </Card>
  );
}
