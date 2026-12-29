import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatDelta, formatWeight, parseWeight, weightToInput } from '../js/lib/weight.js';

test('legge chili con virgola o punto, e grammi per i cuccioli', () => {
  assert.equal(parseWeight('3,45'), 3.45);
  assert.equal(parseWeight(' 3.45 '), 3.45);
  assert.equal(parseWeight('4'), 4);
  assert.equal(parseWeight('450'), 0.45);
  assert.equal(parseWeight('4200'), 4.2);
});

test('rifiuta ciò che non è il peso di un gatto', () => {
  for (const bad of ['', '0', '-3', '40', '99999', 'tre', '3,4,5', '1e3', null]) assert.equal(parseWeight(bad), null, String(bad));
});

test('scrive pesi e differenze', () => {
  assert.equal(formatWeight(0.45), '450 g');
  assert.equal(formatWeight(3), '3,0 kg');
  assert.equal(formatWeight(3.45), '3,45 kg');
  assert.equal(formatDelta(3.52 - 3.4), '+120 g');
  assert.equal(formatDelta(-1.2), '−1,2 kg');
  assert.equal(formatDelta(0), 'stabile');
});

test('un peso riaperto e risalvato resta uguale', () => {
  for (const kg of [0.09, 0.45, 3.45, 12]) assert.equal(parseWeight(weightToInput(kg)), kg);
});
