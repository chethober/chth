import React, { useState } from 'react';
import {
  Badge,
  Button,
  Drawer,
  Notice,
  formatDisplayDate,
  formatNumber,
  formatTime24h,
  useLocale,
} from '@chth/ui';
import type { OfflineScope, OutboxItem } from '@chth/offline';
import { useOfflineStatus, useOutboxState } from '@chth/offline/react';
import { AlertTriangle, CloudOff, ListChecks, RefreshCw, Trash2, Wifi } from 'lucide-react';
import { applySwUpdate, offlineCache, offlineOutbox, outboxExecutor } from '../offline.ts';

function formatPayloadPreview(raw: unknown): string {
  if (raw === null || raw === undefined) return '—';
  if (typeof raw === 'string') {
    try {
      return JSON.stringify(JSON.parse(raw), null, 2);
    } catch {
      return raw;
    }
  }
  try {
    return JSON.stringify(raw, null, 2);
  } catch {
    return String(raw);
  }
}

export function OfflinePanel({
  scope,
  swUpdateAvailable = false,
  onSynced,
}: {
  scope: OfflineScope;
  swUpdateAvailable?: boolean;
  onSynced?: () => void;
}) {
  const { locale } = useLocale();
  const lang: 'fa' | 'en' = locale === 'en' ? 'en' : 'fa';

  const status = useOfflineStatus(offlineOutbox, offlineCache, scope);
  const items = useOutboxState(offlineOutbox, scope);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [resolving, setResolving] = useState<OutboxItem | null>(null);
  const [flushing, setFlushing] = useState(false);

  const flushNow = async () => {
    setFlushing(true);
    try {
      const report = await offlineOutbox.flush(outboxExecutor, scope);
      if (report.synced.length > 0) onSynced?.();
    } finally {
      setFlushing(false);
    }
  };

  const handleAcceptServer = async (item: OutboxItem) => {
    await offlineOutbox.resolveConflict(item.id, 'accept_server');
    setResolving(null);
    onSynced?.();
  };

  const handleRetryWithServerVersion = async (item: OutboxItem) => {
    await offlineOutbox.resolveConflict(item.id, 'retry_with_server_version');
    setResolving(null);
    await flushNow();
  };

  const statusLabel = (s: OutboxItem['status']) => {
    if (s === 'conflict') return lang === 'fa' ? 'تعارض' : 'Conflict';
    if (s === 'failed') return lang === 'fa' ? 'ناموفق' : 'Failed';
    if (s === 'syncing') return lang === 'fa' ? 'در حال ارسال' : 'Syncing';
    return lang === 'fa' ? 'در انتظار' : 'Pending';
  };

  const statusTone = (s: OutboxItem['status']): 'warning' | 'danger' | 'accent' | 'neutral' => {
    if (s === 'conflict') return 'warning';
    if (s === 'failed') return 'danger';
    if (s === 'syncing') return 'accent';
    return 'neutral';
  };

  const firstConflict = items.find((i) => i.status === 'conflict') ?? null;
  const lastSyncText = status.lastSyncedAt
    ? `${formatDisplayDate(new Date(status.lastSyncedAt).toISOString(), lang)} · ${formatTime24h(new Date(status.lastSyncedAt).toISOString(), lang)}`
    : null;

  return (
    <>
      <div
        data-testid="offline-bar"
        style={{
          boxSizing: 'border-box',
          width: '100%',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          paddingBlock: 10,
          paddingInline: 14,
          marginBlockEnd: 12,
          borderRadius: 14,
          border: '1px solid var(--chth-line)',
          background: 'var(--ws-surface, var(--chth-surface))',
          color: 'var(--ws-ink, var(--chth-ink))',
          fontSize: 13,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', minWidth: 0 }}>
          <Badge tone={status.online ? 'positive' : 'warning'}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              {status.online ? <Wifi width={13} height={13} /> : <CloudOff width={13} height={13} />}
              {status.online ? (lang === 'fa' ? 'متصل' : 'Online') : (lang === 'fa' ? 'آفلاین' : 'Offline')}
            </span>
          </Badge>

          {lastSyncText && (
            <span style={{ fontSize: 12, color: 'var(--ws-muted)' }}>
              {lang === 'fa' ? 'آخرین همگام‌سازی:' : 'Last synced:'} {lastSyncText}
            </span>
          )}

          {status.pendingCount > 0 && (
            <Badge tone="accent">
              {formatNumber(status.pendingCount, locale)} {lang === 'fa' ? 'در صف ارسال' : 'pending'}
            </Badge>
          )}
          {status.conflictCount > 0 && (
            <Badge tone="warning">
              {formatNumber(status.conflictCount, locale)} {lang === 'fa' ? 'تعارض' : 'conflict'}
            </Badge>
          )}
          {status.failedCount > 0 && (
            <Badge tone="danger">
              {formatNumber(status.failedCount, locale)} {lang === 'fa' ? 'ناموفق' : 'failed'}
            </Badge>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', flexShrink: 0 }}>
          {swUpdateAvailable && (
            <Button size="sm" variant="primary" onClick={applySwUpdate}>
              {lang === 'fa' ? 'نسخه جدید آماده است' : 'New version available'}
            </Button>
          )}
          {firstConflict && (
            <Button
              size="sm"
              variant="secondary"
              icon={<AlertTriangle width={14} height={14} />}
              onClick={() => setResolving(firstConflict)}
            >
              {lang === 'fa' ? 'رفع تعارض' : 'Resolve conflict'}
            </Button>
          )}
          <Button
            size="sm"
            variant="secondary"
            icon={<ListChecks width={14} height={14} />}
            onClick={() => setInspectorOpen(true)}
          >
            {`${lang === 'fa' ? 'صف آفلاین' : 'Outbox'}${items.length > 0 ? ` (${formatNumber(items.length, locale)})` : ''}`}
          </Button>
        </div>
      </div>

      <Drawer
        open={inspectorOpen}
        onClose={() => setInspectorOpen(false)}
        title={lang === 'fa' ? 'بازرس صف آفلاین' : 'Offline Outbox Inspector'}
        footer={
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button
              size="sm"
              variant="primary"
              icon={<RefreshCw width={14} height={14} />}
              loading={flushing}
              disabled={flushing || !status.online || items.length === 0}
              onClick={() => void flushNow()}
            >
              {lang === 'fa' ? 'همگام‌سازی اکنون' : 'Flush now'}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setInspectorOpen(false)}>
              {lang === 'fa' ? 'بستن' : 'Close'}
            </Button>
          </div>
        }
      >
        <div style={{ display: 'grid', gap: 10 }}>
          {!status.online && (
            <Notice tone="warning">
              {lang === 'fa'
                ? 'دستگاه آفلاین است. تغییرات پس از اتصال مجدد به ترتیب ارسال می‌شوند.'
                : 'Device is offline. Queued mutations will sync in order once reconnected.'}
            </Notice>
          )}
          {items.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--ws-muted)' }}>
              {lang === 'fa' ? 'همه تغییرات همگام‌سازی شده‌اند.' : 'All changes are synced. Outbox is empty.'}
            </p>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                style={{
                  padding: 12,
                  borderRadius: 12,
                  border: '1px solid var(--chth-line)',
                  background: 'var(--ws-surface-2, var(--ws-surface, var(--chth-surface)))',
                  display: 'grid',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ display: 'grid', gap: 2, minWidth: 0 }}>
                    <strong style={{ fontSize: 14, overflowWrap: 'anywhere' }}>{item.label || item.handler}</strong>
                    <span dir="ltr" style={{ fontSize: 12, color: 'var(--ws-muted)', textAlign: 'start' }}>
                      {item.method} {item.url}
                    </span>
                  </div>
                  <Badge tone={statusTone(item.status)}>{statusLabel(item.status)}</Badge>
                </div>
                <div style={{ color: 'var(--ws-muted)', display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: 12 }}>
                  <span dir="ltr">key: {item.idempotencyKey.slice(0, 14)}</span>
                  {item.baseVersion !== null && item.baseVersion !== undefined && (
                    <span>v{formatNumber(Number(item.baseVersion), locale)}</span>
                  )}
                </div>
                {item.lastError && <Notice tone={item.status === 'conflict' ? 'warning' : 'danger'}>{item.lastError}</Notice>}
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {item.status === 'conflict' && (
                    <Button size="sm" variant="primary" onClick={() => setResolving(item)}>
                      {lang === 'fa' ? 'رفع تعارض' : 'Resolve'}
                    </Button>
                  )}
                  {item.status === 'failed' && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => void offlineOutbox.retry(item.id).then(() => flushNow())}
                    >
                      {lang === 'fa' ? 'تلاش مجدد' : 'Retry'}
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="danger-ghost"
                    icon={<Trash2 width={13} height={13} />}
                    onClick={() => void offlineOutbox.discard(item.id)}
                  >
                    {lang === 'fa' ? 'حذف' : 'Discard'}
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </Drawer>

      <Drawer
        open={Boolean(resolving)}
        onClose={() => setResolving(null)}
        title={lang === 'fa' ? 'رفع تعارض نسخه' : 'Resolve Sync Conflict'}
        footer={
          resolving ? (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Button size="sm" variant="secondary" onClick={() => void handleAcceptServer(resolving)}>
                {lang === 'fa' ? 'پذیرش نسخه سرور' : 'Accept server version'}
              </Button>
              <Button size="sm" variant="primary" onClick={() => void handleRetryWithServerVersion(resolving)}>
                {lang === 'fa' ? 'اعمال تغییر روی نسخه جدید' : 'Apply my change on latest'}
              </Button>
            </div>
          ) : null
        }
      >
        {resolving && (
          <div style={{ display: 'grid', gap: 12 }}>
            <Notice tone="warning">
              {lang === 'fa'
                ? 'تغییرات مالی، موجودی انبار و وضعیت سفارش هرگز به‌صورت خودکار بازنویسی نمی‌شوند. لطفاً هر دو نسخه را بررسی کنید.'
                : 'Money, stock, and order-status changes are never auto-overwritten. Please compare both versions.'}
            </Notice>
            <div style={{ display: 'grid', gap: 6 }}>
              <strong style={{ fontSize: 13 }}>
                {lang === 'fa' ? 'تغییر محلی شما' : 'Your local change'} ({resolving.method} {resolving.url})
              </strong>
              <pre
                dir="ltr"
                style={{
                  margin: 0,
                  padding: 10,
                  borderRadius: 10,
                  border: '1px solid var(--chth-line)',
                  fontSize: 12,
                  overflowX: 'auto',
                  whiteSpace: 'pre-wrap',
                }}
              >
                {formatPayloadPreview(resolving.body)}
              </pre>
            </div>
            <div style={{ display: 'grid', gap: 6 }}>
              <strong style={{ fontSize: 13 }}>
                {lang === 'fa' ? 'نسخه فعلی سرور' : 'Current server state'}
                {resolving.conflict?.serverVersion != null
                  ? ` (v${formatNumber(Number(resolving.conflict.serverVersion), locale)})`
                  : ''}
              </strong>
              <pre
                dir="ltr"
                style={{
                  margin: 0,
                  padding: 10,
                  borderRadius: 10,
                  border: '1px solid var(--chth-line)',
                  fontSize: 12,
                  overflowX: 'auto',
                  whiteSpace: 'pre-wrap',
                }}
              >
                {formatPayloadPreview(resolving.conflict?.serverState)}
              </pre>
            </div>
          </div>
        )}
      </Drawer>
    </>
  );
}
