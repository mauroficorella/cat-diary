import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { crc32, readZip, ZipWriter } from '../js/lib/zip.js';

const bytes = (text) => new TextEncoder().encode(text);

test('CRC-32 di riferimento', () => assert.equal(crc32(bytes('123456789')), 0xcbf43926));

test('quello che si scrive si rilegge uguale', async () => {
  const photo = Uint8Array.from({ length: 70_000 }, (_, i) => (i * 31) & 0xff);
  const zip = new ZipWriter();
  zip.add('diario.json', '{"nome":"Micìo"}');
  zip.add('foto/è.jpg', photo.buffer);
  zip.add('vuoto', '');
  const files = await readZip(zip.finish());
  assert.deepEqual([...files.keys()], ['diario.json', 'foto/è.jpg', 'vuoto']);
  assert.equal(new TextDecoder().decode(await files.get('diario.json')()), '{"nome":"Micìo"}');
  assert.deepEqual(new Uint8Array(await files.get('foto/è.jpg')()), photo);
  assert.equal((await files.get('vuoto')()).byteLength, 0);
});

test('legge anche i file compressi da altri programmi', async () => {
  const text = 'miao '.repeat(500);
  const packed = deflateRawSync(text);
  const zip = new ZipWriter();
  zip.add('a.txt', packed.buffer.slice(packed.byteOffset, packed.byteOffset + packed.length));
  const raw = new Uint8Array(await zip.finish().arrayBuffer());
  const index = raw.length - 22 - 46 - 5;
  new DataView(raw.buffer).setUint16(index + 10, 8, true); // metodo: deflate
  const files = await readZip(new Blob([raw]));
  assert.equal(new TextDecoder().decode(await files.get('a.txt')()), text);
});

test('un file qualsiasi dà un errore chiaro', async () => {
  await assert.rejects(readZip(new Blob(['non sono uno zip'])), /non è uno ZIP/);
  await assert.rejects(readZip(new Blob([])), /non è uno ZIP/);
});
