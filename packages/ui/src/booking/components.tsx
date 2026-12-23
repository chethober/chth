import React from 'react';
import { Calendar, CheckCircle2, ChevronLeft, ChevronRight, Clock, Download, UserCheck, Users, XCircle } from 'lucide-react';
import {
  SATURDAY_FIRST_WEEKDAYS,
  WEEKDAY_SHORT,
  buildMonthGrid,
  formatDigits,
  formatDisplayDate,
  formatTime24h,
} from '../jalali.ts';
import { formatMoney } from '../money.ts';
import { GymWeeklyPlanGrid } from '../gym/weeklyPlan.tsx';
import type { GymWeeklySlot } from '../gym/types.ts';
import { CheckoutSheet } from '../public/index.tsx';
import { Button, Input } from '../react/primitives.tsx';
import {
  bookingStatusLabel,
  bookingStatusTone,
  buildJalaliDateStrip,
  getInitials,
  type BookingConfirmationData,
  type BookingLocale,
  type BookingManageData,
  type BookingServiceItem,
  type BookingStaffMember,
  type BookingTimeSlot,
  type BookingTimelineItem,
} from './types.ts';

export function BookingServiceCard({
  service,
  selected,
  currency = 'IRT',
  locale = 'fa',
  onToggle,
}: {
  service: BookingServiceItem;
  selected?: boolean;
  currency?: string;
  locale?: BookingLocale;
  onToggle?: (id: string) => void;
}) {
  const duration = service.durationMinutes ?? 30;
  return (
    <button
      type="button"
      className="bk-service-card"
      aria-pressed={Boolean(selected)}
      onClick={() => onToggle?.(service.id)}
    >
      <div className="bk-service-head">
        <h3 className="bk-service-title">{service.name}</h3>
        <span className="bs-pill bs-pill--neutral">
          {formatDigits(duration, locale)} {locale === 'fa' ? 'دقیقه' : 'min'}
        </span>
      </div>
      {service.description && <p className="bk-service-desc">{service.description}</p>}
      <div className="bk-service-foot">
        <span className="bk-service-price">
          {formatMoney(service.basePrice, { currency: currency || 'IRT', locale })}
        </span>
        {selected && (
          <span className="bs-pill bs-pill--accent">
            {locale === 'fa' ? 'انتخاب شده' : 'Selected'}
          </span>
        )}
      </div>
    </button>
  );
}

export function BookingServiceList({
  services,
  selectedIds,
  currency = 'IRT',
  locale = 'fa',
  onToggle,
}: {
  services: BookingServiceItem[];
  selectedIds: string[];
  currency?: string;
  locale?: BookingLocale;
  onToggle: (id: string) => void;
}) {
  return (
    <div className="bk bk-service-grid">
      {services.map((svc) => (
        <BookingServiceCard
          key={svc.id}
          service={svc}
          selected={selectedIds.includes(svc.id)}
          currency={currency}
          locale={locale}
          onToggle={onToggle}
        />
      ))}
    </div>
  );
}

export function BookingStaffPicker({
  staff,
  selectedId,
  anyLabel,
  locale = 'fa',
  onSelect,
}: {
  staff: BookingStaffMember[];
  selectedId: string;
  anyLabel?: string;
  locale?: BookingLocale;
  onSelect: (staffId: string) => void;
}) {
  return (
    <div className="bk bk-staff-rail" role="group" aria-label={locale === 'fa' ? 'انتخاب متخصص' : 'Choose specialist'}>
      <button
        type="button"
        className="bk-staff-card"
        aria-pressed={selectedId === ''}
        onClick={() => onSelect('')}
      >
        <span className="bk-staff-avatar" aria-hidden="true">
          <Users width={18} height={18} />
        </span>
        <span className="bk-staff-meta">
          <span className="bk-staff-name">{anyLabel || (locale === 'fa' ? 'اولین متخصص آزاد' : 'Any specialist')}</span>
          <span className="bk-staff-role">{locale === 'fa' ? 'سریع‌ترین زمان' : 'Fastest slot'}</span>
        </span>
      </button>
      {staff.map((member) => (
        <button
          key={member.id}
          type="button"
          className="bk-staff-card"
          aria-pressed={selectedId === member.id}
          onClick={() => onSelect(member.id)}
        >
          {member.avatarUrl ? (
            <img className="bk-staff-avatar" src={member.avatarUrl} alt={member.name} />
          ) : (
            <span className="bk-staff-avatar" aria-hidden="true">
              {getInitials(member.name)}
            </span>
          )}
          <span className="bk-staff-meta">
            <span className="bk-staff-name">{member.name}</span>
            {member.role && <span className="bk-staff-role">{member.role}</span>}
          </span>
        </button>
      ))}
    </div>
  );
}

