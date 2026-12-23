// Suggesting genres: the lookup that runs while the app is open, its page, and the review.
// Everything waiting is kept in the database, apart from the records, so closing the app loses nothing.
import { app, change, notSaved, announce } from './app.js';
import * as store from './store.js';
import { PREFIX } from './config.js';
import { rowsOf, bandsToLookUp, acceptGenres, genreList } from './core/model.js';
import { pickGenre } from './core/genres.js';
import { runLookup, stillWanted, GAP, REVIEW_SIZE } from './core/lookup.js';
import { $, esc, num, plural, toast, genreOptions } from './ui.js';
import { saveBackup } from './files.js';

const RUN = '#run';                      // the record holding how many bands this lookup covers
let records = new Map(), run = null, status = '', busyFor = 0;
export const CREDIT = '<p class="note">Genre suggestions use data from <a href="https://musicbrainz.org" target="_blank" rel="noopener">MusicBrainz</a>, under the <a href="https://creativecommons.org/licenses/by-nc-sa/3.0/" target="_blank" rel="noopener">CC BY-NC-SA 3.0</a> licence.</p>';

const live = () => new Set(rowsOf(app.state).map(r => r.bandId));
// Drops suggestions whose band has since been renamed, joined, deleted or given a genre.
function prune() {
  const l = live(), gone = [...records.values()].filter(r => r.id !== RUN && !stillWanted(app.state, l, r)).map(r => r.id);
  if (!gone.length) return;
  for (const id of gone) records.delete(id);
  store.saveLookup([], gone).catch(() => { /* they are dropped again next time */ });
}
const bands = () => [...records.values()].filter(r => r.id !== RUN).sort((a, b) => a.order - b.order);
const queue = () => bands().filter(r => !r.done), waiting = () => bands().filter(r => r.done);
const fresh = () => bandsToLookUp(app.state).filter(b => !records.has(b.id));
export async function reloadLookup() { try { records = new Map((await store.loadLookup()).map(r => [r.id, r])); } catch { /* keep what is here */ } prune(); }
// After everything was erased, replaced or restored. The database has already dropped its copy.
export function resetLookup() { run?.abort(); records = new Map(); status = ''; announce('lookup'); }
export async function otherWindowLookup(running) { await reloadLookup(); if (!run) status = running ? 'elsewhere' : status === 'elsewhere' ? '' : status; show(); }

// ---------- running ----------
const lastKey = `${PREFIX}-lookup-last`;
let lastHere = 0;
const lastStart = () => { try { return Math.max(lastHere, +localStorage.getItem(lastKey) || 0); } catch { return lastHere; } };
const sleeper = signal => ms => new Promise((ok, no) => {
  const stop = () => { clearTimeout(t); no(new DOMException('Paused', 'AbortError')); }, t = setTimeout(() => { signal.removeEventListener('abort', stop); ok(); }, ms);
  if (signal.aborted) stop(); else signal.addEventListener('abort', stop, { once: true });
});
async function request(url, signal) {
  const mine = new AbortController(), stop = () => mine.abort(), slow = setTimeout(stop, 30000);
  signal.addEventListener('abort', stop, { once: true });
  try {
    const r = await fetch(url, { signal: mine.signal, credentials: 'omit' });
    return { ok: r.ok, status: r.status, retryAfter: r.headers.get('retry-after'), json: r.ok ? await r.json() : null };
  } catch (e) {
    if (signal.aborted) throw new DOMException('Paused', 'AbortError');
    if (e?.name === 'AbortError' || e instanceof SyntaxError) return { ok: false, status: 503 };     // too slow, or not a real answer
    // Some of the service's busy answers can't be read by a web page and look just like a lost signal, so ask the phone which it was.
    if (navigator.onLine === false) throw e;
    return { ok: false, status: 0 };
  } finally { clearTimeout(slow); signal.removeEventListener('abort', stop); }
}
// Only one window looks bands up at a time. The browser lets go of the lock if that window closes.
const alone = fn => navigator.locks ? navigator.locks.request(`${PREFIX}-lookup`, { ifAvailable: true }, lock => lock ? fn() : 'elsewhere') : fn();

