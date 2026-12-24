import { planModuleMigrations } from '@chth/module-sdk';
import type { TenantBindings } from '../env.ts';
import { verticalModules } from '../modules/verticals.ts';
import tenantSchemaSql from '../../db/tenant-schema.sql';
import brandingMigrationSql from '../../../migrations/0002_core_branding.sql';
import offlineMigrationSql from '../../../migrations/0003_offline_sync.sql';

const initializedDbs = new WeakSet<D1Database>();

export type TenantVertical = 'cafe' | 'gym' | 'salon' | 'retail' | 'clinic' | 'general';

export const DEFAULT_OPEN_HOURS_JSON = JSON.stringify({
  Saturday: { open: '09:00', close: '22:00', closed: false },
  Sunday: { open: '09:00', close: '22:00', closed: false },
  Monday: { open: '09:00', close: '22:00', closed: false },
  Tuesday: { open: '09:00', close: '22:00', closed: false },
  Wednesday: { open: '09:00', close: '22:00', closed: false },
  Thursday: { open: '09:00', close: '22:00', closed: false },
  Friday: { open: '10:00', close: '22:00', closed: false },
});

export const DEFAULT_LEDGER_ACCOUNTS: ReadonlyArray<
  readonly [code: string, name: string, accountType: string, normalSide: string, isSystem: number]
> = [
  ['1000', 'Cash on Hand', 'asset', 'debit', 1],
  ['1010', 'Bank & Card Clearing', 'asset', 'debit', 1],
  ['1100', 'Accounts Receivable', 'asset', 'debit', 1],
  ['1200', 'Inventory Asset', 'asset', 'debit', 1],
  ['2100', 'Customer Wallet Liability', 'liability', 'credit', 1],
  ['2200', 'Sales Tax Payable', 'liability', 'credit', 1],
  ['2300', 'Booking Deposits Held', 'liability', 'credit', 1],
  ['4000', 'Sales & Service Revenue', 'revenue', 'credit', 1],
  ['5000', 'Cost of Goods Sold (COGS)', 'expense', 'debit', 1],
  ['5100', 'Payroll & Commissions Expense', 'expense', 'debit', 1],
  ['5200', 'Operating Expenses', 'expense', 'debit', 1],
];

export function normalizeTenantVertical(raw?: string | null): TenantVertical {
  const v = String(raw ?? '').trim().toLowerCase();
  if (v === 'cafe' || v === 'coffee' || v === 'restaurant') return 'cafe';
  if (v === 'gym' || v === 'fitness') return 'gym';
  if (v === 'salon' || v === 'service' || v === 'book' || v === 'booking') return 'salon';
  if (v === 'retail' || v === 'store' || v === 'shop') return 'retail';
  if (v === 'clinic' || v === 'health') return 'clinic';
  return 'general';
}

function parseProvisionedModules(raw?: string | null): string {
  if (!raw || !raw.trim()) return '["cafe","gym","service","store"]';
  const items = raw
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .map((s) => (s === 'book' ? 'service' : s))
    .filter(Boolean);
  return items.length ? JSON.stringify([...new Set(items)]) : '["cafe","gym","service","store"]';
}

/**
 * Splits a multi-statement SQLite script safely while preserving `BEGIN ... END;` trigger blocks
 * including nested `CASE ... END;` expressions inside triggers.
 */
