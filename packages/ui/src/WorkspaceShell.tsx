import React from 'react';
import { LogOut, Moon, Sun, WifiOff } from 'lucide-react';
import { B2BAdSlot } from './B2BAdSlot.tsx';
import { Badge, Button, Notice } from './primitives.tsx';

export interface WorkspaceNavItem<T extends string = string> {
  id: T;
  label: string;
  icon: React.ComponentType<{ width?: number | string; height?: number | string }>;
  badge?: number;
  group?: string;
}

export interface WorkspaceShellProps<T extends string = string> {
  kind: 'Admin' | 'Daily' | 'Desk' | 'Control Plane' | 'Advertiser';
  businessName: string;
  logoUrl?: string;
  nav: WorkspaceNavItem<T>[];
  active: T;
  onNavigate: (id: T) => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onSignOut?: () => void;
  offline?: boolean;
  queuedChanges?: number;
  showB2BAdSlot?: boolean;
  topBanner?: React.ReactNode;
  children: React.ReactNode;
}

export function WorkspaceShell<T extends string>({
  kind,
  businessName,
  logoUrl,
  nav,
  active,
  onNavigate,
  theme,
  onToggleTheme,
  onSignOut,
  offline = false,
  queuedChanges = 0,
  showB2BAdSlot = false,
  topBanner,
  children,
}: WorkspaceShellProps<T>) {
  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'grid',
        gridTemplateColumns: '240px 1fr',
        background: theme === 'dark' ? '#09090b' : '#fafafa',
        color: theme === 'dark' ? '#f4f4f5' : '#18181b',
        fontFamily: 'var(--chth-font-sans, system-ui, sans-serif)',
      }}
    >
      <aside
        style={{
          borderInlineEnd: '1px solid var(--chth-line, rgba(148,163,184,0.18))',
          padding: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {logoUrl ? (
            <img
              src={logoUrl}
              alt={businessName}
              style={{ width: 32, height: 32, borderRadius: '8px', objectFit: 'cover' }}
            />
          ) : (
            <span
              style={{
                width: 32,
                height: 32,
                borderRadius: '8px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 700,
                background: 'var(--chth-accent, #f59e0b)',
                color: '#111827',
              }}
            >
              {businessName.slice(0, 1).toUpperCase()}
            </span>
          )}
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: '14px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {businessName}
            </div>
            <div style={{ fontSize: '11px', opacity: 0.6 }}>{kind}</div>
          </div>
        </div>

        <nav style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: 1 }}>
          {nav.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === active;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  padding: '8px 10px',
                  borderRadius: '8px',
                  border: 'none',
                  background: isActive ? 'var(--chth-product-accent-soft, rgba(245,158,11,0.16))' : 'transparent',
                  color: isActive ? 'var(--chth-product-accent, #f59e0b)' : 'inherit',
                  fontWeight: isActive ? 600 : 500,
                  fontSize: '13px',
                  cursor: 'pointer',
                  textAlign: 'start',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Icon width={16} height={16} />
                  {item.label}
                </span>
                {typeof item.badge === 'number' && item.badge > 0 && <Badge tone="accent">{item.badge}</Badge>}
              </button>
            );
          })}
        </nav>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <Button variant="secondary" size="sm" onClick={onToggleTheme} aria-label="Toggle theme">
            {theme === 'dark' ? <Sun width={14} height={14} /> : <Moon width={14} height={14} />}
          </Button>
          {onSignOut && (
            <Button variant="secondary" size="sm" onClick={onSignOut}>
              <LogOut width={14} height={14} />
              Sign out
            </Button>
          )}
        </div>
      </aside>

      <main style={{ padding: '20px 24px', minWidth: 0 }}>
        {offline && (
          <div style={{ marginBottom: '12px' }}>
            <Notice tone="warning">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <WifiOff width={14} height={14} />
                Offline mode — {queuedChanges} queued change(s) will sync automatically when reconnected.
              </span>
            </Notice>
          </div>
        )}
        {topBanner}
        {showB2BAdSlot && <B2BAdSlot placement="admin_banner" />}
        {children}
      </main>
    </div>
  );
}
