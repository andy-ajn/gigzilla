// Get songs: what to ask the setlist server, and how to read and choose from its answer. No screen code.
// This is switched off unless config.js has the server's address. The server's own code is in setlist-server/.
import { keyOf, text } from './names.js';
import { parseLink } from './values.js';

// Only the band's name and the date are sent.
export const lookupUrl = (server, row) => `${server}/setlists?${new URLSearchParams({ artist: row.band, date: row.date })}`;
export const onSetlistFm = v => { const u = parseLink(v); return !!u && /(^|\.)setlist\.fm$/.test(new URL(u).hostname); };

// One set's songs as text. Music played from tape is left out, because the band didn't play it.
function songText(sets) {
  const out = [];
  for (const s of Array.isArray(sets) ? sets : []) {
    const songs = (Array.isArray(s?.songs) ? s.songs : []).filter(x => text(x?.name) && !x.tape); if (!songs.length) continue;
    const head = text(s.name).replace(/:$/, '') || (s.encore ? `Encore${s.encore > 1 ? ` ${+s.encore}` : ''}` : '');
    if (head) out.push(`${head}:`);
    for (const x of songs) out.push(text(x.name) + (text(x.cover) ? ` (${text(x.cover).replace(/[()]/g, '')} cover)` : ''));
  }
  return out.join('\n');
}
// The answer as [{ band, venue, city, songs, link }]. Throws if it isn't an answer at all. Everything in it is only ever used as text.
export function readLookup(json, date) {
  if (!Array.isArray(json?.setlists)) throw new Error('Not an answer from the setlist server');
  return json.setlists.filter(s => s && s.date === date && text(s.artist)).map(s => ({
    band: text(s.artist), venue: text(s.venue), city: text(s.city), songs: songText(s.sets), link: onSetlistFm(s.url) ? parseLink(s.url) : ''
  }));
}
// What to do with the answers: { none }, { noSongs }, { use: one } or { choose: several }.
export function pickLookup(found, row) {
  if (!found.length) return { none: true };
  const mine = found.filter(s => keyOf(s.band) === keyOf(row.band)), there = l => l.filter(s => keyOf(s.venue) === keyOf(row.venue) || (row.festival && keyOf(s.venue) === keyOf(row.festival)));
  const full = mine.filter(s => s.songs), here = there(full);
  if (here.length === 1) return { use: here[0] };
  if (full.length === 1 && mine.length === 1) return { use: full[0] };
  const some = full.length ? full : mine.length ? [] : found.filter(s => s.songs);
  return some.length ? { choose: some } : { noSongs: true };
}
