import { Globe } from 'lucide-react';
import { setLocale, useLocale } from '../i18n';

/** FA/EN toggle matching the shared CHTH navbar control. */
export function LanguageMenu({ className }: { className?: string }) {
  const locale = useLocale();
  const next = locale === 'fa' ? 'en' : 'fa';
  return (
    <button
      type="button"
      className={`chth-nav__icon chth-lang-toggle${className ? ` ${className}` : ''}`}
      aria-label={next === 'en' ? 'English' : 'فارسی'}
      title={next === 'en' ? 'English' : 'فارسی'}
      onClick={() => setLocale(next)}
    >
      <Globe width={16} height={16} aria-hidden="true" />
    </button>
  );
}
