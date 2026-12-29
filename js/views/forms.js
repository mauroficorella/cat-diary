// I moduli per scrivere nel diario: pagina, peso, evento di salute, scheda del gatto.

import { preparePhoto } from '../images.js';
import { addMonths, formatDate, todayISO, isISO } from '../lib/dates.js';
import { formatWeight, parseWeight, weightToInput } from '../lib/weight.js';
import { deleteRecord, KINDS, saveCat, saveRecords, state } from '../store.js';
import { ask, button, choice, explain, field, h, icon, iconButton, openSheet, photo, toast } from '../ui.js';

const dateInput = (value, props) => h('input', { type: 'date', value: value ?? '', ...props });
const textInput = (value, props) => h('input', { type: 'text', value: value ?? '', autocomplete: 'off', ...props });
const textArea = (value, props) => h('textarea', { rows: 3, value: value ?? '', ...props });

/** Legge un campo data; se manca o non va bene segna l'errore e restituisce null. */
function readDate(dateField, { max } = {}) {
  const { value } = dateField.input;
  if (!isISO(value)) { dateField.setNote('Scegli una data.', true); return null; }
  if (max && value > max) { dateField.setNote('Questa data è nel futuro.', true); return null; }
  return value;
}

function weightField(value, label = 'Peso (facoltativo)') {
  const hint = 'In chili, per esempio 3,4. Sotto il chilo puoi scrivere i grammi.';
  const f = field(label, textInput(weightToInput(value), { inputmode: 'decimal', class: 'short' }), hint);
  f.input.addEventListener('input', () => {
    const kg = parseWeight(f.input.value);
    f.setNote(kg ? `Salvo ${formatWeight(kg)}` : hint);
  });
  f.read = ({ required = false } = {}) => {
    const kg = parseWeight(f.input.value);
    const empty = !f.input.value.trim();
    if (kg || (empty && !required)) return { ok: true, kg };
    f.setNote(empty ? 'Scrivi il peso.' : 'Non sembra il peso di un gatto. Scrivi per esempio 3,4 oppure 450 per i grammi.', true);
    return { ok: false };
  };
  return f;
}

/**
 * Raccolta di foto dentro un modulo. `items` sono foto già salvate ({id,w,h}) o
 * appena preparate (con i dati dell'immagine).
 */
function photoPicker({ items, label, multiple = true, onchange = () => {}, setBusy }) {
  const previews = new Map();
  const status = h('p', { class: 'note', role: 'status' });
  const grid = h('div', { class: 'picker-grid' });
  const input = h('input', { type: 'file', accept: 'image/*', multiple, class: 'visually-hidden' });
  const preview = (item) => {
    if (!item.thumb) return photo(item);
    if (!previews.has(item.id)) previews.set(item.id, URL.createObjectURL(new Blob([item.thumb], { type: 'image/jpeg' })));
    return h('img', { class: 'photo', src: previews.get(item.id), alt: '' });
  };
  const picker = { items: [...items], preview, release: () => previews.forEach((url) => URL.revokeObjectURL(url)) };

  const render = () => {
    grid.replaceChildren(
      ...picker.items.map((item, i) => h('div', { class: 'picker-item' }, preview(item),
        iconButton(`Togli la foto ${i + 1}`, 'close', {
          onclick: () => { picker.items = picker.items.filter((x) => x !== item); render(); onchange(picker.items); },
        }))),
      h('label', { class: 'picker-add' }, input, icon('camera'), h('span', null, picker.items.length && !multiple ? 'Cambia foto' : label)));
  };

  input.addEventListener('change', async () => {
    const files = [...input.files];
    input.value = '';
    if (!files.length) return;
    setBusy(true);
    const failed = [];
    for (const [i, file] of files.entries()) {
      status.textContent = files.length > 1 ? `Preparo la foto ${i + 1} di ${files.length}…` : 'Preparo la foto…';
      try {
        const ready = await preparePhoto(file);
        picker.items = multiple ? [...picker.items, ready] : [ready];
      } catch (error) {
        console.error(error);
        failed.push(file.name);
      }
    }
    status.textContent = failed.length
      ? `Non riesco ad aprire ${failed.join(', ')}. Prova con un JPEG o un PNG.` : '';
    setBusy(false);
    render();
    onchange(picker.items);
  });

  render();
  picker.el = h('div', { class: 'picker' }, grid, status);
  return picker;
}

