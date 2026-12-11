// Generated from the CHTH kit (chth.hub/kit) by `npm run sync`. Do not edit here: edit the kit and sync.
// React wrappers over the kit models. Apps import these instead of re-building Stepper, Switch,
// Segmented, Chip, EmptyState and Avatar. React is a peer: this file is only loaded by a component
// that renders, so a site that never imports it does not need React to build the rest of the kit.
//
//   import { Button, Stepper, Switch } from './chth-kit/react.js';

import React from 'react';
import {
  avatarGroupHtml, avatarModel, buttonModel, checkboxModel, chipModel, emptyStateModel, fieldModel,
  noticeModel, progressModel, radioModel, segmentedModel, sliderModel, stepperModel, switchModel,
} from './ui.js';

const h = React.createElement;

function classes(name, extra) {
  return extra ? `${name} ${extra}` : name;
}

export function Button({ locale = 'en', onClick, children, ...opts }) {
  const m = buttonModel(locale, { ...opts, label: opts.label ?? children ?? '' });
  const icon = m.icon ? h('span', { className: 'chth-btn__icon', 'aria-hidden': true, dangerouslySetInnerHTML: { __html: m.icon } }) : null;
  const label = m.iconOnly ? null : h('span', { className: 'chth-btn__label' }, m.label);
  const inner = m.iconEnd ? [label, icon] : [icon, label];
  const props = {
    className: m.className, id: m.id || undefined, onClick,
    'aria-label': m.iconOnly ? m.label : undefined, 'aria-busy': m.loading || undefined, 'aria-invalid': m.invalid || undefined,
  };
  if (m.tag === 'a') return h('a', { ...props, href: m.href }, inner);
  return h('button', { ...props, type: m.type, name: m.name || undefined, value: m.value || undefined, disabled: m.disabled || undefined }, inner);
}

export function Stepper({ locale = 'en', onChange, ...opts }) {
  const m = stepperModel(locale, opts);
  const i = m.input;
  const change = (dir) => {
    const cur = i.value === '' ? (i.min ?? 0) : Number(i.value);
    const next = cur + dir * i.step;
    const clamped = i.min != null && next < i.min ? i.min : i.max != null && next > i.max ? i.max : next;
    onChange?.(clamped);
  };
  const btn = (dir, b) => h('button', { type: 'button', className: 'chth-stepper__btn', 'data-chth-step': dir, 'aria-label': b.label, disabled: b.disabled || undefined, onClick: () => change(dir), dangerouslySetInnerHTML: { __html: b.svg } });
  return h('div', { className: m.className, 'data-chth-stepper': '' },
    btn(-1, m.decrease),
    h('span', { className: 'chth-stepper__field' },
      h('input', { className: 'chth-stepper__input', type: 'number', inputMode: i.inputMode, value: i.value, min: i.min ?? undefined, max: i.max ?? undefined, step: i.step, name: i.name || undefined, id: i.id || undefined, 'aria-label': i.label || undefined, disabled: i.disabled || undefined, onChange: (e) => onChange?.(e.target.value === '' ? '' : Number(e.target.value)) }),
      m.unit ? h('span', { className: 'chth-stepper__unit', 'aria-hidden': true }, m.unit) : null),
    btn(1, m.increase));
}

export function Switch({ locale = 'en', onChange, ...opts }) {
  const m = switchModel(locale, opts);
  return h('label', { className: m.className, htmlFor: m.id },
    h('span', { className: 'chth-switch__text' },
      h('span', { className: 'chth-switch__label' }, m.label),
      m.hint ? h('span', { className: 'chth-switch__hint', id: m.hint.id }, m.hint.text) : null),
    h('input', { type: 'checkbox', role: 'switch', className: 'chth-switch__input', id: m.id, name: m.name || undefined, value: m.value || undefined, checked: m.checked, disabled: m.disabled || undefined, 'aria-describedby': m.hint?.id, onChange: (e) => onChange?.(e.target.checked) }),
    h('span', { className: 'chth-switch__track', 'aria-hidden': true }, h('span', { className: 'chth-switch__thumb' })));
}

export function Segmented({ locale = 'en', onChange, ...opts }) {
  const m = segmentedModel(locale, opts);
  return h('div', { className: m.className, role: 'radiogroup', 'aria-label': m.label, 'data-chth-seg': '' },
    h('span', { className: 'chth-seg__thumb', 'aria-hidden': true }),
    m.options.map((o) => h('label', { className: 'chth-seg__item', key: o.value },
      h('input', { type: 'radio', name: m.name, value: o.value, checked: o.checked, onChange: () => onChange?.(o.value) }),
      h('span', null, o.label))));
}

export function Chip({ locale = 'en', onChange, ...opts }) {
  const m = chipModel(locale, opts);
  const inner = [m.icon ? h('span', { key: 'i', className: 'chth-chip__icon', 'aria-hidden': true, dangerouslySetInnerHTML: { __html: m.icon } }) : null,
    h('span', { key: 'l', className: 'chth-chip__label' }, m.label),
    m.count != null ? h('span', { key: 'c', className: 'chth-chip__count' }, m.count) : null];
  if (m.name) {
    return h('label', { className: m.className },
      h('input', { type: 'checkbox', className: 'chth-sr-only', name: m.name, value: m.value, checked: m.selected, onChange: (e) => onChange?.(e.target.checked) }),
      inner);
  }
  return h('span', { className: m.className, 'data-chth-chip': m.value }, inner);
}

