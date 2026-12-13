import React, { useEffect, useRef, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  KitButton,
  KitCheckbox,
  KitEmptyState,
  Notice,
  Select,
  useLocale,
} from '@chth/ui';
import type { BusinessSettings } from '@chth/types';
import { Building2, Clock, Compass, HeartHandshake, MapPin, MessageSquareHeart, Phone, Share2, Star } from 'lucide-react';
import {
  BRANDING_COPY,
  SATURDAY_FIRST_WEEKDAYS,
  WEEKDAY_LABELS,
  formatDigits,
  formatJalaliDate,
  resolveBrandingLang,
} from './i18n.ts';
import { getMapDeepLinks, osmMapAdapter } from './map.ts';
import { brandingRepo, type BrandingBundle } from './repo.ts';

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      reset: (id?: string) => void;
    };
  }
}

export type PublicBrandingPageKind = 'about' | 'contact' | 'feedback' | 'partnership';

function renderSafeMarkdownBlocks(md: string) {
  const lines = md.split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (keyBase: number) => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul key={`ul-${keyBase}`} style={{ marginBlock: 8, paddingInlineStart: 20, display: 'grid', gap: 4 }}>
        {listItems.map((item, idx) => (
          <li key={idx}>{renderInlineMarkdown(item)}</li>
        ))}
      </ul>,
    );
    listItems = [];
  };

  lines.forEach((raw, idx) => {
    const line = raw.trim();
    if (!line) {
      flushList(idx);
      return;
    }
    if (line.startsWith('- ') || line.startsWith('* ')) {
      listItems.push(line.slice(2));
      return;
    }
    flushList(idx);
    if (line.startsWith('### ')) {
      blocks.push(<h4 key={idx} style={{ marginBlock: '10px 4px', fontSize: 15, fontWeight: 700 }}>{renderInlineMarkdown(line.slice(4))}</h4>);
    } else if (line.startsWith('## ')) {
      blocks.push(<h3 key={idx} style={{ marginBlock: '12px 6px', fontSize: 17, fontWeight: 700 }}>{renderInlineMarkdown(line.slice(3))}</h3>);
    } else if (line.startsWith('# ')) {
      blocks.push(<h2 key={idx} style={{ marginBlock: '14px 8px', fontSize: 20, fontWeight: 700 }}>{renderInlineMarkdown(line.slice(2))}</h2>);
    } else {
      blocks.push(<p key={idx} style={{ marginBlock: '6px', lineHeight: 1.75 }}>{renderInlineMarkdown(line)}</p>);
    }
  });
  flushList(lines.length);
  return blocks;
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const pattern = /(\[([^\]]+)\]\((https?:\/\/[^)\s]+|mailto:[^)\s]+|tel:[^)\s]+)\)|\*\*([^*]+)\*\*|\*([^*]+)\*)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let idx = 0;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) {
      parts.push(text.slice(last, match.index));
    }
    if (match[2] && match[3]) {
      parts.push(
        <a key={idx++} href={match[3]} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--chth-accent-text, #f5b83d)', textDecoration: 'underline' }}>
          {match[2]}
        </a>,
      );
    } else if (match[4]) {
      parts.push(<strong key={idx++}>{match[4]}</strong>);
    } else if (match[5]) {
      parts.push(<em key={idx++}>{match[5]}</em>);
    }
    last = pattern.lastIndex;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

function TurnstileWidget({
  siteKey,
  action,
  onToken,
  resetSignal,
}: {
  siteKey: string;
  action: string;
  onToken: (token: string) => void;
  resetSignal: number;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!siteKey) return;
    let cancelled = false;
    const mount = () => {
      if (cancelled || !hostRef.current || !window.turnstile) return;
      hostRef.current.innerHTML = '';
      widgetIdRef.current = window.turnstile.render(hostRef.current, {
        sitekey: siteKey,
        action,
        callback: (t: string) => onToken(t),
        'expired-callback': () => onToken(''),
      });
    };
    if (window.turnstile) {
      mount();
    } else {
      const existing = document.querySelector('script[data-chth-turnstile="1"]') as HTMLScriptElement | null;
      if (!existing) {
        const s = document.createElement('script');
        s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        s.async = true;
        s.defer = true;
        s.dataset.chthTurnstile = '1';
        s.onload = mount;
        document.head.appendChild(s);
      } else {
        existing.addEventListener('load', mount, { once: true });
      }
    }
    return () => {
      cancelled = true;
    };
  }, [siteKey, action, onToken]);

  useEffect(() => {
    if (resetSignal > 0 && widgetIdRef.current && window.turnstile) {
      window.turnstile.reset(widgetIdRef.current);
      onToken('');
    }
  }, [resetSignal, onToken]);

  if (!siteKey) return null;
  return <div ref={hostRef} className="cf-turnstile" data-action={action} />;
}

