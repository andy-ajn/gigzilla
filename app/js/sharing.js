// Sharing: sending a gig, adding one that arrives, comparing with a friend, and quick setlist links.
// Nothing leaves the phone until Share, Copy or Save is tapped.
import { app, change, notSaved, protectStorage } from './app.js';
import { APP_NAME, FILE_NAME, PREFIX } from './config.js';
import * as M from './core/model.js';
import { packGig, extrasFor, gigCode, linkFor, tooLongBecause, codeIn, readCode, formFrom, alreadyHere, maybeHere, EXTRAS, ShareProblem, LINK_DAMAGED } from './core/share.js';
import { friendFile, readFriendFile, compare, CompareProblem } from './core/compare.js';
import { fmt, todayIso, text } from './core/names.js';
import { stars, fmtPrice, parseLink } from './core/values.js';
import { pastRows } from './core/views.js';
import { $, esc, num, plural, link, ask, tell, toast, tiles, fold, list, section } from './ui.js';
import { settleNames, settleFriend } from './forms.js';
import { handOver, download, saveBackup } from './files.js';
import { ADD_FROM_PAGES, ADD_FROM_ACTIONS, addFromInput, startAdding, canAdd, toAdd } from './friendgigs.js';

const redraw = () => dispatchEvent(new Event('gigs:redraw'));
const here = () => location.href.split('#')[0];
const day = d => `${new Date(`${d}T00:00:00`).toLocaleDateString('en-AU', { weekday: 'long' })} ${fmt(d)}`;
const nameKey = `${PREFIX}-my-name`, waitingKey = `${PREFIX}-shared-gig`;
let nameHere = '';                      // only used if the browser won't keep it
const myName = () => { try { return localStorage.getItem(nameKey) || ''; } catch { return nameHere; } };
function setMyName(v) { nameHere = v; try { if (text(v)) localStorage.setItem(nameKey, v); else localStorage.removeItem(nameKey); } catch { /* lasts until the app closes */ } }
const nameField = (label = 'Your name (optional)') => `<div class="field"><label for="my-name">${label}</label><input id="my-name" data-my-name maxlength="60" autocomplete="off" value="${esc(myName())}"></div>`;

async function copy(value) {
  try { await navigator.clipboard.writeText(value); return true; } catch {
    await tell('Copy this link', `<p>The browser wouldn't copy it. Press and hold the link, then choose Copy.</p><textarea rows="5" readonly aria-label="Link">${esc(value)}</textarea>`); return false;
  }
}

// ---------- a gig as it will be sent, or as it arrived ----------
const line = (label, v) => v ? `<p><b>${label}:</b> ${esc(v)}</p>` : '';
function gigCard(g) {
  const bands = g.bands.map(b => {
    const about = [b.headliner ? '★ Headliner' : '', b.stage, b.intl ? 'International' : '', b.city, b.type, b.rating ? stars(b.rating) : ''].filter(Boolean).join(' · ');
    return `<li><b>${esc(b.name)}</b>${about ? `<small>${esc(about)}</small>` : ''}${b.notes ? `<small>${esc(b.notes)}</small>` : ''}${b.link ? `<small>Setlist link: ${esc(b.link)}</small>` : ''}${b.setlist ? `<details><summary>Setlist</summary><p class="prose">${esc(b.setlist)}</p></details>` : ''}</li>`;
  }).join('');
  return `<div class="gigcard"><h2>${esc(g.festival || g.venue)}</h2><p>${day(g.date)}${g.city ? ` · ${esc(g.city)}` : ''}${g.type ? ` · ${esc(g.type)}` : ''}</p><ul class="plain">${bands}</ul>
    ${line('Rating', g.rating && stars(g.rating))}${g.notes ? `<p><b>Notes:</b></p><p class="prose">${esc(g.notes)}</p>` : ''}${line('Ticket price', g.price == null ? '' : g.price ? fmtPrice(g.price) : 'Free')}${line('Who came', g.friends.join(', '))}</div>`;
}