const snapshot = (...values) => JSON.stringify(values);
const ids = (items) => items.map((p) => p.id);

function deleteButton(store, record, what, close) {
  return button(`Elimina ${what}`, {
    icon: 'trash', kind: 'danger-quiet',
    onclick: async () => {
      const extra = record.photos.length === 1 ? ' con la sua foto' : record.photos.length ? ` con le sue ${record.photos.length} foto` : '';
      if (!(await ask({ title: `Eliminare ${what}?`, body: `Sparirà dal diario${extra}. Non si può annullare.`, confirm: 'Elimina', danger: true }))) return;
      try {
        await deleteRecord(store, record);
        close();
        toast('Eliminato');
      } catch (error) {
        toast(explain(error), 'error');
      }
    },
  });
}

// ---------------------------------------------------------------- pagina di diario

export function entryForm(entry = null) {
  const today = todayISO();
  const date = field('Giorno', dateInput(entry?.date ?? today, { max: today }));
  const text = field('Cosa è successo', textArea(entry?.text, { placeholder: 'La prima volta che…' }));
  const weight = weightField(entry?.weight);
  let dateTouched = Boolean(entry);
  date.input.addEventListener('change', () => { dateTouched = true; });

  // Foto di giorni diversi scelte insieme: di norma ogni giorno diventa una pagina.
  let split = true;
  const dayTexts = new Map();
  const days = () => {
    const groups = new Map();
    for (const item of picker.items) {
      const key = item.takenOn && item.takenOn <= today ? item.takenOn : today;
      groups.set(key, [...(groups.get(key) ?? []), item]);
    }
    return [...groups].sort(([a], [b]) => a.localeCompare(b));
  };
  const canSplit = () => !entry && days().length > 1;

  const single = h('div', { class: 'stack' }, date.el, text.el, weight.el);
  const perDay = h('div', { class: 'stack' });
  const splitToggle = h('label', { class: 'switch-row' },
    h('input', { type: 'checkbox', checked: true, onchange: (e) => { split = e.target.checked; layout(); } }),
    h('span', null, 'Una pagina per ogni giorno di scatto'));

  function layout() {
    const separate = canSplit() && split;
    splitToggle.hidden = !canSplit();
    single.hidden = separate;
    perDay.hidden = !separate;
    if (separate) {
      perDay.replaceChildren(...days().map(([day, items]) => {
        const known = items.some((p) => p.takenOn);
        const f = field(formatDate(day, 'weekday'), textArea(dayTexts.get(day), {
          rows: 2, placeholder: 'Aggiungi un ricordo, se vuoi', oninput: (e) => dayTexts.set(day, e.target.value),
        }), known ? '' : 'Queste foto non dicono quando sono state scattate: le metto a oggi.');
        return h('div', { class: 'day' }, h('div', { class: 'day-thumbs' }, items.map(picker.preview)), f.el);
      }));
      return;
    }
    if (!picker.items.length || entry) { date.setNote(); return; }
    const taken = picker.items.map((p) => p.takenOn).filter((d) => d && d <= today).sort();
    if (!dateTouched && taken.length) date.input.value = taken[0];
    if (!dateTouched) date.setNote(taken.length ? 'È il giorno in cui è stata scattata la foto.' : 'La foto non dice quando è stata scattata: controlla il giorno.');
  }

  let sheet;
  const picker = photoPicker({
    items: entry?.photos ?? [], label: 'Aggiungi foto', onchange: layout, setBusy: (on) => sheet.busy(on),
  });
  layout();

  const read = () => snapshot(ids(picker.items), date.input.value, text.input.value, weight.input.value, [...dayTexts.values()].join(''));
  const before = read();

  const save = async () => {
    if (canSplit() && split) {
      const pages = days().map(([day, photos], i) => ({ date: day, text: (dayTexts.get(day) ?? '').trim(), weight: null, photos, createdAt: Date.now() + i }));
      await saveRecords('entries', pages);
      toast(`${pages.length} pagine aggiunte`);
      return true;
    }
    const day = readDate(date, { max: today });
    const kilos = weight.read();
    if (!day || !kilos.ok) return false;
    const body = text.input.value.trim();
    if (!body && !kilos.kg && !picker.items.length) {
      text.setNote('Aggiungi almeno una foto, due righe o il peso.', true);
      return false;
    }
    await saveRecords('entries', [{ ...entry, date: day, text: body, weight: kilos.kg, photos: picker.items }]);
    return true;
  };

  sheet = openSheet({
    title: entry ? 'Modifica pagina' : 'Nuova pagina',
    content: h('div', { class: 'stack' }, picker.el, splitToggle, single, perDay,
      entry && deleteButton('entries', entry, 'questa pagina', () => sheet.close())),
    onSave: save,
    onclosed: picker.release,
    isDirty: () => read() !== before,
  });
}

