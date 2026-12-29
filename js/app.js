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

function tabBar(current) {
  return h('nav', { class: 'tabs', 'aria-label': 'Sezioni' }, Object.entries(TABS).map(([key, tab]) =>
    h('a', { href: `#${key}`, 'aria-current': key === current && 'page' },
      h('span', { class: 'tab-icon' }, icon(tab.icon), key === 'gatto' && backupIsStale() && h('span', { class: 'badge', role: 'img', 'aria-label': 'backup da fare' })),
      key === 'gatto' ? h('span', { class: 'tab-name' }, state.cat.name) : tab.label)));
}

function render() {
  if (!state.cat) {
    shown = null;
    app.replaceChildren(h('main', { class: 'solo' }, welcomeView()));
    return;
  }
  const key = route();
  const { view } = TABS[key];
  const sameTab = shown === key;
  const y = sameTab ? scrollY : scrolls.get(key) ?? 0;
  document.title = key === 'diario' ? `Il diario di ${state.cat.name}` : `${TABS[key].label} – ${state.cat.name}`;
  const add = view.action && button(view.action.label, { icon: 'plus', kind: 'primary fab', onclick: view.action.run });
  app.replaceChildren(...[tabBar(key), h('main', null, view()), add].filter(Boolean));
  shown = key;
  scrollTo(0, y);
  lastScroll = y;
}

addEventListener('hashchange', () => {
  if (shown) scrolls.set(shown, lastScroll);
  render();
});
// Safari può spostare la pagina prima di 'hashchange': la posizione va presa mentre si scorre.
addEventListener('scroll', () => { if (route() === shown) lastScroll = scrollY; }, { passive: true });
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