// ---------- sending ----------
let sending = null;                     // { id, extras, link, turn }
function sharePage(id) {
  if (!M.gigForm(app.state, id)) return '<p class="empty">Not found. This gig may have been deleted: see Settings, then Recently deleted.</p>';
  if (sending?.id !== id) sending = { id, extras: [], link: '', turn: 0 };
  const has = extrasFor(app.state, id); sending.extras = sending.extras.filter(x => has.some(([k]) => k === x));
  setTimeout(prepareLink);
  return `<h1>Share this gig</h1>${has.length ? `<section><h2>Also include</h2><p class="note">These stay private unless you tick them.</p>${has.map(([k, t]) => `<label class="tick"><input type="checkbox" data-extra="${k}" ${sending.extras.includes(k) ? 'checked' : ''}><span>${t}</span></label>`).join('')}</section>` : ''}
    ${nameField()}<h2>What will be sent</h2><div id="to-send"></div>
    <p class="warn" id="too-long" role="alert" hidden></p>
    ${navigator.share ? '<button type="button" class="button primary" data-share-link disabled>Share link</button>' : ''}<button type="button" class="button ${navigator.share ? '' : 'primary'}" data-copy-link disabled>Copy link</button>
    <p class="note">The gig is inside the link, and isn't stored on any website. Anyone who has the link can read it.</p>`;
}
// Made ready before the buttons can be tapped, because the phone only allows sharing straight after a tap.
async function prepareLink() {
  const s = sending, box = $('#to-send'); if (!s || !box) return;
  const turn = ++s.turn, on = v => document.querySelectorAll('[data-share-link],[data-copy-link]').forEach(b => { b.disabled = !v; });
  const o = { extras: s.extras, from: myName(), base: here() }, g = packGig(app.state, s.id, o); if (!g) return;
  s.link = ''; on(false);
  try {
    const code = await gigCode(g), shown = await readCode(code), over = await tooLongBecause(app.state, s.id, o);
    if (turn !== s.turn || sending !== s || !box.isConnected) return;
    box.innerHTML = gigCard(shown) + (shown.from ? `<p class="note">From ${esc(shown.from)}</p>` : '');
    const warn = $('#too-long'); warn.hidden = !over;
    if (over) { warn.textContent = over.length ? `This is too long to send as a link. Untick ${over.map(x => EXTRAS.find(([k]) => k === x)[1]).join(' and ')}.` : 'This gig is too big to send as a link.'; return; }
    s.link = linkFor(here(), code); s.title = `${shown.festival || shown.venue}, ${fmt(shown.date)}`; on(true);
  } catch (e) { console.error(e); if (turn === s.turn && box.isConnected) box.innerHTML = '<p class="warn">This gig can\'t be made into a link on this phone. Updating the browser may help.</p>'; }
}

