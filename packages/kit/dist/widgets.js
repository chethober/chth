// Generated from the CHTH kit (chth.hub/kit) by `npm run sync`. Do not edit here: edit the kit and sync.
// The pieces the kit was missing: choice controls, a slider, accordion, pagination, breadcrumb,
// a linear progress bar, combobox, drawer, card, table, notice, a real time field and a date range.
// Same contract as the rest: (locale, opts), variant / tone / size where a control has them, and
// the old single-object call still works.

import { translator } from './locales.js';
import { UI_STRINGS } from './ui-strings.js';
import { ICON, attr, cls, esc, uid } from './html.js';
import { formatTime, take } from './contract.js';
import { datePickerHtml } from './datepicker.js';

const tOf = (locale) => translator(UI_STRINGS, locale);

function described(id, hint, error) {
  return [hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ') || null;
}

// ---- Checkbox ----

export function checkboxModel(a, b) {
  const { locale, opts } = take(a, b);
  const id = opts.id ?? uid('chth-cb', opts.name ?? opts.label);
  return {
    className: cls(`chth-check${opts.invalid || opts.error ? ' is-invalid' : ''}`, opts.className),
    id, label: opts.label, name: opts.name ?? null, value: opts.value ?? 'on',
    checked: !!opts.checked, disabled: !!opts.disabled, required: !!opts.required,
    hint: opts.hint ? { id: `${id}-hint`, text: opts.hint } : null,
    error: opts.error ? { id: `${id}-error`, text: opts.error } : null,
  };
}

export function checkboxHtml(a, b) {
  const m = checkboxModel(a, b);
  return `<label class="${m.className}" for="${esc(m.id)}">`
    + `<input type="checkbox" class="chth-check__input" id="${esc(m.id)}"${attr('name', m.name)}${attr('value', m.value)}${attr('checked', m.checked)}${attr('disabled', m.disabled)}${attr('required', m.required)}${attr('aria-invalid', m.error ? 'true' : null)}${attr('aria-describedby', described(m.id, m.hint, m.error))}>`
    + `<span class="chth-check__box" aria-hidden="true"></span>`
    + `<span class="chth-check__text"><span class="chth-check__label">${esc(m.label)}</span>${m.hint ? `<span class="chth-check__hint" id="${esc(m.hint.id)}">${esc(m.hint.text)}</span>` : ''}</span></label>`
    + (m.error ? `<p class="chth-field__error" id="${esc(m.error.id)}">${esc(m.error.text)}</p>` : '');
}

// ---- Radio group ----

export function radioModel(a, b) {
  const { locale, opts } = take(a, b);
  const value = opts.value ?? null;
  return {
    className: cls(`chth-radios${opts.invalid || opts.error ? ' is-invalid' : ''}`, opts.className),
    name: opts.name, label: opts.label,
    error: opts.error ?? null,
    options: (opts.options ?? []).map((o) => ({ value: o.value, label: o.label, hint: o.hint ?? null, checked: o.value === value, disabled: !!o.disabled || !!opts.disabled })),
  };
}

export function radioHtml(a, b) {
  const m = radioModel(a, b);
  return `<fieldset class="${m.className}"><legend class="chth-field__label">${esc(m.label)}</legend>`
    + m.options.map((o) => `<label class="chth-radio"><input type="radio" class="chth-radio__input" name="${esc(m.name)}" value="${esc(o.value)}"${o.checked ? ' checked' : ''}${o.disabled ? ' disabled' : ''}${m.error ? ' aria-invalid="true"' : ''}>`
      + `<span class="chth-radio__dot" aria-hidden="true"></span><span class="chth-radio__text">${esc(o.label)}${o.hint ? `<small>${esc(o.hint)}</small>` : ''}</span></label>`).join('')
    + (m.error ? `<p class="chth-field__error">${esc(m.error)}</p>` : '')
    + '</fieldset>';
}

// ---- Slider ----

export function sliderModel(a, b) {
  const { locale, opts } = take(a, b);
  const t = tOf(locale);
  const min = opts.min ?? 0;
  const max = opts.max ?? 100;
  const value = opts.value ?? min;
  const id = opts.id ?? uid('chth-sl', opts.name ?? opts.label);
  return {
    className: cls('chth-slider', opts.className), id, name: opts.name ?? null,
    label: opts.label, min, max, step: opts.step ?? 1, value, disabled: !!opts.disabled,
    unit: opts.unit ?? '',
    text: new Intl.NumberFormat(locale).format(value) + (opts.unit ? ` ${opts.unit}` : ''),
    out: `${id}-out`,
  };
}

export function sliderHtml(a, b) {
  const m = sliderModel(a, b);
  return `<div class="${m.className}"><label class="chth-field__label" for="${esc(m.id)}">${esc(m.label)}</label>`
    + `<input type="range" class="chth-slider__input" id="${esc(m.id)}"${attr('name', m.name)} min="${m.min}" max="${m.max}" step="${m.step}" value="${m.value}"${m.disabled ? ' disabled' : ''} aria-describedby="${esc(m.out)}">`
    + `<output class="chth-slider__value" id="${esc(m.out)}" for="${esc(m.id)}">${esc(m.text)}</output></div>`;
}

// ---- Accordion (native details, so it opens without a script) ----

export function accordionModel(a, b) {
  const { opts } = take(a, b);
  return {
    className: cls('chth-acc', opts.className),
    items: (opts.items ?? []).map((item) => ({ id: item.id, title: item.title, body: item.body ?? '', open: !!item.open })),
  };
}

export function accordionHtml(a, b) {
  const m = accordionModel(a, b);
  return `<div class="${m.className}">${m.items.map((item) => `<details class="chth-acc__item" id="${esc(item.id)}"${item.open ? ' open' : ''}>`
    + `<summary class="chth-acc__title">${esc(item.title)}</summary><div class="chth-acc__panel">${item.body}</div></details>`).join('')}</div>`;
}

// ---- Pagination ----

export function paginationModel(a, b) {
  const { locale, opts } = take(a, b);
  const t = tOf(locale);
  const pages = Math.max(1, opts.pages ?? 1);
  const page = Math.min(pages, Math.max(1, opts.page ?? 1));
  const fmt = (n) => new Intl.NumberFormat(locale).format(n);
  const href = (n) => String(opts.href ?? '').replaceAll('{page}', String(n));
  return {
    className: cls('chth-pages', opts.className), page, pages,
    label: t('page', { page: fmt(page), pages: fmt(pages) }),
    prev: { label: t('previous'), href: page > 1 ? href(page - 1) : null },
    next: { label: t('next'), href: page < pages ? href(page + 1) : null },
    items: Array.from({ length: pages }, (_, i) => ({ n: i + 1, label: fmt(i + 1), href: href(i + 1), current: i + 1 === page })),
  };
}

export function paginationHtml(a, b) {
  const m = paginationModel(a, b);
  const link = (item, extra = '') => item.href
    ? `<a class="chth-pages__link${extra}" href="${esc(item.href)}"${item.current ? ' aria-current="page"' : ''}>${esc(item.label)}</a>`
    : `<span class="chth-pages__link is-disabled${extra}" aria-disabled="true">${esc(item.label)}</span>`;
  return `<nav class="${m.className}" aria-label="${esc(m.label)}">${link(m.prev, ' chth-pages__step')}`
    + m.items.map((item) => link(item)).join('')
    + `${link(m.next, ' chth-pages__step')}</nav>`;
}

// ---- Breadcrumb ----

export function breadcrumbModel(a, b) {
  const { locale, opts } = take(a, b);
  return {
    className: cls('chth-crumbs', opts.className),
    label: opts.label ?? tOf(locale)('breadcrumb'),
    items: (opts.items ?? []).map((item, i, all) => ({ label: item.label, href: item.href ?? null, current: i === all.length - 1 })),
  };
}

export function breadcrumbHtml(a, b) {
  const m = breadcrumbModel(a, b);
  return `<nav class="${m.className}" aria-label="${esc(m.label)}"><ol>${m.items.map((item) => `<li>${item.current || !item.href ? `<span${item.current ? ' aria-current="page"' : ''}>${esc(item.label)}</span>` : `<a href="${esc(item.href)}">${esc(item.label)}</a>`}</li>`).join('')}</ol></nav>`;
}

// ---- Linear progress ----

export function progressModel(a, b) {
  const { locale, opts } = take(a, b);
  const max = opts.max ?? 100;
  const value = Math.max(0, Math.min(max, Number(opts.value) || 0));
  const pct = max > 0 ? Math.round((value / max) * 1000) / 10 : 0;
  return {
    className: cls(`chth-bar${opts.size === 'sm' ? ' chth-bar--sm' : ''}`, opts.className),
    value, max, pct, label: opts.label ?? tOf(locale)('progress'),
  };
}

export function progressHtml(a, b) {
  const m = progressModel(a, b);
  return `<div class="${m.className}" role="progressbar" aria-valuemin="0" aria-valuemax="${m.max}" aria-valuenow="${m.value}" aria-label="${esc(m.label)}">`
    + `<span class="chth-bar__fill" style="inline-size:${m.pct}%"></span></div>`;
}

// ---- Combobox (a text field plus a list; the script filters it) ----

export function comboboxModel(a, b) {
  const { locale, opts } = take(a, b);
  const id = opts.id ?? uid('chth-cbx', opts.name ?? opts.label);
  const value = opts.value ?? '';
  return {
    className: cls(`chth-combo${opts.error ? ' is-invalid' : ''}`, opts.className),
    id, label: opts.label, value, name: opts.name ?? null, disabled: !!opts.disabled,
    placeholder: opts.placeholder ?? null,
    listId: `${id}-list`,
    empty: tOf(locale)('noResults'),
    error: opts.error ?? null,
    options: (opts.options ?? []).map((o) => ({ value: o.value, label: o.label })),
  };
}

export function comboboxHtml(a, b) {
  const m = comboboxModel(a, b);
  return `<div class="${m.className}" data-chth-combo><label class="chth-field__label" for="${esc(m.id)}">${esc(m.label)}</label>`
    + `<input class="chth-input" id="${esc(m.id)}" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${esc(m.listId)}"${attr('name', m.name)}${attr('value', m.value || null)}${attr('placeholder', m.placeholder)}${attr('disabled', m.disabled)}${m.error ? ' aria-invalid="true"' : ''}>`
    + `<ul class="chth-combo__list" id="${esc(m.listId)}" role="listbox" hidden>`
    + m.options.map((o) => `<li role="option" data-chth-combo-value="${esc(o.value)}" tabindex="-1">${esc(o.label)}</li>`).join('')
    + `</ul><p class="chth-combo__empty" hidden>${esc(m.empty)}</p>`
    + (m.error ? `<p class="chth-field__error">${esc(m.error)}</p>` : '')
    + '</div>';
}

// ---- Drawer (a dialog that sits on the inline-end edge) ----

export function drawerModel(a, b) {
  const { locale, opts } = take(a, b);
  return {
    id: opts.id, title: opts.title, body: opts.body ?? '',
    className: cls('chth-drawer chth-dialog chth-glass', opts.className),
    titleId: `${opts.id}-title`, close: tOf(locale)('close'), closeSvg: ICON.x,
  };
}

export function drawerHtml(a, b) {
  const m = drawerModel(a, b);
  return `<dialog id="${esc(m.id)}" class="${m.className}" data-chth-dialog aria-labelledby="${esc(m.titleId)}">`
    + `<form method="dialog" class="chth-dialog__frame"><header class="chth-dialog__head"><h2 class="chth-dialog__title" id="${esc(m.titleId)}">${esc(m.title)}</h2>`
    + `<button type="submit" value="cancel" class="chth-dialog__close" aria-label="${esc(m.close)}">${m.closeSvg}</button></header>`
    + `<div class="chth-dialog__body">${m.body}</div></form></dialog>`;
}

// ---- Card ----

export function cardModel(a, b) {
  const { opts } = take(a, b);
  return {
    className: cls(`chth-card${opts.tone ? ` chth-card--${opts.tone}` : ''}`, opts.className),
    title: opts.title ?? '', text: opts.text ?? '', media: opts.media ?? '', actions: opts.actions ?? '',
  };
}

export function cardHtml(a, b) {
  const m = cardModel(a, b);
  return `<article class="${m.className}">${m.media ? `<div class="chth-card__media">${m.media}</div>` : ''}`
    + `<div class="chth-card__body">${m.title ? `<h3 class="chth-card__title">${esc(m.title)}</h3>` : ''}${m.text ? `<p class="chth-card__text">${esc(m.text)}</p>` : ''}</div>`
    + (m.actions ? `<footer class="chth-card__actions">${m.actions}</footer>` : '')
    + '</article>';
}

// ---- Table ----

export function tableModel(a, b) {
  const { opts } = take(a, b);
  return {
    className: cls('chth-table-wrap', opts.className),
    caption: opts.caption ?? '',
    columns: opts.columns ?? [],
    rows: opts.rows ?? [],
  };
}

export function tableHtml(a, b) {
  const m = tableModel(a, b);
  const cell = (value) => (value && typeof value === 'object' ? value.html ?? esc(value.text ?? '') : esc(value ?? ''));
  return `<div class="${m.className}"><table class="chth-table">${m.caption ? `<caption>${esc(m.caption)}</caption>` : ''}`
    + `<thead><tr>${m.columns.map((c) => `<th scope="col">${esc(c.label)}</th>`).join('')}</tr></thead><tbody>`
    + m.rows.map((row) => `<tr>${m.columns.map((c) => `<td>${cell(row[c.key])}</td>`).join('')}</tr>`).join('')
    + '</tbody></table></div>';
}

// ---- Notice ----

export function noticeModel(a, b) {
  const { locale, opts } = take(a, b);
  const tone = opts.tone ?? 'info';
  return {
    className: cls(`chth-notice chth-notice--${tone}`, opts.className),
    title: opts.title ?? '', text: opts.text ?? '', tone,
    dismissible: !!opts.dismissible, close: tOf(locale)('close'), closeSvg: ICON.x,
  };
}

export function noticeHtml(a, b) {
  const m = noticeModel(a, b);
  return `<div class="${m.className}" role="${m.tone === 'danger' || m.tone === 'warning' ? 'alert' : 'status'}">`
    + `<div class="chth-notice__body">${m.title ? `<p class="chth-notice__title">${esc(m.title)}</p>` : ''}${m.text ? `<p class="chth-notice__text">${esc(m.text)}</p>` : ''}</div>`
    + (m.dismissible ? `<button type="button" class="chth-notice__close" data-chth-notice-close aria-label="${esc(m.close)}">${m.closeSvg}</button>` : '')
    + '</div>';
}

// ---- Time picker (24-hour, locale digits; the native input stays for no-JS) ----

export function timePickerHtml(a, b) {
  const { locale, opts } = take(a, b);
  const id = opts.id ?? uid('chth-tm', opts.name ?? 'time');
  const value = /^\d{2}:\d{2}$/.test(opts.value ?? '') ? opts.value : '';
  const label = opts.label ?? tOf(locale)('time');
  const text = formatTime(value, locale);
  return `<div class="${cls('chth-date chth-time', opts.className)}" data-chth-date data-chth-i18n="${esc(JSON.stringify({ time: label }))}">`
    + `<label class="chth-field__label" for="${esc(id)}">${esc(label)}</label>`
    + `<input type="time" class="chth-input chth-date__time" id="${esc(id)}" name="${esc(opts.name ?? 'time')}"${attr('value', value || null)}${opts.disabled ? ' disabled' : ''} aria-label="${esc(label)}">`
    + `<span class="chth-input chth-date__time-face${text ? '' : ' is-empty'}" dir="ltr" hidden><span class="chth-date__time-text">${esc(text || label)}</span></span></div>`;
}

// ---- Date range (two date fields, one label) ----

export function dateRangeHtml(a, b) {
  const { locale, opts } = take(a, b);
  const t = tOf(locale);
  const start = opts.start ?? {};
  const end = opts.end ?? {};
  return `<fieldset class="${cls('chth-range', opts.className)}"><legend class="chth-field__label">${esc(opts.label ?? t('range', { start: start.label ?? '', end: end.label ?? '' }))}</legend>`
    + `<div class="chth-range__fields">${datePickerHtml(locale, { ...start, name: start.name ?? 'start' })}${datePickerHtml(locale, { ...end, name: end.name ?? 'end' })}</div></fieldset>`;
}
