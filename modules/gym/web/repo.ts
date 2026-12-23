import type { OfflineHooks } from '@chth/module-sdk';

export const GYM_OFFLINE_HOOKS: OfflineHooks = {
  cacheKeys: ['gym.exercises', 'gym.programs', 'gym.memberships', 'gym.attendance', 'gym.equipment'],
  outboxHandlers: ['gym.checkins.write', 'gym.sessions.write', 'gym.attendance.checkout'],
};

async function reqJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  const data = (await res.json().catch(() => ({}))) as T & { message?: string; reason?: string };
  if (!res.ok) {
    const err = new Error(data?.message || data?.reason || `HTTP ${res.status}`) as Error & { status?: number; reason?: string };
    err.status = res.status;
    err.reason = data?.reason;
    throw err;
  }
  return data;
}

export const gymRepo = {
  // Plans & memberships
  listPlans: (all = false) =>
    reqJson<{ data: Record<string, any>[]; currency: string }>(`/api/modules/gym/plans${all ? '?all=1' : ''}`),
  createPlan: (body: { name: string; description?: string; price_toman: number; duration_days: number; session_limit?: number | null }) =>
    reqJson<{ success: boolean; id: string }>('/api/modules/gym/plans', { method: 'POST', body: JSON.stringify(body) }),
  listMemberships: (status?: string) =>
    reqJson<{ data: Record<string, any>[] }>(`/api/modules/gym/memberships${status ? `?status=${encodeURIComponent(status)}` : ''}`),
  createMembership: (body: { customer_id: string; plan_id: string; external_payment_ref?: string; notes?: string }) =>
    reqJson<{ success: boolean; id: string; checkin_code: string; expires_at: string }>('/api/modules/gym/memberships', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  freezeMembership: (id: string, reason = '') =>
    reqJson<{ success: boolean; status: string }>(`/api/modules/gym/memberships/${encodeURIComponent(id)}/freeze`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  unfreezeMembership: (id: string) =>
    reqJson<{ success: boolean; status: string; expires_at: string }>(`/api/modules/gym/memberships/${encodeURIComponent(id)}/unfreeze`, {
      method: 'POST',
      body: JSON.stringify({}),
    }),
  extendMembership: (id: string, days = 30) =>
    reqJson<{ success: boolean; expires_at: string }>(`/api/modules/gym/memberships/${encodeURIComponent(id)}/extend`, {
      method: 'POST',
      body: JSON.stringify({ days }),
    }),
  remindExpiring: (days = 7) =>
    reqJson<{ success: boolean; count: number; data: Record<string, any>[] }>('/api/modules/gym/memberships/remind-expiring', {
      method: 'POST',
      body: JSON.stringify({ days }),
    }),

  // Customers (core CRM)
  listCustomers: () => reqJson<{ data: Record<string, any>[] }>('/api/customers'),

  // Settings
  getSettings: () => reqJson<{ data: Record<string, any> }>('/api/modules/gym/settings'),
  saveSettings: (body: {
    max_capacity: number;
    anti_passback_minutes: number;
    nutrition_lite_enabled: boolean;
    leaderboard_enabled: boolean;
  }) => reqJson<{ success: boolean; data: Record<string, any> }>('/api/modules/gym/settings', { method: 'PUT', body: JSON.stringify(body) }),

  // Check-in / attendance
  checkIn: (body: { identifier?: string; customer_id?: string; method?: string; notes?: string }) =>
    reqJson<{
      success: boolean;
      id: string;
      customer_id: string;
      streak: number;
      remaining_sessions: number | null;
      capacity: { active: number; max: number };
    }>('/api/modules/gym/checkin', { method: 'POST', body: JSON.stringify(body) }),
  checkOut: (body: { customer_id?: string; attendance_id?: string; identifier?: string }) =>
    reqJson<{ success: boolean; capacity?: { active: number; max: number } }>('/api/modules/gym/checkout', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  listAttendance: (customerId?: string) =>
    reqJson<{
      data: Record<string, any>[];
      capacity: { active: number; max: number };
      streak?: number;
    }>(`/api/modules/gym/attendance${customerId ? `?customer_id=${encodeURIComponent(customerId)}` : ''}`),

  // Classes (reuses modules/service)
  listClasses: () =>
    reqJson<{
      classes: Record<string, any>[];
      schedules: Record<string, any>[];
      booking_path: string;
      currency: string;
    }>('/api/modules/gym/classes'),

  // Exercises & programs
  listExercises: () => reqJson<{ data: Record<string, any>[] }>('/api/modules/gym/exercises'),
  createExercise: (body: { name: string; muscle_group: string; equipment: string; instructions?: string }) =>
    reqJson<{ success: boolean; id: string }>('/api/modules/gym/exercises', { method: 'POST', body: JSON.stringify(body) }),
  deleteExercise: (id: string) =>
    reqJson<{ success: boolean }>(`/api/modules/gym/exercises/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  listPrograms: () => reqJson<{ programs: Record<string, any>[]; exercises: Record<string, any>[] }>('/api/modules/gym/programs'),
  createProgram: (body: { title: string; goal: string; difficulty: string; weeks: number; is_public?: boolean }) =>
    reqJson<{ success: boolean; id: string }>('/api/modules/gym/programs', { method: 'POST', body: JSON.stringify(body) }),

  // Coach tools & progress
  listAssignments: () => reqJson<{ data: Record<string, any>[] }>('/api/modules/gym/assignments'),
  assignProgram: (body: { customer_id: string; program_id: string; notes?: string }) =>
    reqJson<{ success: boolean; id: string; share_token: string; share_path: string }>('/api/modules/gym/assignments', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getSharedRoutine: (token: string) =>
    reqJson<{ data: Record<string, any> }>(`/api/modules/gym/shared/${encodeURIComponent(token)}`),
  listComments: (customerId?: string) =>
    reqJson<{ data: Record<string, any>[] }>(`/api/modules/gym/comments${customerId ? `?customer_id=${encodeURIComponent(customerId)}` : ''}`),
  addComment: (body: { customer_id: string; body: string }) =>
    reqJson<{ success: boolean; id: string }>('/api/modules/gym/comments', { method: 'POST', body: JSON.stringify(body) }),
  recordMetrics: (body: { customer_id: string; weight_kg?: number; body_fat_pct?: number }) =>
    reqJson<{ success: boolean; id: string }>('/api/modules/gym/metrics', { method: 'POST', body: JSON.stringify(body) }),
  listPhotos: (customerId?: string) =>
    reqJson<{ data: Record<string, any>[] }>(`/api/modules/gym/photos${customerId ? `?customer_id=${encodeURIComponent(customerId)}` : ''}`),
  addPhoto: (body: { customer_id: string; caption?: string; content_type?: string; data_url?: string }) =>
    reqJson<{ success: boolean; id: string; signed_url: string }>('/api/modules/gym/photos', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getProgress: (customerId: string) =>
    reqJson<{
      customer: Record<string, any> | null;
      streak: number;
      total_checkins: number;
      total_workouts: number;
      pr_count: number;
      metrics: Record<string, any>[];
      goals: Record<string, any>[];
      badges: { id: string; label: { fa: string; en: string }; earned: boolean }[];
      recap: {
        title: string;
        dateLabel: string;
        totalSets: number;
        totalVolumeKg: number;
        exercises: { name: string; sets: number }[];
        muscles: Record<string, number>;
      };
    }>(`/api/modules/gym/progress/${encodeURIComponent(customerId)}`),
  getLeaderboard: () => reqJson<{ enabled: boolean; data: Record<string, any>[] }>('/api/modules/gym/leaderboard'),

  // Equipment & maintenance
  listEquipment: () => reqJson<{ data: Record<string, any>[] }>('/api/modules/gym/equipment'),
  createEquipment: (body: { name: string; zone?: string; status?: string; notes?: string }) =>
    reqJson<{ success: boolean; id: string }>('/api/modules/gym/equipment', { method: 'POST', body: JSON.stringify(body) }),
  listMaintenance: () => reqJson<{ data: Record<string, any>[] }>('/api/modules/gym/maintenance'),
  reportMaintenance: (body: { equipment_id: string; issue: string }) =>
    reqJson<{ success: boolean; id: string }>('/api/modules/gym/maintenance', { method: 'POST', body: JSON.stringify(body) }),
  updateMaintenance: (id: string, status: 'open' | 'in_progress' | 'resolved') =>
    reqJson<{ success: boolean }>(`/api/modules/gym/maintenance/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    }),
};
