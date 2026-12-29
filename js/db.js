// Accesso a IndexedDB. Le immagini stanno in due archivi separati (originale e
// anteprima) e come ArrayBuffer: Safari in passato ha perso i Blob salvati qui.

const NAME = 'cat-diary';
const VERSION = 1;
export const STORES = ['meta', 'entries', 'events', 'photos', 'thumbs'];

let connection = null;

function open() {
  connection ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, VERSION);
    request.onupgradeneeded = () => {
      for (const store of STORES) request.result.createObjectStore(store, { keyPath: 'id' });
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onclose = () => { connection = null; };
      db.onversionchange = () => { db.close(); connection = null; };
      resolve(db);
    };
    request.onerror = () => { connection = null; reject(request.error); };
    request.onblocked = () => reject(new Error('Chiudi le altre finestre del diario e riprova.'));
  });
  return connection;
}

function runOnce(db, stores, mode, work) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    const request = work(tx);
    tx.oncomplete = () => resolve(request?.result);
    tx.onabort = () => reject(tx.error ?? new DOMException('Operazione annullata', 'AbortError'));
  });
}

/**
 * Esegue `work(tx)` in una transazione: o si salva tutto o niente.
 * Se iOS ha chiuso il database mentre l'app era in secondo piano, riapre e riprova una volta.
 */
export async function run(stores, mode, work) {
  const db = await open();
  try {
    return await runOnce(db, stores, mode, work);
  } catch (error) {
    if (error?.name !== 'InvalidStateError' && error?.name !== 'UnknownError') throw error;
    connection = null;
    return runOnce(await open(), stores, mode, work);
  }
}

export const getAll = (store) => run([store], 'readonly', (tx) => tx.objectStore(store).getAll());
export const getAllKeys = (store) => run([store], 'readonly', (tx) => tx.objectStore(store).getAllKeys());
export const getOne = (store, id) => run([store], 'readonly', (tx) => tx.objectStore(store).get(id));
