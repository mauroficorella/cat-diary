// Avvio, navigazione fra le quattro schede e ridisegno quando cambiano i dati.

import { backupIsStale, changes, load, state } from './store.js';
import { button, h, icon } from './ui.js';
import { catView, welcomeView } from './views/cat.js';
import { diaryView } from './views/diary.js';
import { growthView } from './views/growth.js';
import { healthView } from './views/health.js';

const TABS = {
  diario: { label: 'Diario', icon: 'diary', view: diaryView },
  crescita: { label: 'Crescita', icon: 'growth', view: growthView },
  salute: { label: 'Salute', icon: 'health', view: healthView },
  gatto: { label: 'Gatto', icon: 'cat', view: catView },
};

const app = document.getElementById('app');
const scrolls = new Map();
let shown = null;
let lastScroll = 0;

const route = () => (location.hash.slice(1) in TABS ? location.hash.slice(1) : 'diario');

// La barra resta sempre la stessa fra un ridisegno e l'altro: così la selezione può scivolare.
const links = Object.entries(TABS).map(([key, tab]) =>
  h('a', { href: `#${key}` }, h('span', { class: 'tab-icon' }, icon(tab.icon)), h('span', { class: 'tab-name' }, tab.label)));
const catLink = links.at(-1);
const badge = h('span', { class: 'badge', role: 'img', 'aria-label': 'backup da fare' });
const tabs = h('nav', { class: 'tabs glass', 'aria-label': 'Sezioni' }, h('span', { class: 'tab-pill', 'aria-hidden': 'true' }), links);
const addLabel = h('span', { class: 'add-label' });
const add = h('button', { type: 'button', class: 'add glass tinted', onclick: () => TABS[route()].view.action.run() }, icon('plus'), addLabel);
const bar = h('div', { class: 'bar' }, tabs, add);
const main = h('main');

function updateBar(key) {
  const { action } = TABS[key].view;
  tabs.style.setProperty('--at', Object.keys(TABS).indexOf(key));
  for (const link of links) {
    if (link.hash === `#${key}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  catLink.querySelector('.tab-name').textContent = state.cat.name;
  if (backupIsStale()) catLink.querySelector('.tab-icon').append(badge);
  else badge.remove();
  add.hidden = !action;
  addLabel.textContent = action?.label ?? '';
}

function render() {
  if (!state.cat) {
    shown = null;
    app.replaceChildren(h('main', { class: 'solo' }, welcomeView()));
    return;
  }
  const key = route();
  const y = shown === key ? scrollY : scrolls.get(key) ?? 0;
  document.title = key === 'diario' ? `Il diario di ${state.cat.name}` : `${TABS[key].label} – ${state.cat.name}`;
  if (!bar.isConnected) app.replaceChildren(bar, main);
  updateBar(key);
  main.replaceChildren(TABS[key].view());
  if (shown !== key) bar.classList.remove('compact');
  shown = key;
  scrollTo(0, y);
  lastScroll = turn = y;
}

// Scorrendo in giù la barra si fa piccola e lascia spazio alle foto; tornando su si riapre.
let turn = 0;
function resizeBar() {
  const y = Math.max(0, scrollY); // l'elastico di iOS porta sotto zero
  if (Math.abs(y - turn) < 16) return;
  const atEnd = y + innerHeight > document.documentElement.scrollHeight - 60;
  bar.classList.toggle('compact', y > turn && y > 120 && !atEnd);
  turn = y;
}

addEventListener('hashchange', () => {
  if (shown) scrolls.set(shown, lastScroll);
  render();
});
// Safari può spostare la pagina prima di 'hashchange': la posizione va presa mentre si scorre.
addEventListener('scroll', () => {
  if (route() !== shown) return;
  lastScroll = scrollY;
  resizeBar();
}, { passive: true });
// Su iOS lo stato :active, che illumina il vetro al tocco, funziona solo se qualcuno ascolta i tocchi.
addEventListener('touchstart', () => {}, { passive: true });
changes.addEventListener('change', render);

try {
  await load();
  render();
} catch (error) {
  console.error(error);
  app.replaceChildren(h('main', { class: 'solo' }, h('div', { class: 'empty' },
    h('h1', null, 'Il diario non si apre'),
    h('p', null, 'Il browser non permette di salvare dati. Se stai navigando in privato, apri il diario in una finestra normale.'),
    button('Riprova', { kind: 'primary', onclick: () => location.reload() }))));
}

if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js');
