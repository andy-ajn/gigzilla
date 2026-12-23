// Asking MusicBrainz about a band's genre: what to ask, how to read the answer, and when to wait or stop. No screen or storage code.
import { keyOf } from './names.js';

export const SERVICE = 'https://musicbrainz.org';
export const GAP = 1100;                 // the service allows one request a second
export const MAX_BUSY = 5;               // busy answers in a row before pausing
export const REVIEW_SIZE = 20;

// Only the band's name goes in. Quotes and backslashes are special inside a quoted search, so they are escaped.
export const searchUrl = name => `${SERVICE}/ws/2/artist?fmt=json&query=${encodeURIComponent(`artist:"${name.replace(/[\\"]/g, '\\$&')}"`)}`;

// Search results already carry the same votes ("tags") as the artist's own page, so one request a band is enough.
// Only artists with the same name count. The service lists its best match first.
export function readAnswer(json, name) {
  const same = (json?.artists || []).filter(a => a?.name && keyOf(a.name) === keyOf(name)), a = same[0];
  if (!a) return { artist: null, votes: [] };
  return {
    artist: { name: a.name, country: a.country || '', area: a.area?.name || '', about: a.disambiguation || '', shared: same.length > 1 },
    votes: (a.tags || []).filter(t => t?.name && t.count > 0).map(t => [String(t.name), +t.count])
  };
}

// How long to wait after a busy answer: 2, 4, 8, then 16 seconds, or longer if the service says so.
export const busyWait = (busy, retryAfter) => Math.max(1000 * 2 ** busy, 1000 * (+retryAfter || 0));

// A suggestion is dropped once its band is gone, renamed, reviewed or given a genre. A band still in the queue only has to exist.
export function stillWanted(state, live, rec) {
  const b = live.has(rec.id) && state.bands.get(rec.id);
  return !!b && !b.genreId && !b.genreReviewed && (!rec.done || b.name === rec.name);
}

// Works through the queue one band at a time until it is empty or has to stop. Everything it touches is passed in:
//   next()           the next band, { id, name }, or null when there are none left
//   ask(url)         { ok, status, retryAfter, json }. Status 0 means no readable answer. Throws if the phone has no signal
//   save(id, answer) keeps the answer. sleep(ms) waits. Both throw when Pause is tapped or storage is full
//   ready()          waits until a request may start: never less than GAP after the last one, in any window
//   onBusy(ms)       told when the service is busy, for the screen
// Returns "finished", "offline", "busy", "silent" (no readable answer) or "refused".
export async function runLookup({ next, ask, save, sleep, ready, onBusy = () => {} }) {
  let busy = 0;
  for (let band; (band = next());) {
    await ready();
    let r;
    try { r = await ask(searchUrl(band.name)); } catch (e) { if (e?.name === 'AbortError') throw e; return 'offline'; }
    if (r.ok) { busy = 0; await save(band, readAnswer(r.json, band.name)); continue; }
    if (r.status === 400 || r.status === 404) { busy = 0; await save(band, { artist: null, votes: [] }); continue; }   // it can't search for this name
    if (r.status && r.status !== 429 && r.status < 500) return 'refused';
    if (++busy >= MAX_BUSY) return r.status ? 'busy' : 'silent';
    const ms = busyWait(busy, r.retryAfter);
    onBusy(ms); await sleep(ms);
  }
  return 'finished';
}