export function PublicBrandingPages({
  page,
  settings,
  onNavigate,
}: {
  page: PublicBrandingPageKind;
  settings: BusinessSettings | null;
  onNavigate?: (path: string) => void;
}) {
  const { locale } = useLocale();
  const lang = resolveBrandingLang(locale);
  const t = BRANDING_COPY[lang];
  const [bundle, setBundle] = useState<BrandingBundle | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    void brandingRepo
      .fetchPublic(lang)
      .then((res) => setBundle(res))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [lang]);

  useEffect(() => {
    if (!bundle?.jsonLd) return;
    let el = document.querySelector('script[data-chth-jsonld="branding"]') as HTMLScriptElement | null;
    if (!el) {
      el = document.createElement('script');
      el.type = 'application/ld+json';
      el.dataset.chthJsonld = 'branding';
      document.head.appendChild(el);
    }
    el.textContent = JSON.stringify(bundle.jsonLd);
  }, [bundle]);

  const profile = bundle?.profile;
  const hours = bundle?.hours ?? [];

  if (loading && !bundle) {
    return (
      <Card title={settings?.business_name || 'CHTH'}>
        <p style={{ margin: 0, opacity: 0.7 }}>{lang === 'fa' ? 'در حال بارگذاری...' : 'Loading...'}</p>
      </Card>
    );
  }

  if (page === 'about') {
    const aboutText = lang === 'fa' ? profile?.about_fa : profile?.about_en;
    const storyText = lang === 'fa' ? profile?.story_fa : profile?.story_en;
    return (
      <div style={{ display: 'grid', gap: 20 }}>
        {profile?.cover_url && (
          <div style={{ borderRadius: 16, overflow: 'hidden', border: '1px solid var(--chth-line)', maxHeight: 280 }}>
            <img src={profile.cover_url} alt={settings?.business_name || t.aboutTitle} style={{ width: '100%', height: 240, objectFit: 'cover', display: 'block' }} />
          </div>
        )}

        <Card title={t.aboutTitle} subtitle={settings?.tagline || undefined} action={<Building2 width={18} height={18} />}>
          {aboutText ? (
            <div>{renderSafeMarkdownBlocks(aboutText)}</div>
          ) : (
            <KitEmptyState locale={locale} compact title={t.aboutTitle} text={settings?.business_name || 'CHTH Business'} />
          )}
          {storyText && (
            <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--chth-line)' }}>
              <h3 style={{ marginBlock: '0 8px', fontSize: 16, fontWeight: 700 }}>{t.storyTitle}</h3>
              {renderSafeMarkdownBlocks(storyText)}
            </div>
          )}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
            <KitButton locale={locale} variant="soft" tone="accent" size="sm" label={t.navContact} onClick={() => onNavigate?.('/contact')} />
            <KitButton locale={locale} variant="outline" size="sm" label={t.navFeedback} onClick={() => onNavigate?.('/feedback')} />
            <KitButton locale={locale} variant="outline" size="sm" label={t.navPartnership} onClick={() => onNavigate?.('/partnership')} />
          </div>
        </Card>

        {profile && profile.values.length > 0 && (
          <Card title={t.valuesTitle}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
              {profile.values.map((v, i) => (
                <div key={i} style={{ padding: 14, borderRadius: 12, border: '1px solid var(--chth-line)' }}>
                  <strong style={{ display: 'block', marginBottom: 4 }}>{lang === 'fa' ? v.title_fa || v.title_en : v.title_en || v.title_fa}</strong>
                  <p style={{ margin: 0, fontSize: 13, opacity: 0.8 }}>{lang === 'fa' ? v.body_fa || v.body_en : v.body_en || v.body_fa}</p>
                </div>
              ))}
            </div>
          </Card>
        )}

        {profile && profile.team.length > 0 && (
          <Card title={t.teamTitle}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12 }}>
              {profile.team.map((m, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, border: '1px solid var(--chth-line)' }}>
                  {m.avatar_url ? (
                    <img src={m.avatar_url} alt={m.name_fa || m.name_en} style={{ width: 42, height: 42, borderRadius: '50%', objectFit: 'cover' }} />
                  ) : (
                    <span style={{ width: 42, height: 42, borderRadius: '50%', display: 'grid', placeItems: 'center', background: 'var(--chth-product-accent-soft, rgba(245,158,11,0.16))', fontWeight: 700 }}>
                      {(m.name_fa || m.name_en || '?').slice(0, 1)}
                    </span>
                  )}
                  <div style={{ minWidth: 0 }}>
                    <strong style={{ display: 'block', fontSize: 14 }}>{lang === 'fa' ? m.name_fa || m.name_en : m.name_en || m.name_fa}</strong>
                    <span style={{ fontSize: 12, opacity: 0.75 }}>{lang === 'fa' ? m.role_fa || m.role_en : m.role_en || m.role_fa}</span>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}

        {profile && profile.gallery.length > 0 && (
          <Card title={t.galleryTitle}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12 }}>
              {profile.gallery.map((g, i) => (
                <figure key={i} style={{ margin: 0, borderRadius: 12, overflow: 'hidden', border: '1px solid var(--chth-line)' }}>
                  <img src={g.url} alt={lang === 'fa' ? g.caption_fa || g.caption_en : g.caption_en || g.caption_fa} style={{ width: '100%', height: 150, objectFit: 'cover', display: 'block' }} />
                  {(g.caption_fa || g.caption_en) && (
                    <figcaption style={{ padding: '8px 10px', fontSize: 12, opacity: 0.8 }}>
                      {lang === 'fa' ? g.caption_fa || g.caption_en : g.caption_en || g.caption_fa}
                    </figcaption>
                  )}
                </figure>
              ))}
            </div>
          </Card>
        )}
      </div>
    );
  }

  if (page === 'contact') {
    const addr = profile?.address ?? {};
    const social = profile?.social ?? {};
    const lat = Number(addr.lat);
    const lng = Number(addr.lng);
    const hasCoords = Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0);
    const deepLinks = getMapDeepLinks(addr);
    const addressLine = [
      lang === 'fa' ? addr.province_fa || addr.province_en : addr.province_en || addr.province_fa,
      lang === 'fa' ? addr.city_fa || addr.city_en : addr.city_en || addr.city_fa,
      lang === 'fa' ? addr.street_fa || addr.street_en : addr.street_en || addr.street_fa,
    ]
      .filter(Boolean)
      .join(' · ');

    const hoursByDay = new Map(hours.map((h) => [h.weekday, h]));

    return (
      <div style={{ display: 'grid', gap: 20 }}>
        <Card title={t.addressTitle} subtitle={addressLine || settings?.address || undefined} action={<MapPin width={18} height={18} />}>
          <div style={{ display: 'grid', gap: 12 }}>
            {addr.postal_code && (
              <div style={{ fontSize: 13 }}>
                <strong>{t.postalCode}: </strong>
                <span>{formatDigits(addr.postal_code, lang)}</span>
              </div>
            )}
            {(addr.directions_fa || addr.directions_en) && (
              <div style={{ fontSize: 13 }}>
                <strong>{t.directionsLabel}: </strong>
                <span>{lang === 'fa' ? addr.directions_fa || addr.directions_en : addr.directions_en || addr.directions_fa}</span>
              </div>
            )}
            {(addr.parking_fa || addr.parking_en) && (
              <div style={{ fontSize: 13 }}>
                <strong>{t.parkingLabel}: </strong>
                <span>{lang === 'fa' ? addr.parking_fa || addr.parking_en : addr.parking_en || addr.parking_fa}</span>
              </div>
            )}
            {hasCoords && (
              <div style={{ borderRadius: 12, overflow: 'hidden', border: '1px solid var(--chth-line)' }}>
                <iframe
                  title={t.addressTitle}
                  src={osmMapAdapter.embedUrl(lat, lng)}
                  style={{ width: '100%', height: 260, border: 0, display: 'block' }}
                  loading="lazy"
                />
              </div>
            )}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <a href={deepLinks.neshan} target="_blank" rel="noopener noreferrer" className="chth-btn chth-btn--soft chth-btn--accent chth-btn--sm" style={{ textDecoration: 'none' }}>
                <Compass width={14} height={14} /> {t.openNeshan}
              </a>
              <a href={deepLinks.balad} target="_blank" rel="noopener noreferrer" className="chth-btn chth-btn--outline chth-btn--sm" style={{ textDecoration: 'none' }}>
                <MapPin width={14} height={14} /> {t.openBalad}
              </a>
              <a href={deepLinks.google} target="_blank" rel="noopener noreferrer" className="chth-btn chth-btn--outline chth-btn--sm" style={{ textDecoration: 'none' }}>
                {t.openGoogleMaps}
              </a>
              <a href={deepLinks.osm} target="_blank" rel="noopener noreferrer" className="chth-btn chth-btn--ghost chth-btn--sm" style={{ textDecoration: 'none' }}>
                {t.openOsm}
              </a>
            </div>
          </div>
        </Card>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
          <Card title={t.hoursTitle} action={<Clock width={18} height={18} />}>
            <div style={{ display: 'grid', gap: 8 }}>
              {SATURDAY_FIRST_WEEKDAYS.map((wd) => {
                const row = hoursByDay.get(wd);
                const label = WEEKDAY_LABELS[wd]?.[lang] ?? '';
                const note = lang === 'fa' ? row?.note_fa : row?.note_en;
                return (
                  <div key={wd} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBlock: 6, borderBottom: '1px solid var(--chth-line)', fontSize: 13 }}>
                    <span>
                      <strong>{label}</strong>
                      {note ? <span style={{ marginInlineStart: 8, opacity: 0.7 }}>({note})</span> : null}
                    </span>
                    {row?.is_closed ? (
                      <Badge tone="danger">{t.closed}</Badge>
                    ) : (
                      <span>{formatDigits(`${row?.open_time || '09:00'} – ${row?.close_time || '21:00'}`, lang)}</span>
                    )}
                  </div>
                );
              })}
            </div>
            {profile && profile.holiday_overrides.length > 0 && (
              <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--chth-line)', display: 'grid', gap: 6 }}>
                <strong style={{ fontSize: 13 }}>{t.holidaysTitle}</strong>
                {profile.holiday_overrides.map((h, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                    <span>{formatJalaliDate(`${h.date}T00:00:00Z`, lang).split(',')[0]} · {lang === 'fa' ? h.note_fa || h.note_en : h.note_en || h.note_fa}</span>
                    <span>{h.is_closed ? t.closed : formatDigits(`${h.open_time} – ${h.close_time}`, lang)}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title={t.socialTitle} action={<Share2 width={18} height={18} />}>
            <div style={{ display: 'grid', gap: 10, fontSize: 13 }}>
              {(social.phone || settings?.contact_phone) && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Phone width={14} height={14} /> {t.phone}</span>
                  <a dir="ltr" href={`tel:${social.phone || settings?.contact_phone}`} style={{ color: 'inherit' }}>
                    {formatDigits(social.phone || settings?.contact_phone || '', lang)}
                  </a>
                </div>
              )}
              {social.whatsapp && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>{t.whatsapp}</span>
                  <a dir="ltr" href={social.whatsapp.startsWith('http') ? social.whatsapp : `https://wa.me/${social.whatsapp.replace(/[^\d]/g, '')}`} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--chth-accent-text, #f5b83d)' }}>
                    {social.whatsapp}
                  </a>
                </div>
              )}
              {social.telegram && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>{t.telegram}</span>
                  <a dir="ltr" href={social.telegram.startsWith('http') ? social.telegram : `https://t.me/${social.telegram.replace(/^@/, '')}`} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--chth-accent-text, #f5b83d)' }}>
                    {social.telegram}
                  </a>
                </div>
              )}
              {social.instagram && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>{t.instagram}</span>
                  <a dir="ltr" href={social.instagram.startsWith('http') ? social.instagram : `https://instagram.com/${social.instagram.replace(/^@/, '')}`} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--chth-accent-text, #f5b83d)' }}>
                    {social.instagram}
                  </a>
                </div>
              )}
              {social.website && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>{t.website}</span>
                  <a dir="ltr" href={social.website} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--chth-accent-text, #f5b83d)' }}>
                    {social.website}
                  </a>
                </div>
              )}
            </div>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <PublicSubmissionForm
      kind={page}
      bundle={bundle}
      lang={lang}
      locale={locale}
    />
  );
}

