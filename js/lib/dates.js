// Le date del diario sono giorni di calendario, salvati come 'AAAA-MM-GG'.
// I calcoli passano da UTC: così l'ora legale non sposta mai un giorno.

const DAY = 86_400_000;
const pad = (n) => String(n).padStart(2, '0');

const parts = (iso) => iso.split('-').map(Number);
const utc = (iso) => {
  const [y, m, d] = parts(iso);
  return Date.UTC(y, m - 1, d);
};
const fromUTC = (ms) => new Date(ms).toISOString().slice(0, 10);

export function isISO(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && fromUTC(utc(value)) === value;
}

/** Il giorno di oggi secondo l'orologio di chi usa l'app. */
export function todayISO(now = new Date()) {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export const daysBetween = (from, to) => Math.round((utc(to) - utc(from)) / DAY);

export const addDays = (iso, n) => fromUTC(utc(iso) + n * DAY);

/** Aggiunge mesi restando nel mese giusto: 31 gennaio + 1 mese = 28 febbraio. */
export function addMonths(iso, n) {
  const [y, m, d] = parts(iso);
  const lastDay = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return fromUTC(Date.UTC(y, m - 1 + n, Math.min(d, lastDay)));
}

/** Età in mesi compiuti più giorni, oppure null se manca la nascita o la data è precedente. */
export function ageAt(birth, date) {
  if (!birth || !date || date < birth) return null;
  const [y1, m1] = parts(birth);
  const [y2, m2] = parts(date);
  let months = (y2 - y1) * 12 + (m2 - m1);
  if (addMonths(birth, months) > date) months -= 1;
  return { months, days: daysBetween(addMonths(birth, months), date) };
}

const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const join = (...bits) => bits.filter(Boolean).join(' e ');

/** "3 mesi e 12 giorni", poi dal primo compleanno "1 anno e 4 mesi". */
export function formatAge(age) {
  if (!age) return '';
  const { months, days } = age;
  if (months === 0) return days === 0 ? 'il giorno della nascita' : count(days, 'giorno', 'giorni');
  if (months < 12) return join(count(months, 'mese', 'mesi'), days > 0 && count(days, 'giorno', 'giorni'));
  return formatMonths(months);
}

/** Solo mesi e anni compiuti: "5 mesi", "1 anno e 2 mesi". */
export function formatMonths(months) {
  if (months < 1) return 'Primo mese';
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return join(years > 0 && count(years, 'anno', 'anni'), rest > 0 && count(rest, 'mese', 'mesi'));
}

const FORMATS = {
  long: { day: 'numeric', month: 'long', year: 'numeric' },
  short: { day: 'numeric', month: 'short', year: 'numeric' },
  weekday: { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' },
  month: { month: 'long', year: 'numeric' },
  axis: { month: 'short', year: '2-digit' },
  dayMonth: { day: 'numeric', month: 'short' },
};
const formatters = new Map();

export function formatDate(iso, style = 'long') {
  if (!formatters.has(style)) {
    formatters.set(style, new Intl.DateTimeFormat('it-IT', { ...FORMATS[style], timeZone: 'UTC' }));
  }
  return formatters.get(style).format(utc(iso));
}

/** Distanza da oggi: "oggi", "fra 12 giorni", "3 mesi fa". */
export function formatDistance(iso, today = todayISO()) {
  const days = daysBetween(today, iso);
  if (days === 0) return 'oggi';
  if (days === 1) return 'domani';
  if (days === -1) return 'ieri';
  const past = days < 0;
  const [from, to] = past ? [iso, today] : [today, iso];
  const { months } = ageAt(from, to);
  const span = months >= 2 ? formatMonths(months) : count(Math.abs(days), 'giorno', 'giorni');
  return past ? `${span} fa` : `fra ${span}`;
}
