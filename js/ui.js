// Mattoncini dell'interfaccia: creazione di elementi, icone, fogli, avvisi, campi.

import { ICONS } from './lib/icons.js';
import { fullURL, thumbURL } from './store.js';

function assign(el, props) {
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value == null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'style') for (const [name, v] of Object.entries(value)) el.style.setProperty(name, v);
    else if (key === 'value') el.value = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
}

/** h('p', { class: 'x', onclick }, 'testo', altroElemento). Il testo non viene mai letto come HTML. */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  assign(el, props);
  el.append(...children.flat(Infinity).filter((c) => c != null && c !== false));
  return el;
}

export function svg(tag, props, ...children) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  assign(el, props);
  el.append(...children.flat(Infinity).filter(Boolean));
  return el;
}

export const icon = (name) =>
  svg('svg', { class: 'icon', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, ICONS[name].map(([tag, attrs]) => svg(tag, attrs)));

export const button = (label, { icon: name, kind = 'plain', ...props } = {}) =>
  h('button', { type: 'button', class: `button ${kind}`, ...props }, name && icon(name), label);

export const iconButton = (label, name, props) =>
  h('button', { type: 'button', class: 'icon-button', 'aria-label': label, title: label, ...props }, icon(name));

// ---------------------------------------------------------------- foto

const whenVisible = new IntersectionObserver((items) => {
  for (const { isIntersecting, target } of items) {
    if (!isIntersecting) continue;
    whenVisible.unobserve(target);
    target.dispatchEvent(new Event('visible'));
  }
}, { rootMargin: '600px' });

/** Anteprima di una foto salvata, letta dal database solo quando sta per entrare sullo schermo. */
export function photo({ id, w, h: height }, alt = '') {
  const img = h('img', { class: 'photo', alt, width: w, height });
  img.addEventListener('visible', async () => {
    const url = await thumbURL(id).catch(() => null);
    if (url) img.src = url;
    else img.classList.add('missing');
  }, { once: true });
  whenVisible.observe(img);
  return img;
}

// ---------------------------------------------------------------- finestre

function mount(dialog, onclosed) {
  const opener = document.activeElement;
  dialog.addEventListener('close', () => {
    dialog.remove();
    opener?.isConnected && opener.focus({ preventScroll: true });
    onclosed?.();
  });
  document.body.append(dialog);
  dialog.showModal();
}

/** Chiede conferma. Restituisce una Promise<boolean>. */
export function ask({ title, body, confirm, cancel = 'Annulla', danger = false }) {
  return new Promise((resolve) => {
    let answer = false;
    const done = (value) => { answer = value; dialog.close(); };
    const dialog = h('dialog', { class: 'ask', 'aria-labelledby': 'ask-title' },
      h('h2', { id: 'ask-title' }, title),
      body && h('p', null, body),
      h('div', { class: 'ask-actions' },
        button(cancel, { onclick: () => done(false) }),
        button(confirm, { kind: danger ? 'danger' : 'primary', onclick: () => done(true) })));
    mount(dialog, () => resolve(answer));
  });
}

/**
 * Un foglio con un modulo. `onSave` restituisce false (o una Promise di false) se c'è
 * qualcosa da correggere; in quel caso il foglio resta aperto.
 */
export function openSheet({ title, content, onSave, saveLabel = 'Salva', isDirty = () => false, onclosed }) {
  const save = onSave && h('button', { type: 'submit', class: 'button glass tinted' }, saveLabel);
  const close = () => dialog.close();
  const cancel = async () => {
    if (isDirty() && !(await ask({
      title: 'Uscire senza salvare?', body: 'Quello che hai inserito andrà perso.', confirm: 'Esci', cancel: 'Continua a scrivere', danger: true,
    }))) return;
    close();
  };
  const form = h('form', {
    novalidate: true,
    onsubmit: async (event) => {
      event.preventDefault();
      if (!save || save.disabled) return;
      save.disabled = true;
      try {
        if ((await onSave()) !== false) close();
        else form.querySelector('[aria-invalid=true]')?.focus();
      } catch (error) {
        toast(explain(error), 'error');
      } finally {
        save.disabled = false;
      }
    },
  },
  h('header', { class: 'sheet-bar' },
    iconButton(onSave ? 'Annulla' : 'Chiudi', 'close', { class: 'icon-button glass', onclick: cancel }), h('h2', { id: 'sheet-title' }, title), save ?? h('span')),
  h('div', { class: 'sheet-body' }, content));

  const dialog = h('dialog', {
    class: 'sheet',
    'aria-labelledby': 'sheet-title',
    oncancel: (event) => {
      if (event.target !== dialog) return;
      event.preventDefault();
      cancel();
    },
  }, form);
  mount(dialog, onclosed);
  return { close, busy: (on) => { if (save) save.disabled = on; } };
}

/** Le foto a tutto schermo; si scorre con il dito o con le frecce. */
export function openViewer(photos, index = 0) {
  const urls = [];
  const count = h('p', { class: 'viewer-count glass dark', 'aria-live': 'polite', hidden: photos.length < 2 });
  const slides = photos.map((p) => h('figure', null, h('img', { alt: p.caption ?? '' }), p.caption && h('figcaption', null, h('span', { class: 'glass dark' }, p.caption))));
  const track = h('div', { class: 'viewer-track', tabindex: '0' }, slides);
  const current = () => Math.round(track.scrollLeft / track.clientWidth) || 0;

  const show = async (i) => {
    const img = slides[i]?.querySelector('img');
    if (!img || img.dataset.asked) return;
    img.dataset.asked = 'yes';
    const url = await fullURL(photos[i].id).catch(() => null);
    if (!url) return;
    urls.push(url);
    img.src = url;
  };
  const update = () => {
    const i = current();
    count.textContent = photos.length > 1 ? `${i + 1} di ${photos.length}` : '';
    for (const near of [i, i + 1, i - 1]) show(near);
  };
  const go = (step) => track.scrollTo({ left: (current() + step) * track.clientWidth, behavior: 'smooth' });

  track.addEventListener('scroll', update, { passive: true });
  const dialog = h('dialog', {
    class: 'viewer',
    'aria-label': 'Foto',
    onkeydown: (event) => {
      const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (step) { event.preventDefault(); go(step); }
    },
  },
  track,
  h('div', { class: 'viewer-bar' }, count, iconButton('Chiudi', 'close', { class: 'icon-button glass dark', onclick: () => dialog.close() })),
  photos.length > 1 && iconButton('Foto precedente', 'left', { class: 'icon-button glass dark viewer-prev', onclick: () => go(-1) }),
  photos.length > 1 && iconButton('Foto successiva', 'right', { class: 'icon-button glass dark viewer-next', onclick: () => go(1) }));
  mount(dialog, () => urls.forEach((url) => URL.revokeObjectURL(url)));
  track.scrollLeft = index * track.clientWidth;
  update();
}

let toastTimer;
export function toast(message, tone = 'info') {
  document.querySelector('.toast')?.remove();
  const el = h('p', { class: `toast glass ${tone}`, role: tone === 'error' ? 'alert' : 'status' }, message);
  // Un avviso fuori dalla finestra aperta resterebbe nascosto sotto di essa.
  ([...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body).append(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), tone === 'error' ? 8000 : 3500);
}

export function explain(error) {
  console.error(error);
  if (error?.name === 'QuotaExceededError') return 'Non c’è più spazio sul dispositivo. Libera un po’ di memoria e riprova.';
  return error instanceof DOMException ? 'Salvataggio non riuscito. Chiudi e riapri il diario, poi riprova.' : error.message;
}

// ---------------------------------------------------------------- campi

let fieldCount = 0;

/** Etichetta + campo + nota. `setNote(testo, true)` mostra la nota come errore. */
export function field(label, input, hint = '') {
  const id = `campo-${++fieldCount}`;
  const note = h('p', { class: 'note', id: `${id}-nota` }, hint);
  input.id = id;
  input.setAttribute('aria-describedby', note.id);
  const el = h('div', { class: 'field' }, h('label', { for: id }, label), input, note);
  const setNote = (message = hint, isError = false) => {
    note.textContent = message;
    note.classList.toggle('error', isError);
    input.setAttribute('aria-invalid', String(isError));
  };
  input.addEventListener('input', () => input.getAttribute('aria-invalid') === 'true' && setNote());
  return { el, input, setNote };
}

/** Scelta singola fra poche voci, come pulsanti affiancati. */
export function choice(legend, options, value, onpick) {
  const name = `scelta-${++fieldCount}`;
  return h('fieldset', { class: 'choice' },
    h('legend', null, legend),
    h('div', { class: 'choice-row' }, options.map(({ value: v, label, icon: name_ }) =>
      h('label', null,
        h('input', { type: 'radio', name, value: v, checked: v === value, onchange: () => onpick(v) }),
        h('span', null, name_ && icon(name_), label)))));
}