function PublicSubmissionForm({
  kind,
  bundle,
  lang,
  locale,
}: {
  kind: 'feedback' | 'partnership';
  bundle: BrandingBundle | null;
  lang: 'fa' | 'en';
  locale: 'fa' | 'en' | 'ar' | 'ru' | 'es';
}) {
  const t = BRANDING_COPY[lang];
  const [subtype, setSubtype] = useState(kind === 'feedback' ? 'suggestion' : 'collaboration');
  const [senderName, setSenderName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [contact, setContact] = useState('');
  const [rating, setRating] = useState('5');
  const [referenceCode, setReferenceCode] = useState('');
  const [linksRaw, setLinksRaw] = useState('');
  const [message, setMessage] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [consent, setConsent] = useState(true);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successId, setSuccessId] = useState<string | null>(null);

  useEffect(() => {
    setSubtype(kind === 'feedback' ? 'suggestion' : 'collaboration');
    setSuccessId(null);
    setError(null);
  }, [kind]);

  const consentText =
    lang === 'fa'
      ? bundle?.profile?.consent_fa || BRANDING_COPY.fa.consentFa
      : bundle?.profile?.consent_en || BRANDING_COPY.en.consentEn;

  const handleFileUpload = async (file: File | null) => {
    if (!file) return;
    setError(null);
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await fetch('/api/branding/attachments', { method: 'POST', body: fd });
      const data = (await res.json()) as { success?: boolean; url?: string; message?: string };
      if (!res.ok || !data.url) {
        setError(data.message || 'Upload failed');
        return;
      }
      setAttachmentUrl(data.url);
    } catch {
      setError('Upload failed');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessId(null);
    setSubmitting(true);
    try {
      const payload = {
        subtype,
        sender_name: senderName,
        company_name: companyName,
        contact,
        rating: kind === 'feedback' && rating ? Number(rating) : null,
        reference_code: referenceCode,
        links: linksRaw.split('\n').map((l) => l.trim()).filter(Boolean),
        message,
        attachment_url: attachmentUrl,
        consent_accepted: consent,
        website_hp: honeypot,
        'cf-turnstile-response': turnstileToken,
      };
      const res =
        kind === 'feedback'
          ? await brandingRepo.submitFeedback(payload)
          : await brandingRepo.submitPartnership(payload);
      setSuccessId(res.id);
      setMessage('');
      setReferenceCode('');
      setLinksRaw('');
      setAttachmentUrl('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submit failed');
    } finally {
      setSubmitting(false);
      setTurnstileReset((n) => n + 1);
    }
  };

  return (
    <Card
      title={kind === 'feedback' ? t.feedbackTitle : t.partnershipTitle}
      subtitle={kind === 'feedback' ? t.feedbackSubtitle : t.partnershipSubtitle}
      action={kind === 'feedback' ? <MessageSquareHeart width={18} height={18} /> : <HeartHandshake width={18} height={18} />}
    >
      <form onSubmit={(e) => void handleSubmit(e)} style={{ display: 'grid', gap: 14, maxWidth: 640 }}>
        {successId && <Notice tone="success">{t.submittedSuccess.replace('{id}', successId)}</Notice>}
        {error && <Notice tone="danger">{error}</Notice>}

        <div style={{ position: 'absolute', insetInlineStart: '-9999px', width: 1, height: 1, overflow: 'hidden' }} aria-hidden="true">
          <label>
            Website
            <input tabIndex={-1} autoComplete="off" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} />
          </label>
        </div>

        <Field label={t.kindLabel}>
          <Select value={subtype} onChange={(e) => setSubtype(e.target.value)}>
            {kind === 'feedback' ? (
              <>
                <option value="suggestion">{t.suggestion}</option>
                <option value="complaint">{t.complaint}</option>
                <option value="praise">{t.praise}</option>
              </>
            ) : (
              <>
                <option value="supplier">{t.supplier}</option>
                <option value="sponsor">{t.sponsor}</option>
                <option value="collaboration">{t.collaboration}</option>
                <option value="hiring">{t.hiring}</option>
              </>
            )}
          </Select>
        </Field>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
          <Field label={t.nameLabel}>
            <Input value={senderName} onChange={(e) => setSenderName(e.target.value)} required={kind === 'partnership'} maxLength={100} />
          </Field>
          {kind === 'partnership' && (
            <Field label={t.companyLabel}>
              <Input value={companyName} onChange={(e) => setCompanyName(e.target.value)} maxLength={120} />
            </Field>
          )}
          <Field label={t.contactLabel}>
            <Input dir="auto" value={contact} onChange={(e) => setContact(e.target.value)} required={kind === 'partnership'} maxLength={120} />
          </Field>
        </div>

        {kind === 'feedback' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
            <Field label={t.ratingLabel}>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                {['1', '2', '3', '4', '5'].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setRating(v)}
                    className={`chth-btn chth-btn--sm ${Number(rating) >= Number(v) ? 'chth-btn--soft chth-btn--accent' : 'chth-btn--outline'}`}
                    aria-label={`${v} / 5`}
                  >
                    <Star width={13} height={13} />
                    <span>{formatDigits(v, lang)}</span>
                  </button>
                ))}
              </div>
            </Field>
            <Field label={t.referenceLabel}>
              <Input dir="ltr" value={referenceCode} onChange={(e) => setReferenceCode(e.target.value)} maxLength={60} placeholder="ORD-1024" />
            </Field>
          </div>
        )}

        {kind === 'partnership' && (
          <Field label={t.linksLabel}>
            <textarea
              dir="ltr"
              rows={3}
              value={linksRaw}
              onChange={(e) => setLinksRaw(e.target.value)}
              placeholder="https://example.com"
              style={{
                width: '100%',
                padding: '8px 10px',
                borderRadius: 'var(--chth-radius-sm, 8px)',
                border: '1px solid var(--chth-line)',
                background: 'transparent',
                color: 'inherit',
                fontSize: 13,
              }}
            />
          </Field>
        )}

        <Field label={t.messageLabel}>
          <textarea
            rows={4}
            required
            minLength={5}
            maxLength={2000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            style={{
              width: '100%',
              padding: '8px 10px',
              borderRadius: 'var(--chth-radius-sm, 8px)',
              border: '1px solid var(--chth-line)',
              background: 'transparent',
              color: 'inherit',
              fontSize: 13,
            }}
          />
        </Field>

        {kind === 'feedback' && (
          <Field label={t.attachmentLabel}>
            <Input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => void handleFileUpload(e.target.files?.[0] ?? null)}
            />
            {attachmentUrl && <span style={{ fontSize: 12, opacity: 0.75 }}>{attachmentUrl}</span>}
          </Field>
        )}

        <KitCheckbox locale={locale} label={consentText} checked={consent} onChange={setConsent} />

        {bundle?.turnstile?.enabled && (
          <TurnstileWidget
            siteKey={bundle.turnstile.siteKey}
            action={kind === 'feedback' ? 'branding_feedback' : 'branding_partnership'}
            onToken={setTurnstileToken}
            resetSignal={turnstileReset}
          />
        )}

        <div>
          <Button variant="primary" type="submit" loading={submitting} disabled={!consent || message.trim().length < 5}>
            {kind === 'feedback' ? t.submitFeedback : t.submitPartnership}
          </Button>
        </div>
      </form>
    </Card>
  );
}
