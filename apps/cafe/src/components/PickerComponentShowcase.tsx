import React, { useEffect, useMemo, useState } from 'react';
import { DatePickerInput, Field, Page, PageHeader, TimePickerInput } from '../ui';
import { tr } from '../i18n';

const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/**
 * Component-only picker gallery for design sign-off before rollout.
 * Keep this screen focused on visual and interaction states only.
 */
export const PickerComponentShowcase: React.FC = () => {
  const [date, setDate] = useState('2026-12-05');
  const [time, setTime] = useState('14:30');
  const [errorDate, setErrorDate] = useState('');
  const [errorTime, setErrorTime] = useState('');
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (reducedMotion) root.setAttribute('data-motion', 'reduced');
    else root.removeAttribute('data-motion');
    return () => { root.removeAttribute('data-motion'); };
  }, [reducedMotion]);

  const dateHint = useMemo(() => date ? new Date(`${date}T12:00:00`).toLocaleDateString() : tr('Choose a date'), [date]);

  return (
    <Page>
      <PageHeader
        title={tr('Date & time picker components')}
        description={tr('Component screen for visual/state approval before app-wide replacement.')}
      />

      <section className="ws-section">
        <div className="ws-section-head">
          <div>
            <h2>{tr('Date picker states')}</h2>
            <p>{tr('Default, selected, focused, open preview, disabled, and error.')}</p>
          </div>
        </div>
        <div className="picker-grid">
          <Field label={tr('Default')}>{id => <DatePickerInput id={id} value="" onChange={() => {}} placeholder={tr('Choose date')} />}</Field>
          <Field label={tr('Selected')} hint={dateHint}>{id => <DatePickerInput id={id} value={date} onChange={e => setDate(e.target.value)} />}</Field>
          <Field label={tr('Focused (click to verify focus ring)')}>{id => <DatePickerInput id={id} value={date} onChange={e => setDate(e.target.value)} />}</Field>
          <Field label={tr('Disabled')}>{id => <DatePickerInput id={id} value="2026-12-01" disabled onChange={() => {}} />}</Field>
          <Field label={tr('Error')} className="picker-field-error" error={errorDate || tr('Please choose a business date.')}>{id => (
            <DatePickerInput id={id} className="picker-error-control" value={date} aria-invalid="true" onChange={e => { setDate(e.target.value); setErrorDate(e.target.value ? '' : tr('Please choose a business date.')); }} />
          )}</Field>
          <div className="chth-field">
            <span className="chth-field__label ws-label">{tr('Open state preview')}</span>
            <div className="chth-date is-open picker-open-preview" data-chth-calendar="gregory">
              <button type="button" className="chth-input chth-date__button" aria-haspopup="dialog">
                <span className="chth-date__icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="4" width="18" height="18" rx="2" />
                    <path d="M16 2v4M8 2v4M3 10h18" />
                  </svg>
                </span>
                <span className="chth-date__text">Saturday, December 5, 2026</span>
              </button>
              <div className="chth-date__panel chth-glass" role="dialog" aria-label="Calendar preview">
                <div className="chth-date__head">
                  <button type="button" className="chth-date__nav chth-date__prev" aria-label="Previous month">‹</button>
                  <strong className="chth-date__month">December 2026</strong>
                  <button type="button" className="chth-date__nav" aria-label="Next month">›</button>
                </div>
                <div className="chth-date__grid">
                  {DAYS.map((d, i) => <span key={i} className="chth-date__wd">{d}</span>)}
                  {Array.from({ length: 35 }, (_, i) => {
                    const day = i - 1;
                    const selected = day === 5;
                    const disabled = day < 1 || day > 31;
                    return <button key={i} type="button" className={`chth-date__day${selected ? ' is-today' : ''}`} aria-pressed={selected} disabled={disabled}>{day > 0 && day <= 31 ? day : ''}</button>;
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="ws-section">
        <div className="ws-section-head">
          <div>
            <h2>{tr('Time picker states')}</h2>
            <p>{tr('Default, selected, focused, disabled, and error.')}</p>
          </div>
        </div>
        <div className="picker-grid">
          <Field label={tr('Default')}>{id => <TimePickerInput id={id} value="" onChange={() => {}} />}</Field>
          <Field label={tr('Selected')}>{id => <TimePickerInput id={id} value={time} onChange={e => setTime(e.target.value)} />}</Field>
          <Field label={tr('Focused (click to verify focus ring)')}>{id => <TimePickerInput id={id} value={time} onChange={e => setTime(e.target.value)} />}</Field>
          <Field label={tr('Disabled')}>{id => <TimePickerInput id={id} value="08:00" disabled onChange={() => {}} />}</Field>
          <Field label={tr('Error')} className="picker-field-error" error={errorTime || tr('Please choose a valid time.')}>{id => (
            <TimePickerInput id={id} className="picker-error-control" value={time} aria-invalid="true" onChange={e => { setTime(e.target.value); setErrorTime(e.target.value ? '' : tr('Please choose a valid time.')); }} />
          )}</Field>
        </div>
      </section>

      <section className="ws-section">
        <div className="ws-section-head">
          <div>
            <h2>{tr('Reduced motion')}</h2>
            <p>{tr('Toggles the same reduced-motion mode used across dialogs and controls.')}</p>
          </div>
        </div>
        <label className="picker-motion">
          <input type="checkbox" checked={reducedMotion} onChange={e => setReducedMotion(e.target.checked)} />
          <span>{tr('Force reduced motion (sets html[data-motion="reduced"])')}</span>
        </label>
      </section>
    </Page>
  );
};
