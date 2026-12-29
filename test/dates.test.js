import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addMonths, ageAt, daysBetween, formatAge, formatDistance, formatMonths, isISO, todayISO } from '../js/lib/dates.js';

const age = (birth, date) => formatAge(ageAt(birth, date));

test('l’età conta mesi compiuti e giorni', () => {
  assert.equal(age('2026-03-10', '2026-03-10'), 'il giorno della nascita');
  assert.equal(age('2026-03-10', '2026-03-11'), '1 giorno');
  assert.equal(age('2026-03-10', '2026-04-09'), '30 giorni');
  assert.equal(age('2026-03-10', '2026-04-10'), '1 mese');
  assert.equal(age('2026-03-10', '2026-06-22'), '3 mesi e 12 giorni');
  assert.equal(age('2026-03-10', '2027-03-09'), '11 mesi e 27 giorni');
  assert.equal(age('2026-03-10', '2027-03-10'), '1 anno');
  assert.equal(age('2026-03-10', '2028-05-20'), '2 anni e 2 mesi');
});

test('fine mese e anni bisestili non saltano mesi', () => {
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(addMonths('2028-01-31', 1), '2028-02-29');
  assert.equal(addMonths('2026-11-30', 3), '2027-02-28');
  assert.equal(age('2026-01-31', '2026-02-28'), '1 mese');
  assert.equal(age('2028-02-29', '2029-02-28'), '1 anno');
});

test('senza nascita, o prima della nascita, non c’è età', () => {
  assert.equal(ageAt(null, '2026-01-01'), null);
  assert.equal(ageAt('2026-02-01', '2026-01-01'), null);
  assert.equal(formatAge(null), '');
});

test('il cambio dell’ora non sposta i giorni', () => {
  assert.equal(daysBetween('2026-03-28', '2026-03-30'), 2);
  assert.equal(daysBetween('2026-10-24', '2026-10-26'), 2);
  assert.equal(todayISO(new Date(2026, 0, 5, 0, 1)), '2026-01-05');
  assert.equal(todayISO(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
});

test('le date impossibili sono rifiutate', () => {
  assert.ok(isISO('2028-02-29'));
  for (const bad of ['2026-02-29', '2026-13-01', '26-01-01', '', null, 20260101]) assert.equal(isISO(bad), false);
});

test('distanze da oggi', () => {
  const from = (date) => formatDistance(date, '2026-05-15');
  assert.equal(from('2026-05-15'), 'oggi');
  assert.equal(from('2026-05-16'), 'domani');
  assert.equal(from('2026-05-14'), 'ieri');
  assert.equal(from('2026-05-27'), 'fra 12 giorni');
  assert.equal(from('2026-08-20'), 'fra 3 mesi');
  assert.equal(from('2026-04-01'), '44 giorni fa');
  assert.equal(from('2025-05-15'), '1 anno fa');
});

test('nomi dei mesi di vita', () => {
  assert.equal(formatMonths(0), 'Primo mese');
  assert.equal(formatMonths(13), '1 anno e 1 mese');
});
