import type { ReactNode } from 'react';

interface IconProps {
  className?: string;
}

export function VerticalIcon({ vertical, className = '' }: { vertical: string } & IconProps) {
  const icons: Record<string, ReactNode> = {
    cafe: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M5 10h11v5a5.5 5.5 0 0 1-5.5 5.5A5.5 5.5 0 0 1 5 15v-5Z"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path d="M16 11.5h2a2 2 0 0 1 0 4h-2M4 21h13" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M8.5 5c0 1.2-1 1.5-1 2.7M12.5 4.2c0 1.2-1 1.5-1 2.7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    ),
    gym: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M4 9v6M6.5 7v10M17.5 7v10M20 9v6M6.5 12h11" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    ),
    salon: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="7.5" cy="17.5" r="2.75" stroke="currentColor" strokeWidth="1.6" />
        <circle cx="16.5" cy="17.5" r="2.75" stroke="currentColor" strokeWidth="1.6" />
        <path d="M9.4 15.4 18 5M14.6 15.4 6 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    ),
    retail: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M5 9h14l-1.2 11.5H6.2L5 9Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M8.5 9V7.5a3.5 3.5 0 0 1 7 0V9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    ),
    clinic: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 3.5 19.5 6.5v5.5c0 4.6-3.2 8-7.5 9.2-4.3-1.2-7.5-4.6-7.5-9.2V6.5L12 3.5Z"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path d="M12 9v6M9 12h6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    ),
    general: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" stroke="currentColor" strokeWidth="1.6" />
        <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" stroke="currentColor" strokeWidth="1.6" />
        <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" stroke="currentColor" strokeWidth="1.6" />
        <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" stroke="currentColor" strokeWidth="1.6" />
      </svg>
    ),
  };

  return <span className={`arch-icon ${className}`.trim()}>{icons[vertical] ?? icons.general}</span>;
}

export function ModuleIcon({ moduleId, className = '' }: { moduleId: string } & IconProps) {
  const icons: Record<string, ReactNode> = {
    cafe: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="4.5" y="4.5" width="10.5" height="15" rx="2" stroke="currentColor" strokeWidth="1.6" />
        <path d="M7.5 8.5h4.5M7.5 11.5h4.5M7.5 14.5h3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        <rect x="17" y="10" width="3.5" height="3.5" rx="0.8" stroke="currentColor" strokeWidth="1.5" />
        <path d="M18.75 16v3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    ),
    gym: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="13" r="7" stroke="currentColor" strokeWidth="1.6" />
        <path d="M12 13V9M12 13l3 1.8M9.5 4h5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    book: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="4" y="5.5" width="16" height="14" rx="2.5" stroke="currentColor" strokeWidth="1.6" />
        <path d="M4 10h16M8.5 3.5V7M15.5 3.5V7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <path d="m9.5 14.5 2 2 3.5-3.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    service: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="4" y="5.5" width="16" height="14" rx="2.5" stroke="currentColor" strokeWidth="1.6" />
        <path d="M4 10h16M8.5 3.5V7M15.5 3.5V7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <path d="m9.5 14.5 2 2 3.5-3.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    store: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M4 9.5h16l-1.2-4.5H5.2L4 9.5Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M5.5 9.5v9.5h13V9.5" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M10 19v-5h4v5" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
    ),
  };

  return <span className={`arch-icon ${className}`.trim()}>{icons[moduleId] ?? icons.store}</span>;
}

export function AdVerticalIcon({
  vertical,
  className = '',
}: {
  vertical: 'cafe' | 'gym' | 'salon' | 'retail';
  className?: string;
}) {
  return <VerticalIcon vertical={vertical} className={`ad-arch-icon ${className}`.trim()} />;
}
