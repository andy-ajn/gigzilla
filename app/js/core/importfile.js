// Reads the sheets of a spreadsheet into clean rows. Follows Gig Log's parseWorkbook rule for rule, and also keeps
// what the preview needs: row numbers, skipped rows, columns not read, hidden ids and the hidden copy of exported values.
import { simple, text, toDate, keyOf, fmt, UNKNOWN_VENUE } from './names.js';

export const FIELDS = ['date', 'city', 'band', 'venue', 'type', 'headliner', 'intl', 'shirt', 'notes', 'festival'];
export const HEADINGS = ['Date', 'City', 'Band', 'Venue', 'Type', 'Headliner?', 'International?', 'T-Shirt', 'Notes', 'Festival Name'];
// Two more columns, which describe the band and the gig rather than one set. A file may have neither.
export const EXTRA_FIELDS = ['genre', 'friends'];
export const EXTRA_HEADINGS = ['Genre', 'Friends'];
export const SHIRT_FIELDS = ['festival', 'year', 'type', 'description'];
export const SHIRT_HEADINGS = ['Festival', 'Year', 'Type', 'Description'];
export const COPY_SHEET = 'App copy - do not edit';
export const COPY_MARK = 'gig-diary-copy';
export const COPY_VERSION = 2;           // version 1 had no genre or friends

const COLUMNS = {
  date: ['date'], band: ['band', 'artist'], venue: ['venue'], city: ['city'], type: ['type'],
  headliner: ['headliner', 'headline'], intl: ['international'], shirt: ['tshirt'],
  notes: ['notes'], festival: ['festivalname', 'festival'], genre: ['genre'], friends: ['friends']
};
const ID_COLUMNS = { setId: ['setid'], gigId: ['gigid'] };
export const FIELD_LABEL = { date: 'Date', city: 'City', band: 'Band', venue: 'Venue', type: 'Type', headliner: 'Headliner', intl: 'International', shirt: 'T-shirt', notes: 'Notes', festival: 'Festival', genre: 'Genre', friends: 'Friends', year: 'Year', description: 'Description' };

// "Alex, Sam" as a list of names, each once.
export const splitFriends = cell => { const seen = new Set(); return String(cell ?? '').split(',').map(text).filter(n => n && !seen.has(keyOf(n)) && seen.add(keyOf(n))); };

export class FileProblem extends Error {}

const shown = v => v instanceof Date ? fmt(toDate(v)) || 'unreadable date' : text(v);

