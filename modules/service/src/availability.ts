export interface StaffScheduleRule {
  staff_id: string;
  weekday: number; // 0=Sun..6=Sat
  start_time: string; // HH:MM
  end_time: string; // HH:MM
  is_off: number | boolean;
}

export interface StaffBreakRule {
  staff_id: string;
  weekday: number;
  start_time: string;
  end_time: string;
}

export interface AvailabilityException {
  target_type: 'business' | 'staff' | 'resource' | string;
  target_id: string;
  date_iso: string;
  is_closed: number | boolean;
  start_time?: string;
  end_time?: string;
  reason?: string;
}

export interface ExistingWindow {
  id?: string;
  staff_id: string | null;
  resource_id?: string | null;
  catalog_item_id?: string | null;
  start_at: string;
  end_at: string;
}

export interface ServiceConfigSpec {
  catalog_item_id: string;
  duration_minutes: number;
  buffer_before_minutes: number;
  buffer_after_minutes: number;
  min_notice_minutes: number;
  max_horizon_days: number;
  slot_granularity_minutes: number;
  requires_resource_id?: string | null;
}

export interface ComputedSlot {
  start_at: string;
  end_at: string;
  available: boolean;
  staff_ids: string[];
  resource_id: string | null;
  reason?: string;
}

/**
 * Returns timezone UTC offset in minutes for a YYYY-MM-DD HH:MM local wall time.
 */
export function getTimeZoneOffsetMinutes(dateIso: string, timeZone: string): number {
  if (!timeZone || timeZone === 'UTC') return 0;
  try {
    const probe = new Date(`${dateIso}T12:00:00.000Z`);
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).formatToParts(probe);
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value || 0);
    const localAsUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'));
    return Math.round((localAsUtc - probe.getTime()) / 60_000);
  } catch {
    return 0;
  }
}

export function localWallTimeToUtcMs(dateIso: string, hhmm: string, timeZone: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  const utcWall = Date.UTC(
    Number(dateIso.slice(0, 4)),
    Number(dateIso.slice(5, 7)) - 1,
    Number(dateIso.slice(8, 10)),
    h || 0,
    m || 0,
  );
  const offsetMin = getTimeZoneOffsetMinutes(dateIso, timeZone);
  return utcWall - offsetMin * 60_000;
}

function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

/**
 * Computes 5-minute bucket lock keys used in `service_slot_locks` for atomic D1 batch inserts.
 */
export function buildSlotLockKeys(
  scopes: { type: 'staff' | 'resource' | 'service'; id: string }[],
  startMs: number,
  endMs: number,
): string[] {
  const stepMs = 5 * 60_000;
  const firstBucket = Math.floor(startMs / stepMs);
  const lastBucket = Math.floor(Math.max(startMs, endMs - 1) / stepMs);
  const keys: string[] = [];
  for (const s of scopes) {
    if (!s.id) continue;
    for (let b = firstBucket; b <= lastBucket; b++) {
      keys.push(`${s.type}:${s.id}:${b}`);
    }
  }
  return keys;
}