async function go() {
  if (run) return;
  const mine = run = new AbortController(), { signal } = mine, sleep = sleeper(signal);
  status = 'running'; busyFor = 0; show();
  let end;
  try {
    end = await alone(async () => {
      await reloadLookup();                                        // another window may have got further
      return runLookup({
        sleep,
        next: () => { signal.throwIfAborted(); prune(); const r = queue()[0]; return r ? { id: r.id, name: app.state.bands.get(r.id).name } : null; },
        ready: async () => {
          const since = Date.now() - lastStart(), wait = since < 0 ? GAP : GAP - since;
          if (wait > 0) await sleep(wait);
          signal.throwIfAborted();
          lastHere = Date.now(); try { localStorage.setItem(lastKey, lastHere); } catch { /* this window still keeps the gap */ }
        },
        ask: url => request(url, signal),
        save: async (band, answer) => {
          const rec = await store.updateLookup(band.id, r => ({ ...r, name: band.name, done: true, ...answer }));
          signal.throwIfAborted();
          if (rec) records.set(rec.id, rec); else records.delete(band.id);
          busyFor = 0; announce('lookup-running'); show();
        },
        onBusy: ms => { busyFor = Math.round(ms / 1000); show(); }
      });
    });
  } catch (e) {
    end = e?.name === 'AbortError' ? 'paused' : e instanceof store.StorageFull ? 'full' : 'error';
    if (end === 'error') console.error(e);
  }
  if (run !== mine) return;
  run = null; status = end; busyFor = 0; announce('lookup'); show();
  if (end === 'finished' && waiting().length) toast(`${plural(waiting().length, 'suggestion')} ready to review`);
}
async function begin() {
  const list = fresh(); if (!list.length) return;
  let order = Math.max(0, ...bands().map(r => r.order));
  const put = [{ id: RUN, total: list.length }, ...list.map(b => ({ id: b.id, name: b.name, order: ++order, done: false }))];
  try { await store.saveLookup(put); } catch (e) { return notSaved(e, 'The list of bands to look up', saveBackup); }
  for (const r of put) records.set(r.id, r);
  await go();
}
export const LOOKUP_ACTIONS = {
  lookupStart: begin, lookupContinue: go,
  lookupPause: () => { run?.abort(); },
  acceptGenres: accept
};

// ---------- the page ----------
const STOPPED = {
  '': 'Paused.', paused: 'Paused.', finished: 'Paused.', offline: 'Stopped: there is no signal.', busy: 'Paused: MusicBrainz is too busy right now. Try again later.',
  silent: 'Paused: MusicBrainz isn\'t answering. Check your signal, or try again later.',
  refused: 'Paused: MusicBrainz turned the request down. Try again another day. You can still set genres by hand.', full: 'Stopped: this phone\'s storage is full.',
  elsewhere: 'Running in another window.', error: 'Stopped: something went wrong.'
};
function progress() {
  const left = queue().length, total = Math.max(records.get(RUN)?.total || 0, left), count = `${num(total - left)} of ${num(total)} ${total === 1 ? 'band' : 'bands'} done.`;
  if (run) return `Looking up. ${count}${busyFor ? ` MusicBrainz is busy or not answering, so trying again in ${plural(busyFor, 'second')}.` : ''}`;
  if (left) return `${STOPPED[status] || STOPPED['']} ${count}`;
  return total ? `Finished. ${count}` : '';
}
const reviewLabel = () => `Review ${plural(waiting().length, 'suggestion')}`;
const shape = () => [!!run, queue().length > 0, waiting().length > 0, run ? 0 : fresh().length].join();
function suggestPage() {
  prune();
  const left = queue().length, more = fresh().length, n = waiting().length;
  return `<h1>Suggest genres</h1><div id="lookup" data-shape="${shape()}">
    <p>This looks up each band that has no genre on MusicBrainz, a free online music encyclopaedia.</p>
    <p><b>Band names will be sent to musicbrainz.org.</b> Friends, dates, venues and notes are never sent. As with any website, MusicBrainz can also see this phone's internet address and this app's web address.</p>
    <p class="note">Nothing is saved to a band until you have reviewed it. The lookup runs only while the app is open, and carries on if you use other pages. It takes at least a second a band, and longer when the service is busy.</p>
    <p id="lookup-progress" role="status">${esc(progress())}</p>
    ${run ? '<button class="button" data-lookup-pause>Pause</button>' : left ? '<button class="button primary" data-lookup-continue>Continue</button>' : more ? `<button class="button primary" data-lookup-start>Look up ${plural(more, 'band')}</button>` : n ? '' : '<p class="empty">Every band has a genre or has been reviewed.</p>'}
    ${n ? `<a class="button ${run || left ? '' : 'primary'}" id="lookup-review" href="#/review">${reviewLabel()}</a>` : ''}</div>${CREDIT}`;
}
// Updates the words in place, so a button isn't replaced under a finger once a second.
function show() {
  const box = $('#lookup'); if (!box) return;
  if (box.dataset.shape !== shape()) return dispatchEvent(new Event('gigs:redraw'));
  $('#lookup-progress').textContent = progress();
  const r = $('#lookup-review'); if (r) r.textContent = reviewLabel();
}