// ---------------------------------------------------------------- peso

export function weightForm() {
  const today = todayISO();
  const weight = weightField(null, 'Peso');
  const date = field('Giorno', dateInput(today, { max: today }));
  openSheet({
    title: 'Nuovo peso',
    content: h('div', { class: 'stack' }, weight.el, date.el),
    isDirty: () => Boolean(weight.input.value),
    onSave: async () => {
      const kilos = weight.read({ required: true });
      const day = readDate(date, { max: today });
      if (!kilos.ok || !day) return false;
      await saveRecords('entries', [{ date: day, text: '', weight: kilos.kg, photos: [] }]);
      return true;
    },
  });
  weight.input.focus();
}

// ---------------------------------------------------------------- visite, vaccini, operazioni

/**
 * @param {object|null} event  evento da modificare
 * @param {object} [from]      evento di cui si sta registrando il richiamo
 */
export function eventForm(event = null, from = null) {
  const start = event ?? { kind: from?.kind ?? 'visita', title: from?.title ?? '', vet: from?.vet ?? state.cat?.vet ?? '', photos: [] };
  let { kind } = start;

  const suggestions = h('datalist', { id: 'titoli' });
  const suggest = () => suggestions.replaceChildren(...KINDS[kind].titles.map((t) => h('option', { value: t })));
  const title = field('Che cosa', textInput(start.title, { list: 'titoli', placeholder: 'Per esempio: controllo annuale' }));
  const kinds = choice('Tipo', Object.entries(KINDS).map(([value, k]) => ({ value, label: k.label, icon: value })), kind, (value) => {
    kind = value;
    suggest();
  });
  suggest();

  const date = field('Giorno', dateInput(event?.date ?? todayISO()), 'Se è un appuntamento già preso, metti la data futura.');
  const vet = field('Veterinario o clinica', textInput(start.vet));
  const notes = field('Note', textArea(event?.notes, { placeholder: 'Diagnosi, farmaci, lotto del vaccino…' }));
  const weight = weightField(event?.weight);
  const next = field('Prossimo richiamo o controllo (facoltativo)', dateInput(event?.nextDate));
  const shortcuts = h('div', { class: 'row' }, [[1, '+1 mese'], [6, '+6 mesi'], [12, '+1 anno']].map(([n, label]) =>
    button(label, {
      kind: 'chip',
      onclick: () => { if (isISO(date.input.value)) { next.input.value = addMonths(date.input.value, n); next.setNote(); } },
    })));
  next.input.after(shortcuts);

  let sheet;
  const picker = photoPicker({
    items: start.photos, label: 'Libretto o referto', setBusy: (on) => sheet.busy(on),
  });

  const read = () => snapshot(kind, ids(picker.items), ...[title, date, vet, notes, weight, next].map((f) => f.input.value));
  const before = read();

  sheet = openSheet({
    title: event ? `Modifica ${KINDS[event.kind].label.toLowerCase()}` : from ? 'Registra il richiamo' : 'Nuova voce di salute',
    content: h('div', { class: 'stack' }, kinds, title.el, suggestions, date.el, vet.el, notes.el, picker.el, weight.el, next.el,
      event && deleteButton('events', event, 'questa voce', () => sheet.close())),
    isDirty: () => read() !== before,
    onclosed: picker.release,
    onSave: async () => {
      const day = readDate(date);
      const kilos = weight.read();
      const what = title.input.value.trim();
      if (!what) title.setNote('Scrivi che cosa è stato fatto.', true);
      const nextDate = next.input.value || null;
      const nextOk = !nextDate || !day || nextDate > day;
      if (!nextOk) next.setNote('Deve essere dopo il giorno indicato sopra.', true);
      if (!day || !kilos.ok || !what || !nextOk) return false;
      const record = {
        ...event, kind, title: what, date: day, vet: vet.input.value.trim(), notes: notes.input.value.trim(), weight: kilos.kg,
        photos: picker.items, nextDate, nextDone: nextDate === event?.nextDate ? Boolean(event?.nextDone) : false,
      };
      await saveRecords('events', from ? [record, { ...from, nextDone: true }] : [record]);
      return true;
    },
  });
}