// ---------- receiving ----------
let incoming = null;                    // { code, gig } or { problem }
const keepWaiting = code => { try { if (code) sessionStorage.setItem(waitingKey, code); else sessionStorage.removeItem(waitingKey); } catch { /* only needed if the page is reloaded */ } };
const waiting = () => { try { return sessionStorage.getItem(waitingKey); } catch { return null; } };
async function openCode(code) {
  try { incoming = { code, gig: await readCode(code) }; keepWaiting(code); } catch (e) {
    if (!(e instanceof ShareProblem)) console.error(e);
    incoming = { problem: e instanceof ShareProblem ? e.message : LINK_DAMAGED }; keepWaiting(null);
  }
}
// On an iPhone or iPad a link opens in Safari, which can't see what is in the installed app.
const inSafariOnly = () => (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches;
function sharedPage(code) {
  // The gig is read, then its code is taken out of the address, so it doesn't stay in the browser's history.
  if (code) { incoming = null; openCode(code).then(() => { if (location.hash.startsWith('#/shared/')) location.replace('#/shared'); }); return '<p class="empty">Opening the gig…</p>'; }
  if (!incoming && waiting()) { openCode(waiting()).then(redraw); return '<p class="empty">Opening the gig…</p>'; }
  if (!incoming) return '<h1>Shared gig</h1><p class="empty">Open the link from your friend again to see the gig.</p><a class="button" href="#/sharing">Paste a link</a>';
  if (incoming.problem) return `<h1>Shared gig</h1><p class="warn" role="alert">${esc(incoming.problem)}</p><p class="note">Nothing was saved.</p><a class="button" href="#/sharing">Paste a link</a>`;
  const g = incoming.gig, mine = alreadyHere(app.state, g), maybe = !mine && maybeHere(app.state, g), own = g.rating || g.notes || g.price != null || g.friends.length || g.bands.some(b => b.rating || b.notes);
  const safari = inSafariOnly() ? `<div class="banner"><b>Do you have ${APP_NAME} on your Home Screen?</b><p>Links open in Safari, which can't add to the installed app. Tap the button, open ${APP_NAME} from your Home Screen, then choose Sharing in the menu and paste the link.</p><button type="button" class="button primary" data-copy-shared>Copy for the app</button></div>` : '';
  return `<h1>${g.from ? `A gig from ${esc(g.from)}` : 'A gig from a friend'}</h1>${safari}${gigCard(g)}
    ${g.badLinks ? `<p class="note">${plural(g.badLinks, 'setlist link')} ${g.badLinks === 1 ? 'wasn\'t a web address, so it was' : 'weren\'t web addresses, so they were'} left out.</p>` : ''}
    ${mine ? `<div class="banner"><b>You already have this gig</b><p>Nothing needs adding.</p><a class="button primary" href="${link('gig', mine.id)}">Open my gig</a></div>` : `
    ${maybe ? `<p class="warn">You already have a gig that day with one of these bands: <a href="${link('gig', maybe.id)}">${esc(placeOf(maybe))}</a>. Add this one only if it was a different gig.</p>` : ''}
    ${own ? '<p class="note">Their rating, notes, price and friends are only shown here. They aren\'t added to your gig.</p>' : ''}
    ${g.from ? `<label class="tick"><input type="checkbox" id="was-there"><span>${esc(g.from)} was there with me<small>Adds ${esc(g.from)} to Who came</small></span></label>` : ''}
    <button type="button" class="button primary" data-add-shared>Add to my gigs</button><button type="button" class="button" data-drop-shared>Not now</button><p class="note">Nothing is saved until you add it.</p>`}`;
}
const placeOf = g => app.state.festivals.get(g.festivalId)?.name || app.state.venues.get(g.venueId)?.name || '';
class Here extends Error { constructor(id) { super(); this.id = id; } }
let adding = false;
async function addShared() {
  const g = incoming?.gig; if (!g || adding) return;
  adding = true;
  try {
    const form = formFrom(g), withThem = $('#was-there')?.checked;
    const choices = await settleNames(ch => M.nameQuestions(app.state, form, ch)); if (!choices) return;
    if (withThem) { const f = await settleFriend(g.from); if (!f) return; form.friends = [f]; }
    const id = await change(tx => {
      const mine = alreadyHere(tx.state, g, choices); if (mine) throw new Here(mine.id);
      const made = M.saveGig(tx, form, choices);
      if (g.id) tx.put('gigs', { ...tx.get('gigs', made), sharedId: g.id });
      return made;
    });
    incoming = null; keepWaiting(null); protectStorage(); toast('Added to your gigs'); location.replace(link('gig', id));
  } catch (e) {
    if (e instanceof Here) { incoming = null; keepWaiting(null); toast('You already have this gig'); location.replace(link('gig', e.id)); } else await notSaved(e, 'The gig', saveBackup);
  } finally { adding = false; }
}

// ---------- the Sharing page ----------
let made = null;                        // the file for a friend, ready to hand over
function sharingPage() {
  const past = pastRows(app.state, todayIso()), n = new Set(past.map(r => r.gigId)).size, year = past.at(-1)?.date.slice(0, 4);
  made = null; if (n) setTimeout(prepareFile);
  return `<h1>Sharing</h1>
    <section><h2>Send a gig</h2><p class="note">Open the gig and tap Share this gig. Your friend can add it without typing it in.</p></section>
    <section><h2>Paste a link</h2><p class="note">If a friend sent you a gig, copy the link and paste it here.</p><div class="field"><label for="pasted">Link from a friend</label><input id="pasted" type="text" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false"><p class="error" id="pasted-error" role="alert" hidden></p></div><button type="button" class="button" data-open-pasted>Open the gig</button></section>
    <section><h2>Compare histories</h2><p class="note">Swap files with a friend to see which gigs you were both at, and to add gigs from their file to yours.</p>
      <label class="button" tabindex="0">Load a friend's file<input type="file" data-friend-file hidden></label>
      ${n ? `<h3>Make a file for a friend</h3><p class="note">The file has all your past gigs, with the <b>ticket price</b> and <b>everyone who came</b>. Your name is added to every gig. Anyone you send it to can read it. It has no notes, ratings, photos or typed setlists, and it isn't a backup.</p>${nameField('Your name')}<p class="note" id="name-needed" hidden></p><div class="pair">${navigator.canShare ? '<button type="button" class="button" data-friend-share disabled>Share file</button>' : ''}<button type="button" class="button" data-friend-save disabled>Save file</button></div>` : '<p class="note">Add a past gig before making a file for a friend.</p>'}</section>
    ${year ? `<section><h2>Share a picture</h2><p class="note">A picture of a gig is on that gig's page, and a picture of a year is on that year's page.</p><a class="button" href="${link('picture', 'year', year)}">Picture of my ${year}</a></section>` : ''}
    <section><h2>Invite a friend</h2><p class="note">They get their own empty copy of ${APP_NAME}, with none of your gigs. How to install it is under Settings, then Install on your phone.</p>${navigator.share ? '<button type="button" class="button" data-invite>Share the app</button>' : ''}<button type="button" class="button" data-copy-invite>Copy the address</button></section>`;
}
async function prepareFile() {
  const name = myName(), today = todayIso(), plain = text(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const problem = !text(name) ? 'Type your name to make the file.' : M.friendProblem(name), needed = $('#name-needed');
  if (needed) { needed.hidden = !problem; needed.textContent = problem; }
  if (problem) return;
  const contents = await friendFile(app.state, { from: name, today, about: `A list of gigs from ${APP_NAME}. To use it, open ${APP_NAME}, choose Sharing, then Load a friend's file.` });
  if (name !== myName()) return;
  const file = new File([contents], `${[FILE_NAME, 'gigs', plain, today].filter(Boolean).join('-')}.txt`, { type: 'text/plain' });
  made = file; const share = $('[data-friend-share]'), save = $('[data-friend-save]');
  if (share) { share.disabled = false; share.hidden = !navigator.canShare({ files: [file] }); } if (save) save.disabled = false;
}

// ---------- comparing ----------
let compared = null;                    // the friend's file, until another is loaded or the app closes
export async function openFriendFile(file) {
  try { compared = await readFriendFile(file); startAdding(compared, myName()); } catch (e) {
    if (!(e instanceof CompareProblem)) console.error(e);
    return tell('That file can\'t be used', `<p>${esc(e instanceof CompareProblem ? e.message : 'The phone couldn\'t open this file. If it is stored online, download it to the phone first.')}</p><p>Your records are unchanged.</p>`);
  }
  if (location.hash === '#/compare') redraw(); else location.hash = '#/compare';
}
function comparePage() {
  if (!compared) return '<h1>Compare histories</h1><p class="empty">Load your friend\'s file to compare.</p><a class="button" href="#/sharing">Go to Sharing</a>';
  const c = compare(app.state, compared, todayIso()), who = c.from || 'your friend', Who = c.from || 'Your friend', bands = l => l.length > 4 ? `${l.slice(0, 3).join(', ')} and ${l.length - 3} more` : l.join(', ');
  return `<h1>You and ${esc(who)}</h1>${tiles([[c.both.length, c.both.length === 1 ? 'gig together' : 'gigs together'], [c.bands.length, c.bands.length === 1 ? 'band you both saw' : 'bands you both saw'], [c.onlyThem.length, `only ${who}`]])}
    <p class="note">${plural(c.onlyMe, 'past gig')} only you were at. This file isn't kept.</p>
    ${!canAdd(compared) ? compared.gigs.length ? `<p class="note">This file was made by an earlier version of the app, so its gigs can be compared but not added. To add them, ask ${esc(who)} to update the app and make the file again.</p>` : '' : toAdd() ? '<a class="button primary" href="#/addfrom">Add gigs from this file</a>' : '<p class="note">You already have everything in this file.</p>'}
    <section><h2>Both there (${num(c.both.length)})</h2>${c.both.length ? list(c.both.map(g => ({ href: link('gig', g.id), title: g.place, sub: `${fmt(g.date)} · ${bands(g.bands)}` }))) : '<p class="empty">No gigs in common yet.</p>'}</section>
    ${c.bands.length ? fold(`Bands you have both seen (${num(c.bands.length)})`, list(c.bands.map(b => ({ href: link('band', b.id), title: b.name, sub: `You ${num(b.n)} · ${Who} ${num(b.theirs)}` })))) : ''}
    ${c.onlyThem.length ? fold(`Only ${who} (${num(c.onlyThem.length)})`, `<ul class="plain">${c.onlyThem.map(g => `<li><b>${esc(g.place)}</b><small>${esc([fmt(g.date), g.city, bands(g.bands)].filter(Boolean).join(' · '))}</small></li>`).join('')}</ul>`) : ''}`;
}

// ---------- setlist links on a gig's page ----------
const searchFor = r => `https://www.setlist.fm/search?${new URLSearchParams({ query: r.band, year: r.date.slice(0, 4) })}`;
// Buttons for one band at a past gig. Once there is a link, it can be changed.
export const setlistTools = r => parseLink(r.link) ? `<button type="button" class="link" data-setlist-link="${esc(r.setId)}" aria-label="Change the setlist link for ${esc(r.band)}">Change link</button>`
  : r.date < todayIso() ? `<div class="setlist-tools"><a class="small" href="${esc(searchFor(r))}" target="_blank" rel="noopener noreferrer" aria-label="Find a setlist for ${esc(r.band)} on setlist.fm">Find setlist</a><button type="button" class="small" data-setlist-link="${esc(r.setId)}" aria-label="Add a setlist link for ${esc(r.band)}">Add link</button></div>` : '';
async function editLink(id) {
  const set = app.state.sets.get(id), band = app.state.bands.get(set?.bandId)?.name || ''; if (!set) return;
  for (let typed = set.link || '', problem = ''; ;) {
    const answer = ask(set.link ? 'Change the setlist link' : 'Add a setlist link', `<p>${esc(band)}</p><div class="field"><label for="setlist-link">Link</label><input id="setlist-link" type="url" autocomplete="off" placeholder="Such as on setlist.fm" value="${esc(typed)}">${problem ? `<p class="error" role="alert">${problem}</p>` : ''}</div>`,
      [{ label: 'Save link', value: 'save', primary: true }, ...(set.link ? [{ label: 'Remove link', value: 'remove', danger: true }] : []), { label: 'Cancel', value: null }]);
    const box = $('#setlist-link'); box.focus(); box.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('dialog .primary').click(); } });
    const v = await answer; if (!v) return;
    typed = box.value; const url = parseLink(typed);
    if (v === 'save' && !url) { problem = 'Use a web link that starts with https:// or http://.'; continue; }
    try { await change(tx => M.setValue(tx, 'sets', id, 'link', v === 'save' ? url : null)); } catch (e) { return notSaved(e, 'The link', saveBackup); }
    redraw(); return toast(v === 'save' ? 'Link saved' : 'Link removed');
  }
}

