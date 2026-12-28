// Setlists on a gig's page: finding one on setlist.fm, the Add setlist box with its Paste button, and Get songs.
import { app, change, notSaved } from './app.js';
import { SETLIST_SERVER } from './config.js';
import * as M from './core/model.js';
import { fmt, todayIso } from './core/names.js';
import { parseLink, prose, tooLong, MAX_TEXT } from './core/values.js';
import { tidy, isAddress, songOn } from './core/songs.js';
import { lookupUrl, readLookup, pickLookup } from './core/setlistfm.js';
import { $, esc, num, link, ask, tell, toast } from './ui.js';
import { saveBackup } from './files.js';

export const canGetSongs = !!SETLIST_SERVER;
const redraw = () => dispatchEvent(new Event('gigs:redraw'));
// setlist.fm only understands dates written year first. A venue it spells differently would find nothing, so it isn't sent.
const searchFor = r => `https://www.setlist.fm/search?${new URLSearchParams({ query: `${r.band} ${r.date}` })}`;
const past = r => r.date < todayIso();
const changeButton = (r, cls) => { const has = r.setlist || r.link; return `<button type="button" class="${cls}" data-setlist-edit="${esc(r.setId)}" aria-label="${has ? 'Change' : 'Add'} ${has ? 'the' : 'a'} setlist for ${esc(r.band)}">${has ? 'Change' : 'Add'} setlist</button>`; };
const getButton = (r, cls) => canGetSongs && past(r) && !r.setlist ? `<button type="button" class="${cls}" data-get-songs="${esc(r.setId)}" aria-label="Get songs for ${esc(r.band)} from setlist.fm">Get songs</button>` : '';

// Under a band at a gig. A band with a link has its buttons inside the fold, beside the link.
export const setlistTools = r => parseLink(r.link) || !past(r) ? '' : `<div class="setlist-tools">${getButton(r, 'small')}<a class="small" href="${esc(searchFor(r))}" target="_blank" rel="noopener noreferrer" aria-label="Find a setlist for ${esc(r.band)} on setlist.fm">Find setlist</a>${changeButton(r, 'small')}</div>`;
export const setlistInside = r => parseLink(r.link) || !past(r) ? changeButton(r, 'link') + getButton(r, 'link') : '';
// The songs, each leading to its own page once the gig counts.
export const songLines = r => `<div class="songs">${r.setlist.split('\n').map(l => {
  const s = past(r) && songOn(l); return s ? `<a href="${link('song', s.key)}">${esc(l)}</a>` : `<p>${esc(l) || '<br>'}</p>`;
}).join('')}</div>`;

// ---------- the box ----------
let before = null;                      // what Songs held before Paste or Tidy up, for Undo
const box = () => $('#setlist-songs'), linkBox = () => $('#setlist-link');
function note(msg, bad) { const n = $('#setlist-note'); if (n) { n.textContent = msg; n.classList.toggle('error', !!bad); } }
function put(songs) {
  before = box().value; box().value = songs; box().scrollTop = 0;
  $('[data-setlist-undo]').hidden = !before.trim() || before === songs;
}
const BY_HAND = 'Press and hold in Songs and choose Paste, then tap Tidy up.';
async function paste() {
  let copied; const open = box();
  try { copied = await navigator.clipboard.readText(); } catch { if (open.isConnected) note(`The phone didn't let the app read what you copied. ${BY_HAND}`, true); return; }
  if (!open.isConnected) return;
  if (!copied.trim()) return note('Nothing has been copied yet. Copy the songs first, then tap Paste.', true);
  if (isAddress(copied)) { linkBox().value = copied.trim(); return note('That was a web link, so it went into Link.'); }
  const songs = tidy(copied); if (!songs) return note('No songs were found in what you copied. Copy the song list, then tap Paste again.', true);
  put(songs); note('Pasted and tidied. Check the songs, then save.');
}
function tidyUp() {
  const songs = tidy(box().value);
  if (!songs) return note('No songs were found to tidy, so nothing was changed.', true);
  if (songs === box().value) return note('Already tidy.');
  put(songs); note('Tidied. Check the songs, then save.');
}
function undo() { box().value = before; $('[data-setlist-undo]').hidden = true; note('Put back.'); }

