import type { Hono } from 'hono';
import type { TenantEnv } from '../env.ts';
import { buildJournalStatements } from './accounting.ts';
import { requireAuth } from './auth.ts';

export function registerHrRoutes(app: Hono<TenantEnv>) {
  app.get('/api/staff', requireAuth(['admin', 'desk']), async (c) => {
    const isAdmin = c.get('surface') === 'admin';
    const { results } = await c.env.DB.prepare(
      isAdmin
        ? 'SELECT * FROM staff ORDER BY name ASC'
        : 'SELECT id, name, role, role_scope, status, bookable_services_json FROM staff ORDER BY name ASC',
    ).all();
    return c.json({ data: results ?? [] });
  });

  app.post('/api/staff', requireAuth(['admin']), async (c) => {
    const body = (await c.req.json()) as Record<string, unknown>;
    const name = String(body.name || '').trim();
    if (!name) return c.json({ success: false, message: 'Staff name required.' }, 400);
    const id = `stf_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      `INSERT INTO staff (id, chth_user_id, name, email, role, role_scope, pin, hourly_rate, base_salary, commission_type, commission_rate, bookable_services_json, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
    )
      .bind(
        id,
        body.chth_user_id ?? null,
        name,
        body.email ? String(body.email) : null,
        String(body.role || 'Staff'),
        body.role_scope === 'admin' ? 'admin' : 'desk',
        String(body.pin || Math.floor(1000 + Math.random() * 9000)),
        Number(body.hourly_rate || 0),
        Number(body.base_salary || 0),
        ['none', 'percent_revenue', 'percent_margin', 'fixed_per_item'].includes(String(body.commission_type))
          ? String(body.commission_type)
          : 'none',
        Number(body.commission_rate || 0),
        JSON.stringify(Array.isArray(body.bookable_services) ? body.bookable_services : []),
        now,
      )
      .run();
    return c.json({ success: true, id }, 201);
  });

  app.put('/api/staff/:id', requireAuth(['admin']), async (c) => {
    const id = c.req.param('id');
    const body = (await c.req.json()) as Record<string, unknown>;
    const updates: [string, unknown][] = [];
    if ('name' in body) {
      const name = String(body.name || '').trim();
      if (!name) return c.json({ success: false, message: 'Staff name required.' }, 400);
      updates.push(['name', name]);
    }
    if ('email' in body) updates.push(['email', body.email ? String(body.email).trim() : null]);
    if ('role' in body) updates.push(['role', String(body.role || 'Staff').trim()]);
    if ('role_scope' in body) updates.push(['role_scope', body.role_scope === 'admin' ? 'admin' : 'desk']);
    if ('pin' in body && String(body.pin || '').trim() !== '') {
      const pin = String(body.pin).trim();
      if (!/^\d{4,8}$/.test(pin)) {
        return c.json({ success: false, message: 'PIN must be 4 to 8 digits.' }, 400);
      }
      updates.push(['pin', pin]);
    }
    if ('hourly_rate' in body) updates.push(['hourly_rate', Math.max(0, Number(body.hourly_rate || 0))]);
    if ('base_salary' in body) updates.push(['base_salary', Math.max(0, Number(body.base_salary || 0))]);
    if ('commission_type' in body) {
      const ct = ['none', 'percent_revenue', 'percent_margin', 'fixed_per_item'].includes(String(body.commission_type))
        ? String(body.commission_type)
        : 'none';
      updates.push(['commission_type', ct]);
    }
    if ('commission_rate' in body) updates.push(['commission_rate', Math.max(0, Number(body.commission_rate || 0))]);
    if ('status' in body) updates.push(['status', body.status === 'inactive' ? 'inactive' : 'active']);
    if (!updates.length) return c.json({ success: false, message: 'No updatable fields provided.' }, 400);
    await c.env.DB.prepare(`UPDATE staff SET ${updates.map(([k]) => `${k} = ?`).join(', ')} WHERE id = ?`)
      .bind(...updates.map(([, v]) => v), id)
      .run();
    return c.json({ success: true });
  });

  app.delete('/api/staff/:id', requireAuth(['admin']), async (c) => {
    await c.env.DB.prepare('DELETE FROM staff WHERE id = ?').bind(c.req.param('id')).run();
    return c.json({ success: true });
  });

  app.post('/api/staff/clock-in', requireAuth(['admin', 'desk']), async (c) => {
    const body = (await c.req.json()) as { staff_id?: string; notes?: string };
    const staffId = String(body.staff_id || '');
    const staff = await c.env.DB.prepare('SELECT id FROM staff WHERE id = ?').bind(staffId).first();
    if (!staff) return c.json({ success: false, message: 'Staff not found.' }, 404);
    const activeShift = await c.env.DB.prepare('SELECT id FROM shifts WHERE staff_id = ? AND clock_out IS NULL LIMIT 1')
      .bind(staffId)
      .first();
    if (activeShift) {
      return c.json({ success: false, message: 'Staff already clocked in.' }, 409);
    }
    const id = `shf_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      'INSERT INTO shifts (id, staff_id, clock_in, notes, created_at) VALUES (?, ?, ?, ?, ?)',
    )
      .bind(id, staffId, now, String(body.notes || ''), now)
      .run();
    return c.json({ success: true, id, clock_in: now }, 201);
  });

  app.post('/api/staff/clock-out', requireAuth(['admin', 'desk']), async (c) => {
    const body = (await c.req.json()) as { staff_id?: string; shift_id?: string };
    const shift = body.shift_id
      ? await c.env.DB.prepare('SELECT * FROM shifts WHERE id = ? AND clock_out IS NULL').bind(body.shift_id).first<Record<string, any>>()
      : await c.env.DB.prepare('SELECT * FROM shifts WHERE staff_id = ? AND clock_out IS NULL ORDER BY clock_in DESC LIMIT 1').bind(String(body.staff_id || '')).first<Record<string, any>>();
    if (!shift) return c.json({ success: false, message: 'No active shift found.' }, 404);

    const staff = await c.env.DB.prepare('SELECT hourly_rate FROM staff WHERE id = ?').bind(shift.staff_id).first<{ hourly_rate: number }>();
    const out = new Date();
    const hours = Math.max(0, Number(((out.getTime() - new Date(shift.clock_in).getTime()) / 3_600_000).toFixed(2)));
    const pay = Number((hours * Number(staff?.hourly_rate || 0)).toFixed(2));
    await c.env.DB.prepare('UPDATE shifts SET clock_out = ?, total_hours = ?, total_pay = ? WHERE id = ?')
      .bind(out.toISOString(), hours, pay, shift.id)
      .run();
    return c.json({ success: true, total_hours: hours, total_pay: pay });
  });

  app.get('/api/staff/shifts', requireAuth(['admin', 'desk']), async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM shifts ORDER BY clock_in DESC LIMIT 200').all();
    return c.json({ data: results ?? [] });
  });

  // Commission-based Payroll Runs
  app.get('/api/payroll/runs', requireAuth(['admin']), async (c) => {
    const runs = (await c.env.DB.prepare('SELECT * FROM payroll_runs ORDER BY created_at DESC LIMIT 50').all()).results ?? [];
    const lines = (await c.env.DB.prepare('SELECT * FROM payroll_lines ORDER BY id DESC LIMIT 300').all()).results ?? [];
    return c.json({ runs, lines });
  });

  app.post('/api/payroll/runs', requireAuth(['admin']), async (c) => {
    const body = (await c.req.json()) as { period_start?: string; period_end?: string; post_to_ledger?: boolean };
    const periodStart = body.period_start || new Date(Date.now() - 14 * 86400_000).toISOString().slice(0, 10);
    const periodEnd = body.period_end || new Date().toISOString().slice(0, 10);
    const runId = `pay_${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    const staffList = (await c.env.DB.prepare("SELECT * FROM staff WHERE status = 'active'").all<Record<string, any>>()).results ?? [];
    const lineStmts: D1PreparedStatement[] = [];
    let totalGrossCents = 0;

    for (const s of staffList) {
      const shiftAgg = await c.env.DB.prepare(
        'SELECT COALESCE(SUM(total_hours), 0) AS hrs, COALESCE(SUM(total_pay), 0) AS pay FROM shifts WHERE staff_id = ? AND clock_in >= ? AND clock_in <= ?',
      )
        .bind(s.id, `${periodStart}T00:00:00.000Z`, `${periodEnd}T23:59:59.999Z`)
        .first<{ hrs: number; pay: number }>();

      const itemAgg = await c.env.DB.prepare(
        `SELECT oi.quantity, oi.item_total, COALESCE(ci.cost_price, 0) AS cost_price
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         LEFT JOIN catalog_items ci ON ci.id = oi.catalog_item_id
         WHERE oi.assigned_staff_id = ? AND o.status != 'cancelled' AND o.created_at >= ? AND o.created_at <= ?`,
      )
        .bind(s.id, `${periodStart}T00:00:00.000Z`, `${periodEnd}T23:59:59.999Z`)
        .all<{ quantity: number; item_total: number; cost_price: number }>();

      let commissionCents = 0;
      const rate = Number(s.commission_rate || 0);
      for (const row of itemAgg.results ?? []) {
        if (s.commission_type === 'percent_revenue') {
          commissionCents += Math.round(row.item_total * 100 * (rate / 100));
        } else if (s.commission_type === 'percent_margin') {
          const margin = Math.max(0, row.item_total - row.cost_price * row.quantity);
          commissionCents += Math.round(margin * 100 * (rate / 100));
        } else if (s.commission_type === 'fixed_per_item') {
          commissionCents += Math.round(row.quantity * rate * 100);
        }
      }

      const hourlyPayCents = Math.round(Number(shiftAgg?.pay || 0) * 100);
      const baseSalaryCents = Math.round(Number(s.base_salary || 0) * 100);
      const netPayCents = hourlyPayCents + baseSalaryCents + commissionCents;
      totalGrossCents += netPayCents;

      lineStmts.push(
        c.env.DB.prepare(
          `INSERT INTO payroll_lines (id, payroll_run_id, staff_id, hours_worked, hourly_pay_cents, base_salary_cents, commission_cents, tips_cents, deductions_cents, net_pay_cents)
           VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?)`,
        ).bind(
          `pl_${crypto.randomUUID()}`,
          runId,
          s.id,
          Number(shiftAgg?.hrs || 0),
          hourlyPayCents,
          baseSalaryCents,
          commissionCents,
          netPayCents,
        ),
      );
    }

    const stmts: D1PreparedStatement[] = [
      c.env.DB.prepare(
        "INSERT INTO payroll_runs (id, period_start, period_end, status, total_gross_cents, created_at) VALUES (?, ?, ?, 'approved', ?, ?)",
      ).bind(runId, periodStart, periodEnd, totalGrossCents, now),
      ...lineStmts,
    ];

    if (body.post_to_ledger && totalGrossCents > 0) {
      stmts.push(
        ...buildJournalStatements(c.env.DB, {
          referenceType: 'payroll',
          referenceId: runId,
          description: `Payroll run ${periodStart}..${periodEnd}`,
          entryDate: periodEnd,
          createdBy: c.get('actorId'),
          lines: [
            { accountCode: '5100', debitCents: totalGrossCents, memo: 'Gross payroll + commissions' },
            { accountCode: '1010', creditCents: totalGrossCents, memo: 'Bank payout' },
          ],
        }),
      );
    }

    await c.env.DB.batch(stmts);
    return c.json({ success: true, id: runId, total_gross_cents: totalGrossCents }, 201);
  });

  // Tasks checklist
  app.get('/api/tasks', requireAuth(['admin', 'desk']), async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM tasks ORDER BY created_at DESC LIMIT 200').all();
    return c.json({ data: results ?? [] });
  });

  app.post('/api/tasks', requireAuth(['admin', 'desk']), async (c) => {
    const body = (await c.req.json()) as Record<string, unknown>;
    const title = String(body.title || '').trim();
    if (!title) return c.json({ success: false, message: 'Task title required.' }, 400);
    const id = `tsk_${crypto.randomUUID()}`;
    await c.env.DB.prepare(
      "INSERT INTO tasks (id, title, description, category, priority, status, assigned_staff_id, due_date, created_at) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?)",
    )
      .bind(
        id,
        title,
        String(body.description || ''),
        String(body.category || 'Opening'),
        String(body.priority || 'medium'),
        body.assigned_staff_id ?? null,
        String(body.due_date || ''),
        new Date().toISOString(),
      )
      .run();
    return c.json({ success: true, id }, 201);
  });

  app.put('/api/tasks/:id/status', requireAuth(['admin', 'desk']), async (c) => {
    const body = (await c.req.json()) as { status?: string };
    const status = String(body.status || 'completed');
    const completedAt = status === 'completed' ? new Date().toISOString() : null;
    await c.env.DB.prepare('UPDATE tasks SET status = ?, completed_at = ? WHERE id = ?')
      .bind(status, completedAt, c.req.param('id'))
      .run();
    return c.json({ success: true });
  });

  app.put('/api/tasks/:id', requireAuth(['admin', 'desk']), async (c) => {
    const id = c.req.param('id');
    const body = (await c.req.json()) as Record<string, unknown>;
    const updates: [string, unknown][] = [];
    if ('title' in body) {
      const title = String(body.title || '').trim();
      if (!title) return c.json({ success: false, message: 'Task title required.' }, 400);
      updates.push(['title', title]);
    }
    if ('description' in body) updates.push(['description', String(body.description || '')]);
    if ('category' in body) updates.push(['category', String(body.category || 'Opening')]);
    if ('priority' in body) updates.push(['priority', String(body.priority || 'medium')]);
    if ('assigned_staff_id' in body) updates.push(['assigned_staff_id', body.assigned_staff_id ?? null]);
    if ('due_date' in body) updates.push(['due_date', String(body.due_date || '')]);
    if ('status' in body) {
      const status = String(body.status || 'pending');
      updates.push(['status', status]);
      updates.push(['completed_at', status === 'completed' ? new Date().toISOString() : null]);
    }
    if (!updates.length) return c.json({ success: false, message: 'No updatable fields provided.' }, 400);
    await c.env.DB.prepare(`UPDATE tasks SET ${updates.map(([k]) => `${k} = ?`).join(', ')} WHERE id = ?`)
      .bind(...updates.map(([, v]) => v), id)
      .run();
    return c.json({ success: true });
  });

  app.delete('/api/tasks/:id', requireAuth(['admin', 'desk']), async (c) => {
    await c.env.DB.prepare('DELETE FROM tasks WHERE id = ?').bind(c.req.param('id')).run();
    return c.json({ success: true });
  });
}