// ---------- the review ----------
const country = a => { try { const n = a.country && new Intl.DisplayNames(['en-AU'], { type: 'region' }).of(a.country); if (n && n !== a.country) return n; } catch { /* not a country code */ } return a.area || a.country; };
const chosen = r => r.fix === '' || app.state.genres.has(r.fix) ? r.fix : pickGenre(r.votes, app.state.genres.values()) || '';
function reviewPage() {
  prune();
  const all = waiting(), now = all.slice(0, REVIEW_SIZE), list = genreList(app.state);
  if (!now.length) return `<h1>Review genres</h1><p class="empty">Nothing to review.</p><a class="button" href="#/suggest">Suggest genres</a>${CREDIT}`;
  const item = r => {
    const a = r.artist, suggested = pickGenre(r.votes, app.state.genres.values());
    const about = a ? [country(a), a.about].filter(Boolean).join(' · ') : '';
    return `<li class="field review"><label for="g-${esc(r.id)}">${esc(r.name)}</label>
      ${a?.shared ? '<small><b class="flag">Check this one</b> Several artists have this name.</small>' : ''}${about ? `<small>${esc(about)}</small>` : ''}
      ${!a ? '<small>Not found on MusicBrainz.</small>' : suggested ? '' : '<small>MusicBrainz has no genre that fits.</small>'}
      <select id="g-${esc(r.id)}" data-fix="${esc(r.id)}" data-name="${esc(r.name)}">${genreOptions(list, chosen(r), 'No genre (skip)')}</select></li>`;
  };
  return `<h1>Review genres</h1><p class="note">${plural(all.length, 'band')} to review${all.length > now.length ? `, ${now.length} at a time` : ''}. Fix any that look wrong, then accept the rest. A band left on “No genre (skip)” isn't asked about again, but you can still set its genre on its page.</p>
    <ul>${now.map(item).join('')}</ul>
    <button class="button primary" data-accept-genres>Accept ${now.length === 1 ? 'this one' : `these ${now.length}`}</button><a class="button" href="#/suggest">Not now</a>${CREDIT}`;
}
// A fix is kept straight away, but reaches the band only when accepted.
export function lookupInput(t) {
  const id = t.dataset.fix; if (!id || !records.has(id)) return;
  records.set(id, { ...records.get(id), fix: t.value });
  store.updateLookup(id, r => ({ ...r, fix: t.value })).catch(() => toast('Storage is full, so this choice can\'t be kept if you leave'));
}
async function accept(el) {
  // Exactly what is on screen is saved.
  const picks = [...document.querySelectorAll('[data-fix]')].map(s => ({ bandId: s.dataset.fix, name: s.dataset.name, genreId: s.value || null }));
  el.disabled = true;
  let n;
  try { n = await change(tx => acceptGenres(tx, picks)); } catch (e) { await notSaved(e, 'The genres', saveBackup); el.disabled = false; return; }
  prune(); announce('lookup');
  toast(`${plural(n, 'band')} reviewed`);
  dispatchEvent(new Event('gigs:redraw')); scrollTo(0, 0);
}

export const LOOKUP_PAGES = { suggest: suggestPage, review: reviewPage };
