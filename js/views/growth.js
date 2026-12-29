// La crescita: allora e adesso, una foto per ogni mese, il peso.

import { formatAge, formatDate } from '../lib/dates.js';
import { formatDelta, formatWeight } from '../lib/weight.js';
import { ageOn, growthPhotos, periodOf, state, weights } from '../store.js';
import { button, h, icon, openSheet, openViewer, photo } from '../ui.js';
import { weightChart } from './chart.js';
import { when } from './diary.js';
import { entryForm, eventForm, weightForm } from './forms.js';

// Le due foto scelte per il confronto; vuote = la prima e l'ultima.
const picked = { then: null, now: null };

const ageOrDate = (date) => formatAge(ageOn(date)) || formatDate(date, 'short');

function choosePhoto(title, photos, onpick) {
  const sheet = openSheet({
    title,
    content: h('div', { class: 'thumb-grid' }, photos.map((p) =>
      h('button', { type: 'button', onclick: () => { sheet.close(); onpick(p.id); } },
        photo(p, `Foto del ${formatDate(p.date)}`), h('span', null, ageOrDate(p.date))))),
  });
}

function comparison(photos) {
  const box = h('div', { class: 'compare' });
  const draw = () => {
    const find = (id, fallback) => photos.find((p) => p.id === id) ?? fallback;
    const side = (key, title, p) => h('button', {
      type: 'button',
      'aria-label': `${title}: ${ageOrDate(p.date)}. Cambia foto`,
      onclick: () => choosePhoto(title, photos, (id) => { picked[key] = id; draw(); }),
    }, photo(p), h('span', { class: 'compare-label' }, h('strong', null, ageOrDate(p.date)), h('small', null, formatDate(p.date, 'short'))));
    box.replaceChildren(side('then', 'Allora', find(picked.then, photos[0])), side('now', 'Adesso', find(picked.now, photos.at(-1))));
  };
  draw();
  return h('section', null, h('h2', null, 'Allora e adesso'), box, h('p', { class: 'muted small' }, 'Tocca una foto per cambiarla.'));
}

function monthly(photos) {
  const months = new Map();
  for (const p of photos) {
    const { key, label } = periodOf(p.date);
    if (!months.has(key)) months.set(key, { ...p, label });
  }
  if (months.size < 3) return null;
  const list = [...months.values()].map((p) => ({ ...p, caption: when(p.date) }));
  return h('section', null, h('h2', null, 'Mese per mese'),
    h('div', { class: 'thumb-grid' }, list.map((p, i) =>
      h('button', { type: 'button', onclick: () => openViewer(list, i) }, photo(p, `Foto del ${formatDate(p.date)}`), h('span', null, p.label)))));
}

function weightSection(list) {
  if (!list.length) return null;
  const last = list.at(-1);
  const previous = list.at(-2);
  const edit = ({ store, record }) => (store === 'entries' ? entryForm(record) : eventForm(record));
  const rows = list.map((p, i) => h('li', null, h('button', { type: 'button', onclick: () => edit(p) },
    h('span', { class: 'grow' }, h('strong', null, formatWeight(p.kg)), h('small', null, when(p.date))),
    i > 0 && h('span', { class: 'delta' }, formatDelta(p.kg - list[i - 1].kg)), icon('right')))).reverse();
  const older = rows.slice(5);

  return h('section', null,
    h('h2', null, 'Peso'),
    h('div', { class: 'card' },
      h('div', { class: 'card-body' },
        h('p', { class: 'hero' }, formatWeight(last.kg)),
        h('p', { class: 'muted' }, previous ? `${formatDelta(last.kg - previous.kg)} rispetto al ${formatDate(previous.date, 'short')}` : `Pesato il ${formatDate(last.date)}. Dal secondo peso compare il grafico.`)),
      new Set(list.map((p) => p.date)).size > 1 && weightChart(list, state.cat.birth),
      h('ul', { class: 'weights' }, rows.slice(0, 5)),
      older.length > 0 && h('details', null, h('summary', null, `Mostra gli altri ${older.length}`), h('ul', { class: 'weights' }, older))));
}

export function growthView() {
  const photos = growthPhotos();
  const list = weights();
  return h('div', null,
    h('header', { class: 'title' }, h('h1', null, 'Crescita')),
    photos.length > 1 ? comparison(photos) : h('div', { class: 'empty' },
      h('h2', null, 'Allora e adesso'),
      h('p', null, 'Con almeno due foto nel diario, qui vedi il confronto fra la prima e l’ultima.'),
      button('Aggiungi foto', { icon: 'camera', kind: 'primary', onclick: () => entryForm() })),
    monthly(photos),
    weightSection(list) ?? h('div', { class: 'empty' },
      h('h2', null, 'Il primo peso'),
      h('p', null, 'Pesa il gatto in braccio a te e togli il tuo peso: basta una bilancia da bagno. Per un cucciolo va meglio quella da cucina.'),
      button('Aggiungi il peso', { icon: 'weight', kind: 'primary', onclick: weightForm })));
}

growthView.action = { label: 'Nuovo peso', run: weightForm };
