import { useUiLocale } from '../react/locale.tsx';
import type { GymLocale } from './types.ts';

export function useGymLocale(override?: GymLocale): GymLocale {
  const locale = useUiLocale();
  if (override) return override;
  return locale === 'en' ? 'en' : 'fa';
}
