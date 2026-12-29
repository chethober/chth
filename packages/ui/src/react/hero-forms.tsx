import React, { useMemo, useState } from 'react';
import {
  Calendar,
  ComboBox,
  DateField,
  DatePicker,
  DateRangePicker,
  I18nProvider,
  Input,
  InputGroup,
  InputOTP,
  ListBox,
  RangeCalendar,
  Select,
  TimeField,
  type Key,
} from '@heroui/react';
import { Calendar as CalendarIcon, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import type { DateValue } from '@internationalized/date';
import { toPersianDigits } from '../jalali.ts';
import { useUiLocale } from './locale.tsx';
import {
  calendarDateToIso,
  isoTimeToTime,
  isoToCalendarDate,
  joinDateTime,
  normalizeDigitsInput,
  splitDateTime,
  timeToIso,
} from './date-utils.ts';

export {
  calendarDateToIso,
  isoTimeToTime,
  isoToCalendarDate,
  joinDateTime,
  normalizeDigitsInput,
  persianEsfandDays,
  splitDateTime,
  timeToIso,
} from './date-utils.ts';

const EMPTY_KEY = '__chth_empty__';

function toKey(value: string): Key {
  return value === '' ? EMPTY_KEY : value;
}

function fromKey(key: Key | null): string {
  if (key === null || key === undefined) return '';
  const s = String(key);
  return s === EMPTY_KEY ? '' : s;
}

function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

function activeCalendarLocale(locale: 'fa' | 'en'): string {
  return locale === 'fa' ? 'fa-IR-u-ca-persian' : 'en-US';
}

function activeTimeLocale(locale: 'fa' | 'en'): string {
  return locale === 'fa' ? 'fa-IR' : 'en-US';
}

function normalizeTypedDigitForLocale(ch: string, locale: 'fa' | 'en'): string {
  const ascii = normalizeDigitsInput(ch);
  if (!/^\d+$/.test(ascii)) return ch;
  return locale === 'fa' ? toPersianDigits(ascii) : ascii;
}

function useSegmentDigitPaste(locale: 'fa' | 'en') {
  return (e: React.ClipboardEvent<HTMLElement>) => {
    const raw = e.clipboardData?.getData('text');
    if (!raw) return;
    const ascii = normalizeDigitsInput(raw);
    if (ascii === raw) return;
    e.preventDefault();
    const target = e.target as HTMLElement | null;
    if (!target) return;
    const normalized = locale === 'fa' ? toPersianDigits(ascii) : ascii;
    document.execCommand?.('insertText', false, normalized);
  };
}

function CalendarHeader({ isFa }: { isFa: boolean }) {
  const PrevIcon = isFa ? ChevronRight : ChevronLeft;
  const NextIcon = isFa ? ChevronLeft : ChevronRight;
  return (
    <Calendar.Header>
      <Calendar.Heading />
      <Calendar.NavButton slot="previous" aria-label={isFa ? 'ماه قبل' : 'Previous month'}>
        <PrevIcon size={16} aria-hidden="true" />
      </Calendar.NavButton>
      <Calendar.NavButton slot="next" aria-label={isFa ? 'ماه بعد' : 'Next month'}>
        <NextIcon size={16} aria-hidden="true" />
      </Calendar.NavButton>
    </Calendar.Header>
  );
}

function RangeCalendarHeader({ isFa }: { isFa: boolean }) {
  const PrevIcon = isFa ? ChevronRight : ChevronLeft;
  const NextIcon = isFa ? ChevronLeft : ChevronRight;
  return (
    <RangeCalendar.Header>
      <RangeCalendar.Heading />
      <RangeCalendar.NavButton slot="previous" aria-label={isFa ? 'ماه قبل' : 'Previous month'}>
        <PrevIcon size={16} aria-hidden="true" />
      </RangeCalendar.NavButton>
      <RangeCalendar.NavButton slot="next" aria-label={isFa ? 'ماه بعد' : 'Next month'}>
        <NextIcon size={16} aria-hidden="true" />
      </RangeCalendar.NavButton>
    </RangeCalendar.Header>
  );
}

/* -------------------------------------------------------------------- Dates */

export interface ChthDatePickerProps {
  id?: string;
  value: string;
  onChange: (iso: string) => void;
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  name?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
  locale?: 'fa' | 'en';
  className?: string;
  style?: React.CSSProperties;
}

/** HeroUI v3 DatePicker with PersianCalendar (Saturday-first, Persian digits) in fa and Gregorian in en. Emits ISO YYYY-MM-DD. */
export function ChthDatePicker({
  id,
  value,
  onChange,
  min,
  max,
  required,
  disabled,
  invalid,
  name,
  'aria-label': ariaLabel,
  'aria-describedby': describedBy,
  locale: localeProp,
  className,
  style,
}: ChthDatePickerProps) {
  const ctxLocale = useUiLocale();
  const locale = localeProp ?? (ctxLocale === 'fa' ? 'fa' : 'en');
  const isFa = locale === 'fa';
  const cal = isFa ? 'persian' : 'gregorian';

  const parsedValue = useMemo(() => isoToCalendarDate(value, cal), [value, cal]);
  const parsedMin = useMemo(() => isoToCalendarDate(min, cal) ?? undefined, [min, cal]);
  const parsedMax = useMemo(() => isoToCalendarDate(max, cal) ?? undefined, [max, cal]);
  const onPaste = useSegmentDigitPaste(locale);

  return (
    <div
      className={cx('chth-date-wrap', className)}
      style={style}
      onPasteCapture={onPaste}
      onBeforeInputCapture={(e: React.FormEvent<HTMLDivElement>) => {
        const ev = e.nativeEvent as InputEvent;
        if (ev.data) {
          const norm = normalizeTypedDigitForLocale(ev.data, locale);
          if (norm !== ev.data) {
            e.preventDefault();
            document.execCommand?.('insertText', false, norm);
          }
        }
      }}
    >
      <I18nProvider locale={activeCalendarLocale(locale)}>
        <DatePicker
          name={name}
          value={parsedValue}
          onChange={(next: DateValue | null) => onChange(calendarDateToIso(next))}
          minValue={parsedMin}
          maxValue={parsedMax}
          isRequired={required}
          isDisabled={disabled}
          isInvalid={invalid}
          aria-label={ariaLabel || (isFa ? 'تاریخ' : 'Date')}
          aria-describedby={describedBy}
          className="chth-date-picker"
          data-control-id={id}
        >
          <DateField.Group className="chth-date-picker__group">
            <DateField.Input className="chth-date-picker__input">
              {(segment) => (
                <DateField.Segment segment={segment} className="chth-date-picker__segment" />
              )}
            </DateField.Input>
            <DatePicker.Trigger className="chth-date-picker__trigger" aria-label={isFa ? 'باز کردن تقویم' : 'Open calendar'}>
              <DatePicker.TriggerIndicator>
                <CalendarIcon size={16} aria-hidden="true" />
              </DatePicker.TriggerIndicator>
            </DatePicker.Trigger>
          </DateField.Group>
        <DatePicker.Popover className="chth-popover chth-date-popover" placement="bottom start">
          <Calendar
            firstDayOfWeek={isFa ? 'sat' : 'sun'}
            aria-label={ariaLabel || (isFa ? 'تقویم' : 'Calendar')}
            className="chth-calendar"
          >
            <CalendarHeader isFa={isFa} />
            <Calendar.Grid weekdayStyle={isFa ? 'narrow' : 'short'}>
              <Calendar.GridHeader>
                {(day) => <Calendar.HeaderCell>{day}</Calendar.HeaderCell>}
              </Calendar.GridHeader>
              <Calendar.GridBody>
                {(date) => <Calendar.Cell date={date} />}
              </Calendar.GridBody>
            </Calendar.Grid>
          </Calendar>
        </DatePicker.Popover>
      </DatePicker>
    </I18nProvider>
    </div>
  );
}

export interface ChthDateRangePickerProps {
  start: string;
  end: string;
  onChange: (range: { start: string; end: string }) => void;
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  'aria-label'?: string;
  locale?: 'fa' | 'en';
  className?: string;
  style?: React.CSSProperties;
}

/** HeroUI v3 DateRangePicker with PersianCalendar (Saturday-first) in fa and Gregorian in en. Emits ISO YYYY-MM-DD start/end. */
export function ChthDateRangePicker({
  start,
  end,
  onChange,
  min,
  max,
  required,
  disabled,
  invalid,
  'aria-label': ariaLabel,
  locale: localeProp,
  className,
  style,
}: ChthDateRangePickerProps) {
  const ctxLocale = useUiLocale();
  const locale = localeProp ?? (ctxLocale === 'fa' ? 'fa' : 'en');
  const isFa = locale === 'fa';
  const cal = isFa ? 'persian' : 'gregorian';

  const parsedStart = useMemo(() => isoToCalendarDate(start, cal), [start, cal]);
  const parsedEnd = useMemo(() => isoToCalendarDate(end, cal), [end, cal]);
  const parsedMin = useMemo(() => isoToCalendarDate(min, cal) ?? undefined, [min, cal]);
  const parsedMax = useMemo(() => isoToCalendarDate(max, cal) ?? undefined, [max, cal]);

  const value = parsedStart && parsedEnd ? { start: parsedStart, end: parsedEnd } : null;

  return (
    <I18nProvider locale={activeCalendarLocale(locale)}>
      <DateRangePicker
        value={value}
        onChange={(next: { start: DateValue; end: DateValue } | null) => {
          onChange({
            start: calendarDateToIso(next?.start),
            end: calendarDateToIso(next?.end),
          });
        }}
        minValue={parsedMin}
        maxValue={parsedMax}
        isRequired={required}
        isDisabled={disabled}
        isInvalid={invalid}
        aria-label={ariaLabel || (isFa ? 'بازه تاریخ' : 'Date range')}
        className={cx('chth-date-picker chth-date-range-picker', className)}
        style={style}
      >
        <DateField.Group className="chth-date-picker__group">
          <DateField.Input slot="start" className="chth-date-picker__input">
            {(segment) => <DateField.Segment segment={segment} className="chth-date-picker__segment" />}
          </DateField.Input>
          <DateRangePicker.RangeSeparator aria-hidden="true">–</DateRangePicker.RangeSeparator>
          <DateField.Input slot="end" className="chth-date-picker__input">
            {(segment) => <DateField.Segment segment={segment} className="chth-date-picker__segment" />}
          </DateField.Input>
          <DateRangePicker.Trigger className="chth-date-picker__trigger" aria-label={isFa ? 'باز کردن تقویم' : 'Open calendar'}>
            <DateRangePicker.TriggerIndicator>
              <CalendarIcon size={16} aria-hidden="true" />
            </DateRangePicker.TriggerIndicator>
          </DateRangePicker.Trigger>
        </DateField.Group>
        <DateRangePicker.Popover className="chth-popover chth-date-popover" placement="bottom start">
          <RangeCalendar
            firstDayOfWeek={isFa ? 'sat' : 'sun'}
            aria-label={ariaLabel || (isFa ? 'تقویم بازه تاریخ' : 'Date range calendar')}
            className="chth-calendar"
          >
            <RangeCalendarHeader isFa={isFa} />
            <RangeCalendar.Grid weekdayStyle={isFa ? 'narrow' : 'short'}>
              <RangeCalendar.GridHeader>
                {(day) => <RangeCalendar.HeaderCell>{day}</RangeCalendar.HeaderCell>}
              </RangeCalendar.GridHeader>
              <RangeCalendar.GridBody>
                {(date) => <RangeCalendar.Cell date={date} />}
              </RangeCalendar.GridBody>
            </RangeCalendar.Grid>
          </RangeCalendar>
        </DateRangePicker.Popover>
      </DateRangePicker>
    </I18nProvider>
  );
}

export interface ChthTimePickerProps {
  id?: string;
  value: string;
  onChange: (hhmm: string) => void;
  required?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  name?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
  locale?: 'fa' | 'en';
  className?: string;
  style?: React.CSSProperties;
}

/** HeroUI v3 24-hour TimeField with Persian digits in fa and Latin digits in en. Emits HH:MM. */
export function ChthTimePicker({
  id,
  value,
  onChange,
  required,
  disabled,
  invalid,
  name,
  'aria-label': ariaLabel,
  'aria-describedby': describedBy,
  locale: localeProp,
  className,
  style,
}: ChthTimePickerProps) {
  const ctxLocale = useUiLocale();
  const locale = localeProp ?? (ctxLocale === 'fa' ? 'fa' : 'en');
  const isFa = locale === 'fa';
  const parsedTime = useMemo(() => isoTimeToTime(value), [value]);
  const onPaste = useSegmentDigitPaste(locale);

  return (
    <div
      className={cx('chth-date-wrap', className)}
      style={style}
      onPasteCapture={onPaste}
      onBeforeInputCapture={(e: React.FormEvent<HTMLDivElement>) => {
        const ev = e.nativeEvent as InputEvent;
        if (ev.data) {
          const norm = normalizeTypedDigitForLocale(ev.data, locale);
          if (norm !== ev.data) {
            e.preventDefault();
            document.execCommand?.('insertText', false, norm);
          }
        }
      }}
    >
      <I18nProvider locale={activeTimeLocale(locale)}>
        <TimeField
          name={name}
          value={parsedTime}
          onChange={(next: { hour: number; minute: number } | null) => onChange(timeToIso(next))}
          hourCycle={24}
          granularity="minute"
          isRequired={required}
          isDisabled={disabled}
          isInvalid={invalid}
          aria-label={ariaLabel || (isFa ? 'ساعت' : 'Time')}
          aria-describedby={describedBy}
          className="chth-time-picker"
          data-control-id={id}
        >
          <TimeField.Group className="chth-date-picker__group" dir="ltr">
            <TimeField.Input className="chth-date-picker__input">
              {(segment) => (
                <TimeField.Segment segment={segment} className="chth-date-picker__segment" />
              )}
            </TimeField.Input>
          </TimeField.Group>
        </TimeField>
      </I18nProvider>
    </div>
  );
}

export interface ChthDateTimePickerProps {
  id?: string;
  value: string;
  onChange: (isoDateTime: string) => void;
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  'aria-label'?: string;
  locale?: 'fa' | 'en';
  className?: string;
  style?: React.CSSProperties;
}

/** Combined Jalali/Gregorian date picker + 24h time field emitting `YYYY-MM-DDTHH:MM`. */
export function ChthDateTimePicker({
  id,
  value,
  onChange,
  min,
  max,
  required,
  disabled,
  invalid,
  'aria-label': ariaLabel,
  locale: localeProp,
  className,
  style,
}: ChthDateTimePickerProps) {
  const ctxLocale = useUiLocale();
  const locale = localeProp ?? (ctxLocale === 'fa' ? 'fa' : 'en');
  const isFa = locale === 'fa';
  const parts = splitDateTime(value);

  return (
    <div className={cx('chth-datetime-picker', className)} style={style}>
      <ChthDatePicker
        id={id}
        value={parts.date}
        onChange={(nextDate) => onChange(nextDate ? joinDateTime(nextDate, parts.time || '09:00') : '')}
        min={min}
        max={max}
        required={required}
        disabled={disabled}
        invalid={invalid}
        locale={locale}
        aria-label={ariaLabel || (isFa ? 'تاریخ' : 'Date')}
      />
      <ChthTimePicker
        value={parts.time}
        onChange={(nextTime) => {
          if (!parts.date) return;
          onChange(joinDateTime(parts.date, nextTime || '00:00'));
        }}
        required={required}
        disabled={disabled}
        invalid={invalid}
        locale={locale}
        aria-label={isFa ? 'ساعت' : 'Time'}
      />
    </div>
  );
}

/* ------------------------------------------------------------------- Select */

export interface ChthSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface ChthSelectProps {
  id?: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  options: ChthSelectOption[];
  placeholder?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
  disabled?: boolean;
  required?: boolean;
  invalid?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

/** HeroUI v3 Select wrapper supporting empty-string values, RTL popovers above the tab-bar, and >= 44px targets. */
export function ChthSelect({
  id,
  name,
  value,
  onChange,
  options,
  placeholder,
  'aria-label': ariaLabel,
  'aria-describedby': describedBy,
  disabled,
  required,
  invalid,
  className,
  style,
}: ChthSelectProps) {
  const ctxLocale = useUiLocale();
  const isFa = ctxLocale === 'fa';
  const selectedOpt = options.find((o) => o.value === value);

  return (
    <Select
      id={id}
      name={name}
      value={toKey(value)}
      onChange={(key) => onChange(fromKey(key))}
      isDisabled={disabled}
      isRequired={required}
      isInvalid={invalid}
      placeholder={placeholder || (isFa ? 'انتخاب…' : 'Select…')}
      aria-label={ariaLabel}
      aria-describedby={describedBy}
      className={cx('chth-select-root', className)}
      style={style}
    >
      <Select.Trigger className="chth-select-trigger">
        <Select.Value>{() => selectedOpt?.label ?? placeholder ?? (isFa ? 'انتخاب…' : 'Select…')}</Select.Value>
        <Select.Indicator>
          <ChevronDown size={16} aria-hidden="true" />
        </Select.Indicator>
      </Select.Trigger>
      <Select.Popover className="chth-popover chth-select-popover">
        <ListBox>
          {options.map((opt) => (
            <ListBox.Item
              key={toKey(opt.value)}
              id={toKey(opt.value)}
              textValue={opt.label}
              isDisabled={opt.disabled}
            >
              {opt.label}
              <ListBox.ItemIndicator />
            </ListBox.Item>
          ))}
        </ListBox>
      </Select.Popover>
    </Select>
  );
}

export interface ChthComboboxProps extends ChthSelectProps {
  emptyMessage?: string;
}

/** Searchable HeroUI v3 ComboBox for long lists (customers, catalog items, staff). */
export function ChthCombobox({
  id,
  name,
  value,
  onChange,
  options,
  placeholder,
  emptyMessage,
  'aria-label': ariaLabel,
  'aria-describedby': describedBy,
  disabled,
  required,
  invalid,
  className,
  style,
}: ChthComboboxProps) {
  const ctxLocale = useUiLocale();
  const isFa = ctxLocale === 'fa';
  const selectedOpt = options.find((o) => o.value === value);
  const [inputValue, setInputValue] = useState(selectedOpt?.label ?? '');
  const [focused, setFocused] = useState(false);

  const displayInput = focused ? inputValue : (selectedOpt?.label ?? '');
  const filteredOptions = useMemo(() => {
    const q = normalizeDigitsInput(displayInput).trim().toLowerCase();
    if (!focused || !q || q === normalizeDigitsInput(selectedOpt?.label ?? '').trim().toLowerCase()) {
      return options;
    }
    return options.filter((o) => normalizeDigitsInput(o.label).toLowerCase().includes(q));
  }, [displayInput, focused, options, selectedOpt?.label]);

  return (
    <ComboBox
      id={id}
      name={name}
      selectedKey={value === '' && !options.some((o) => o.value === '') ? null : toKey(value)}
      onSelectionChange={(key) => {
        const nextVal = fromKey(key);
        onChange(nextVal);
        const match = options.find((o) => o.value === nextVal);
        setInputValue(match?.label ?? '');
        setFocused(false);
      }}
      inputValue={displayInput}
      onInputChange={(next) => setInputValue(next)}
      onOpenChange={(open) => {
        setFocused(open);
        if (open) {
          setInputValue(selectedOpt?.label ?? '');
        }
      }}
      allowsEmptyCollection
      menuTrigger="focus"
      isDisabled={disabled}
      isRequired={required}
      isInvalid={invalid}
      aria-label={ariaLabel}
      aria-describedby={describedBy}
      className={cx('chth-combobox-root', className)}
      style={style}
    >
      <ComboBox.InputGroup className="chth-combobox-group">
        <Input
          placeholder={placeholder || (isFa ? 'جستجو و انتخاب…' : 'Search and select…')}
          className="chth-combobox-input"
          onFocus={() => {
            setFocused(true);
            setInputValue(selectedOpt?.label ?? '');
          }}
        />
        <ComboBox.Trigger className="chth-combobox-trigger" aria-label={isFa ? 'باز کردن فهرست' : 'Open options'}>
          <ChevronDown size={16} aria-hidden="true" />
        </ComboBox.Trigger>
      </ComboBox.InputGroup>
      <ComboBox.Popover className="chth-popover chth-select-popover">
        <ListBox
          renderEmptyState={() => (
            <div className="chth-combobox-empty">
              {emptyMessage || (isFa ? 'موردی یافت نشد' : 'No matches found')}
            </div>
          )}
        >
          {filteredOptions.map((opt) => (
            <ListBox.Item
              key={toKey(opt.value)}
              id={toKey(opt.value)}
              textValue={opt.label}
              isDisabled={opt.disabled}
            >
              {opt.label}
              <ListBox.ItemIndicator />
            </ListBox.Item>
          ))}
        </ListBox>
      </ComboBox.Popover>
    </ComboBox>
  );
}

/* ------------------------------------------------------------------ PIN/OTP */

export interface ChthCodeInputProps {
  id?: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  /** Minimum visible boxes (default 4). */
  length?: number;
  /** Maximum digits allowed (default 4, set to 8 for variable 4-8 digit staff PINs). */
  maxLength?: number;
  /** Mask digits as dots for staff PINs. */
  mask?: boolean;
  autoComplete?: string;
  disabled?: boolean;
  invalid?: boolean;
  required?: boolean;
  'aria-label'?: string;
  'aria-describedby'?: string;
  placeholder?: string;
  className?: string;
  style?: React.CSSProperties;
}

/** Shared LTR numeric PIN/OTP input built on HeroUI InputOTP. Accepts paste and Persian/Arabic-Indic digits. */
export function ChthCodeInput({
  id,
  name,
  value,
  onChange,
  length = 4,
  maxLength = 4,
  mask = false,
  autoComplete = 'one-time-code',
  disabled,
  invalid,
  required,
  'aria-label': ariaLabel,
  'aria-describedby': describedBy,
  placeholder,
  className,
  style,
}: ChthCodeInputProps) {
  const sanitized = normalizeDigitsInput(value).replace(/\D/g, '').slice(0, maxLength);
  const slotCount =
    maxLength > length
      ? Math.min(maxLength, Math.max(length, sanitized.length + (sanitized.length >= length && sanitized.length < maxLength ? 1 : 0)))
      : length;

  return (
    <div
      className={cx('chth-code-input', mask && 'is-masked', className)}
      dir="ltr"
      data-masked={mask ? 'true' : undefined}
      style={style}
    >
      <InputOTP
        id={id}
        name={name}
        value={sanitized}
        onChange={(next) => {
          const clean = normalizeDigitsInput(next).replace(/\D/g, '').slice(0, maxLength);
          onChange(clean);
        }}
        maxLength={maxLength}
        inputMode="numeric"
        autoComplete={autoComplete}
        isDisabled={disabled}
        isInvalid={invalid}
        required={required}
        aria-label={ariaLabel}
        aria-describedby={describedBy}
        placeholder={placeholder}
        pasteTransformer={(pasted) => normalizeDigitsInput(pasted).replace(/\D/g, '').slice(0, maxLength)}
      >
        <InputOTP.Group className="chth-code-input__group">
          {Array.from({ length: slotCount }, (_, idx) => (
            <InputOTP.Slot key={idx} index={idx} className="chth-code-input__slot" />
          ))}
        </InputOTP.Group>
      </InputOTP>
    </div>
  );
}

/* --------------------------------------------------------------- InputGroup */

export interface ChthAffixGroupProps extends Omit<React.ComponentPropsWithoutRef<typeof InputGroup.Input>, 'prefix'> {
  prefix?: React.ReactNode;
  suffix?: React.ReactNode;
  groupClassName?: string;
  groupDir?: 'ltr' | 'rtl';
}

/** Shared HeroUI v3 InputGroup with prefix/suffix addons (e.g. `.chth.app` slug suffix, `https://` domain prefix). */
export function ChthAffixGroup({
  prefix,
  suffix,
  groupClassName,
  groupDir = 'ltr',
  className,
  ...inputProps
}: ChthAffixGroupProps) {
  return (
    <InputGroup fullWidth dir={groupDir} className={cx('chth-affix-group', groupClassName)}>
      {prefix !== undefined && (
        <InputGroup.Prefix className="chth-affix-group__addon" dir="ltr">
          {prefix}
        </InputGroup.Prefix>
      )}
      <InputGroup.Input className={typeof className === 'string' ? cx('chth-affix-group__input', className) : className} {...inputProps} />
      {suffix !== undefined && (
        <InputGroup.Suffix className="chth-affix-group__addon" dir="ltr">
          {suffix}
        </InputGroup.Suffix>
      )}
    </InputGroup>
  );
}
