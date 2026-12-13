import type { OfflineHooks } from '@chth/module-sdk';

export const STORE_OFFLINE_HOOKS: OfflineHooks = {
  cacheKeys: ['store.shipping', 'store.shipments', 'store.cart'],
  outboxHandlers: ['store.shipments.update'],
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

export const storeRepo = {
  listProducts: (params?: { q?: string; categoryId?: string; inStock?: boolean }) => {
    const q = new URLSearchParams();
    if (params?.q) q.set('q', params.q);
    if (params?.categoryId) q.set('category_id', params.categoryId);
    if (params?.inStock) q.set('in_stock', '1');
    const qs = q.toString();
    return reqJson<{ data: Record<string, any>[] }>(`/api/modules/store/products${qs ? `?${qs}` : ''}`);
  },
  listCategories: () => reqJson<{ categories: Record<string, any>[] }>('/api/catalog'),
  getSettings: () => reqJson<{ data: Record<string, any> }>('/api/modules/store/settings'),
  saveSettings: (body: Record<string, unknown>) =>
    reqJson<{ success: boolean }>('/api/modules/store/settings', { method: 'PUT', body: JSON.stringify(body) }),
  listZones: () => reqJson<{ data: Record<string, any>[] }>('/api/modules/store/shipping-zones'),
  createZone: (body: Record<string, unknown>) =>
    reqJson<{ success: boolean; id: string }>('/api/modules/store/shipping-zones', { method: 'POST', body: JSON.stringify(body) }),
  deleteZone: (id: string) =>
    reqJson<{ success: boolean }>(`/api/modules/store/shipping-zones/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  quoteCart: (body: { items: { catalog_item_id: string; variant_id?: string | null; quantity: number }[]; coupon_code?: string; zone_id?: string | null }) =>
    reqJson<{ data: Record<string, any> }>('/api/modules/store/cart/quote', { method: 'POST', body: JSON.stringify(body) }),
  checkout: (body: Record<string, unknown>) =>
    reqJson<{ success: boolean; id: string; order_number: string; tracking_code: string; totals: Record<string, any>; intent: Record<string, any> }>(
      '/api/modules/store/store-checkout',
      { method: 'POST', body: JSON.stringify(body) },
    ),
  trackOrder: (code: string) => reqJson<{ order: Record<string, any>; items: Record<string, any>[] }>(`/api/modules/store/track/${encodeURIComponent(code)}`),
  submitReceipt: (orderId: string, body: { receipt_url: string; note?: string }) =>
    reqJson<{ success: boolean }>(`/api/modules/store/orders/${encodeURIComponent(orderId)}/receipt`, { method: 'POST', body: JSON.stringify(body) }),
  reviewReceipt: (orderId: string, decision: 'approved' | 'rejected', note?: string) =>
    reqJson<{ success: boolean }>(`/api/modules/store/orders/${encodeURIComponent(orderId)}/receipt/review`, { method: 'POST', body: JSON.stringify({ decision, note }) }),
  listOrders: () => reqJson<{ data: Record<string, any>[] }>('/api/modules/store/orders'),
  updateOrderStatus: (orderId: string, body: { fulfillment_status: string; carrier?: string; tracking_number?: string }) =>
    reqJson<{ success: boolean }>(`/api/modules/store/orders/${encodeURIComponent(orderId)}/status`, { method: 'PATCH', body: JSON.stringify(body) }),
  refundOrder: (orderId: string, amount: number, reason: string) =>
    reqJson<{ success: boolean }>(`/api/modules/store/orders/${encodeURIComponent(orderId)}/refund`, { method: 'POST', body: JSON.stringify({ amount, reason }) }),
  saveProductMeta: (catalogItemId: string, body: Record<string, unknown>) =>
    reqJson<{ success: boolean }>(`/api/modules/store/products/${encodeURIComponent(catalogItemId)}/meta`, { method: 'PUT', body: JSON.stringify(body) }),
  createVariant: (body: Record<string, unknown>) =>
    reqJson<{ success: boolean; id: string }>('/api/modules/store/variants', { method: 'POST', body: JSON.stringify(body) }),
  updateVariant: (id: string, body: Record<string, unknown>) =>
    reqJson<{ success: boolean }>(`/api/modules/store/variants/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(body) }),
  submitRfq: (body: Record<string, unknown>) =>
    reqJson<{ success: boolean; id: string; tracking_code: string }>('/api/modules/store/rfq', { method: 'POST', body: JSON.stringify(body) }),
  listRfqs: () => reqJson<{ data: Record<string, any>[] }>('/api/modules/store/rfq'),
  convertRfq: (rfqId: string, unit_price: number, notes?: string) =>
    reqJson<{ success: boolean; order_id: string; order_number: string; tracking_code: string }>(`/api/modules/store/rfq/${encodeURIComponent(rfqId)}/convert`, { method: 'POST', body: JSON.stringify({ unit_price, notes }) }),
  exportCsv: async () => {
    const res = await fetch('/api/modules/store/csv/export', { credentials: 'include' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.text();
  },
  importCsv: (csv: string) =>
    reqJson<{ success: boolean; updated: number }>('/api/modules/store/csv/import', { method: 'POST', body: JSON.stringify({ csv }) }),
  getReports: () => reqJson<{ by_day: Record<string, any>[]; top_products: Record<string, any>[] }>('/api/modules/store/reports'),
};