// ---------------------------------------------------------------- scheda del gatto

export function catFields(cat, setBusy) {
  const today = todayISO();
  let sex = cat?.sex ?? '';
  const picker = photoPicker({ items: cat?.photo ? [cat.photo] : [], label: 'Foto profilo', multiple: false, setBusy });
  const name = field('Nome', textInput(cat?.name));
  const birth = field('Data di nascita', dateInput(cat?.birth, { max: today }), 'Se non la sai con precisione, metti quella stimata dal veterinario: serve a calcolare l’età in ogni foto.');
  const coat = field('Razza o mantello', textInput(cat?.coat, { placeholder: 'Per esempio: europeo tigrato' }));
  const chip = field('Numero di microchip', textInput(cat?.chip, { inputmode: 'numeric' }));
  const vet = field('Veterinario', textInput(cat?.vet));
  const vetPhone = field('Telefono del veterinario', h('input', { type: 'tel', value: cat?.vetPhone ?? '' }));
  const main = [picker.el, name.el, birth.el, choice('Sesso', [{ value: 'f', label: 'Femmina' }, { value: 'm', label: 'Maschio' }], sex, (v) => { sex = v; })];
  const details = [coat.el, chip.el, vet.el, vetPhone.el];
  const all = [name, birth, coat, chip, vet, vetPhone];

  return {
    main,
    details,
    release: picker.release,
    snapshot: () => snapshot(sex, ids(picker.items), ...all.map((f) => f.input.value)),
    save: async () => {
      const value = (f) => f.input.value.trim();
      if (!value(name)) name.setNote('Scrivi il nome del tuo gatto.', true);
      const born = value(birth) || null;
      const birthOk = !born || readDate(birth, { max: today });
      if (!value(name) || !birthOk) return false;
      await saveCat({
        ...cat, name: value(name), birth: born, sex, coat: value(coat), chip: value(chip), vet: value(vet), vetPhone: value(vetPhone),
      }, picker.items[0] ?? null);
      return true;
    },
  };
}

export function catForm() {
  let sheet;
  const fields = catFields(state.cat, (on) => sheet.busy(on));
  const before = fields.snapshot();
  sheet = openSheet({
    title: 'Modifica scheda',
    content: h('div', { class: 'stack' }, fields.main, fields.details),
    onSave: fields.save,
    onclosed: fields.release,
    isDirty: () => fields.snapshot() !== before,
  });
}
