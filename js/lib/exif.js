// Trova il giorno dello scatto nei dati EXIF di una foto.
// Cerca il blocco "Exif\0\0" nel file invece di seguire la struttura del formato:
// funziona sia con i JPEG sia con gli HEIC dell'iPhone.

const TAG_DATETIME = 0x0132;
const TAG_EXIF_IFD = 0x8769;
const TAG_DATETIME_ORIGINAL = 0x9003;

function findTiff(bytes) {
  for (let i = bytes.indexOf(0x45); i !== -1 && i + 14 < bytes.length; i = bytes.indexOf(0x45, i + 1)) {
    if (bytes[i + 1] !== 0x78 || bytes[i + 2] !== 0x69 || bytes[i + 3] !== 0x66 || bytes[i + 4] || bytes[i + 5]) continue;
    const order = String.fromCharCode(bytes[i + 6], bytes[i + 7]);
    if (order === 'II' || order === 'MM') return { start: i + 6, little: order === 'II' };
  }
  return null;
}

function readIfd(view, start, offset, little) {
  const tags = new Map();
  const at = start + offset;
  const total = view.getUint16(at, little);
  for (let i = 0; i < total; i++) {
    const entry = at + 2 + i * 12;
    tags.set(view.getUint16(entry, little), {
      count: view.getUint32(entry + 4, little),
      value: view.getUint32(entry + 8, little),
    });
  }
  return tags;
}

function readDay(view, start, tag) {
  if (!tag || tag.count < 10) return null;
  let text = '';
  for (let i = 0; i < 10; i++) text += String.fromCharCode(view.getUint8(start + tag.value + i));
  const match = /^(\d{4})[:-](\d{2})[:-](\d{2})$/.exec(text);
  if (!match) return null;
  const [, y, m, d] = match;
  const date = new Date(Date.UTC(+y, +m - 1, +d));
  // Le fotocamere senza orologio impostato scrivono 0000:00:00: non è una data.
  if (+y < 1990 || date.getUTCMonth() !== +m - 1 || date.getUTCDate() !== +d) return null;
  return `${y}-${m}-${d}`;
}

/** @param {ArrayBuffer} buffer @returns {string|null} 'AAAA-MM-GG' */
export function readTakenDay(buffer) {
  try {
    const tiff = findTiff(new Uint8Array(buffer));
    if (!tiff) return null;
    const { start, little } = tiff;
    const view = new DataView(buffer);
    const main = readIfd(view, start, view.getUint32(start + 4, little), little);
    const pointer = main.get(TAG_EXIF_IFD);
    const exif = pointer ? readIfd(view, start, pointer.value, little) : new Map();
    return readDay(view, start, exif.get(TAG_DATETIME_ORIGINAL)) ?? readDay(view, start, main.get(TAG_DATETIME));
  } catch (error) {
    if (error instanceof RangeError) return null; // dati EXIF troncati
    throw error;
  }
}