export function BookingDateStrip({
  startIso,
  selectedIso,
  count = 14,
  locale = 'fa',
  onSelect,
}: {
  startIso: string;
  selectedIso: string;
  count?: number;
  locale?: BookingLocale;
  onSelect: (isoDate: string) => void;
}) {
  const days = buildJalaliDateStrip(startIso, count, locale);
  return (
    <div className="bk bk-date-strip" role="group" aria-label={locale === 'fa' ? 'انتخاب تاریخ' : 'Pick a date'}>
      {days.map((d) => (
        <button
          key={d.isoDate}
          type="button"
          className="bk-date-chip"
          aria-pressed={selectedIso === d.isoDate}
          onClick={() => onSelect(d.isoDate)}
        >
          <span className="bk-date-chip-wd">{d.weekdayShort}</span>
          <span className="bk-date-chip-day">{d.dayLabel}</span>
          <span className="bk-date-chip-mo">{d.monthLabel}</span>
        </button>
      ))}
    </div>
  );
}

export function BookingCalendar({
  year,
  month,
  selectedIso,
  locale = 'fa',
  onPrevMonth,
  onNextMonth,
  onSelect,
}: {
  year: number;
  month: number;
  selectedIso: string;
  locale?: BookingLocale;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onSelect: (isoDate: string) => void;
}) {
  const calendar = locale === 'fa' ? 'persian' : 'gregorian';
  const grid = buildMonthGrid(calendar, year, month);
  return (
    <div className="bk bk-cal">
      <div className="bk-cal-head">
        <Button type="button" size="sm" variant="ghost" onClick={onPrevMonth} aria-label={locale === 'fa' ? 'ماه قبل' : 'Previous month'}>
          {locale === 'fa' ? <ChevronRight width={16} height={16} /> : <ChevronLeft width={16} height={16} />}
        </Button>
        <strong style={{ fontSize: 14 }}>{locale === 'fa' ? grid.labelFa : grid.labelEn}</strong>
        <Button type="button" size="sm" variant="ghost" onClick={onNextMonth} aria-label={locale === 'fa' ? 'ماه بعد' : 'Next month'}>
          {locale === 'fa' ? <ChevronLeft width={16} height={16} /> : <ChevronRight width={16} height={16} />}
        </Button>
      </div>
      <div className="bk-cal-weekdays">
        {SATURDAY_FIRST_WEEKDAYS.map((wd) => (
          <div key={wd} className="bk-cal-wd">
            {WEEKDAY_SHORT[wd]?.[locale]}
          </div>
        ))}
      </div>
      <div className="bk-cal-grid">
        {grid.cells.map((cell, idx) =>
          cell.isCurrentMonth ? (
            <button
              key={cell.isoDate}
              type="button"
              className="bk-cal-day"
              aria-pressed={selectedIso === cell.isoDate}
              onClick={() => onSelect(cell.isoDate)}
            >
              {formatDigits(cell.dayNumber, locale)}
            </button>
          ) : (
            <div key={`blank-${idx}`} />
          ),
        )}
      </div>
    </div>
  );
}

export function BookingTimeSlotGrid({
  slots,
  selectedStartAt,
  timeZone = 'Asia/Tehran',
  locale = 'fa',
  onSelect,
  empty,
}: {
  slots: BookingTimeSlot[];
  selectedStartAt: string;
  timeZone?: string;
  locale?: BookingLocale;
  onSelect: (startAt: string) => void;
  empty?: React.ReactNode;
}) {
  const openCount = slots.filter((s) => s.available).length;
  return (
    <div className="bk" style={{ display: 'grid', gap: 10 }}>
      {slots.length > 0 && (
        <div className="bk-slots">
          {slots.map((slot) => (
            <button
              key={slot.startAt}
              type="button"
              className={`bk-slot ${slot.held ? 'is-held' : ''}`}
              disabled={!slot.available && !slot.held}
              aria-pressed={selectedStartAt === slot.startAt}
              onClick={() => onSelect(slot.startAt)}
            >
              <span dir="ltr">{formatTime24h(slot.startAt, timeZone, locale)}</span>
            </button>
          ))}
        </div>
      )}
      {openCount === 0 && empty}
    </div>
  );
}

