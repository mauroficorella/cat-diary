import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readTakenDay } from '../js/lib/exif.js';

/** Un blocco EXIF minimo con DateTime e, volendo, DateTimeOriginal. */
function exif({ little, modified, original, before = 20 }) {
  const bytes = new Uint8Array(before + 6 + 120);
  const view = new DataView(bytes.buffer);
  const ascii = (at, s) => [...s].forEach((c, i) => { bytes[at + i] = c.charCodeAt(0); });
  ascii(before, 'Exif');
  const t = before + 6;
  ascii(t, little ? 'II' : 'MM');
  view.setUint16(t + 2, 42, little);
  view.setUint32(t + 4, 8, little);
  const tag = (at, id, type, count, value) => {
    view.setUint16(at, id, little); view.setUint16(at + 2, type, little);
    view.setUint32(at + 4, count, little); view.setUint32(at + 8, value, little);
  };
  view.setUint16(t + 8, original ? 2 : 1, little);
  tag(t + 10, 0x0132, 2, 20, 60);
  ascii(t + 60, modified);
  if (original) {
    tag(t + 22, 0x8769, 4, 1, 40);
    view.setUint16(t + 40, 1, little);
    tag(t + 42, 0x9003, 2, 20, 84);
    ascii(t + 84, original);
  }
  return bytes.buffer;
}

test('preferisce il giorno dello scatto a quello della modifica', () => {
  for (const little of [true, false]) {
    assert.equal(readTakenDay(exif({ little, modified: '2026:09:01 10:00:00', original: '2026:05:12 23:59:59' })), '2026-05-12');
  }
});

test('trova l’EXIF anche lontano dall’inizio, come negli HEIC', () => {
  assert.equal(readTakenDay(exif({ little: false, before: 50_000, modified: '2026:05:12 08:00:00' })), '2026-05-12');
});

test('senza una data valida restituisce null', () => {
  assert.equal(readTakenDay(new ArrayBuffer(0)), null);
  assert.equal(readTakenDay(new TextEncoder().encode('Exif\0\0II* troncato').buffer), null);
  assert.equal(readTakenDay(exif({ little: true, modified: '0000:00:00 00:00:00' })), null);
  assert.equal(readTakenDay(exif({ little: true, modified: '2026:02:31 00:00:00' })), null);
});
