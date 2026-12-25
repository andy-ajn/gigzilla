// The row of stars for a gig, or for one band at a gig. A tap saves at once.
import { app, change, notSaved } from './app.js';
import * as M from './core/model.js';
import { stars, fmtRating, MAX_STARS } from './core/values.js';
import { $, esc, say, tell } from './ui.js';
import { saveBackup } from './files.js';

const star = '<svg aria-hidden="true"><use href="#i-star"/></svg>';
// store: "gigs" or "sets". what: what is being rated, for screen readers.
export function rater(store, id, rating, what) {
  const key = `${store}:${id}`, buttons = Array.from({ length: MAX_STARS }, (_, i) => {
    const n = i + 1, full = Math.max(0, Math.min(1, rating - i)) * 100;
    return `<button type="button" data-star="${esc(`${key}:${n}`)}" aria-label="${rating === n ? `Change to ${stars(n - 0.5)}` : stars(n)}">${star}${full ? `<span style="width:${full}%">${star}</span>` : ''}</button>`;
  }).join('');
  return `<div class="rate" role="group" data-rate="${esc(key)}" data-what="${esc(what)}" aria-label="Rating for ${esc(what)}: ${stars(rating)}"><div class="stars">${buttons}</div><b class="${rating ? '' : 'dim'}">${rating ? fmtRating(rating) : 'Not rated'}</b>${rating ? `<button type="button" class="link" data-unrate="${esc(key)}" aria-label="Clear the rating for ${esc(what)}">Clear</button>` : ''}</div>`;
}
async function save(key, fn, again) {
  const [store, id] = key.split(':');
  try { await change(tx => fn(tx, store, id)); } catch (e) { return e instanceof M.Refused ? tell('Not rated', `<p>${esc(e.message)}</p>`) : notSaved(e, 'The rating', saveBackup); }
  const el = $(`[data-rate="${CSS.escape(key)}"]`), rating = app.state[store].get(id)?.rating || 0;
  if (!el) return;
  const had = el.contains(document.activeElement), what = el.dataset.what;
  el.outerHTML = rater(store, id, rating, what);
  if (had) $(`[data-star="${CSS.escape(`${key}:${again}`)}"]`)?.focus({ preventScroll: true });
  say(`${what}: ${stars(rating)}`);
}
export const RATING_ACTIONS = {
  star: el => { const [store, id, n] = el.dataset.star.split(':'); return save(`${store}:${id}`, (tx, s, i) => M.tapRating(tx, s, i, +n), n); },
  unrate: el => save(el.dataset.unrate, M.clearRating, 1)
};