export function BookingSummarySheet({
  open,
  onClose,
  title,
  services,
  staffName,
  startAt,
  totalAmount,
  currency = 'IRT',
  timeZone = 'Asia/Tehran',
  locale = 'fa',
  holdMessage,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  services: BookingServiceItem[];
  staffName?: string;
  startAt?: string;
  totalAmount: number;
  currency?: string;
  timeZone?: string;
  locale?: BookingLocale;
  holdMessage?: string;
  children?: React.ReactNode;
}) {
  return (
    <CheckoutSheet
      open={open}
      onClose={onClose}
      title={title || (locale === 'fa' ? 'خلاصه و تأیید نوبت' : 'Booking summary')}
    >
      <div className="bk" style={{ display: 'grid', gap: 12 }}>
        {holdMessage && (
          <div className="bs-pill bs-pill--warning" style={{ justifySelf: 'start' }}>
            <Clock width={14} height={14} />
            <span>{holdMessage}</span>
          </div>
        )}
        <div className="bk-summary-rows">
          {services.map((s) => (
            <div key={s.id} className="bk-summary-row">
              <span>{s.name}</span>
              <strong>{formatMoney(s.basePrice, { currency: currency || 'IRT', locale })}</strong>
            </div>
          ))}
          {staffName && (
            <div className="bk-summary-row">
              <span>{locale === 'fa' ? 'متخصص' : 'Specialist'}</span>
              <span>{staffName}</span>
            </div>
          )}
          {startAt && (
            <div className="bk-summary-row">
              <span>{locale === 'fa' ? 'زمان' : 'Date & time'}</span>
              <span>
                {formatDisplayDate(startAt, locale, timeZone)} ·{' '}
                <span dir="ltr">{formatTime24h(startAt, timeZone, locale)}</span>
              </span>
            </div>
          )}
          <div className="bk-summary-row" style={{ fontSize: 15, fontWeight: 800 }}>
            <span>{locale === 'fa' ? 'مبلغ کل' : 'Total'}</span>
            <span>{formatMoney(totalAmount, { currency: currency || 'IRT', locale })}</span>
          </div>
        </div>
        {children}
      </div>
    </CheckoutSheet>
  );
}

