// La scheda del gatto, il backup e la prima apertura dell'app.

import { createBackup, restoreBackup } from '../backup.js';
import { formatAge, formatDate, todayISO } from '../lib/dates.js';
import { ageOn, backupIsStale, markBackup, state } from '../store.js';
import { button, explain, h, icon, photo, toast } from '../ui.js';
import { catFields, catForm } from './forms.js';

const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isInstalled = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

const bytes = (n) => (n < 1e6 ? 'meno di 1 MB' : n < 1e9 ? `${Math.round(n / 1e6)} MB` : `${(n / 1e9).toFixed(1).replace('.', ',')} GB`);

function installHelp() {
  if (!isIOS || isInstalled) return null;
  return h('div', { class: 'install card' }, h('div', { class: 'card-body' },
    h('h2', null, 'Prima cosa: mettilo sulla schermata Home'),
    h('ol', null,
      h('li', null, 'Tocca Condividi in Safari ', icon('share'), ' (se non lo vedi, è nel menu con i tre puntini).'),
      h('li', null, 'Scegli «Aggiungi alla schermata Home».'),
      h('li', null, 'Apri il diario dalla nuova icona e comincia da lì.')),
    state.cat && h('p', null, 'Hai già scritto qualcosa qui? Prepara il backup in fondo a questa pagina e ripristinalo dalla nuova icona.'),
    h('p', { class: 'muted' }, 'È importante farlo subito: l’iPhone tiene separati i dati di Safari e quelli dell’icona, e può cancellare quelli dei siti che non apri da una settimana.')));
}

function restoreButton(label) {
  const input = h('input', { type: 'file', accept: '.zip,application/zip', class: 'visually-hidden' });
  const text = h('span', null, label);
  const el = h('label', { class: 'button plain' }, input, icon('upload'), text);
  input.addEventListener('change', async () => {
    const [file] = input.files;
    input.value = '';
    if (!file) return;
    el.classList.add('busy');
    input.disabled = true;
    try {
      const added = await restoreBackup(file, (i, total) => { text.textContent = `Foto ${i} di ${total}…`; });
      const total = added.entries + added.events;
      toast(total ? `Backup ripristinato: ${total === 1 ? '1 voce' : `${total} voci`} e ${added.photos} foto.` : 'Nel diario c’era già tutto.');
    } catch (error) {
      toast(error instanceof SyntaxError ? 'Il backup è danneggiato e non si può leggere.' : explain(error), 'error');
    } finally {
      text.textContent = label;
      el.classList.remove('busy');
      input.disabled = false;
    }
  });
  return el;
}

function download(file) {
  const url = URL.createObjectURL(file);
  h('a', { href: url, download: file.name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function backupSection() {
  const status = h('p', { class: backupIsStale() ? 'fact late' : 'fact' }, icon(backupIsStale() ? 'alert' : 'download'),
    state.lastBackup ? `Ultimo backup: ${formatDate(todayISO(new Date(state.lastBackup)))}` : 'Nessun backup finora');
  const actions = h('div', { class: 'row' });

  // In due passi: iOS apre il menu Condividi solo subito dopo un tocco, non dopo minuti di preparazione.
  const prepare = button('Prepara il backup', {
    icon: 'download', kind: 'primary',
    onclick: async () => {
      prepare.disabled = true;
      try {
        const file = await createBackup((i, total) => { prepare.lastChild.textContent = `Foto ${i} di ${total}…`; });
        const canShare = isIOS && navigator.canShare?.({ files: [file] });
        const save = button(`${canShare ? 'Salva su File o iCloud' : 'Scarica'} (${bytes(file.size)})`, {
          icon: canShare ? 'share' : 'download', kind: 'primary',
          onclick: async () => {
            try {
              if (canShare) await navigator.share({ files: [file] });
              else download(file);
              await markBackup();
              toast('Backup salvato');
            } catch (error) {
              if (error?.name !== 'AbortError') toast(explain(error), 'error');
            }
          },
        });
        prepare.replaceWith(save);
        save.focus();
      } catch (error) {
        prepare.disabled = false;
        prepare.lastChild.textContent = 'Prepara il backup';
        toast(explain(error), 'error');
      }
    },
  });
  actions.append(prepare, restoreButton('Ripristina da un file'));

  const usage = h('p', { class: 'muted small' });
  navigator.storage?.estimate?.().then(({ usage: used }) => { if (used) usage.textContent = `Il diario occupa ${bytes(used)} su questo dispositivo.`; }, () => {});

  return h('section', null, h('h2', null, 'Backup'),
    h('div', { class: 'card' }, h('div', { class: 'card-body stack' },
      h('p', null, 'Foto e note restano solo su questo dispositivo: nessuno le riceve, ma se perdi il telefono le perdi. Salva ogni tanto una copia su iCloud Drive o sul computer.'),
      status, actions,
      h('p', { class: 'muted small' }, 'Il ripristino aggiunge quello che manca e non cancella niente: puoi usarlo anche per portare il diario dal computer al telefono.'),
      usage)));
}

const fact = (label, value) => value && h('div', null, h('dt', null, label), h('dd', null, value));

export function catView() {
  const { cat } = state;
  const age = formatAge(ageOn(todayISO()));
  const born = { f: 'Nata il', m: 'Nato il' }[cat.sex] ?? 'Data di nascita';
  const phone = cat.vetPhone && h('a', { href: `tel:${cat.vetPhone.replace(/[^\d+]/g, '')}` }, cat.vetPhone);
  return h('div', null,
    installHelp(),
    h('header', { class: 'profile' },
      h('div', { class: 'portrait large' }, cat.photo ? photo(cat.photo, `Foto di ${cat.name}`) : icon('cat')),
      h('h1', null, cat.name),
      age && h('p', { class: 'lead' }, age)),
    h('div', { class: 'card' }, h('dl', { class: 'facts' },
      fact(born, cat.birth && formatDate(cat.birth)),
      fact('Sesso', { f: 'Femmina', m: 'Maschio' }[cat.sex]),
      fact('Razza o mantello', cat.coat),
      fact('Microchip', cat.chip),
      fact('Veterinario', cat.vet),
      fact('Telefono', phone)),
    h('div', { class: 'card-foot' }, button('Modifica scheda', { icon: 'edit', onclick: catForm }))),
    backupSection());
}

export function welcomeView() {
  const save = h('button', { type: 'submit', class: 'button primary wide' }, 'Inizia il diario');
  const fields = catFields(null, (on) => { save.disabled = on; });
  return h('div', { class: 'welcome' },
    h('header', null, h('img', { src: 'icons/icon.svg', alt: '', width: 72, height: 72 }),
      h('h1', null, 'Il diario del tuo gatto'),
      h('p', { class: 'lead' }, 'Le foto di come cresce, il peso, le visite e i vaccini, tutto in un posto.')),
    installHelp(),
    h('form', {
      class: 'card', novalidate: true,
      onsubmit: async (event) => {
        event.preventDefault();
        save.disabled = true;
        try {
          if (await fields.save()) fields.release();
          else event.target.querySelector('[aria-invalid=true]')?.focus();
        } catch (error) {
          toast(explain(error), 'error');
        } finally {
          save.disabled = false;
        }
      },
    }, h('div', { class: 'card-body stack' }, h('h2', null, 'Chi è il protagonista?'), fields.main, save)),
    h('div', { class: 'row center' }, restoreButton('Ho già un backup')));
}
