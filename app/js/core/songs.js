// Songs in a setlist: reading them from the text, searching them, and tidying text copied from a setlist page. No screen code.
// A setlist is only ever kept as text, one song on each line, so older records, backups and links work as they are.
import { holds } from './values.js';

const NUMBERED = /^(?:\d{1,3}[.)]\s+|[-–•*]\s+)/, COVER = /\s*\([^()]*\s(?:cover|song)\)$/i, HEADING = /:$/;
// Two titles are the same song when these match: ignores case, accents and punctuation.
export function songKey(title) {
  const k = String(title).toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/&/g, 'and').replace(/[^\p{L}\p{N}]/gu, '');
  return k || String(title).toLowerCase().trim();
}
// The song on one line: { key, name }, or null for a blank line or a heading such as "Encore:".
export function songOn(line) {
  const s = line.trim().replace(NUMBERED, '');
  if (!s || HEADING.test(s)) return null;
  const name = s.replace(COVER, '').trim() || s;
  return { key: songKey(name), name };
}
export const songsIn = setlist => setlist ? setlist.split('\n').map(songOn).filter(Boolean) : [];

// Rows don't change in place, so each setlist is read once.
const kept = new WeakMap();
export function songsOf(row) {
  if (!kept.has(row)) kept.set(row, [...new Map(songsIn(row.setlist).map(s => [s.key, s])).values()]);
  return kept.get(row);
}
// Every song in these rows: { key, name, n, bands, rows }. Most heard first. Twice in one set counts once.
export function songList(rows) {
  const songs = new Map();
  for (const r of rows) for (const { key, name } of songsOf(r)) {
    if (!songs.has(key)) songs.set(key, { key, names: new Map(), rows: [] });
    const s = songs.get(key); s.rows.push(r); s.names.set(name, (s.names.get(name) || 0) + 1);
  }
  return [...songs.values()].map(({ key, names, rows: rs }) => ({ key, name: usual(names), n: rs.length, bands: [...new Set(rs.map(r => r.band))], rows: rs }))
    .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
}
// The spelling used most often. Equal ones go to the first.
const usual = names => [...names].reduce((best, x) => x[1] > best[1] ? x : best)[0];
export const findSong = (rows, key) => songList(rows.filter(r => songsOf(r).some(s => s.key === key))).find(s => s.key === key) || null;
// q is already in lower case. "dont stop" finds "Don't Stop".
export const songMatches = (song, q) => { const k = songKey(q); return holds(song.name, q) || (/[\p{L}\p{N}]/u.test(k) && song.key.includes(k)); };

// ---------- tidying text copied from a setlist page ----------
const PAGE_WORDS = /^(?:play video|setlist|share this setlist|edit setlist)$/i, TAPE = /^song played from tape\b[\s:]*/i;
const AFTER = /^(?:set times|songs on albums|edits and comments)$/i, ALL_NOTES = /^(?:\([^()]*\)\s*)+$/, COVER_NOTE = /\([^()]*\s(?:cover|song)\)/i;
// Returns the songs, one on each line, or null if nothing is left.
export function tidy(copied) {
  let lines = String(copied ?? '').replace(/\r\n?/g, '\n').split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const from = lines.findIndex(l => /^setlist$/i.test(l)); if (from >= 0 && from < lines.length - 1) lines = lines.slice(from + 1);
  const to = lines.findIndex(l => AFTER.test(l)); if (to >= 0) lines = lines.slice(0, to);
  const out = [];
  let tape = '';                         // "next": the coming line is a tape. "notes": its notes may follow
  for (const l of lines) {
    if (PAGE_WORDS.test(l) || /^\d{1,3}[.)]$/.test(l) || /^note:/i.test(l)) continue;
    const s = l.replace(NUMBERED, '');
    if (TAPE.test(s)) { tape = s.replace(TAPE, '') ? 'notes' : 'next'; continue; }
    if (tape === 'next') { tape = 'notes'; continue; }
    if (s === l && ALL_NOTES.test(s)) {
      const cover = !tape && s.match(COVER_NOTE)?.[0], last = out.length - 1;
      if (cover && last >= 0 && songOn(out[last]) && !COVER.test(out[last])) out[last] += ` ${cover}`;
      continue;
    }
    tape = '';
    out.push(/^encore(?: \d+)?$/i.test(s) ? `${s}:` : s);
  }
  return out.some(songOn) ? out.join('\n') : null;
}
// A copied web address, which belongs in the link box. A song called "Mr.Brightside" is not one.
export const isAddress = v => /^(?:https?:\/\/|www\.|setlist\.fm\/)\S+$/i.test(String(v ?? '').trim());