export function computeAvailableSlots(input: {
  dateIso: string;
  nowIso?: string;
  timeZone?: string;
  enforceNoticeAndHorizon?: boolean;
  services: ServiceConfigSpec[];
  eligibleStaffIds: string[]; // empty array means unassigned/service-pool mode (default 09:00-18:00)
  requestedStaffId?: string | null;
  schedules: StaffScheduleRule[];
  breaks: StaffBreakRule[];
  exceptions: AvailabilityException[];
  existingBookings: ExistingWindow[];
  activeHolds: ExistingWindow[];
}): ComputedSlot[] {
  const tz = input.timeZone || 'UTC';
  const nowMs = input.nowIso ? new Date(input.nowIso).getTime() : Date.now();
  const weekday = new Date(`${input.dateIso}T12:00:00Z`).getUTCDay();

  const totalServiceMin = input.services.reduce((acc, s) => acc + Math.max(15, s.duration_minutes), 0);
  const bufferBefore = input.services[0]?.buffer_before_minutes ?? 0;
  const bufferAfter = input.services[input.services.length - 1]?.buffer_after_minutes ?? 0;
  const minNoticeMin = Math.max(0, ...input.services.map((s) => s.min_notice_minutes || 0));
  const maxHorizonDays = Math.min(...input.services.map((s) => s.max_horizon_days || 60));
  const granularityMin = Math.max(5, Math.min(120, input.services[0]?.slot_granularity_minutes || 60));
  const requiredResources = input.services
    .map((s) => s.requires_resource_id)
    .filter((id): id is string => Boolean(id));

  // Business-wide exception check
  const bizExc = input.exceptions.find((e) => e.target_type === 'business' && e.date_iso === input.dateIso);
  if (bizExc && Boolean(bizExc.is_closed)) {
    return [];
  }

  // Horizon check
  if (input.enforceNoticeAndHorizon && Number.isFinite(nowMs)) {
    const dayStartMs = localWallTimeToUtcMs(input.dateIso, '00:00', tz);
    if (dayStartMs > nowMs + maxHorizonDays * 86_400_000) {
      return [];
    }
  }

  const allOccupied = [...input.existingBookings, ...input.activeHolds];
  const candidateStaff =
    input.requestedStaffId
      ? [input.requestedStaffId]
      : input.eligibleStaffIds;

  // Determine daily open bounds across business/staff schedules
  const defaultOpen = '09:00';
  const defaultClose = '18:00';

  const getStaffWindow = (staffId: string | null): { startMin: number; endMin: number; breaks: [number, number][] } | null => {
    if (!staffId) {
      const startMin = bizExc?.start_time ? parseMinutes(bizExc.start_time) : parseMinutes(defaultOpen);
      const endMin = bizExc?.end_time ? parseMinutes(bizExc.end_time) : parseMinutes(defaultClose);
      return { startMin, endMin, breaks: [] };
    }

    const stExc = input.exceptions.find((e) => e.target_type === 'staff' && e.target_id === staffId && e.date_iso === input.dateIso);
    if (stExc && Boolean(stExc.is_closed)) return null;

    const rule = input.schedules.find((r) => r.staff_id === staffId && r.weekday === weekday);
    if (rule && Boolean(rule.is_off)) return null;

    const startStr = stExc?.start_time || rule?.start_time || bizExc?.start_time || defaultOpen;
    const endStr = stExc?.end_time || rule?.end_time || bizExc?.end_time || defaultClose;
    const startMin = parseMinutes(startStr);
    const endMin = parseMinutes(endStr);
    if (endMin <= startMin) return null;

    const staffBreaks = input.breaks
      .filter((b) => b.staff_id === staffId && b.weekday === weekday)
      .map((b) => [parseMinutes(b.start_time), parseMinutes(b.end_time)] as [number, number]);

    return { startMin, endMin, breaks: staffBreaks };
  };

  const staffTargets: (string | null)[] = candidateStaff.length > 0 ? candidateStaff : [null];
  const windows = new Map<string | null, { startMin: number; endMin: number; breaks: [number, number][] }>();
  let minStart = 24 * 60;
  let maxEnd = 0;

  for (const st of staffTargets) {
    const win = getStaffWindow(st);
    if (win) {
      windows.set(st, win);
      if (win.startMin < minStart) minStart = win.startMin;
      if (win.endMin > maxEnd) maxEnd = win.endMin;
    }
  }

  if (windows.size === 0 || maxEnd <= minStart) return [];

  const slots: ComputedSlot[] = [];

  for (let m = minStart; m + totalServiceMin <= maxEnd; m += granularityMin) {
    const hh = String(Math.floor(m / 60)).padStart(2, '0');
    const mm = String(m % 60).padStart(2, '0');
    const slotStartMs = localWallTimeToUtcMs(input.dateIso, `${hh}:${mm}`, tz);
    const slotEndMs = slotStartMs + totalServiceMin * 60_000;
    const blockStartMs = slotStartMs - bufferBefore * 60_000;
    const blockEndMs = slotEndMs + bufferAfter * 60_000;

    let noticeOk = true;
    if (input.enforceNoticeAndHorizon && minNoticeMin > 0 && slotStartMs < nowMs + minNoticeMin * 60_000) {
      noticeOk = false;
    }

    // Check required shared resources
    let resourceBlocked = false;
    for (const resId of requiredResources) {
      const resExc = input.exceptions.find((e) => e.target_type === 'resource' && e.target_id === resId && e.date_iso === input.dateIso);
      if (resExc && Boolean(resExc.is_closed)) {
        resourceBlocked = true;
        break;
      }
      const resConflict = allOccupied.some(
        (w) =>
          w.resource_id === resId &&
          new Date(w.start_at).getTime() < blockEndMs &&
          new Date(w.end_at).getTime() > blockStartMs,
      );
      if (resConflict) {
        resourceBlocked = true;
        break;
      }
    }

    const freeStaff: string[] = [];
    let available = false;

    if (noticeOk && !resourceBlocked) {
      for (const [stId, win] of windows.entries()) {
        if (m < win.startMin || m + totalServiceMin > win.endMin) continue;
        const hitsBreak = win.breaks.some(([bs, be]) => m < be && m + totalServiceMin > bs);
        if (hitsBreak) continue;

        const conflict = allOccupied.some((w) => {
          const wStart = new Date(w.start_at).getTime();
          const wEnd = new Date(w.end_at).getTime();
          if (!(wStart < blockEndMs && wEnd > blockStartMs)) return false;
          if (stId === null) {
            // Unassigned pool check: any booking blocks if no staff specified, or matches catalog item
            return w.staff_id === null || w.catalog_item_id === input.services[0]?.catalog_item_id;
          }
          return w.staff_id === stId;
        });

        if (!conflict) {
          available = true;
          if (stId) freeStaff.push(stId);
        }
      }
    }

    slots.push({
      start_at: new Date(slotStartMs).toISOString(),
      end_at: new Date(slotEndMs).toISOString(),
      available,
      staff_ids: freeStaff,
      resource_id: requiredResources[0] ?? null,
      ...(!available ? { reason: !noticeOk ? 'min_notice' : resourceBlocked ? 'resource_busy' : 'conflict' } : {}),
    });
  }

  return slots;
}