export function parseSheets(sheets) {
  const { s, h, col, ids } = findData(sheets);
  const heads = s.data[h];
  const used = new Set([...Object.values(col), ...Object.values(ids)]);
  const unread = heads.map((x, i) => used.has(i) ? '' : text(x)).filter(Boolean);
  const hasIds = ids.setId >= 0;

  const rows = [], broken = [], skipped = [];
  s.data.slice(h + 1).forEach((r, i) => {
    const n = h + i + 2, get = f => col[f] < 0 ? '' : text(r[col[f]]);
    const setId = hasIds ? text(r[ids.setId]) : '', gigId = ids.gigId >= 0 ? text(r[ids.gigId]) : '';
    if (FIELDS.every(f => !get(f))) return;                     // blank, or cleared: counts as removed
    const date = toDate(r[col.date]), band = get('band');
    if (!band && !get('date') && !setId) return;                // Gig Log's rule for a blank row
    const row = { n, setId, gigId, bad: [], v: {
      date, band, venue: /^\?*$/.test(get('venue')) ? UNKNOWN_VENUE : get('venue'), city: get('city'), type: get('type'), festival: get('festival'),
      notes: get('notes'), headliner: /^y/i.test(get('headliner')) ? 'Y' : '', intl: /^y/i.test(get('intl')) ? 'Y' : '', shirt: get('shirt').toUpperCase(),
      genre: get('genre'), friends: splitFriends(get('friends')).join(', ')
    } };
    if (date && band) { rows.push(row); return; }
    const reason = !date ? 'missing or unreadable date' : 'no band';
    row.skip = { row: n, reason, contents: r.map((c, j) => j === ids.setId || j === ids.gigId ? '' : shown(c)).filter(Boolean).join(' · ') };
    if (!date) row.bad.push('date');
    if (!band) row.bad.push('band');
    if (setId) broken.push(row); else skipped.push(row.skip);
  });

  // Merge spelling variants, keeping the most common spelling of each name (the first one wins a tie).
  const merged = [];
  for (const f of ['band', 'venue', 'city', 'festival', 'type']) {
    const seen = new Map();
    for (const { v } of rows) if (v[f]) {
      const k = keyOf(v[f]), m = seen.get(k) || new Map();
      m.set(v[f], (m.get(v[f]) || 0) + 1); seen.set(k, m);
    }
    const best = new Map();
    for (const [k, m] of seen) {
      const names = [...m].sort((a, b) => b[1] - a[1]);
      best.set(k, names[0][0]);
      if (names.length > 1) merged.push({ field: f, used: names[0][0], others: names.slice(1).map(x => x[0]) });
    }
    for (const row of rows) {
      row.m ||= { ...row.v };
      if (row.v[f]) row.m[f] = best.get(keyOf(row.v[f]));
    }
  }

  const shirtSheet = sheets.find(x => simple(x.sheet) === 'festivaltshirts');
  const shirts = [], brokenShirts = [];
  if (shirtSheet) {
    const idCol = (shirtSheet.data[0] || []).findIndex(x => simple(x) === 'shirtid');
    shirtSheet.data.slice(1).forEach((r, i) => {
      const id = idCol >= 0 ? text(r[idCol]) : '';
      const v = { festival: text(r[0]), year: text(r[1]), type: text(r[2]), description: text(r[3]) };
      if (SHIRT_FIELDS.every(f => !v[f])) return;
      const shirt = { n: i + 2, id, v, bad: [] };
      if (!v.festival) shirt.bad.push('festival');
      if (v.year && !/^\d{4}$/.test(v.year)) shirt.bad.push('year');
      if (v.festival) shirts.push(shirt); else if (id) brokenShirts.push(shirt);
      else skipped.push({ row: i + 2, sheet: 'Festival t-shirts', reason: 'no festival', contents: Object.values(v).filter(Boolean).join(' · ') });
    });
  }

  const copy = hasIds ? readCopy(sheets) : null;
  if (!rows.length && !broken.length && !(hasIds && copy)) throw new FileProblem('The sheet has headings but no rows I could read.');
  return { rows, broken, skipped, merged, unread, shirts, brokenShirts, hasShirtSheet: !!shirtSheet, isExport: hasIds, copy, has: { genre: col.genre >= 0, friends: col.friends >= 0 } };
}

function findData(sheets) {
  let nearest = null;
  for (const s of [...sheets].sort((a, b) => (b.sheet === 'Data') - (a.sheet === 'Data'))) {
    if (s.sheet === COPY_SHEET) continue;
    for (let h = 0; h < Math.min(10, s.data.length); h++) {
      const heads = s.data[h].map(simple), col = {}, ids = {};
      for (const [f, names] of Object.entries(COLUMNS)) col[f] = heads.findIndex(x => names.includes(x));
      for (const [f, names] of Object.entries(ID_COLUMNS)) ids[f] = heads.findIndex(x => names.includes(x));
      const missing = ['date', 'band', 'venue'].filter(f => col[f] < 0);
      if (!missing.length) return { s, h, col, ids };
      if (missing.length < 3 && (!nearest || missing.length < nearest.length)) nearest = missing;
    }
  }
  const needs = 'It needs a sheet with "Date", "Band" and "Venue" headings near the top.';
  throw new FileProblem(nearest
    ? `This spreadsheet has no ${nearest.map(f => `"${FIELD_LABEL[f]}"`).join(' or ')} heading. ${needs}`
    : `This spreadsheet has no headings I recognise. ${needs}`);
}

// The hidden copy of the values as they were exported: { sets: Map(id -> {gigId, v}), shirts: Map(id -> v) }.
function readCopy(sheets) {
  const s = sheets.find(x => text(x.data?.[0]?.[0]) === COPY_MARK);
  const version = +s?.data[0][1];
  if (!s || !(version >= 1 && version <= COPY_VERSION)) return null;
  const out = { exported: text(s.data[0][2]), sets: new Map(), shirts: new Map() };
  for (const r of s.data.slice(1)) {
    const id = text(r[1]);
    // A version 1 copy reads as no genre and no friends, which is what those files held.
    if (r[0] === 'set' && id) out.sets.set(id, { gigId: text(r[2]), v: Object.fromEntries([...FIELDS, ...EXTRA_FIELDS].map((f, i) => [f, text(r[3 + i])])) });
    if (r[0] === 'shirt' && id) out.shirts.set(id, Object.fromEntries(SHIRT_FIELDS.map((f, i) => [f, text(r[3 + i])])));
  }
  return out.sets.size || out.shirts.size ? out : null;
}
