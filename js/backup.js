// Il backup è un normale ZIP: diario.json con i testi e una cartella "foto" di JPEG,
// leggibili anche senza questa app.

import { getAll, getAllKeys, getOne, run } from './db.js';
import { makeThumb } from './images.js';
import { isISO, todayISO } from './lib/dates.js';
import { readZip, ZipWriter } from './lib/zip.js';
import { changes, KINDS, load, state } from './store.js';

const FORMAT = 1;

const slug = (text) => text.normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'gatto';

export async function createBackup(onProgress) {
  const [entries, events] = await Promise.all([getAll('entries'), getAll('events')]);
  const zip = new ZipWriter();
  const files = {};
  const wanted = [
    ...(state.cat?.photo ? [{ id: state.cat.photo.id, label: 'profilo' }] : []),
    ...[...entries, ...events].flatMap((r) => r.photos.map((p) => ({ id: p.id, label: r.date }))),
  ];
  for (const [i, { id, label }] of wanted.entries()) {
    onProgress(i + 1, wanted.length);
    const row = await getOne('photos', id);
    if (!row) continue;
    files[id] = `foto/${label}_${id.slice(0, 8)}.jpg`;
    zip.add(files[id], row.data);
  }
  const { id: _, ...cat } = state.cat ?? {};
  zip.add('diario.json', JSON.stringify({ app: 'cat-diary', format: FORMAT, exportedAt: new Date().toISOString(), cat, entries, events, files }, null, 2));
  return new File([zip.finish()], `diario-${slug(state.cat?.name ?? '')}-${todayISO()}.zip`, { type: 'application/zip' });
}

// Quello che arriva da un file va ricontrollato prima di finire nel diario.
const text = (value) => (typeof value === 'string' ? value : '');
const day = (value) => (isISO(value) ? value : null);
const time = (value) => (Number.isFinite(value) ? value : Date.now());
const kilos = (value) => (Number.isFinite(value) && value > 0 ? value : null);
const photoRef = (p) => (p && typeof p.id === 'string' ? { id: p.id, w: Number(p.w) || 1, h: Number(p.h) || 1 } : null);
const photoRefs = (list) => (Array.isArray(list) ? list.map(photoRef).filter(Boolean) : []);
const base = (r) => ({
  id: r.id, date: r.date, weight: kilos(r.weight), photos: photoRefs(r.photos),
  createdAt: time(r.createdAt), updatedAt: time(r.updatedAt),
});
const usable = (list) => (Array.isArray(list) ? list.filter((r) => typeof r?.id === 'string' && isISO(r.date)) : []);

const cleanEntry = (r) => ({ ...base(r), text: text(r.text) });
const cleanEvent = (r) => ({
  ...base(r), kind: r.kind in KINDS ? r.kind : 'altro', title: text(r.title), vet: text(r.vet), notes: text(r.notes),
  nextDate: day(r.nextDate), nextDone: Boolean(r.nextDone),
});
const cleanCat = (c) => ({
  id: 'cat', name: text(c.name), birth: day(c.birth), sex: ['f', 'm'].includes(c.sex) ? c.sex : '', coat: text(c.coat),
  chip: text(c.chip), vet: text(c.vet), vetPhone: text(c.vetPhone), photo: photoRef(c.photo),
  createdAt: time(c.createdAt), updatedAt: time(c.updatedAt),
});

/** Elimina le immagini che nessuna pagina usa più, per esempio dopo un ripristino interrotto. */
async function dropOrphanPhotos() {
  const used = new Set([state.cat?.photo?.id, ...[...state.entries, ...state.events].flatMap((r) => r.photos.map((p) => p.id))]);
  const orphans = (await getAllKeys('photos')).filter((id) => !used.has(id));
  await run(['photos', 'thumbs'], 'readwrite', (tx) => {
    for (const id of orphans) {
      tx.objectStore('photos').delete(id);
      tx.objectStore('thumbs').delete(id);
    }
  });
}

/**
 * Unisce un backup al diario: aggiunge ciò che manca e, se una pagina esiste in
 * entrambi, tiene la versione modificata per ultima. Non cancella nulla.
 */
export async function restoreBackup(file, onProgress) {
  const zip = await readZip(file);
  // Se lo ZIP è stato ricreato a mano, tutto può trovarsi dentro una cartella.
  const jsonName = [...zip.keys()].find((name) => /(^|\/)diario\.json$/.test(name) && !name.startsWith('__MACOSX'));
  if (!jsonName) throw new Error('Questo file non è un backup del diario.');
  const root = jsonName.slice(0, -'diario.json'.length);
  const data = JSON.parse(new TextDecoder().decode(await zip.get(jsonName)()));
  if (data.app !== 'cat-diary') throw new Error('Questo file non è un backup del diario.');
  if (data.format > FORMAT) throw new Error('Il backup viene da una versione più recente: aggiorna l’app e riprova.');

  const newer = (mine) => (theirs) => !(mine.find((r) => r.id === theirs.id)?.updatedAt >= theirs.updatedAt);
  const entries = usable(data.entries).map(cleanEntry).filter(newer(state.entries));
  const events = usable(data.events).map(cleanEvent).filter(newer(state.events));
  const cat = data.cat?.name ? cleanCat(data.cat) : null;
  const cats = cat && !(state.cat?.updatedAt >= cat.updatedAt) ? [cat] : [];

  const present = new Set(await getAllKeys('photos'));
  const refs = [...cats.map((c) => c.photo).filter(Boolean), ...[...entries, ...events].flatMap((r) => r.photos)];
  const missing = refs.filter((p) => !present.has(p.id));
  for (const [i, { id }] of missing.entries()) {
    onProgress(i + 1, missing.length);
    const read = zip.get(root + data.files?.[id]);
    if (!read) throw new Error('Nel backup manca una foto: il file potrebbe essere incompleto.');
    const full = await read();
    const thumb = await makeThumb(full);
    await run(['photos', 'thumbs'], 'readwrite', (tx) => {
      tx.objectStore('photos').put({ id, data: full });
      tx.objectStore('thumbs').put({ id, data: thumb });
    });
  }

  await run(['meta', 'entries', 'events'], 'readwrite', (tx) => {
    for (const row of cats) tx.objectStore('meta').put(row);
    for (const row of entries) tx.objectStore('entries').put(row);
    for (const row of events) tx.objectStore('events').put(row);
  });
  await load();
  await dropOrphanPhotos();
  changes.dispatchEvent(new Event('change'));
  return { entries: entries.length, events: events.length, photos: missing.length };
}