export function BookingConfirmationCard({
  booking,
  timeZone = 'Asia/Tehran',
  locale = 'fa',
  onManage,
}: {
  booking: BookingConfirmationData;
  timeZone?: string;
  locale?: BookingLocale;
  onManage?: (token: string) => void;
}) {
  return (
    <div className="bk bk-confirm-card">
      <div className="bk-confirm-head">
        <CheckCircle2 width={18} height={18} aria-hidden="true" />
        <strong>{locale === 'fa' ? 'نوبت شما با موفقیت ثبت شد' : 'Your booking is confirmed'}</strong>
        <span className="bs-pill bs-pill--positive">
          {formatDisplayDate(booking.startAt, locale, timeZone)} ·{' '}
          <span dir="ltr">{formatTime24h(booking.startAt, timeZone, locale)}</span>
        </span>
      </div>
      {(booking.serviceName || booking.staffName) && (
        <div className="bk-confirm-meta">
          {[booking.serviceName, booking.staffName].filter(Boolean).join(' · ')}
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {booking.icsUrl && (
          <a href={booking.icsUrl} className="chth-btn chth-btn--outline chth-btn--sm" style={{ textDecoration: 'none' }}>
            <Download width={14} height={14} /> {locale === 'fa' ? 'افزودن به تقویم (.ics)' : 'Download .ics'}
          </a>
        )}
        {booking.googleCalendarUrl && (
          <a
            href={booking.googleCalendarUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="chth-btn chth-btn--outline chth-btn--sm"
            style={{ textDecoration: 'none' }}
          >
            <Calendar width={14} height={14} /> Google Calendar
          </a>
        )}
        {booking.manageToken && onManage && (
          <Button size="sm" variant="primary" onClick={() => onManage(booking.manageToken!)}>
            {locale === 'fa' ? 'مدیریت یا تغییر نوبت' : 'Manage booking'}
          </Button>
        )}
      </div>
    </div>
  );
}

export function BookingManageCard({
  booking,
  timeZone = 'Asia/Tehran',
  locale = 'fa',
  newDate,
  slots = [],
  onDateChange,
  onReschedule,
  onCancel,
  onBack,
  feedback,
}: {
  booking: BookingManageData;
  timeZone?: string;
  locale?: BookingLocale;
  newDate: string;
  slots?: BookingTimeSlot[];
  onDateChange: (isoDate: string) => void;
  onReschedule: (startAt: string) => void;
  onCancel: () => void;
  onBack?: () => void;
  feedback?: React.ReactNode;
}) {
  const tone = bookingStatusTone(booking.status);
  return (
    <div className="bk" style={{ display: 'grid', gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <strong style={{ fontSize: 16 }}>{booking.serviceName}</strong> · {booking.customerName}
          <div style={{ fontSize: 13, color: 'var(--bs-muted)', marginBlockStart: 4 }}>
            {formatDisplayDate(booking.startAt, locale, timeZone)} ·{' '}
            <span dir="ltr">{formatTime24h(booking.startAt, timeZone, locale)}</span>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span className={`bs-pill bs-pill--${tone}`}>{bookingStatusLabel(booking.status, locale)}</span>
          {onBack && (
            <Button size="sm" variant="ghost" onClick={onBack}>
              {locale === 'fa' ? 'بازگشت' : 'Back'}
            </Button>
          )}
        </div>
      </div>

      {feedback}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {booking.icsUrl && (
          <a href={booking.icsUrl} className="chth-btn chth-btn--outline chth-btn--sm" style={{ textDecoration: 'none' }}>
            <Download width={14} height={14} /> {locale === 'fa' ? 'دانلود .ics' : 'Download .ics'}
          </a>
        )}
        {booking.googleCalendarUrl && (
          <a
            href={booking.googleCalendarUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="chth-btn chth-btn--outline chth-btn--sm"
            style={{ textDecoration: 'none' }}
          >
            <Calendar width={14} height={14} /> Google Calendar
          </a>
        )}
      </div>

      {booking.canReschedule && (
        <div style={{ display: 'grid', gap: 12, paddingBlockStart: 12, borderBlockStart: '1px solid var(--bs-rule)' }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <Input
              dir="ltr"
              type="date"
              value={newDate}
              onChange={(e) => onDateChange(e.target.value)}
              style={{ maxInlineSize: 180 }}
            />
            <Button type="button" size="sm" variant="danger" onClick={onCancel}>
              {locale === 'fa' ? 'لغو نوبت' : 'Cancel booking'}
            </Button>
          </div>
          <BookingTimeSlotGrid
            slots={slots.filter((s) => s.available)}
            selectedStartAt=""
            timeZone={timeZone}
            locale={locale}
            onSelect={onReschedule}
          />
        </div>
      )}
    </div>
  );
}

export function BookingAgendaTimeline({
  items,
  weeklySlots,
  timeZone = 'Asia/Tehran',
  locale = 'fa',
  onStatusChange,
  empty,
}: {
  items: BookingTimelineItem[];
  weeklySlots?: GymWeeklySlot[];
  timeZone?: string;
  locale?: BookingLocale;
  onStatusChange?: (id: string, nextStatus: 'checked_in' | 'completed' | 'no_show') => void;
  empty?: React.ReactNode;
}) {
  if (weeklySlots && weeklySlots.length > 0) {
    return (
      <div className="bk" style={{ display: 'grid', gap: 14 }}>
        <GymWeeklyPlanGrid slots={weeklySlots} locale={locale} />
      </div>
    );
  }
  return (
    <div className="bk bk-agenda-list">
      {items.map((item) => {
        const tone = bookingStatusTone(item.status);
        const closed = item.status === 'completed' || item.status === 'cancelled';
        return (
          <div key={item.id} className="bk-agenda-row">
            <div>
              <strong>{item.customerName}</strong> · {item.serviceName}
              <div className="bk-agenda-time">
                <span dir="ltr">
                  {formatTime24h(item.startAt, timeZone, locale)} – {formatTime24h(item.endAt, timeZone, locale)}
                </span>
                {item.staffName ? ` · ${item.staffName}` : ''}
                {item.customerPhone ? ` · ${formatDigits(item.customerPhone, locale)}` : ''}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <span className={`bs-pill bs-pill--${tone}`}>{bookingStatusLabel(item.status, locale)}</span>
              {onStatusChange && !closed && item.status !== 'checked_in' && (
                <Button size="sm" variant="secondary" icon={<UserCheck width={14} height={14} />} onClick={() => onStatusChange(item.id, 'checked_in')}>
                  {locale === 'fa' ? 'پذیرش' : 'Check in'}
                </Button>
              )}
              {onStatusChange && !closed && (
                <Button size="sm" variant="primary" icon={<CheckCircle2 width={14} height={14} />} onClick={() => onStatusChange(item.id, 'completed')}>
                  {locale === 'fa' ? 'تکمیل' : 'Complete'}
                </Button>
              )}
              {onStatusChange && !closed && item.status !== 'no_show' && (
                <Button size="sm" variant="ghost" icon={<XCircle width={14} height={14} />} onClick={() => onStatusChange(item.id, 'no_show')}>
                  {locale === 'fa' ? 'عدم حضور' : 'No show'}
                </Button>
              )}
            </div>
          </div>
        );
      })}
      {items.length === 0 && empty}
    </div>
  );
}
