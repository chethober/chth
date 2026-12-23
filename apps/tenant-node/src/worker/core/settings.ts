import type { Hono } from 'hono';
import type { TenantEnv } from '../env.ts';
import { requireAuth } from './auth.ts';
import { bumpSyncVersion, ensureTenantSeeds } from './db.ts';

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
        fields.push([col, typeof val === 'object' && val !== null ? JSON.stringify(val) : val]);
      }
    }
    if (!fields.length) return c.json({ success: false, message: 'No updatable fields provided.' }, 400);

    await ensureTenantSeeds(c.env.DB, c.env);

    const cols = ['id', ...fields.map(([col]) => col), 'updated_at'];
    const placeholders = cols.map(() => '?').join(', ');
    const updateClause = [...fields.map(([col]) => `${col} = excluded.${col}`), 'updated_at = excluded.updated_at'].join(', ');
    await c.env.DB.prepare(
      `INSERT INTO business_settings (${cols.join(', ')}) VALUES (${placeholders})
       ON CONFLICT(id) DO UPDATE SET ${updateClause}`,
    )
      .bind('business_config', ...fields.map(([, v]) => v), now)
      .run();
    await bumpSyncVersion(c.env.DB);
    return c.json({ success: true });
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
