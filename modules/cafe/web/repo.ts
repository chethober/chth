import type { OfflineHooks } from '@chth/module-sdk';

export const CAFE_OFFLINE_HOOKS: OfflineHooks = {
  cacheKeys: ['cafe.tables', 'cafe.kds', 'cafe.menu', 'cafe.branches'],
  outboxHandlers: ['cafe.kds.status', 'cafe.items.toggle86', 'cafe.tables.call'],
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

export const cafeRepo = {
  getMenu: (branchId = 'main', q = '') => {
    const params = new URLSearchParams();
    params.set('branch_id', branchId);
    if (q) params.set('q', q);
    return reqJson<{
      branches: Record<string, any>[];
      categories: Record<string, any>[];
      items: Record<string, any>[];
      variants?: Record<string, any>[];
      promotions?: Record<string, any>[];
      hours?: Record<string, any>[];
      settings?: Record<string, any> | null;
    }>(`/api/modules/cafe/menu?${params.toString()}`);
  },
  getSlots: (branchId = 'main') => reqJson<{ slots: string[] }>(`/api/modules/cafe/slots?branch_id=${encodeURIComponent(branchId)}`),
  requestOtp: (phone: string) =>
    reqJson<{ success: boolean; dev_code?: string }>('/api/modules/cafe/auth/otp/request', {
      method: 'POST',
      body: JSON.stringify({ phone }),
    }),
  verifyOtp: (phone: string, code: string, name?: string) =>
    reqJson<{ success: boolean; member: Record<string, any> }>('/api/modules/cafe/auth/otp/verify', {
      method: 'POST',
      body: JSON.stringify({ phone, code, name }),
    }),
  placeOrder: (body: Record<string, unknown>) =>
    reqJson<{
      success: boolean;
      id: string;
      order_number: string;
      tracking_code: string;
      total_amount: number;
      discount_amount?: number;
      delivery_fee?: number;
      currency?: string;
    }>('/api/modules/cafe/orders', { method: 'POST', body: JSON.stringify(body) }),
  trackOrder: (code: string) =>
    reqJson<{ order: Record<string, any>; items: Record<string, any>[]; tickets: Record<string, any>[] }>(
      `/api/modules/cafe/orders/track/${encodeURIComponent(code)}`,
    ),
  callTable: (tableId: string, callType: 'waiter' | 'bill', note = '') =>
    reqJson<{ success: boolean; id: string }>(`/api/modules/cafe/tables/${encodeURIComponent(tableId)}/call`, {
      method: 'POST',
      body: JSON.stringify({ call_type: callType, note }),
    }),
  submitReview: (body: Record<string, unknown>) =>
    reqJson<{ success: boolean; id: string; low_rating_alerted: boolean }>('/api/modules/cafe/reviews', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  listTables: () => reqJson<{ data: Record<string, any>[] }>('/api/modules/cafe/tables'),
  createTable: (body: { label: string; zone?: string; seats?: number }) =>
    reqJson<{ success: boolean; id: string; qr_code_slug: string }>('/api/modules/cafe/tables', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  listTableCalls: () => reqJson<{ data: Record<string, any>[] }>('/api/modules/cafe/tables/calls'),
  updateTableCall: (id: string, status: string) =>
    reqJson<{ success: boolean }>(`/api/modules/cafe/tables/calls/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    }),
  listKds: (station = 'all') =>
    reqJson<{ data: Record<string, any>[] }>(`/api/modules/cafe/kds?station=${encodeURIComponent(station)}`),
  updateKdsStatus: (id: string, status: string) =>
    reqJson<{ success: boolean }>(`/api/modules/cafe/kds/${encodeURIComponent(id)}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    }),
  fireCourse: (id: string, courseNo = 1) =>
    reqJson<{ success: boolean }>(`/api/modules/cafe/kds/${encodeURIComponent(id)}/fire`, {
      method: 'POST',
      body: JSON.stringify({ course_no: courseNo }),
    }),
  toggle86: (itemId: string, branchId = 'main', isSoldOut?: boolean) =>
    reqJson<{ success: boolean; is_sold_out: boolean }>(`/api/modules/cafe/items/${encodeURIComponent(itemId)}/toggle-86`, {
      method: 'POST',
      body: JSON.stringify({ branch_id: branchId, ...(isSoldOut !== undefined ? { is_sold_out: isSoldOut } : {}) }),
    }),
  updateCatalogItem: (itemId: string, body: Record<string, unknown>) =>
    reqJson<{ success: boolean }>(`/api/catalog/items/${encodeURIComponent(itemId)}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  listPromotions: () => reqJson<{ data: Record<string, any>[] }>('/api/promotions'),
  createPromotion: (body: Record<string, unknown>) =>
    reqJson<{ success: boolean; id: string }>('/api/promotions', { method: 'POST', body: JSON.stringify(body) }),
  updatePromotion: (id: string, body: Record<string, unknown>) =>
    reqJson<{ success: boolean }>(`/api/promotions/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(body) }),
  deletePromotion: (id: string) =>
    reqJson<{ success: boolean }>(`/api/promotions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getSettings: () => reqJson<{ data: Record<string, any> | null }>('/api/settings'),
  saveSettings: (body: Record<string, unknown>) =>
    reqJson<{ success: boolean }>('/api/settings', { method: 'PUT', body: JSON.stringify(body) }),
  getBranding: (lang: 'fa' | 'en' = 'fa') =>
    reqJson<{ profile: Record<string, any> | null; hours: Record<string, any>[] }>(`/api/branding?lang=${lang}`),
  saveBranding: (body: Record<string, unknown>) =>
    reqJson<{ success: boolean }>('/api/branding', { method: 'PUT', body: JSON.stringify(body) }),
  listStock: () => reqJson<{ data: Record<string, any>[] }>('/api/modules/inventory/stock'),
  listSuppliers: () => reqJson<{ data: Record<string, any>[] }>('/api/modules/inventory/suppliers'),
  listPurchaseOrders: () => reqJson<{ data: Record<string, any>[]; lines: Record<string, any>[] }>('/api/modules/inventory/purchase-orders'),
  createPurchaseOrder: (body: Record<string, unknown>) =>
    reqJson<{ success: boolean; id: string }>('/api/modules/inventory/purchase-orders', { method: 'POST', body: JSON.stringify(body) }),
  updatePurchaseOrderStatus: (id: string, status: string) =>
    reqJson<{ success: boolean }>(`/api/modules/inventory/purchase-orders/${encodeURIComponent(id)}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    }),
  listBranches: () => reqJson<{ data: Record<string, any>[] }>('/api/modules/cafe/branches'),
  saveBranch: (body: Record<string, unknown>) =>
    reqJson<{ success: boolean; id: string }>('/api/modules/cafe/branches', { method: 'POST', body: JSON.stringify(body) }),
  listClub: () => reqJson<{ data: Record<string, any>[] }>('/api/modules/cafe/club/members'),
  enrollClub: (body: Record<string, unknown>) =>
    reqJson<{ success: boolean; referral_code: string }>('/api/modules/cafe/club/enroll', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  listCashCounts: () => reqJson<{ data: Record<string, any>[] }>('/api/modules/cafe/ops/cash-counts'),
  createCashCount: (body: Record<string, unknown>) =>
    reqJson<{ success: boolean; variance: number }>('/api/modules/cafe/ops/cash-counts', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  listWaste: () => reqJson<{ data: Record<string, any>[] }>('/api/modules/cafe/ops/waste'),
  createWaste: (body: Record<string, unknown>) =>
    reqJson<{ success: boolean; id: string }>('/api/modules/cafe/ops/waste', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getPrepForecast: () => reqJson<{ data: Record<string, any>[] }>('/api/modules/cafe/ops/prep-forecast'),
  listReviews: () => reqJson<{ data: Record<string, any>[] }>('/api/modules/cafe/reviews'),
};
