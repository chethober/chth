function toIcsUtc(iso: string): string {
  const d = new Date(iso);
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function escapeIcsText(s: string): string {
  return String(s || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

export function buildBookingIcs(input: {
  id: string;
  summary: string;
  description?: string;
  location?: string;
  startAt: string;
  endAt: string;
  url?: string;
}): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//CHTH//Service Booking//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${input.id}@chth.app`,
    `DTSTAMP:${toIcsUtc(new Date().toISOString())}`,
    `DTSTART:${toIcsUtc(input.startAt)}`,
    `DTEND:${toIcsUtc(input.endAt)}`,
    `SUMMARY:${escapeIcsText(input.summary)}`,
    input.description ? `DESCRIPTION:${escapeIcsText(input.description)}` : '',
    input.location ? `LOCATION:${escapeIcsText(input.location)}` : '',
    input.url ? `URL:${input.url}` : '',
    'END:VEVENT',
    'END:VCALENDAR',
  ].filter(Boolean);
  return `${lines.join('\r\n')}\r\n`;
}

export function buildCalendarDeepLinks(input: {
  summary: string;
  description?: string;
  location?: string;
  startAt: string;
  endAt: string;
}): { google: string; outlook: string } {
  const google = new URL('https://calendar.google.com/calendar/render');
  google.searchParams.set('action', 'TEMPLATE');
  google.searchParams.set('text', input.summary);
  google.searchParams.set('dates', `${toIcsUtc(input.startAt)}/${toIcsUtc(input.endAt)}`);
  if (input.description) google.searchParams.set('details', input.description);
  if (input.location) google.searchParams.set('location', input.location);

  const outlook = new URL('https://outlook.live.com/calendar/0/deeplink/compose');
  outlook.searchParams.set('path', '/calendar/action/compose');
  outlook.searchParams.set('rru', 'addevent');
  outlook.searchParams.set('subject', input.summary);
  outlook.searchParams.set('startdt', input.startAt);
  outlook.searchParams.set('enddt', input.endAt);
  if (input.description) outlook.searchParams.set('body', input.description);
  if (input.location) outlook.searchParams.set('location', input.location);

  return { google: google.toString(), outlook: outlook.toString() };
}
