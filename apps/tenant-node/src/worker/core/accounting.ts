import type { Hono } from 'hono';
import type { TenantEnv } from '../env.ts';
import { requireAuth } from './auth.ts';

export interface JournalLineInput {
  accountCode: string;
  debitCents?: number;
  creditCents?: number;
  memo?: string;
}

export function buildJournalStatements(
  db: D1Database,
  input: {
    referenceType: string;
    referenceId?: string | null;
    description: string;
    entryDate?: string;
    createdBy?: string | null;
    lines: JournalLineInput[];
  },
): D1PreparedStatement[] {
  let totalDebit = 0;
  let totalCredit = 0;
  for (const line of input.lines) {
    const d = Math.round(line.debitCents || 0);
    const cr = Math.round(line.creditCents || 0);
    if (d < 0 || cr < 0 || (d === 0 && cr === 0)) {
      throw new Error('Journal line must have a positive debit or credit.');
    }
    totalDebit += d;
    totalCredit += cr;
  }
  if (totalDebit !== totalCredit || totalDebit <= 0) {
    throw new Error(`Unbalanced journal entry: debit (${totalDebit}) != credit (${totalCredit}).`);
  }

  const entryId = `je_${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  const entryDate = input.entryDate || now.slice(0, 10);

  const stmts: D1PreparedStatement[] = [
    db
      .prepare(
        'INSERT INTO journal_entries (id, reference_type, reference_id, description, entry_date, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(entryId, input.referenceType, input.referenceId ?? null, input.description, entryDate, input.createdBy ?? null, now),
  ];

  for (const line of input.lines) {
    stmts.push(
      db
        .prepare(
          'INSERT INTO journal_lines (id, entry_id, account_code, debit_cents, credit_cents, memo) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .bind(
          `jl_${crypto.randomUUID()}`,
          entryId,
          line.accountCode,
          Math.round(line.debitCents || 0),
          Math.round(line.creditCents || 0),
          line.memo || '',
        ),
    );
  }
  return stmts;
}

export function registerAccountingRoutes(app: Hono<TenantEnv>) {
  app.get('/api/accounting/accounts', requireAuth(['admin']), async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM ledger_accounts ORDER BY code ASC').all();
    return c.json({ data: results ?? [] });
  });

  app.get('/api/accounting/journal', requireAuth(['admin']), async (c) => {
    const entries = (await c.env.DB.prepare('SELECT * FROM journal_entries ORDER BY created_at DESC LIMIT 100').all()).results ?? [];
    const lines = (await c.env.DB.prepare('SELECT * FROM journal_lines ORDER BY id DESC LIMIT 400').all()).results ?? [];
    return c.json({ entries, lines });
  });

  app.post('/api/accounting/journal', requireAuth(['admin']), async (c) => {
    const body = (await c.req.json()) as {
      description?: string;
      entryDate?: string;
      lines?: JournalLineInput[];
    };
    if (!body.description || !Array.isArray(body.lines) || body.lines.length < 2) {
      return c.json({ success: false, message: 'Description and at least 2 journal lines required.' }, 400);
    }
    try {
      const stmts = buildJournalStatements(c.env.DB, {
        referenceType: 'manual',
        description: body.description.slice(0, 200),
        entryDate: body.entryDate,
        createdBy: c.get('actorId'),
        lines: body.lines,
      });
      await c.env.DB.batch(stmts);
      return c.json({ success: true }, 201);
    } catch (err) {
      return c.json({ success: false, message: err instanceof Error ? err.message : 'Invalid journal entry.' }, 400);
    }
  });

  app.get('/api/accounting/reports', requireAuth(['admin']), async (c) => {
    const from = (c.req.query('from') || '').trim();
    const to = (c.req.query('to') || '').trim();
    const hasFrom = /^\d{4}-\d{2}-\d{2}$/.test(from);
    const hasTo = /^\d{4}-\d{2}-\d{2}$/.test(to);

    const jeConditions: string[] = [];
    const jeParams: unknown[] = [];
    if (hasFrom) {
      jeConditions.push('e.entry_date >= ?');
      jeParams.push(from);
    }
    if (hasTo) {
      jeConditions.push('e.entry_date <= ?');
      jeParams.push(to);
    }

    const trialSql = jeConditions.length
      ? `SELECT a.code, a.name, a.account_type, a.normal_side,
                COALESCE(SUM(fl.debit_cents), 0) AS debit_cents,
                COALESCE(SUM(fl.credit_cents), 0) AS credit_cents
         FROM ledger_accounts a
         LEFT JOIN (
           SELECT l.account_code, l.debit_cents, l.credit_cents
           FROM journal_lines l
           JOIN journal_entries e ON e.id = l.entry_id
           WHERE ${jeConditions.join(' AND ')}
         ) fl ON fl.account_code = a.code
         GROUP BY a.code
         ORDER BY a.code ASC`
      : `SELECT a.code, a.name, a.account_type, a.normal_side,
                COALESCE(SUM(l.debit_cents), 0) AS debit_cents,
                COALESCE(SUM(l.credit_cents), 0) AS credit_cents
         FROM ledger_accounts a
         LEFT JOIN journal_lines l ON l.account_code = a.code
         GROUP BY a.code
         ORDER BY a.code ASC`;

    const trialRows = (
      await c.env.DB.prepare(trialSql)
        .bind(...jeParams)
        .all<{ code: string; name: string; account_type: string; normal_side: string; debit_cents: number; credit_cents: number }>()
    ).results ?? [];

    let revenueCents = 0;
    let expenseCents = 0;
    for (const r of trialRows) {
      if (r.account_type === 'revenue') revenueCents += r.credit_cents - r.debit_cents;
      if (r.account_type === 'expense') expenseCents += r.debit_cents - r.credit_cents;
    }

    const orderConditions = ["status != 'cancelled'"];
    const orderParams: unknown[] = [];
    if (hasFrom) {
      orderConditions.push('created_at >= ?');
      orderParams.push(`${from}T00:00:00.000Z`);
    }
    if (hasTo) {
      orderConditions.push('created_at <= ?');
      orderParams.push(`${to}T23:59:59.999Z`);
    }

    const salesStats = await c.env.DB.prepare(
      `SELECT COALESCE(SUM(total_amount), 0) AS revenue, COUNT(*) AS orders_count FROM orders WHERE ${orderConditions.join(' AND ')}`,
    )
      .bind(...orderParams)
      .first<{ revenue: number; orders_count: number }>();

    return c.json({
      period: { from: hasFrom ? from : null, to: hasTo ? to : null },
      trialBalance: trialRows,
      summary: {
        revenueCents,
        expenseCents,
        netIncomeCents: revenueCents - expenseCents,
        ordersCount: Number(salesStats?.orders_count || 0),
        grossSales: Number(salesStats?.revenue || 0),
      },
    });
  });

  // Legacy-compatible expenses & daily cash/card reconciliation
  app.get('/api/expenses', requireAuth(['admin']), async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM expenses ORDER BY date DESC, created_at DESC LIMIT 200').all();
    return c.json({ data: results ?? [] });
  });

  app.post('/api/expenses', requireAuth(['admin']), async (c) => {
    const body = (await c.req.json()) as Record<string, unknown>;
    const amount = Number(body.amount || 0);
    const description = String(body.description || '').trim();
    const category = String(body.category || 'Operating Expenses').trim();
    const date = String(body.date || new Date().toISOString().slice(0, 10));
    const paymentMethod = String(body.payment_method || 'bank_transfer');
    if (amount <= 0 || !description) {
      return c.json({ success: false, message: 'Positive amount and description required.' }, 400);
    }

    const id = `exp_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const cents = Math.round(amount * 100);
    const assetAccount = paymentMethod === 'cash' ? '1000' : '1010';
    const candidateStaffId = typeof body.logged_by_staff_id === 'string' && body.logged_by_staff_id
      ? body.logged_by_staff_id
      : c.get('actorId') || null;
    const validStaff = candidateStaffId
      ? await c.env.DB.prepare('SELECT id FROM staff WHERE id = ?').bind(candidateStaffId).first<{ id: string }>()
      : null;
    const stmts = [
      c.env.DB.prepare(
        'INSERT INTO expenses (id, category, description, amount, date, payment_method, logged_by_staff_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      ).bind(id, category, description, amount, date, paymentMethod, validStaff?.id ?? null, now),
      ...buildJournalStatements(c.env.DB, {
        referenceType: 'expense',
        referenceId: id,
        description: `${category}: ${description}`,
        entryDate: date,
        createdBy: c.get('actorId'),
        lines: [
          { accountCode: '5200', debitCents: cents, memo: category },
          { accountCode: assetAccount, creditCents: cents, memo: paymentMethod },
        ],
      }),
    ];
    await c.env.DB.batch(stmts);
    return c.json({ success: true, id }, 201);
  });

  app.get('/api/reconciliation', requireAuth(['admin', 'desk']), async (c) => {
    const date = c.req.query('date') || new Date().toISOString().slice(0, 10);
    const row = await c.env.DB.prepare('SELECT * FROM reconciliations WHERE date = ?').bind(date).first();
    return c.json({ data: row ?? null });
  });

  app.post('/api/reconciliation', requireAuth(['admin', 'desk']), async (c) => {
    const body = (await c.req.json()) as Record<string, unknown>;
    const date = String(body.date || new Date().toISOString().slice(0, 10));
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      `INSERT INTO reconciliations (date, opening_cash, expected_cash, expected_card, actual_cash, actual_card, notes, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(date) DO UPDATE SET
         opening_cash = excluded.opening_cash, expected_cash = excluded.expected_cash, expected_card = excluded.expected_card,
         actual_cash = excluded.actual_cash, actual_card = excluded.actual_card, notes = excluded.notes, updated_at = excluded.updated_at`,
    )
      .bind(
        date,
        Number(body.opening_cash || 0),
        Number(body.expected_cash || 0),
        Number(body.expected_card || 0),
        Number(body.actual_cash || 0),
        Number(body.actual_card || 0),
        String(body.notes || ''),
        now,
      )
      .run();
    return c.json({ success: true });
  });
}
