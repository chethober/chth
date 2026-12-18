import type React from 'react';
import type { Locale } from './locales.js';
import type { ButtonOptions, FieldOptions, SegmentedOptions, SwitchOptions } from './controls.js';
import type { AvatarOptions, ChipOptions, EmptyStateOptions, Tone } from './display.js';
import type { StepperOptions } from './ui.js';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'solid' | 'soft' | 'outline' | 'accent' | 'tonal' | 'danger-ghost';

export type KitButtonProps = Omit<ButtonOptions, 'label' | 'variant'> & {
  locale?: Locale;
  label?: string;
  variant?: ButtonVariant;
  tone?: Tone;
  onClick?: React.MouseEventHandler<HTMLElement>;
  children?: React.ReactNode;
};

export interface CheckboxProps {
  locale?: Locale;
  label: string;
  name?: string;
  id?: string;
  checked?: boolean;
  disabled?: boolean;
  error?: string;
  invalid?: boolean;
  className?: string;
  onChange?: (checked: boolean) => void;
}

export interface RadioGroupProps {
  locale?: Locale;
  label: string;
  name: string;
  value?: string;
  options: { value: string; label: string; disabled?: boolean }[];
  className?: string;
  onChange?: (value: string) => void;
}

export interface SliderProps {
  locale?: Locale;
  label: string;
  name?: string;
  id?: string;
  min?: number;
  max?: number;
  step?: number;
  value?: number;
  unit?: string;
  disabled?: boolean;
  className?: string;
  onChange?: (value: number) => void;
}

export function Button(props: KitButtonProps): React.ReactElement;
export function Stepper(props: StepperOptions & { locale?: Locale; onChange?: (value: number | string) => void }): React.ReactElement;
export function Switch(props: SwitchOptions & { locale?: Locale; onChange?: (checked: boolean) => void }): React.ReactElement;
export function Segmented(props: SegmentedOptions & { locale?: Locale; onChange?: (value: string) => void }): React.ReactElement;
export function Chip(props: ChipOptions & { locale?: Locale; onChange?: (selected: boolean) => void }): React.ReactElement;
export const Chips: typeof Chip;
export function EmptyState(props: EmptyStateOptions & { locale?: Locale }): React.ReactElement;
export const Empty: typeof EmptyState;
export function Avatar(props: AvatarOptions & { locale?: Locale }): React.ReactElement;
export function AvatarGroup(props: { locale?: Locale; people: { name: string; src?: string }[]; max?: number; size?: 'xs' | 'sm' | 'md' | 'lg'; label?: string; className?: string }): React.ReactElement;
export function Field(props: FieldOptions & { locale?: Locale; onChange?: (value: string) => void }): React.ReactElement;
export function Checkbox(props: CheckboxProps): React.ReactElement;
export function RadioGroup(props: RadioGroupProps): React.ReactElement;
export function Slider(props: SliderProps): React.ReactElement;
export function Progress(props: { locale?: Locale; value: number; max?: number; label?: string; tone?: Tone; className?: string }): React.ReactElement;
export function Notice(props: { locale?: Locale; tone?: Tone; title?: string; text?: string; className?: string }): React.ReactElement;