export function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let buf = '';
  let inTrigger = false;
  let caseDepth = 0;
  for (const rawLine of sql.split('\n')) {
    const line = rawLine.replace(/--.*$/, '').trim();
    if (!line) continue;
    buf += (buf ? '\n' : '') + line;
    if (/CREATE\s+TRIGGER\b/i.test(line)) {
      inTrigger = true;
      caseDepth = 0;
    }
    if (inTrigger) {
      const caseOpens = (line.match(/\bCASE\b/gi) || []).length;
      const caseCloses = (line.match(/\bEND\b/gi) || []).length;
      if (caseOpens > 0) caseDepth += caseOpens;
      if (caseDepth > 0 && caseCloses > 0) {
        const closingTrigger = /^\s*END;\s*$/i.test(line) && caseDepth === 0;
        if (!closingTrigger) {
          const usedForCase = Math.min(caseDepth, caseCloses);
          caseDepth -= usedForCase;
          const remainingEnds = caseCloses - usedForCase;
          if (remainingEnds > 0 && /\bEND;\s*$/i.test(line)) {
            statements.push(buf);
            buf = '';
            inTrigger = false;
            caseDepth = 0;
          }
          continue;
        }
      }
      if (/^\s*END;\s*$/i.test(line) && caseDepth === 0) {
        statements.push(buf);
        buf = '';
        inTrigger = false;
      }
    } else if (line.endsWith(';')) {
      statements.push(buf);
      buf = '';
    }
  }
  if (buf.trim()) statements.push(buf);
  return statements;
}

/**
 * Idempotently seeds required tenant rows (`sync_state`, `business_settings`, `ledger_accounts`).
 * Always safe to run even when tables already exist or were created via partial migrations/demo.sql.
 */
export async function ensureTenantSeeds(db: D1Database, env?: Partial<TenantBindings>): Promise<void> {
  const now = new Date().toISOString();
  const vertical = normalizeTenantVertical(env?.TENANT_VERTICAL);
  const enabledModulesJson = parseProvisionedModules(env?.ENABLED_MODULES);
  const city = String(env?.TENANT_CITY || '');
  const country = String(env?.TENANT_COUNTRY || '');

  await db.prepare('INSERT OR IGNORE INTO sync_state (id, version) VALUES (1, 1)').run();

  await db
    .prepare(
      `INSERT OR IGNORE INTO business_settings (
         id, business_name, vertical, brand_primary, brand_secondary,
         time_zone, currency, tax_rate, open_hours_json, city, country,
         calendar_system, enabled_modules_json, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      'business_config',
      'CHTH Business',
      vertical,
      '#059669',
      '#064e3b',
      'Asia/Tehran',
      'IRT',
      0.0,
      DEFAULT_OPEN_HOURS_JSON,
      city,
      country,
      'jalali',
      enabledModulesJson,
      now,
    )
    .run();

  const ledgerStmts = DEFAULT_LEDGER_ACCOUNTS.map(([code, name, accountType, normalSide, isSystem]) =>
    db
      .prepare(
        'INSERT OR IGNORE INTO ledger_accounts (code, name, account_type, normal_side, is_system) VALUES (?, ?, ?, ?, ?)',
      )
      .bind(code, name, accountType, normalSide, isSystem),
  );
  await db.batch(ledgerStmts);
}

export async function ensureTenantSchema(db: D1Database, env?: Partial<TenantBindings>): Promise<void> {
  if (initializedDbs.has(db)) return;
  const check = await db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='business_settings'")
    .first<{ name: string }>()
    .catch(() => null);
  if (!check) {
    const stmts = splitSqlStatements(tenantSchemaSql);
    for (const stmt of stmts) {
      await db.prepare(stmt).run();
    }
  } else {
    await db.prepare(`CREATE TABLE IF NOT EXISTS tenant_users (
      chth_user_id TEXT PRIMARY KEY,
      name TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      avatar_url TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'customer',
      surfaces_json TEXT NOT NULL DEFAULT '["public"]',
      permissions_json TEXT NOT NULL DEFAULT '[]',
      staff_pin_hash TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL
    )`).run().catch(() => {});
    await db.prepare(`CREATE TABLE IF NOT EXISTS tenant_invites (
      token TEXT PRIMARY KEY,
      role TEXT NOT NULL DEFAULT 'staff',
      surfaces_json TEXT NOT NULL DEFAULT '["public","daily"]',
      permissions_json TEXT NOT NULL DEFAULT '[]',
      created_by TEXT NOT NULL DEFAULT '',
      expires_at TEXT NOT NULL,
      used_by TEXT DEFAULT NULL,
      created_at TEXT NOT NULL
    )`).run().catch(() => {});
  }
  await db.prepare(`ALTER TABLE business_settings ADD COLUMN enabled_modules_json TEXT NOT NULL DEFAULT '["cafe","gym","service","store"]'`).run().catch(() => {});
  await db.prepare(`ALTER TABLE business_settings ADD COLUMN version INTEGER NOT NULL DEFAULT 1`).run().catch(() => {});
  await db.prepare(`ALTER TABLE catalog_items ADD COLUMN version INTEGER NOT NULL DEFAULT 1`).run().catch(() => {});
  await db.prepare(`ALTER TABLE orders ADD COLUMN version INTEGER NOT NULL DEFAULT 1`).run().catch(() => {});
  await applyModuleMigrations(db);
  await applyBrandingMigrations(db);
  await applyOfflineMigrations(db);
  await ensureTenantSeeds(db, env);
  initializedDbs.add(db);
}

export async function applyOfflineMigrations(db: D1Database): Promise<void> {
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS chth_module_migrations (
      module_id TEXT NOT NULL,
      migration_id TEXT NOT NULL,
      applied_at TEXT NOT NULL,
      PRIMARY KEY (module_id, migration_id)
    )`,
  ).run();
  const migrationId = '0003_offline_sync';
  const existing = await db
    .prepare('SELECT migration_id FROM chth_module_migrations WHERE module_id = ? AND migration_id = ?')
    .bind('offline', migrationId)
    .first<{ migration_id: string }>()
    .catch(() => null);
  if (existing) return;
  for (const stmt of splitSqlStatements(offlineMigrationSql)) {
    await db.prepare(stmt).run();
  }
  await db
    .prepare('INSERT OR IGNORE INTO chth_module_migrations (module_id, migration_id, applied_at) VALUES (?, ?, ?)')
    .bind('offline', migrationId, new Date().toISOString())
    .run();
}

