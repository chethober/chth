import React, { useEffect, useRef, useState } from 'react';
import type { AdCreativePayload, AdPlacement, AdServeResponse } from '@chth/types';
import { ExternalLink, Sparkles } from 'lucide-react';

export interface B2BAdSlotProps {
  placement?: AdPlacement;
  endpoint?: string;
  className?: string;
}

/**
 * Non-intrusive B2B advertisement slot rendered inside tenant `/admin`.
 * Fetches targeted creatives via `/api/b2b-ad` (or a direct serve endpoint),
 * records viewability impressions once in viewport, and collapses silently if unfilled.
 */
export function B2BAdSlot({
  placement = 'admin_banner',
  endpoint = '/api/b2b-ad',
  className = '',
}: B2BAdSlotProps) {
  const [ad, setAd] = useState<AdCreativePayload | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const viewedRef = useRef(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    const url = `${endpoint}${endpoint.includes('?') ? '&' : '?'}placement=${encodeURIComponent(placement)}`;
    fetch(url, { credentials: 'same-origin' })
      .then((res) => (res.ok ? (res.json() as Promise<AdServeResponse>) : null))
      .then((data) => {
        if (active && data?.filled && data.ad) {
          setAd(data.ad);
        }
      })
      .catch(() => {
        // Collapse cleanly if ad network is unreachable
      });
    return () => {
      active = false;
    };
  }, [endpoint, placement]);

  useEffect(() => {
    if (!ad || viewedRef.current) return;
    const node = containerRef.current;
    if (!node) return;

    const recordView = () => {
      if (viewedRef.current) return;
      viewedRef.current = true;
      void fetch(ad.impression_url, {
        method: 'POST',
        keepalive: true,
      }).catch(() => {});
    };

    if (typeof IntersectionObserver === 'undefined') {
      recordView();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          recordView();
          observer.disconnect();
        }
      },
      { threshold: 0.4 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [ad]);

  if (!ad || dismissed) return null;

  return (
    <aside
      ref={containerRef}
      aria-label="Partner Recommendation"
      className={className}
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '12px',
        padding: '10px 14px',
        borderRadius: 'var(--chth-radius-md, 10px)',
        border: '1px solid var(--chth-line, rgba(255,255,255,0.12))',
        background: 'var(--chth-surface, rgba(255,255,255,0.04))',
        fontSize: '13px',
        marginBottom: '16px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: '1 1 260px' }}>
        {ad.image_url ? (
          <img
            src={ad.image_url}
            alt={ad.advertiser_name}
            style={{ width: 32, height: 32, borderRadius: '6px', objectFit: 'cover', flexShrink: 0 }}
          />
        ) : (
          <span
            style={{
              width: 30,
              height: 30,
              borderRadius: '8px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'var(--chth-product-accent-soft, rgba(245,158,11,0.14))',
              color: 'var(--chth-product-accent, #f59e0b)',
              flexShrink: 0,
            }}
          >
            <Sparkles width={15} height={15} />
          </span>
        )}
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <span
              style={{
                fontSize: '10px',
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                fontWeight: 700,
                padding: '1px 6px',
                borderRadius: '999px',
                background: 'var(--chth-product-accent-soft, rgba(245,158,11,0.14))',
                color: 'var(--chth-product-accent, #f59e0b)',
              }}
            >
              {ad.badge || 'Partner'}
            </span>
            <strong style={{ fontWeight: 600 }}>{ad.headline}</strong>
            <span style={{ opacity: 0.7 }}>· {ad.advertiser_name}</span>
          </div>
          <p style={{ margin: '2px 0 0', opacity: 0.8, overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {ad.body}
          </p>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
        <a
          href={ad.click_url}
          target="_blank"
          rel="noopener noreferrer sponsored"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '6px 12px',
            borderRadius: 'var(--chth-radius-sm, 8px)',
            background: 'var(--chth-product-accent, #f59e0b)',
            color: 'var(--chth-product-on-accent, #111827)',
            fontWeight: 600,
            fontSize: '12px',
            textDecoration: 'none',
          }}
        >
          {ad.cta_label || 'Learn more'}
          <ExternalLink width={12} height={12} />
        </a>
        <button
          type="button"
          aria-label="Hide partner offer"
          onClick={() => setDismissed(true)}
          style={{
            background: 'transparent',
            border: 'none',
            color: 'inherit',
            opacity: 0.55,
            cursor: 'pointer',
            padding: '4px 6px',
            fontSize: '14px',
          }}
        >
          ×
        </button>
      </div>
    </aside>
  );
}
