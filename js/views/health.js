// Visite, vaccini e operazioni: prima cosa c'è in programma, poi la storia.

import { formatAge, formatDate, formatDistance, todayISO } from '../lib/dates.js';
import { formatWeight } from '../lib/weight.js';
import { ageOn, agenda, closeReminder, KINDS, state } from '../store.js';
import { ask, button, explain, h, icon, iconButton, toast } from '../ui.js';
import { photoGrid } from './diary.js';
import { eventForm } from './forms.js';

let filter = 'tutti';

async function dismiss(event) {
  const ok = await ask({
    title: 'Togliere questo promemoria?',
    body: `«${event.title}» resta nella storia, ma non sarà più fra le cose in programma.`,
    confirm: 'Togli promemoria',
  });
  if (ok) await closeReminder(event).catch((error) => toast(explain(error), 'error'));
}

function agendaRow({ type, event, date }, today) {
  const late = date < today;
  return h('li', { class: `agenda-row${late ? ' late' : ''}` },
    h('div', { class: 'agenda-date' }, h('strong', null, formatDate(date, 'dayMonth')), h('small', null, date.slice(0, 4))),
    h('div', { class: 'agenda-what' },
      h('strong', null, event.title),
      h('p', null, late && icon('alert'), `${type === 'due' ? 'Richiamo o controllo' : KINDS[event.kind].label}${late ? ' scaduto ' : ', '}${formatDistance(date, today)}`),
      h('div', { class: 'row' }, type === 'due'
        ? [button('Registra', { icon: 'check', kind: 'chip strong', onclick: () => eventForm(null, event) }), button('Togli', { kind: 'chip', onclick: () => dismiss(event) })]
        : button('Modifica', { icon: 'edit', kind: 'chip', onclick: () => eventForm(event) }))));
}

function eventCard(event) {
  const next = event.nextDate && !event.nextDone;
  return h('article', { class: 'card event' },
    h('div', { class: 'card-body' },
      h('div', { class: 'card-head' },
        h('span', { class: 'kind' }, icon(event.kind)),
        h('div', { class: 'grow' },
          h('h3', null, event.title),
          h('p', { class: 'when' }, [KINDS[event.kind].label, formatDate(event.date, 'long'), formatAge(ageOn(event.date))].filter(Boolean).join(', '))),
        iconButton(`Modifica ${event.title}`, 'edit', { onclick: () => eventForm(event) })),
      event.vet && h('p', { class: 'fact' }, icon('visita'), event.vet),
      event.weight != null && h('p', { class: 'fact' }, icon('weight'), formatWeight(event.weight)),
      next && h('p', { class: 'fact' }, icon('calendar'), `Prossimo: ${formatDate(event.nextDate, 'long')}`),
      event.notes && h('p', { class: 'text' }, event.notes)),
    photoGrid(event, event.title));
}

export function healthView() {
  const today = todayISO();
  const upcoming = agenda(today);
  const history = state.events.filter((e) => e.date <= today);
  const list = h('div', { class: 'stack' });

  const draw = () => {
    const shown = history.filter((e) => filter === 'tutti' || e.kind === filter);
    list.replaceChildren(...(shown.length ? shown.map(eventCard) : [h('p', { class: 'muted' }, 'Ancora niente in questa categoria.')]));
  };
  const tabs = h('div', { class: 'row filters', role: 'group', 'aria-label': 'Filtra per tipo' },
    [['tutti', 'Tutto'], ...Object.entries(KINDS).map(([k, { plural }]) => [k, plural])].map(([key, label]) =>
      button(label, {
        kind: 'chip',
        'aria-pressed': String(key === filter),
        onclick: (e) => {
          filter = key;
          for (const b of tabs.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
          draw();
        },
      })));
  draw();

  return h('div', null,
    h('header', { class: 'title' }, h('h1', null, 'Salute')),
    upcoming.length > 0 && h('section', null, h('h2', null, 'In programma'),
      h('ul', { class: 'agenda card' }, upcoming.map((item) => agendaRow(item, today)))),
    history.length > 0 && h('section', null, h('h2', null, 'Storia'), tabs, list),
    !state.events.length && h('div', { class: 'empty' },
      h('h2', null, 'Il libretto sanitario, sempre con te'),
      h('p', null, 'Segna visite, vaccini e operazioni, con le foto del libretto. Se c’è un richiamo da fare, comparirà qui in alto.'),
      button('Aggiungi la prima voce', { icon: 'plus', kind: 'primary', onclick: () => eventForm() })));
}

healthView.action = { label: 'Nuova voce', run: () => eventForm() };