export async function applyBrandingMigrations(db: D1Database): Promise<void> {
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS chth_module_migrations (
      module_id TEXT NOT NULL,
      migration_id TEXT NOT NULL,
      applied_at TEXT NOT NULL,
      PRIMARY KEY (module_id, migration_id)
    )`,
  ).run();
  const migrationId = '0002_core_branding';
  const existing = await db
    .prepare('SELECT migration_id FROM chth_module_migrations WHERE module_id = ? AND migration_id = ?')
    .bind('branding', migrationId)
    .first<{ migration_id: string }>()
    .catch(() => null);
  if (existing) return;
  for (const stmt of splitSqlStatements(brandingMigrationSql)) {
    await db.prepare(stmt).run();
  }
  await db
    .prepare('INSERT OR IGNORE INTO chth_module_migrations (module_id, migration_id, applied_at) VALUES (?, ?, ?)')
    .bind('branding', migrationId, new Date().toISOString())
    .run();
}

/**
 * Applies each vertical's pending `migrations` once. SQL must be idempotent:
 * a statement that fails leaves the id unrecorded, and the next request runs
 * the file again. The ledger table is the only schema this function creates
 * when every module's list is empty.
 */
export async function applyModuleMigrations(db: D1Database): Promise<void> {
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS chth_module_migrations (
      module_id TEXT NOT NULL,
      migration_id TEXT NOT NULL,
      applied_at TEXT NOT NULL,
      PRIMARY KEY (module_id, migration_id)
    )`,
  ).run();
  for (const module of verticalModules) {
    const applied = await db
      .prepare('SELECT migration_id FROM chth_module_migrations WHERE module_id = ?')
      .bind(module.id)
      .all<{ migration_id: string }>();
    const pending = planModuleMigrations(module.migrations, (applied.results ?? []).map((row) => row.migration_id));
    for (const migration of pending) {
      for (const stmt of splitSqlStatements(migration.sql)) {
        await db.prepare(stmt).run();
      }
      await db
        .prepare('INSERT INTO chth_module_migrations (module_id, migration_id, applied_at) VALUES (?, ?, ?)')
        .bind(module.id, migration.id, new Date().toISOString())
        .run();
    }
  }
}

export async function bumpSyncVersion(db: D1Database): Promise<void> {
  await db.prepare('UPDATE sync_state SET version = version + 1 WHERE id = 1').run().catch(() => {});
}
