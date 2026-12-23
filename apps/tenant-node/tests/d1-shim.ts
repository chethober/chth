import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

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

export function createMemoryD1(schemaPath?: string) {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  if (schemaPath) {
    db.exec(readFileSync(schemaPath, 'utf8'));
  }

  const makePrepared = (sql: string, params: unknown[] = []): any => ({
    bind(...bound: unknown[]) {
      return makePrepared(sql, bound);
    },
    async first(col?: string) {
      const row = db.prepare(sql).get(...(params as any[]));
      if (!row) return null;
      return col ? (row as any)[col] ?? null : row;
    },
    _allSync() {
      const results = db.prepare(sql).all(...(params as any[]));
      return { results, success: true };
    },
    async all() {
      const results = db.prepare(sql).all(...(params as any[]));
      return { results, success: true };
    },
    async run() {
      const info = db.prepare(sql).run(...(params as any[]));
      return { success: true, meta: { changes: Number(info.changes) } };
    },
  });

  return {
    raw: db,
    prepare: (sql: string) => makePrepared(sql),
    async batch(stmts: any[]) {
      db.exec('BEGIN IMMEDIATE;');
      try {
        const out = [];
        for (const s of stmts) out.push(typeof s._allSync === 'function' ? s._allSync() : await s.all());
        db.exec('COMMIT;');
        return out;
      } catch (err) {
        try {
          db.exec('ROLLBACK;');
        } catch {
          // ignore rollback errors if connection already rolled back
        }
        throw err;
      }
    },
  } as unknown as D1Database & { raw: DatabaseSync };
}

export function createMemoryKv() {
  const map = new Map<string, string>();
  return {
    async get(key: string) {
      return map.get(key) ?? null;
    },
    async put(key: string, value: string) {
      map.set(key, String(value));
    },
    async delete(key: string) {
      map.delete(key);
    },
    async list({ prefix = '' } = {}) {
      const keys = [...map.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name }));
      return { keys, list_complete: true };
    },
  } as unknown as KVNamespace;
}
