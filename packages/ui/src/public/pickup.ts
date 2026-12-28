export type PickupHour = {
  weekday: number;
  open_time?: string | null;
  close_time?: string | null;
  is_closed?: number | boolean | null;
};

function minutesOf(value: string | null | undefined, fallback: number): number {
  const [h, m] = String(value || '').split(':').map(Number);
  if (!Number.isFinite(h)) return fallback;
  return (h || 0) * 60 + (m || 0);
}

function clock(total: number): string {
  const wrapped = ((total % (24 * 60)) + 24 * 60) % (24 * 60);
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** ASAP plus 15-minute pickup slots inside today's opening hours. */
export function buildPickupSlots(
  hours: readonly PickupHour[] | undefined,
  now = new Date(),
  prepMinutes = 15,
  stepMinutes = 15,
): string[] {
  const weekday = now.getDay();
  const today = hours?.find((row) => Number(row.weekday) === weekday);
  if (today && Number(today.is_closed)) return [];
  const openMinutes = minutesOf(today?.open_time, 8 * 60);
  const closeMinutes = minutesOf(today?.close_time, 23 * 60);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const start = Math.max(openMinutes, Math.ceil((nowMinutes + Math.max(5, prepMinutes)) / stepMinutes) * stepMinutes);
  const end = closeMinutes < openMinutes ? 23 * 60 + 45 : closeMinutes;
  const out: string[] = [];
  for (let minute = start; minute <= end; minute += stepMinutes) out.push(clock(minute));
  return out;
}

export function pickupAtIso(slot: string, now = new Date()): string | null {
  if (!slot) return null;
  const [h, m] = slot.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  const next = new Date(now);
  next.setHours(h, m, 0, 0);
  return next.toISOString();
}
