import type { OfflineHooks } from '@chth/module-sdk';
import { apiJson } from '../offline.ts';
import type { BrandingAddress } from './map.ts';

/**
 * Documented offline hooks for #9 (@chth/offline).
 * Once #9 lands, Admin and Desk inbox reads and status updates will bind to these keys.
 */
export const BRANDING_OFFLINE_HOOKS: OfflineHooks = {
  cacheKeys: ['branding.profile', 'branding.inbox'],
  outboxHandlers: ['branding.inbox.status'],
};

export interface BrandingProfile {
  about_fa: string;
  about_en: string;
  story_fa: string;
  story_en: string;
  values: { title_fa: string; title_en: string; body_fa: string; body_en: string }[];
  team: { name_fa: string; name_en: string; role_fa: string; role_en: string; avatar_url: string }[];
  logo_url: string;
  cover_url: string;
  gallery: { url: string; caption_fa: string; caption_en: string }[];
  social: { phone?: string; whatsapp?: string; telegram?: string; instagram?: string; website?: string };
  address: BrandingAddress;
  holiday_overrides: { date: string; is_closed: boolean; open_time: string; close_time: string; note_fa: string; note_en: string }[];
  consent_fa: string;
  consent_en: string;
  retention_days: number;
  quiet_hours_start: string;
  quiet_hours_end: string;
  updated_at: string;
}

export interface BrandingHour {
  weekday: number;
  open_time: string;
  close_time: string;
  is_closed: number;
  note_fa: string;
  note_en: string;
}

export interface BrandingBundle {
  profile: BrandingProfile | null;
  hours: BrandingHour[];
  turnstile: { enabled: boolean; siteKey: string };
  jsonLd?: Record<string, unknown>;
}

export interface BrandingInboxItem {
  id: string;
  kind: 'feedback' | 'partnership';
  subtype: string;
  sender_name: string;
  company_name: string;
  contact: string;
  rating: number | null;
  reference_code: string;
  links_json: string;
  message: string;
  attachment_url: string;
  status: 'new' | 'in_progress' | 'resolved' | 'archived';
  assignee_id: string | null;
  internal_notes: string;
  created_at: string;
  updated_at: string;
  expires_at: string;
}

export const brandingRepo = {
  fetchPublic(lang: 'fa' | 'en' = 'fa') {
    return apiJson<BrandingBundle>(`/api/branding?lang=${lang}`);
  },
  saveProfile(payload: Record<string, unknown>) {
    return apiJson<{ success: boolean }>('/api/branding', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  submitFeedback(payload: Record<string, unknown>) {
    return apiJson<{ success: boolean; id: string }>('/api/branding/feedback', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  submitPartnership(payload: Record<string, unknown>) {
    return apiJson<{ success: boolean; id: string }>('/api/branding/partnership', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  fetchUnreadCount() {
    return apiJson<{ unread: number }>('/api/branding/inbox/unread');
  },
  fetchInbox(params: { kind?: string; status?: string; q?: string } = {}) {
    const sp = new URLSearchParams();
    if (params.kind) sp.set('kind', params.kind);
    if (params.status) sp.set('status', params.status);
    if (params.q) sp.set('q', params.q);
    const qs = sp.toString();
    return apiJson<{ data: BrandingInboxItem[] }>(`/api/branding/inbox${qs ? `?${qs}` : ''}`);
  },
  updateInboxItem(id: string, payload: { status?: string; assignee_id?: string | null; internal_notes?: string }) {
    return apiJson<{ success: boolean }>(`/api/branding/inbox/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
  runRetention() {
    return apiJson<{ success: boolean; deleted: number }>('/api/branding/retention/run', { method: 'POST', body: '{}' });
  },
};
