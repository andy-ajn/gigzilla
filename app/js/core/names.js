// Names, text and dates. The rules match Gig Log's data.js, so both apps count the same way.

export const UNKNOWN_VENUE = 'Unknown venue';

export const simple = s => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
export const text = v => String(v ?? '').replace(/\s+/g, ' ').trim();

// Two names are "the same" when their keys match: ignores case, accents, punctuation, "&"/"and" and a leading "The".
export function keyOf(name) {
  const k = String(name).toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/&/g, 'and').replace(/^the\s+/, '').replace(/[^\p{L}\p{N}]/gu, '');
  return k || String(name).toLowerCase();
}

// Similar, but not the same: five or more letters, and one letter added, missing or different.
export function isSimilar(nameA, nameB) {
  let a = [...keyOf(nameA)], b = [...keyOf(nameB)];
  if (a.length > b.length) [a, b] = [b, a];
  if (a.length < 5 || b.length - a.length > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (i === a.length) return b.length > a.length;
  const restA = a.slice(b.length === a.length ? i + 1 : i).join('');
  return restA === b.slice(i + 1).join('');
}

// Reads a spreadsheet cell as a date and returns "YYYY-MM-DD", or null. Written dates are day first.
export function toDate(v) {
  let y, m, d;
  if (v instanceof Date && !isNaN(v)) [y, m, d] = [v.getUTCFullYear(), v.getUTCMonth() + 1, v.getUTCDate()];
  else if (typeof v === 'number' && v > 20000 && v < 80000) return toDate(new Date(Math.round((v - 25569) * 864e5)));
  else {
    const s = text(v); let r;
    if ((r = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) [y, m, d] = [+r[1], +r[2], +r[3]];
    else if ((r = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/))) [d, m, y] = [+r[1], +r[2], +r[3]];
    else return null;
  }
  const check = new Date(Date.UTC(y, m - 1, d));
  if (check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) return null;
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export const LONG_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const MONTHS = LONG_MONTHS.map(m => m.slice(0, 3));
export const fmt = d => d ? `${+d.slice(8)} ${MONTHS[d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : '';
export const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
// The phone's own date, as "YYYY-MM-DD".
export const isoDay = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const todayIso = () => isoDay(new Date());
export const addDays = (day, n) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);
export function until(date, today) {
  const n = daysBetween(today, date);
  return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n.toLocaleString('en-AU')} days`;
}
// More than two years after today: probably a mistyped year.
export const isFarAhead = (date, today) => date > `${+today.slice(0, 4) + 2}${today.slice(4)}`;

// A permanent random code. Unique across phones.
export function newId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128;
  const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

// A short one-way code for text. Deleted-gig markers keep this instead of the band and venue names.
export function hash(s) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ a >>> 16, 2246822507) ^ Math.imul(b ^ b >>> 13, 3266489909);
  b = Math.imul(b ^ b >>> 16, 2246822507) ^ Math.imul(a ^ a >>> 13, 3266489909);
  return '#' + (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
