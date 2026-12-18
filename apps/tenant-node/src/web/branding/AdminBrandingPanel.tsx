import React, { useEffect, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  KitEmptyState,
  KitSegmented,
  Notice,
  Select,
  useLocale,
} from '@chth/ui';
import { Download, Inbox, MapPin, Trash2 } from 'lucide-react';
import {
  BRANDING_COPY,
  SATURDAY_FIRST_WEEKDAYS,
  WEEKDAY_LABELS,
  formatDigits,
  formatJalaliDate,
  resolveBrandingLang,
} from './i18n.ts';
import { brandingRepo, type BrandingHour, type BrandingInboxItem, type BrandingProfile } from './repo.ts';

export function AdminBrandingPanel() {
  const { locale } = useLocale();
  const lang = resolveBrandingLang(locale);
  const t = BRANDING_COPY[lang];
  const [subTab, setSubTab] = useState<'profile' | 'inbox'>('profile');
  const [profile, setProfile] = useState<BrandingProfile | null>(null);
  const [hours, setHours] = useState<BrandingHour[]>([]);
  const [inbox, setInbox] = useState<BrandingInboxItem[]>([]);
  const [filterKind, setFilterKind] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [searchQ, setSearchQ] = useState('');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [statusDrafts, setStatusDrafts] = useState<Record<string, BrandingInboxItem['status']>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const loadAll = async () => {
    try {
      const b = await brandingRepo.fetchPublic(lang);
      if (b.profile) setProfile(b.profile);
      setHours(b.hours ?? []);
    } catch {
      /* ignore */
    }
    try {
      const i = await brandingRepo.fetchInbox({ kind: filterKind, status: filterStatus, q: searchQ });
      setInbox(i.data ?? []);
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    void loadAll();
  }, [lang, filterKind, filterStatus]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setMsg(null);
    setErr(null);
    try {
      await brandingRepo.saveProfile({ ...profile, hours });
      setMsg(t.savedOk);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Save failed');
    }
  };

  const handleUpdateTicket = async (item: BrandingInboxItem) => {
    setMsg(null);
    setErr(null);
    const nextStatus = statusDrafts[item.id] ?? item.status;
    const nextNotes = noteDrafts[item.id] ?? item.internal_notes;
    try {
      await brandingRepo.updateInboxItem(item.id, { status: nextStatus, internal_notes: nextNotes });
      await loadAll();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Update failed');
    }
  };

  const hoursMap = new Map(hours.map((h) => [h.weekday, h]));
  const setHour = (weekday: number, patch: Partial<BrandingHour>) => {
    setHours((prev) => {
      const has = prev.some((h) => h.weekday === weekday);
      if (!has) {
        return [...prev, { weekday, open_time: '09:00', close_time: '21:00', is_closed: 0, note_fa: '', note_en: '', ...patch }];
      }
      return prev.map((h) => (h.weekday === weekday ? { ...h, ...patch } : h));
    });
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <KitSegmented
          locale={locale}
          name="branding_section"
          label={t.adminTab}
          value={subTab}
          options={[
            { value: 'profile', label: t.adminProfileTab },
            { value: 'inbox', label: `${t.adminInboxTab} (${formatDigits(inbox.filter((x) => x.status === 'new').length, lang)})` },
          ]}
          onChange={(v) => setSubTab(v === 'inbox' ? 'inbox' : 'profile')}
        />
      </div>

      {msg && <Notice tone="success">{msg}</Notice>}
      {err && <Notice tone="danger">{err}</Notice>}

      {subTab === 'profile' && profile && (
        <form onSubmit={(e) => void handleSaveProfile(e)} style={{ display: 'grid', gap: 16 }}>
          <Card title={t.aboutTitle} action={<MapPin width={18} height={18} />}>
            <div style={{ display: 'grid', gap: 12 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
                <Field label={t.aboutFa}>
                  <textarea
                    rows={4}
                    value={profile.about_fa}
                    onChange={(e) => setProfile({ ...profile, about_fa: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--chth-line)', background: 'transparent', color: 'inherit', fontSize: 13 }}
                  />
                </Field>
                <Field label={t.aboutEn}>
                  <textarea
                    rows={4}
                    value={profile.about_en}
                    onChange={(e) => setProfile({ ...profile, about_en: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--chth-line)', background: 'transparent', color: 'inherit', fontSize: 13 }}
                  />
                </Field>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
                <Field label={t.storyFa}>
                  <textarea
                    rows={3}
                    value={profile.story_fa}
                    onChange={(e) => setProfile({ ...profile, story_fa: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--chth-line)', background: 'transparent', color: 'inherit', fontSize: 13 }}
                  />
                </Field>
                <Field label={t.storyEn}>
                  <textarea
                    rows={3}
                    value={profile.story_en}
                    onChange={(e) => setProfile({ ...profile, story_en: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--chth-line)', background: 'transparent', color: 'inherit', fontSize: 13 }}
                  />
                </Field>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                <Field label="Logo URL">
                  <Input value={profile.logo_url} onChange={(e) => setProfile({ ...profile, logo_url: e.target.value })} />
                </Field>
                <Field label="Cover URL">
                  <Input value={profile.cover_url} onChange={(e) => setProfile({ ...profile, cover_url: e.target.value })} />
                </Field>
                <Field label={t.phone}>
                  <Input value={profile.social.phone || ''} onChange={(e) => setProfile({ ...profile, social: { ...profile.social, phone: e.target.value } })} />
                </Field>
                <Field label={t.telegram}>
                  <Input value={profile.social.telegram || ''} onChange={(e) => setProfile({ ...profile, social: { ...profile.social, telegram: e.target.value } })} />
                </Field>
                <Field label={t.instagram}>
                  <Input value={profile.social.instagram || ''} onChange={(e) => setProfile({ ...profile, social: { ...profile.social, instagram: e.target.value } })} />
                </Field>
                <Field label={t.whatsapp}>
                  <Input value={profile.social.whatsapp || ''} onChange={(e) => setProfile({ ...profile, social: { ...profile.social, whatsapp: e.target.value } })} />
                </Field>
              </div>
            </div>
          </Card>

          <Card title={t.addressTitle}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
              <Field label={lang === 'fa' ? 'استان (فارسی)' : 'Province (FA)'}>
                <Input value={profile.address.province_fa || ''} onChange={(e) => setProfile({ ...profile, address: { ...profile.address, province_fa: e.target.value } })} />
              </Field>
              <Field label={lang === 'fa' ? 'استان (انگلیسی)' : 'Province (EN)'}>
                <Input value={profile.address.province_en || ''} onChange={(e) => setProfile({ ...profile, address: { ...profile.address, province_en: e.target.value } })} />
              </Field>
              <Field label={lang === 'fa' ? 'شهر (فارسی)' : 'City (FA)'}>
                <Input value={profile.address.city_fa || ''} onChange={(e) => setProfile({ ...profile, address: { ...profile.address, city_fa: e.target.value } })} />
              </Field>
              <Field label={lang === 'fa' ? 'شهر (انگلیسی)' : 'City (EN)'}>
                <Input value={profile.address.city_en || ''} onChange={(e) => setProfile({ ...profile, address: { ...profile.address, city_en: e.target.value } })} />
              </Field>
              <Field label={lang === 'fa' ? 'نشانی (فارسی)' : 'Street (FA)'}>
                <Input value={profile.address.street_fa || ''} onChange={(e) => setProfile({ ...profile, address: { ...profile.address, street_fa: e.target.value } })} />
              </Field>
              <Field label={lang === 'fa' ? 'نشانی (انگلیسی)' : 'Street (EN)'}>
                <Input value={profile.address.street_en || ''} onChange={(e) => setProfile({ ...profile, address: { ...profile.address, street_en: e.target.value } })} />
              </Field>
              <Field label={t.postalCode}>
                <Input value={profile.address.postal_code || ''} onChange={(e) => setProfile({ ...profile, address: { ...profile.address, postal_code: e.target.value } })} />
              </Field>
              <Field label="Latitude">
                <Input type="number" step="0.000001" value={profile.address.lat ?? ''} onChange={(e) => setProfile({ ...profile, address: { ...profile.address, lat: e.target.value ? Number(e.target.value) : null } })} />
              </Field>
              <Field label="Longitude">
                <Input type="number" step="0.000001" value={profile.address.lng ?? ''} onChange={(e) => setProfile({ ...profile, address: { ...profile.address, lng: e.target.value ? Number(e.target.value) : null } })} />
              </Field>
            </div>
          </Card>

          <Card title={t.hoursTitle}>
            <div style={{ display: 'grid', gap: 8 }}>
              {SATURDAY_FIRST_WEEKDAYS.map((wd) => {
                const h = hoursMap.get(wd) ?? { weekday: wd, open_time: '09:00', close_time: '21:00', is_closed: 0, note_fa: '', note_en: '' };
                return (
                  <div key={wd} style={{ display: 'grid', gridTemplateColumns: '120px 1fr 1fr auto', gap: 8, alignItems: 'center' }}>
                    <strong style={{ fontSize: 13 }}>{WEEKDAY_LABELS[wd]?.[lang]}</strong>
                    <Input value={h.open_time} onChange={(e) => setHour(wd, { open_time: e.target.value })} placeholder="09:00" />
                    <Input value={h.close_time} onChange={(e) => setHour(wd, { close_time: e.target.value })} placeholder="21:00" />
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                      <input type="checkbox" checked={Boolean(h.is_closed)} onChange={(e) => setHour(wd, { is_closed: e.target.checked ? 1 : 0 })} />
                      {t.closed}
                    </label>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card title={t.retentionDays}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
              <Field label={t.retentionDays}>
                <Input type="number" min={1} max={3650} value={profile.retention_days} onChange={(e) => setProfile({ ...profile, retention_days: Number(e.target.value || 365) })} />
              </Field>
              <Field label={t.quietStart}>
                <Input value={profile.quiet_hours_start} placeholder="23:00" onChange={(e) => setProfile({ ...profile, quiet_hours_start: e.target.value })} />
              </Field>
              <Field label={t.quietEnd}>
                <Input value={profile.quiet_hours_end} placeholder="08:00" onChange={(e) => setProfile({ ...profile, quiet_hours_end: e.target.value })} />
              </Field>
            </div>
          </Card>

          <div>
            <Button variant="primary" type="submit">{t.saveProfile}</Button>
          </div>
        </form>
      )}

      {subTab === 'inbox' && (
        <Card
          title={t.adminInboxTab}
          action={
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <a
                href="/api/branding/inbox/export.csv"
                className="chth-btn chth-btn--outline chth-btn--sm"
                style={{ textDecoration: 'none' }}
              >
                <Download width={14} height={14} /> {t.exportCsv}
              </a>
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  void brandingRepo.runRetention().then((r) => {
                    setMsg(`${r.deleted} expired`);
                    void loadAll();
                  })
                }
              >
                <Trash2 width={14} height={14} /> {t.runRetention}
              </Button>
            </div>
          }
        >
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14, alignItems: 'end' }}>
            <Field label={t.filterKind}>
              <Select value={filterKind} onChange={(e) => setFilterKind(e.target.value)}>
                <option value="">{t.all}</option>
                <option value="feedback">feedback</option>
                <option value="partnership">partnership</option>
              </Select>
            </Field>
            <Field label={t.filterStatus}>
              <Select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
                <option value="">{t.all}</option>
                <option value="new">{t.statusNew}</option>
                <option value="in_progress">{t.statusInProgress}</option>
                <option value="resolved">{t.statusResolved}</option>
                <option value="archived">{t.statusArchived}</option>
              </Select>
            </Field>
            <Field label={lang === 'fa' ? 'جستجو' : 'Search'}>
              <Input
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder={t.searchPlaceholder}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void loadAll();
                }}
              />
            </Field>
            <Button size="sm" variant="secondary" onClick={() => void loadAll()}>
              <Inbox width={14} height={14} /> {lang === 'fa' ? 'جستجو' : 'Filter'}
            </Button>
          </div>

          <div style={{ display: 'grid', gap: 12 }}>
            {inbox.map((item) => {
              const currentStatus = statusDrafts[item.id] ?? item.status;
              const currentNotes = noteDrafts[item.id] ?? item.internal_notes;
              const replyHref = item.contact.includes('@') && !item.contact.startsWith('@')
                ? `mailto:${item.contact}`
                : item.contact.startsWith('@')
                  ? `https://t.me/${item.contact.slice(1)}`
                  : item.contact
                    ? `tel:${item.contact}`
                    : '';
              return (
                <div key={item.id} style={{ padding: 14, borderRadius: 12, border: '1px solid var(--chth-line)', display: 'grid', gap: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <strong>{item.sender_name || (lang === 'fa' ? 'ناشناس' : 'Anonymous')}</strong>
                      {item.company_name && <span style={{ opacity: 0.75 }}>({item.company_name})</span>}
                      <Badge tone={item.kind === 'partnership' ? 'accent' : 'neutral'}>{item.subtype || item.kind}</Badge>
                      {item.rating && <Badge tone="warning">★ {formatDigits(item.rating, lang)}</Badge>}
                    </div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <span style={{ fontSize: 12, opacity: 0.7 }}>{formatJalaliDate(item.created_at, lang)}</span>
                      <Badge tone={item.status === 'resolved' ? 'success' : item.status === 'new' ? 'warning' : 'neutral'}>
                        {item.status}
                      </Badge>
                    </div>
                  </div>
                  <p style={{ margin: 0, fontSize: 13 }}>{item.message}</p>
                  {item.contact && (
                    <div style={{ fontSize: 12, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                      <span>{t.contactLabel}: <strong dir="ltr">{item.contact}</strong></span>
                      {replyHref && (
                        <a href={replyHref} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--chth-accent-text, #f5b83d)' }}>
                          {t.replyContact}
                        </a>
                      )}
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <Select
                      value={currentStatus}
                      onChange={(e) => setStatusDrafts((p) => ({ ...p, [item.id]: e.target.value as BrandingInboxItem['status'] }))}
                      style={{ maxWidth: 180 }}
                    >
                      <option value="new">{t.statusNew}</option>
                      <option value="in_progress">{t.statusInProgress}</option>
                      <option value="resolved">{t.statusResolved}</option>
                      <option value="archived">{t.statusArchived}</option>
                    </Select>
                    <Input
                      value={currentNotes}
                      placeholder={t.internalNotes}
                      onChange={(e) => setNoteDrafts((p) => ({ ...p, [item.id]: e.target.value }))}
                      style={{ flex: '1 1 220px' }}
                    />
                    <Button variant="primary" size="sm" onClick={() => void handleUpdateTicket(item)}>{t.saveNote}</Button>
                  </div>
                </div>
              );
            })}
            {inbox.length === 0 && (
              <KitEmptyState locale={locale} compact title={t.noMessages} text={t.noMessagesHint} />
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
