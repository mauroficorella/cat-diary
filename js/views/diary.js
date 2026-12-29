// Il diario: tutte le pagine appese a un metro da muro che misura l'età.

import { formatAge, formatDate, todayISO } from '../lib/dates.js';
import { formatWeight } from '../lib/weight.js';
import { ageOn, backupIsStale, KINDS, periodOf, state, weights } from '../store.js';
import { button, h, icon, iconButton, openViewer, photo } from '../ui.js';
import { entryForm, eventForm } from './forms.js';

export const when = (date) => [formatDate(date, 'weekday'), formatAge(ageOn(date))].filter(Boolean).join(', ');

/** Le foto di una pagina: una sola a tutta larghezza, altrimenti in griglia. */
export function photoGrid(record, title) {
  if (!record.photos.length) return null;
  const shown = record.photos.slice(0, 4);
  const extra = record.photos.length - shown.length;
  const view = record.photos.map((p) => ({ ...p, caption: `${title}, ${when(record.date)}` }));
  return h('div', { class: `photos count-${shown.length}` }, shown.map((p, i) => {
    const more = extra > 0 && i === shown.length - 1;
    const el = h('button', {
      type: 'button',
      'aria-label': more ? `Apri le foto, altre ${extra}` : `Apri la foto ${i + 1}`,
      onclick: () => openViewer(view, i),
    }, photo(p), more && h('span', { class: 'more' }, `+${extra}`));
    if (shown.length === 1) el.style.setProperty('aspect-ratio', String(Math.min(1.6, Math.max(0.8, p.w / p.h))));
    return el;
  }));
}

function page(entry) {
  const onlyWeight = entry.weight != null && !entry.text && !entry.photos.length;
  if (onlyWeight) {
    return h('button', { type: 'button', class: 'slim', onclick: () => entryForm(entry) },
      icon('weight'), h('span', null, h('strong', null, formatWeight(entry.weight)), h('small', null, when(entry.date))));
  }
  return h('article', { class: 'card page' },
    photoGrid(entry, state.cat.name),
    h('div', { class: 'card-body' },
      h('div', { class: 'card-head' },
        h('p', { class: 'when' }, when(entry.date)),
        iconButton('Modifica pagina', 'edit', { onclick: () => entryForm(entry) })),
      entry.text && h('p', { class: 'text' }, entry.text),
      entry.weight != null && h('p', { class: 'fact' }, icon('weight'), formatWeight(entry.weight))));
}

const healthLine = (event) =>
  h('button', { type: 'button', class: 'slim', onclick: () => eventForm(event) },
    icon(event.kind), h('span', null, h('strong', null, event.title), h('small', null, `${KINDS[event.kind].label}, ${when(event.date)}`)));

function cover() {
  const { cat } = state;
  const last = weights().at(-1);
  const age = ageOn(todayISO());
  return h('header', { class: cat.photo ? 'cover' : 'cover no-photo' },
    cat.photo ? photo(cat.photo, `Foto di ${cat.name}`) : h('div', { class: 'portrait' }, icon('cat')),
    h('div', { class: cat.photo ? 'cover-name glass' : 'cover-name' },
      h('h1', null, cat.name),
      h('p', { class: 'lead' }, [formatAge(age), last && formatWeight(last.kg)].filter(Boolean).join(', '))));
}

export function diaryView() {
  const today = todayISO();
  const items = [
    ...state.entries.map((record) => ({ record, draw: page })),
    ...state.events.filter((e) => e.date <= today).map((record) => ({ record, draw: healthLine })),
  ].sort((a, b) => b.record.date.localeCompare(a.record.date) || b.record.createdAt - a.record.createdAt);

  const groups = new Map();
  for (const item of items) {
    const { key, label } = periodOf(item.record.date);
    if (!groups.has(key)) groups.set(key, { label, items: [] });
    groups.get(key).items.push(item);
  }

  return h('div', null,
    cover(),
    backupIsStale() && h('a', { class: 'notice', href: '#gatto' }, icon('alert'),
      h('span', null, 'Il diario è salvato solo su questo dispositivo. Fai una copia di backup.')),
    items.length
      ? h('div', { class: 'ruler' }, [...groups.values()].map((group) =>
        h('section', null, h('h2', { class: 'notch glass tinted' }, group.label), group.items.map(({ record, draw }) => draw(record)))))
      : h('div', { class: 'empty' },
        h('h2', null, 'La prima pagina è bianca'),
        h('p', null, `Scegli qualche foto di ${state.cat.name}, anche vecchia: il diario legge il giorno dello scatto e le mette in ordine da solo.`),
        button('Aggiungi le prime foto', { icon: 'camera', kind: 'primary', onclick: () => entryForm() })));
}

diaryView.action = { label: 'Nuova pagina', run: () => entryForm() };
