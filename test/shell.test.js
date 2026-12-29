import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../', import.meta.url);

test('il service worker conosce tutti i file dell’app', () => {
  const source = readFileSync(new URL('sw.js', root), 'utf8');
  const listed = [...source.match(/const SHELL = \[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  const files = ['js', 'css', 'icons'].flatMap((dir) =>
    readdirSync(new URL(dir, root), { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile())
      .map((f) => `${f.parentPath}/${f.name}`.slice(root.pathname.length)));
  assert.deepEqual(listed.sort(), ['./', 'manifest.webmanifest', ...files].sort());
});
