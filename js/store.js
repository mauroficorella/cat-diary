// Lo stato del diario: testi e date stanno in memoria, le immagini si leggono solo quando servono.
//
// Una pagina (entry): { id, date, text, weight, photos: [{id,w,h}], createdAt, updatedAt }
// Un evento (event):  { id, kind, date, title, vet, notes, weight, nextDate, nextDone, photos, createdAt, updatedAt }
// Una foto (draft):   { id, w, h, full, thumb } con full e thumb in ArrayBuffer JPEG

import { getAll, getOne, run } from './db.js';
import { ageAt, formatDate, formatMonths, todayISO } from './lib/dates.js';

export const state = { cat: null, entries: [], events: [], lastBackup: null };
export const changes = new EventTarget();

export const KINDS = {
  visita: { label: 'Visita', plural: 'Visite', titles: ['Controllo annuale', 'Prima visita', 'Controllo dopo l’operazione', 'Esami del sangue'] },
  vaccino: { label: 'Vaccino', plural: 'Vaccini', titles: ['Trivalente (RCP)', 'Richiamo trivalente (RCP)', 'Leucemia felina (FeLV)', 'Rabbia'] },
  operazione: { label: 'Operazione', plural: 'Operazioni', titles: ['Sterilizzazione', 'Castrazione', 'Pulizia dei denti'] },
  altro: { label: 'Altro', plural: 'Altro', titles: ['Antiparassitario', 'Sverminazione', 'Microchip', 'Terapia'] },
};

export function newId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}

const newestFirst = (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt;

export async function load() {
  const [meta, entries, events] = await Promise.all([getAll('meta'), getAll('entries'), getAll('events')]);
  state.cat = meta.find((m) => m.id === 'cat') ?? null;
  state.lastBackup = meta.find((m) => m.id === 'lastBackup')?.at ?? null;
  state.entries = entries.sort(newestFirst);
  state.events = events.sort(newestFirst);
}

async function commit(stores, work) {
  await run(stores, 'readwrite', work);
  // Chiede al browser di non cancellare i dati quando lo spazio scarseggia.
  navigator.storage?.persist?.().catch(() => {});
  await load();
  changes.dispatchEvent(new Event('change'));
}

const reference = ({ id, w, h }) => ({ id, w, h });

function putPhotos(tx, photos) {
  for (const { id, full, thumb } of photos) {
    if (!full) continue; // foto già salvata in precedenza
    tx.objectStore('photos').put({ id, data: full });
    tx.objectStore('thumbs').put({ id, data: thumb });
  }
}

function dropPhotos(tx, ids) {
  for (const id of ids) {
    tx.objectStore('photos').delete(id);
    tx.objectStore('thumbs').delete(id);
    forgetThumb(id);
  }
}

const WITH_PHOTOS = ['photos', 'thumbs'];
const stamped = (record) => ({ ...record, createdAt: record.createdAt ?? Date.now(), updatedAt: Date.now() });

/** Salva una o più pagine o eventi insieme alle loro foto. */
export function saveRecords(store, records) {
  return commit([store, ...WITH_PHOTOS], (tx) => {
    for (const record of records) {
      const id = record.id ?? newId();
      const before = state[store].find((r) => r.id === id);
      const kept = new Set(record.photos.map((p) => p.id));
      dropPhotos(tx, (before?.photos ?? []).filter((p) => !kept.has(p.id)).map((p) => p.id));
      putPhotos(tx, record.photos);
      tx.objectStore(store).put(stamped({ ...record, id, photos: record.photos.map(reference) }));
    }
  });
}

export function deleteRecord(store, record) {
  return commit([store, ...WITH_PHOTOS], (tx) => {
    dropPhotos(tx, record.photos.map((p) => p.id));
    tx.objectStore(store).delete(record.id);
  });
}

export function saveCat(cat, photo) {
  return commit(['meta', ...WITH_PHOTOS], (tx) => {
    const old = state.cat?.photo;
    if (old && old.id !== photo?.id) dropPhotos(tx, [old.id]);
    if (photo) putPhotos(tx, [photo]);
    tx.objectStore('meta').put(stamped({ ...cat, id: 'cat', photo: photo ? reference(photo) : null }));
  });
}

export const markBackup = () => commit(['meta'], (tx) => tx.objectStore('meta').put({ id: 'lastBackup', at: Date.now() }));

/** Segna come fatto il richiamo previsto da un evento, senza toccare il resto. */
export const closeReminder = (event) => saveRecords('events', [{ ...event, nextDone: true }]);

// ---------------------------------------------------------------- immagini

const thumbURLs = new Map();
const toURL = (data) => URL.createObjectURL(new Blob([data], { type: 'image/jpeg' }));

export function thumbURL(id) {
  if (!thumbURLs.has(id)) {
    const url = getOne('thumbs', id).then((row) => (row ? toURL(row.data) : null));
    url.catch(() => thumbURLs.delete(id));
    thumbURLs.set(id, url);
  }
  return thumbURLs.get(id);
}

function forgetThumb(id) {
  thumbURLs.get(id)?.then((url) => url && URL.revokeObjectURL(url), () => {});
  thumbURLs.delete(id);
}

/** Chi chiede l'originale deve poi liberarlo con URL.revokeObjectURL. */
export const fullURL = async (id) => {
  const row = await getOne('photos', id);
  return row ? toURL(row.data) : null;
};

// ---------------------------------------------------------------- dati derivati

export const ageOn = (date) => ageAt(state.cat?.birth, date);

/** Ogni mese di vita è un gruppo; senza data di nascita si usa il mese di calendario. */
export function periodOf(date) {
  const age = ageOn(date);
  if (age) return { key: `m${age.months}`, label: formatMonths(age.months) };
  if (state.cat?.birth) return { key: 'before', label: 'Prima della nascita' };
  return { key: date.slice(0, 7), label: formatDate(date, 'month') };
}

/** Tutte le foto del diario, dalla più vecchia. Quelle di referti e libretto restano fuori. */
export const growthPhotos = () =>
  state.entries.flatMap((entry) => entry.photos.map((photo) => ({ ...photo, date: entry.date }))).reverse();

/** Pesi dal più vecchio, presi sia dal diario sia dalle visite. */
export const weights = () =>
  [...state.entries.map((r) => ['entries', r]), ...state.events.map((r) => ['events', r])]
    .filter(([, r]) => r.weight != null)
    .map(([store, record]) => ({ store, record, date: record.date, kg: record.weight }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.record.createdAt - b.record.createdAt);

/** Cosa c'è da fare: appuntamenti già presi e richiami non ancora fatti, dal più vicino. */
export function agenda(today = todayISO()) {
  const booked = state.events.filter((e) => e.date > today).map((event) => ({ type: 'booked', event, date: event.date }));
  const due = state.events.filter((e) => e.nextDate && !e.nextDone).map((event) => ({ type: 'due', event, date: event.nextDate }));
  return [...booked, ...due].sort((a, b) => a.date.localeCompare(b.date));
}

/** Il diario vive solo su questo dispositivo: ricorda il backup se manca da troppo. */
export function backupIsStale(now = Date.now()) {
  const records = [...state.entries, ...state.events];
  if (!records.length) return false;
  const day = 86_400_000;
  if (!state.lastBackup) return now - Math.min(...records.map((r) => r.createdAt)) > 7 * day;
  return now - state.lastBackup > 30 * day && records.some((r) => r.updatedAt > state.lastBackup);
}