// ---------- events ----------
async function shareOut(data) { try { await navigator.share(data); } catch (e) { if (e.name !== 'AbortError') { console.error(e); if (await copy(data.url)) toast('Sharing didn\'t work, so the link was copied instead'); } } }
// Called whenever the page changes: the ticks start empty every time.
export const leaveSharing = () => { sending = null; };
export function sharingInput(t) {
  if (t.dataset.extra && sending) { sending.extras = EXTRAS.map(([k]) => k).filter(k => k === t.dataset.extra ? t.checked : sending.extras.includes(k)); prepareLink(); }
  if ('myName' in t.dataset) { setMyName(t.value); if (sending) prepareLink(); else { made = null; document.querySelectorAll('[data-friend-share],[data-friend-save]').forEach(b => { b.disabled = true; }); prepareFile(); } }
  if (t.id === 'pasted') $('#pasted-error').hidden = true;
  addFromInput(t);
}
export const SHARING_PAGES = { share: sharePage, shared: sharedPage, sharing: sharingPage, compare: comparePage, ...ADD_FROM_PAGES };
export const SHARING_ACTIONS = {
  ...ADD_FROM_ACTIONS,
  shareLink: () => sending?.link && shareOut({ title: sending.title, text: sending.title, url: sending.link }),
  copyLink: async () => { if (sending?.link && await copy(sending.link)) toast('Link copied'); },
  copyShared: async () => { if (incoming?.code && await copy(linkFor(here(), incoming.code))) toast('Copied. Now open the app from your Home Screen'); },
  addShared, dropShared: () => { incoming = null; keepWaiting(null); location.replace('#/home'); },
  openPasted: async () => {
    const el = $('#pasted'), error = $('#pasted-error');
    try { const code = codeIn(el.value); incoming = { code, gig: await readCode(code) }; keepWaiting(code); location.hash = '#/shared'; } catch (e) {
      if (!(e instanceof ShareProblem)) console.error(e);
      error.textContent = e instanceof ShareProblem ? e.message : LINK_DAMAGED; error.hidden = false; el.focus();
    }
  },
  friendShare: () => made && handOver(made, true), friendSave: () => { if (made) { download(made); toast(`Saved ${made.name} to your downloads`); } },
  invite: () => shareOut({ title: APP_NAME, text: `${APP_NAME}: a concert diary that works offline`, url: here() }), copyInvite: async () => { if (await copy(here())) toast('Address copied'); },
  setlistLink: el => editLink(el.dataset.setlistLink)
};
