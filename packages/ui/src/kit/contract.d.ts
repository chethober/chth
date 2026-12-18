export type Variant = 'solid' | 'soft' | 'outline' | 'ghost';
export type Tone = 'neutral' | 'accent' | 'danger' | 'success' | 'warning' | 'info';
export type Size = 'sm' | 'md' | 'lg';
export const VARIANTS: readonly Variant[];
export const TONES: readonly Tone[];
export const SIZES: readonly Size[];
export function take(a: unknown, b?: unknown): { locale: string; opts: Record<string, unknown> };
export function paint(opts?: { variant?: string; tone?: string; size?: string }, fallback?: { defaultVariant?: string; defaultTone?: string; legacyDefault?: string }): {
  variant: string;
  tone: string;
  legacy: string | null;
  fresh: boolean;
  size: string;
};
export function sizeOf(size: string | undefined, allowed?: readonly string[], fallback?: string): string;
export function buttonClasses(opts?: {
  variant?: string;
  tone?: string;
  size?: string;
  iconOnly?: boolean;
  block?: boolean;
  loading?: boolean;
}): string;
export function isolate(s: string): string;
export function bidi(s: unknown, locale: string): string;
export function digits(n: number, locale?: string, options?: Intl.NumberFormatOptions): string;
export function formatTime(value: unknown, locale?: string): string;
