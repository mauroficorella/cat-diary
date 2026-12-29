// Un lettore/scrittore ZIP minimo per il backup. Le foto sono già compresse,
// quindi in scrittura non si comprime; in lettura si accetta anche uno ZIP
// ricreato dal computer (per esempio dopo che il Mac lo ha estratto da solo).

const LIMIT = 0xffffffff;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});

export function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function record(size, fields, ...tail) {
  const bytes = new Uint8Array(size);
  const view = new DataView(bytes.buffer);
  for (const [offset, width, value] of fields) {
    if (width === 2) view.setUint16(offset, value, true);
    else view.setUint32(offset, value, true);
  }
  return [bytes, ...tail];
}

/** Costruisce lo ZIP un file alla volta, senza tenere tutte le foto in memoria come copie. */
export class ZipWriter {
  #parts = [];
  #central = [];
  #offset = 0;
  #count = 0;

  constructor(now = new Date()) {
    this.time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    this.date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  }

  /** @param {string} name @param {string|ArrayBuffer} data */
  add(name, data) {
    const bytes = typeof data === 'string' ? encoder.encode(data) : new Uint8Array(data);
    const path = encoder.encode(name);
    const crc = crc32(bytes);
    if (this.#offset + bytes.length > LIMIT || this.#count >= 0xfffe) {
      throw new Error('Il diario è troppo grande per un unico backup.');
    }
    const shared = (at) => [
      [at, 2, 20], [at + 2, 2, 0x0800], [at + 4, 2, 0], [at + 6, 2, this.time], [at + 8, 2, this.date],
      [at + 10, 4, crc], [at + 14, 4, bytes.length], [at + 18, 4, bytes.length], [at + 22, 2, path.length],
    ];
    this.#parts.push(...record(30, [[0, 4, 0x04034b50], ...shared(4)], path, new Blob([bytes])));
    this.#central.push(...record(46, [[0, 4, 0x02014b50], [4, 2, 20], ...shared(6), [42, 4, this.#offset]], path));
    this.#offset += 30 + path.length + bytes.length;
    this.#count += 1;
  }

  finish() {
    const size = this.#central.reduce((sum, part) => sum + part.length, 0);
    const end = record(22, [
      [0, 4, 0x06054b50], [8, 2, this.#count], [10, 2, this.#count], [12, 4, size], [16, 4, this.#offset],
    ]);
    return new Blob([...this.#parts, ...this.#central, ...end], { type: 'application/zip' });
  }
}

const readView = async (blob, from, to) => new DataView(await blob.slice(from, to).arrayBuffer());

/** Legge l'indice di uno ZIP. Restituisce Map<nome, () => Promise<ArrayBuffer>>. */
export async function readZip(blob) {
  const tailStart = Math.max(0, blob.size - 65_557);
  const tail = await readView(blob, tailStart, blob.size);
  let end = tail.byteLength - 22;
  while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('Il file non è uno ZIP leggibile.');

  const count = tail.getUint16(end + 10, true);
  const size = tail.getUint32(end + 12, true);
  const start = tail.getUint32(end + 16, true);
  const index = await readView(blob, start, start + size);
  const files = new Map();

  for (let i = 0, at = 0; i < count; i++) {
    if (index.getUint32(at, true) !== 0x02014b50) throw new Error('L’indice dello ZIP è danneggiato.');
    const method = index.getUint16(at + 10, true);
    const packed = index.getUint32(at + 20, true);
    const nameLength = index.getUint16(at + 28, true);
    const header = index.getUint32(at + 42, true);
    const name = decoder.decode(new Uint8Array(index.buffer, at + 46, nameLength));
    files.set(name, async () => {
      const local = await readView(blob, header, header + 30);
      const from = header + 30 + local.getUint16(26, true) + local.getUint16(28, true);
      const body = blob.slice(from, from + packed);
      if (method === 0) return body.arrayBuffer();
      if (method === 8) return new Response(body.stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
      throw new Error('Lo ZIP usa una compressione non supportata.');
    });
    at += 46 + nameLength + index.getUint16(at + 30, true) + index.getUint16(at + 32, true);
  }
  return files;
}
