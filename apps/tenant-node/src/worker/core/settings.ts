import type { Hono } from 'hono';
import type { TenantEnv } from '../env.ts';
import { requireAuth } from './auth.ts';
import { bumpSyncVersion, ensureTenantSeeds } from './db.ts';

import {
  DAILY_TAB_REGISTRY,
  PUBLIC_BLOCK_REGISTRY,
  VERTICAL_PAGE_SECTIONS,
  clearDraftModuleLayout,
  parseDraftModuleLayout,
  parseEnabledModules,
  parseTenantModuleLayout,
  serializeTenantModuleLayout,
  validateEnabledModulesInput,
  validateModuleLayoutUpdate,
} from '../../shared/moduleLayout.ts';

function isPlainJsonObjectString(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  try {
    const parsed = JSON.parse(raw);
    return Boolean(parsed && typeof parsed === 'object' && !Array.isArray(parsed));
  } catch {
    return false;
  }
}

export function registerSettingsRoutes(app: Hono<TenantEnv>) {
  app.get('/api/settings', async (c) => {
    let row = await c.env.DB.prepare('SELECT * FROM business_settings WHERE id = ?')
      .bind('business_config')
      .first<Record<string, unknown>>();
    if (!row) {
      await ensureTenantSeeds(c.env.DB, c.env);
      row = await c.env.DB.prepare('SELECT * FROM business_settings WHERE id = ?')
        .bind('business_config')
        .first<Record<string, unknown>>();
    }
    if (!row) return c.json({ data: null });

    const authed = c.get('authed') && c.get('surface') === 'admin';
    const data = authed
      ? row
      : {
          id: row.id,
          business_name: row.business_name,
          vertical: row.vertical,
          tagline: row.tagline,
          shout_out: row.shout_out,
          logo_url: row.logo_url,
          r2_public_url: row.r2_public_url,
          brand_primary: row.brand_primary,
          brand_secondary: row.brand_secondary,
          appearance_json: row.appearance_json,
          time_zone: row.time_zone,
          currency: row.currency,
          tax_rate: row.tax_rate,
          open_hours_json: row.open_hours_json,
          contact_phone: row.contact_phone,
          address: row.address,
          city: row.city,
          country: row.country,
          calendar_system: row.calendar_system,
          module_configs_json: row.module_configs_json,
          enabled_modules_json: row.enabled_modules_json,
          r2_bound: Boolean(c.env.MEDIA_R2),
        };
    return c.json({ data });
  });

  app.put('/api/settings', requireAuth(['admin']), async (c) => {
    const body = (await c.req.json()) as Record<string, unknown>;
    const now = new Date().toISOString();
    const fields: [string, unknown][] = [];
    const allowed = [
      'business_name', 'vertical', 'tagline', 'shout_out', 'logo_url', 'r2_public_url',
      'brand_primary', 'brand_secondary', 'appearance_json', 'time_zone', 'currency',
      'tax_rate', 'open_hours_json', 'contact_phone', 'address', 'city', 'country',
      'calendar_system', 'secondary_calendar', 'telegram_bot_token', 'telegram_chat_id',
      'telegram_events_chat_id', 'notify_sales', 'notify_shifts', 'notify_tasks',
      'notify_daily_report', 'notify_low_stock', 'notify_bookings', 'stock_categories_json',
      'module_configs_json', 'enabled_modules_json',
    ];
    for (const col of allowed) {
      if (col in body) {
        const val = body[col];
        const serialized = typeof val === 'object' && val !== null ? JSON.stringify(val) : val;
        if (col === 'enabled_modules_json') {
          const check = validateEnabledModulesInput(serialized);
          if (!check.ok) {
            return c.json({ success: false, error: 'invalid_enabled_modules', message: check.error }, 400);
          }
          fields.push([col, JSON.stringify(check.value)]);
          continue;
        }
        if (col === 'module_configs_json') {
          if (!isPlainJsonObjectString(serialized)) {
            return c.json(
              { success: false, error: 'invalid_module_configs', message: 'module_configs_json must be a JSON object.' },
              400,
            );
          }
        }
        fields.push([col, serialized]);
      }
    }
    if (!fields.length) return c.json({ success: false, message: 'No updatable fields provided.' }, 400);

    await ensureTenantSeeds(c.env.DB, c.env);

    const cols = ['id', ...fields.map(([col]) => col), 'updated_at'];
    const placeholders = cols.map(() => '?').join(', ');
    const updateClause = [
      ...fields.map(([col]) => `${col} = excluded.${col}`),
      'version = COALESCE(business_settings.version, 1) + 1',
      'updated_at = excluded.updated_at',
    ].join(', ');
    await c.env.DB.prepare(
      `INSERT INTO business_settings (${cols.join(', ')}) VALUES (${placeholders})
       ON CONFLICT(id) DO UPDATE SET ${updateClause}`,
    )
      .bind('business_config', ...fields.map(([, v]) => v), now)
      .run();
    await bumpSyncVersion(c.env.DB);
    return c.json({ success: true, updated_at: now });
  });

  app.get('/api/modules/layout', async (c) => {
    await ensureTenantSeeds(c.env.DB, c.env);
    const row = await c.env.DB.prepare(
      'SELECT enabled_modules_json, module_configs_json FROM business_settings WHERE id = ?',
    )
      .bind('business_config')
      .first<{ enabled_modules_json?: string | null; module_configs_json?: string | null }>();
    const enabledModules = parseEnabledModules(row?.enabled_modules_json);
    const layout = parseTenantModuleLayout(row?.module_configs_json);
    const draft = parseDraftModuleLayout(row?.module_configs_json);
    const isAdmin = Boolean(c.get('authed') && c.get('surface') === 'admin');
    return c.json({
      data: {
        enabledModules,
        layout,
        hasDraft: Boolean(draft),
        draft: isAdmin ? draft : null,
        registry: {
          publicBlocks: PUBLIC_BLOCK_REGISTRY,
          dailyTabs: DAILY_TAB_REGISTRY,
          verticals: VERTICAL_PAGE_SECTIONS,
        },
      },
    });
  });

  app.put('/api/modules/layout', requireAuth(['admin']), async (c) => {
    const body = await c.req.json().catch(() => null);
    const checked = validateModuleLayoutUpdate(body);
    if (!checked.ok) {
      return c.json(
        { success: false, error: 'invalid_layout', message: checked.errors.join('; '), errors: checked.errors },
        400,
      );
    }
    await ensureTenantSeeds(c.env.DB, c.env);
    const row = await c.env.DB.prepare(
      'SELECT enabled_modules_json, module_configs_json FROM business_settings WHERE id = ?',
    )
      .bind('business_config')
      .first<{ enabled_modules_json?: string | null; module_configs_json?: string | null }>();

    const now = new Date().toISOString();
    const { enabledModules, layout, mode } = checked.value;
    if (mode === 'draft') {
      const nextConfigsJson = serializeTenantModuleLayout(row?.module_configs_json, layout, {
        mode: 'draft',
        draftEnabledModules: enabledModules,
      });
      await c.env.DB.prepare(
        `INSERT INTO business_settings (id, module_configs_json, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET module_configs_json = excluded.module_configs_json, updated_at = excluded.updated_at`,
      )
        .bind('business_config', nextConfigsJson, now)
        .run();
      return c.json({
        success: true,
        data: {
          enabledModules: parseEnabledModules(row?.enabled_modules_json),
          layout: parseTenantModuleLayout(row?.module_configs_json),
          hasDraft: true,
          draft: parseDraftModuleLayout(nextConfigsJson),
        },
      });
    }

    const nextConfigsJson = serializeTenantModuleLayout(row?.module_configs_json, layout, {
      mode: 'publish',
      clearDraft: true,
    });
    const nextEnabledJson = JSON.stringify(enabledModules);
    await c.env.DB.prepare(
      `INSERT INTO business_settings (id, module_configs_json, enabled_modules_json, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET module_configs_json = excluded.module_configs_json, enabled_modules_json = excluded.enabled_modules_json, updated_at = excluded.updated_at`,
    )
      .bind('business_config', nextConfigsJson, nextEnabledJson, now)
      .run();
    await bumpSyncVersion(c.env.DB);
    return c.json({
      success: true,
      data: {
        enabledModules,
        layout,
        hasDraft: false,
        draft: null,
      },
    });
  });

  app.post('/api/modules/layout/publish', requireAuth(['admin']), async (c) => {
    await ensureTenantSeeds(c.env.DB, c.env);
    const row = await c.env.DB.prepare(
      'SELECT enabled_modules_json, module_configs_json FROM business_settings WHERE id = ?',
    )
      .bind('business_config')
      .first<{ enabled_modules_json?: string | null; module_configs_json?: string | null }>();
    const draft = parseDraftModuleLayout(row?.module_configs_json);
    if (!draft) {
      return c.json({ success: false, error: 'no_draft', message: 'No unpublished draft layout exists.' }, 400);
    }
    const enabledModules = draft.enabledModules ?? parseEnabledModules(row?.enabled_modules_json);
    const nextConfigsJson = serializeTenantModuleLayout(row?.module_configs_json, draft.layout, {
      mode: 'publish',
      clearDraft: true,
    });
    const nextEnabledJson = JSON.stringify(enabledModules);
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      `INSERT INTO business_settings (id, module_configs_json, enabled_modules_json, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET module_configs_json = excluded.module_configs_json, enabled_modules_json = excluded.enabled_modules_json, updated_at = excluded.updated_at`,
    )
      .bind('business_config', nextConfigsJson, nextEnabledJson, now)
      .run();
    await bumpSyncVersion(c.env.DB);
    return c.json({
      success: true,
      data: {
        enabledModules,
        layout: draft.layout,
        hasDraft: false,
        draft: null,
      },
    });
  });

  app.post('/api/modules/layout/discard-draft', requireAuth(['admin']), async (c) => {
    await ensureTenantSeeds(c.env.DB, c.env);
    const row = await c.env.DB.prepare(
      'SELECT enabled_modules_json, module_configs_json FROM business_settings WHERE id = ?',
    )
      .bind('business_config')
      .first<{ enabled_modules_json?: string | null; module_configs_json?: string | null }>();
    const nextConfigsJson = clearDraftModuleLayout(row?.module_configs_json);
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      `INSERT INTO business_settings (id, module_configs_json, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET module_configs_json = excluded.module_configs_json, updated_at = excluded.updated_at`,
    )
      .bind('business_config', nextConfigsJson, now)
      .run();
    return c.json({
      success: true,
      data: {
        enabledModules: parseEnabledModules(row?.enabled_modules_json),
        layout: parseTenantModuleLayout(nextConfigsJson),
        hasDraft: false,
        draft: null,
      },
    });
  });

  // Upload media to R2 when provisioned, or cleanly instruct client to use external URL fallback
  app.post('/api/media/upload', requireAuth(['admin', 'desk']), async (c) => {
    if (!c.env.MEDIA_R2) {
      return c.json(
        {
          success: false,
          r2Enabled: false,
          error: 'r2_not_provisioned',
          message: 'R2 storage is not provisioned on this Cloudflare account; save an external HTTPS image URL instead.',
        },
        501,
      );
    }

    const form = await c.req.formData();
    const file = form.get('file');
    if (!(file instanceof File)) {
      return c.json({ success: false, message: 'Missing file upload.' }, 400);
    }
    const ext = (file.name.split('.').pop() || 'bin').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8);
    const key = `media/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${ext}`;
    await c.env.MEDIA_R2.put(key, await file.arrayBuffer(), {
      httpMetadata: { contentType: file.type || 'application/octet-stream' },
    });
    return c.json({ success: true, r2Enabled: true, mediaKey: key, url: `/api/media/${key}` }, 201);
  });

  app.get('/api/media/*', async (c) => {
    if (!c.env.MEDIA_R2) return c.notFound();
    const key = c.req.path.replace(/^\/api\/media\//, '');
    const obj = await c.env.MEDIA_R2.get(key);
    if (!obj) return c.notFound();
    const headers = new Headers();
    obj.writeHttpMetadata(headers);
    headers.set('Cache-Control', 'public, max-age=86400');
    return new Response(obj.body, { headers });
  });
}
