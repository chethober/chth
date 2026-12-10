import tenantSchemaSql from '../../db/tenant-schema.sql';

const initializedDbs = new WeakSet<D1Database>();

/**
 * Splits a multi-statement SQLite script safely while preserving `BEGIN ... END;` trigger blocks.
 */
export function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let buf = '';
  let inTrigger = false;
  for (const rawLine of sql.split('\n')) {
    const line = rawLine.replace(/--.*$/, '').trim();
    if (!line) continue;
    buf += (buf ? '\n' : '') + line;
    if (/CREATE\s+TRIGGER\b/i.test(line)) inTrigger = true;
    if (inTrigger) {
      if (/\bEND;\s*$/i.test(line)) {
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

export async function ensureTenantSchema(db: D1Database): Promise<void> {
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
  await db.prepare(`ALTER TABLE business_settings ADD COLUMN enabled_modules_json TEXT NOT NULL DEFAULT '["cafe","gym","book","store"]'`).run().catch(() => {});
  initializedDbs.add(db);
}

export async function bumpSyncVersion(db: D1Database): Promise<void> {
  await db.prepare('UPDATE sync_state SET version = version + 1 WHERE id = 1').run().catch(() => {});
}