// fill: { songs, link, about } from Get songs.
async function edit(id, fill) {
  const set = app.state.sets.get(id), band = app.state.bands.get(set?.bandId)?.name || ''; if (!set || set.deletedAt) return;
  const was = { setlist: set.setlist || '', link: set.link || '' }, has = was.setlist || was.link;
  for (let songs = fill ? fill.songs : was.setlist, url = fill?.link || was.link, problem = ''; ;) {
    const answer = ask(has ? 'Change setlist' : 'Add setlist', `<p>${esc(band)}</p>${fill ? `<p class="note">${esc(fill.about)}</p>` : ''}
      <div class="field"><label for="setlist-songs">Songs, one on each line</label><textarea id="setlist-songs" rows="8">\n${esc(songs)}</textarea></div>
      <div class="setlist-tools"><button type="button" class="small" data-setlist-paste>Paste</button><button type="button" class="small" data-setlist-tidy>Tidy up</button><button type="button" class="small" data-setlist-undo hidden>Undo</button></div>
      <p class="note ${problem ? 'error' : ''}" id="setlist-note" role="status">${problem || (fill ? 'Check the songs, then save.' : 'Copy the songs from a setlist page, then tap Paste.')}</p>
      <div class="field"><label for="setlist-link">Link</label><input id="setlist-link" type="url" autocomplete="off" placeholder="Such as on setlist.fm" value="${esc(url)}"></div>`,
    [{ label: 'Save setlist', value: 'save', primary: true }, { label: 'Cancel', value: null }]);
    before = null;
    const s = box(), l = linkBox(); l.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('dialog .primary').click(); } });
    if (await answer !== 'save') return;
    songs = s.value; url = l.value;
    if (tooLong(songs)) { problem = `Not saved: a setlist can hold up to ${num(MAX_TEXT)} characters.`; continue; }
    if (url.trim() && !parseLink(url)) { problem = 'Not saved: use a web link that starts with https:// or http://.'; continue; }
    const now = { setlist: prose(songs), link: url.trim() ? parseLink(url) : '' }, changed = Object.keys(now).filter(k => now[k] !== was[k]);
    if (!changed.length) return;
    try { await change(tx => { for (const k of changed) M.setValue(tx, 'sets', id, k, now[k]); }); } catch (e) { return notSaved(e, 'The setlist', saveBackup); }
    redraw(); return toast(now.setlist || now.link ? 'Setlist saved' : 'Setlist removed');
  }
}

// ---------- Get songs ----------
const SAY = {
  none: 'setlist.fm has no setlist for this band on this date.', noSongs: 'setlist.fm has this gig, but nobody has added the songs yet.',
  offline: 'There is no signal, or the setlist server can\'t be reached. Try again later.', busy: 'setlist.fm is too busy right now. Try again later.', broken: 'The setlist lookup isn\'t working right now. You can still use Find setlist, then Paste.'
};
async function askServer(row) {
  const stop = new AbortController(), slow = setTimeout(() => stop.abort(), 20000);
  try {
    const r = await fetch(lookupUrl(SETLIST_SERVER, row), { signal: stop.signal, credentials: 'omit', referrerPolicy: 'origin' });
    if (!r.ok) return r.status === 429 ? 'busy' : 'broken';
    try { return readLookup(await r.json(), row.date); } catch { return 'broken'; }
  } catch { return 'offline'; } finally { clearTimeout(slow); }
}
async function getSongs(el) {
  const id = el.dataset.getSongs, row = M.rowsOf(app.state).find(r => r.setId === id); if (!row) return;
  const at = location.hash;
  el.disabled = true; el.textContent = 'Looking…';
  const found = await askServer(row);
  if (el.isConnected) { el.disabled = false; el.textContent = 'Get songs'; }
  if (location.hash !== at || $('dialog[open]')) return;        // they have moved on
  const pick = typeof found === 'string' ? { [found]: true } : pickLookup(found, row), problem = Object.keys(SAY).find(k => pick[k]);
  if (problem) return void await tell('No songs added', `<p>${SAY[problem]}</p>`);
  const place = s => [s.venue, s.city].filter(Boolean).join(', ') || 'Venue not given';
  let use = pick.use;
  if (!use) {
    const i = await ask('Which one was it?', `<p>${esc(row.band)}, ${fmt(row.date)}</p>`, [...pick.choose.map((s, n) => ({ label: `${s.band}: ${place(s)}`, value: n })), { label: 'None of these', value: null }]);
    if (i == null) return; use = pick.choose[i];
  }
  await edit(id, { songs: use.songs, link: use.link, about: `From setlist.fm: ${use.band} at ${place(use)}, ${fmt(row.date)}.` });
}

export const SETLIST_ACTIONS = { setlistEdit: el => edit(el.dataset.setlistEdit), setlistPaste: paste, setlistTidy: tidyUp, setlistUndo: undo, getSongs };
