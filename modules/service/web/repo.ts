import type { OfflineHooks } from '@chth/module-sdk';

export const SERVICE_OFFLINE_HOOKS: OfflineHooks = {
  cacheKeys: ['service.schedule', 'service.appointments'],
  outboxHandlers: ['service.appointments.create'],
};

async function reqJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  const data = (await res.json().catch(() => ({}))) as T & { message?: string };
  if (!res.ok) throw new Error((data as any)?.message || `HTTP ${res.status}`);
  return data;
}

export const serviceRepo = {
  getSettings: () => reqJson<{ data: Record<string, any>; calendar_system: 'persian' | 'gregorian' }>('/api/modules/service/settings'),
  saveSettings: (body: Record<string, unknown>) => reqJson<{ success: boolean }>('/api/modules/service/settings', { method: 'PUT', body: JSON.stringify(body) }),
  listStaff: () => reqJson<{ data: { id: string; name: string; role: string }[] }>('/api/modules/service/staff'),
  listResources: () => reqJson<{ data: { id: string; name_fa: string; name_en: string; resource_type: string; capacity: number }[] }>('/api/modules/service/resources'),
  createResource: (body: Record<string, unknown>) => reqJson<{ success: boolean; id: string }>('/api/modules/service/resources', { method: 'POST', body: JSON.stringify(body) }),
  listConfigs: () => reqJson<{ data: Record<string, any>[] }>('/api/modules/service/configs'),
  saveConfig: (catalogItemId: string, body: Record<string, unknown>) => reqJson<{ success: boolean }>(`/api/modules/service/configs/${encodeURIComponent(catalogItemId)}`, { method: 'PUT', body: JSON.stringify(body) }),
  listSchedules: () => reqJson<{ data: Record<string, any>[] }>('/api/modules/service/schedules'),
  saveSchedule: (body: Record<string, unknown>) => reqJson<{ success: boolean }>('/api/modules/service/schedules', { method: 'PUT', body: JSON.stringify(body) }),
  listBreaks: () => reqJson<{ data: Record<string, any>[] }>('/api/modules/service/breaks'),
  addBreak: (body: Record<string, unknown>) => reqJson<{ success: boolean; id: string }>('/api/modules/service/breaks', { method: 'POST', body: JSON.stringify(body) }),
  deleteBreak: (id: string) => reqJson<{ success: boolean }>(`/api/modules/service/breaks/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  listExceptions: () => reqJson<{ data: Record<string, any>[] }>('/api/modules/service/exceptions'),
  addException: (body: Record<string, unknown>) => reqJson<{ success: boolean; id: string }>('/api/modules/service/exceptions', { method: 'POST', body: JSON.stringify(body) }),
  deleteException: (id: string) => reqJson<{ success: boolean }>(`/api/modules/service/exceptions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getAvailability: (params: { serviceIds: string[]; date: string; staffId?: string; tz?: string }) => {
    const q = new URLSearchParams({
      catalog_item_id: params.serviceIds[0] || '',
      service_ids: params.serviceIds.join(','),
      date: params.date,
    });
    if (params.staffId) q.set('staff_id', params.staffId);
    if (params.tz) q.set('tz', params.tz);
    return reqJson<{ date: string; duration_minutes: number; slots: { start_at: string; end_at: string; available: boolean; staff_ids: string[] }[] }>(
      `/api/modules/service/availability?${q.toString()}`,
    );
  },
  createHold: (body: Record<string, unknown>) => reqJson<{ success: boolean; id: string; expires_at: string }>('/api/modules/service/holds', { method: 'POST', body: JSON.stringify(body) }),
  releaseHold: (id: string) => reqJson<{ success: boolean }>(`/api/modules/service/holds/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  bookAppointment: (body: Record<string, unknown>) =>
    reqJson<{ success: boolean; id: string; start_at: string; end_at: string; manage_token: string; manage_url: string; ics_url: string }>(
      '/api/modules/service/appointments',
      { method: 'POST', body: JSON.stringify(body) },
    ),
  listAppointments: (date?: string) =>
    reqJson<{ data: Record<string, any>[] }>(`/api/modules/service/appointments${date ? `?date=${encodeURIComponent(date)}` : ''}`),
  patchAppointment: (id: string, body: Record<string, unknown>) =>
    reqJson<{ success: boolean }>(`/api/modules/service/appointments/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(body) }),
  getManageBooking: (token: string) => reqJson<Record<string, any>>(`/api/modules/service/manage/${encodeURIComponent(token)}`),
  rescheduleManage: (token: string, start_at: string) =>
    reqJson<{ success: boolean }>(`/api/modules/service/manage/${encodeURIComponent(token)}/reschedule`, { method: 'POST', body: JSON.stringify({ start_at }) }),
  cancelManage: (token: string, reason = '') =>
    reqJson<{ success: boolean }>(`/api/modules/service/manage/${encodeURIComponent(token)}/cancel`, { method: 'POST', body: JSON.stringify({ reason }) }),
  listWaitlist: () => reqJson<{ data: Record<string, any>[] }>('/api/modules/service/waitlist'),
  joinWaitlist: (body: Record<string, unknown>) => reqJson<{ success: boolean; id: string }>('/api/modules/service/waitlist', { method: 'POST', body: JSON.stringify(body) }),
  listClassSeries: () => reqJson<{ data: Record<string, any>[] }>('/api/modules/service/classes/series'),
  createClassSeries: (body: Record<string, unknown>) => reqJson<{ success: boolean; id: string }>('/api/modules/service/classes/series', { method: 'POST', body: JSON.stringify(body) }),
  listClassSessions: () => reqJson<{ data: Record<string, any>[] }>('/api/modules/service/classes/sessions'),
  createClassSession: (body: Record<string, unknown>) => reqJson<{ success: boolean; id: string }>('/api/modules/service/classes/sessions', { method: 'POST', body: JSON.stringify(body) }),
  enrollClassSession: (sessionId: string, body: Record<string, unknown>) =>
    reqJson<{ success: boolean; id: string }>(`/api/modules/service/classes/sessions/${encodeURIComponent(sessionId)}/enroll`, { method: 'POST', body: JSON.stringify(body) }),
  listPacks: () => reqJson<{ data: Record<string, any>[] }>('/api/modules/service/packs'),
  createPack: (body: Record<string, unknown>) => reqJson<{ success: boolean; id: string }>('/api/modules/service/packs', { method: 'POST', body: JSON.stringify(body) }),
  getReports: () => reqJson<{ summary: Record<string, number>; by_service: Record<string, any>[] }>('/api/modules/service/reports'),
};