export function EmptyState({ locale = 'en', ...opts }) {
  const m = emptyStateModel(locale, opts);
  const action = m.action
    ? (m.action.href
      ? h('a', { className: 'chth-empty__action', href: m.action.href, id: m.action.id || undefined }, m.action.label)
      : h('button', { type: 'button', className: 'chth-empty__action', id: m.action.id || undefined }, m.action.label))
    : null;
  return h('div', { className: m.className },
    m.icon ? h('div', { className: 'chth-empty__icon', 'aria-hidden': true, dangerouslySetInnerHTML: { __html: m.icon } }) : null,
    h('p', { className: 'chth-empty__title' }, m.title),
    m.text ? h('p', { className: 'chth-empty__text' }, m.text) : null,
    action);
}

export function Avatar({ locale = 'en', ...opts }) {
  const m = avatarModel(locale, opts);
  return h('span', { className: m.className, style: { '--chth-avatar-hue': m.hue }, role: 'img', 'aria-label': m.name },
    h('span', { className: 'chth-avatar__initials', 'aria-hidden': true }, m.initials),
    m.src ? h('img', { className: 'chth-avatar__img', src: m.src, alt: '', loading: 'lazy' }) : null,
    m.status ? h('span', { className: `chth-avatar__status chth-avatar__status--${m.status}`, 'aria-hidden': true }) : null);
}

export function AvatarGroup({ locale = 'en', ...opts }) {
  return h('span', { dangerouslySetInnerHTML: { __html: avatarGroupHtml(locale, opts) } });
}

export function Field({ locale = 'en', onChange, ...opts }) {
  const m = fieldModel(locale, opts);
  const c = m.control;
  const described = [m.hint?.id, m.error?.id].filter(Boolean).join(' ') || undefined;
  const common = { id: m.id, name: c.name, required: c.required || undefined, disabled: c.disabled || undefined, 'aria-describedby': described, 'aria-invalid': m.error ? 'true' : undefined };
  let control;
  if (m.type === 'select') {
    control = h('span', { className: 'chth-select-wrap' }, h('select', { ...common, className: 'chth-select', value: m.value, onChange: (e) => onChange?.(e.target.value) },
      (c.options || []).map((o) => h('option', { key: o.value, value: o.value, disabled: o.disabled }, o.label))));
  } else if (m.type === 'textarea') {
    control = h('textarea', { ...common, className: 'chth-textarea', rows: c.rows, maxLength: c.maxLength ?? undefined, placeholder: c.placeholder || undefined, value: m.value, onChange: (e) => onChange?.(e.target.value) });
  } else {
    control = h('input', { ...common, className: 'chth-input', type: m.type, value: m.value, maxLength: c.maxLength ?? undefined, placeholder: c.placeholder || undefined, onChange: (e) => onChange?.(e.target.value) });
  }
  return h('div', { className: m.className },
    h('label', { className: 'chth-field__label', htmlFor: m.id }, m.label, m.optional ? h('span', { className: 'chth-field__optional' }, ` (${m.optional})`) : null),
    control,
    m.error ? h('p', { className: 'chth-field__error', id: m.error.id }, m.error.text) : null);
}

export function Checkbox({ locale = 'en', onChange, ...opts }) {
  const m = checkboxModel(locale, opts);
  return h('label', { className: m.className, htmlFor: m.id },
    h('input', { type: 'checkbox', className: 'chth-check__input', id: m.id, name: m.name || undefined, checked: m.checked, disabled: m.disabled || undefined, 'aria-invalid': m.error ? 'true' : undefined, onChange: (e) => onChange?.(e.target.checked) }),
    h('span', { className: 'chth-check__box', 'aria-hidden': true }),
    h('span', { className: 'chth-check__text' }, h('span', { className: 'chth-check__label' }, m.label)));
}

export function RadioGroup({ locale = 'en', onChange, ...opts }) {
  const m = radioModel(locale, opts);
  return h('fieldset', { className: m.className },
    h('legend', { className: 'chth-field__label' }, m.label),
    m.options.map((o) => h('label', { className: 'chth-radio', key: o.value },
      h('input', { type: 'radio', className: 'chth-radio__input', name: m.name, value: o.value, checked: o.checked, disabled: o.disabled || undefined, onChange: () => onChange?.(o.value) }),
      h('span', { className: 'chth-radio__dot', 'aria-hidden': true }),
      h('span', { className: 'chth-radio__text' }, o.label))));
}

export function Slider({ locale = 'en', onChange, ...opts }) {
  const m = sliderModel(locale, opts);
  return h('div', { className: m.className },
    h('label', { className: 'chth-field__label', htmlFor: m.id }, m.label),
    h('input', { type: 'range', className: 'chth-slider__input', id: m.id, name: m.name || undefined, min: m.min, max: m.max, step: m.step, value: m.value, disabled: m.disabled || undefined, 'aria-describedby': m.out, onChange: (e) => onChange?.(Number(e.target.value)) }),
    h('output', { className: 'chth-slider__value', id: m.out, htmlFor: m.id }, m.text));
}

export function Progress({ locale = 'en', ...opts }) {
  const m = progressModel(locale, opts);
  return h('div', { className: m.className, role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': m.max, 'aria-valuenow': m.value, 'aria-label': m.label },
    h('span', { className: 'chth-bar__fill', style: { inlineSize: `${m.pct}%` } }));
}

export function Notice({ locale = 'en', ...opts }) {
  const m = noticeModel(locale, opts);
  return h('div', { className: m.className, role: m.tone === 'danger' || m.tone === 'warning' ? 'alert' : 'status' },
    h('div', { className: 'chth-notice__body' },
      m.title ? h('p', { className: 'chth-notice__title' }, m.title) : null,
      m.text ? h('p', { className: 'chth-notice__text' }, m.text) : null));
}

export const Chips = Chip;
export const Empty = EmptyState;
