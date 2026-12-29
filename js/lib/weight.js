// I pesi sono salvati in chili. Un gattino però si pesa in grammi,
// quindi un numero grande come "450" viene letto come grammi.

const kgFormat = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 2 });

/** Legge "3,45", "3.45" o "450" (grammi). Restituisce i chili, o null se il numero non ha senso per un gatto. */
export function parseWeight(text) {
  const clean = String(text ?? '').trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(clean)) return null;
  const n = Number(clean);
  if (n > 0 && n <= 30) return Math.round(n * 1000) / 1000;
  if (n >= 50 && n <= 30_000) return Math.round(n) / 1000;
  return null;
}

export function formatWeight(kg) {
  return kg < 1 ? `${Math.round(kg * 1000)} g` : `${kgFormat.format(kg)} kg`;
}

/** Differenza con segno, sempre in grammi finché resta leggibile: "+120 g", "−1,2 kg". */
export function formatDelta(kg) {
  const grams = Math.round(kg * 1000);
  if (grams === 0) return 'stabile';
  const sign = grams > 0 ? '+' : '−';
  return sign + formatWeight(Math.abs(grams) / 1000);
}

/** Il testo da rimettere nel campo quando si modifica un peso già salvato. */
export const weightToInput = (kg) => (kg == null ? '' : String(kg).replace('.', ','));
