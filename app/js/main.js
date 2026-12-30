// Starts the app, chooses which screen to show, and passes taps and typing to the right place.
import { app, reload, refresh, change, onOtherWindow, protectStorage, notSaved } from './app.js';
import { APP_NAME, VERSION } from './config.js';
import * as store from './store.js';
import * as M from './core/model.js';
import { todayIso, fmt, isoDay } from './core/names.js';
import { backupStatus, snoozed } from './core/reminder.js';
import * as V from './core/views.js';
import { $, esc, plural, ask, toast, closeDialog, fold, link } from './ui.js';
import { toggleMenu, menuKey, leaveMenu, watchMenu } from './menu.js';
import { PAGES, SEARCHABLE, ui, setSort, gigIcons, setGigIcons } from './pages.js';
import { PHOTO_PAGES, PHOTO_ACTIONS, addPhotos, showPictures, photoKey } from './photos.js';
import { RATING_ACTIONS } from './rating.js';
import { backupSize } from './core/backup.js';
import { photoTotals } from './core/photos.js';
import { fileSize } from './core/values.js';
import * as forms from './forms.js';
import * as files from './files.js';
import { SHARING_PAGES, SHARING_ACTIONS, sharingInput, leaveSharing, openFriendFile } from './sharing.js';
import { SETLIST_ACTIONS, canGetSongs } from './setlists.js';
import { PICTURE_PAGES, PICTURE_ACTIONS, pictureInput, leavePicture } from './picture.js';
import { LIST_PAGES, LIST_ACTIONS, listInput } from './lists.js';
import { LOOKUP_PAGES, LOOKUP_ACTIONS, CREDIT, lookupInput, reloadLookup, otherWindowLookup } from './lookup.js';

const SHOW = { ...PAGES, ...LIST_PAGES, ...LOOKUP_PAGES, ...PHOTO_PAGES, ...SHARING_PAGES, ...PICTURE_PAGES };
const FORMS = ['add', 'edit', 'shirt', 'rename', 'newfriend', 'newgenre', 'note', 'notes'];
// The pages with no back arrow: the ones in the menu, and Settings.
const MAIN = [...document.querySelectorAll('#menu [data-page]')].map(a => a.dataset.page).concat('settings');
// Settings used to be called More, so its old address still works.
const where = () => { const parts = location.hash.slice(2).split('/').map(p => { try { return decodeURIComponent(p); } catch { return p; } }); if (parts[0] === 'more') parts[0] = 'settings'; return parts; };
let shownOn = '', lastPage = '', updateReady = null;
// Home changes at midnight and at noon, when last night's gig leaves the top.
const partOfDay = () => `${todayIso()} ${new Date().getHours() < 12 ? 'am' : 'pm'}`;

// "3 gigs and 20 band genres", or "" if only smaller things changed.
const whatChanged = s => [s.gigs ? plural(s.gigs, 'gig') : '', s.bands ? plural(s.bands, 'band genre') : ''].filter(Boolean).join(' and ');
const sinceBackup = s => [whatChanged(s) ? `${whatChanged(s)} changed` : '', s.photos ? `${plural(s.photos, 'photo')} added` : ''].filter(Boolean).join(', and ') || 'Something has changed';
function reminder() {
  const s = backupStatus(app.state.meta, todayIso());
  if (!s.due) return '';
  return `<div class="banner" role="region" aria-label="Backup reminder"><b>Time for a backup</b><p>${sinceBackup(s)} ${s.never ? 'and you have no backup yet' : s.onlyPhotos ? 'since your last backup with photos' : 'since your last backup'}. Keep the file off this phone, such as in OneDrive or Google Drive, so you can get everything back if the phone is lost.</p>
    <div class="pair"><button class="button primary" data-backup>Save a backup</button><button class="button" data-snooze>Not now</button></div></div>`;
}

function settingsPage() {
  const photos = photoTotals(app.state), size = backupSize(app.state);
  const s = app.state, b = s.meta.lastBackup, has = V.gigCount(M.rowsOf(s)) > 0, st = backupStatus(s.meta, todayIso());
  const item = (href, title, sub) => `<li><a href="${href}"><span><b>${title}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span><span class="n">›</span></a></li>`;
  return `<h1>Settings</h1>
    <section><h2>Appearance</h2><div class="toggle" role="group" aria-label="Colour mode">${['dark', 'light'].map(t => `<button data-theme-choice="${t}" aria-pressed="${Theme.get() === t}">${t === 'dark' ? 'Dark' : 'Light'} mode</button>`).join('')}</div>
      <label class="tick"><input type="checkbox" data-gig-icons ${gigIcons() ? 'checked' : ''}><span><b>Show icons on gig lists</b><small>A people icon if a friend is on the gig, and a dollar icon if it has a ticket price.</small></span></label></section>
    <section><h2>Backup</h2><p class="note" id="backup-status">${b ? `Last backup: ${fmt(isoDay(new Date(b.at)))}${b.noPhotos ? ', without photos' : ''}.` : 'No backup yet.'} ${st.changed ? `${sinceBackup(st)} since ${!b ? 'the start' : st.onlyPhotos && b.noPhotos ? 'the last one with photos' : 'then'}.` : has ? 'Nothing has changed since.' : ''}</p>
      <button class="button primary" data-backup aria-describedby="size-full">Save a backup</button><p class="note" id="size-full">Everything, photos included: about ${fileSize(size.full)}.</p>
      <button class="button" data-backup-small aria-describedby="size-small">Save without photos</button><p class="note" id="size-small">Everything except the photos: about ${fileSize(size.small)}.</p>${files.canShareBackup() ? '<button class="button" data-backup-share>Share a backup</button>' : ''}
      <label class="button" tabindex="0">Restore a backup<input type="file" data-restore hidden></label>
      <p class="note">Copy your backup off this phone, such as to OneDrive or Google Drive. The app can't tell whether you have.</p></section>
    <section><h2>Spreadsheet</h2>
      <label class="button" tabindex="0">Import a spreadsheet<input type="file" data-import accept=".xlsx" hidden></label>
      <button class="button" data-export ${has || s.shirts.size ? '' : 'disabled'}>Export to a spreadsheet</button>${files.canShareExport() && has ? '<button class="button" data-export-share>Share the spreadsheet</button>' : ''}
      <p class="note">You can edit an exported file in Excel and import it again. You see every change before it is made. Sort whole rows only, so the hidden codes stay with their rows.</p></section>
    <section><h2>Your records</h2><ul class="list">${item('#/check', 'Data check', 'Things worth a second look')}${item('#/deleted', 'Recently deleted', plural(M.recentlyDeleted(s, todayIso()).length, 'item'))}${item('#/imports', 'Past imports')}</ul></section>
    <section><h2>Photos</h2><p class="note" id="photo-space">${plural(photos.count, 'photo')}${photos.count ? `, using ${fileSize(photos.bytes)}` : ''}.${photos.deleted ? ` Recently deleted holds ${plural(photos.deleted, 'more photo')}, using ${fileSize(photos.deletedBytes)}.` : ''}</p></section>
    <section><h2>This phone</h2>
      ${fold(`Storage: ${app.persisted ? 'protected' : 'not protected'}`, `<p class="note">${app.persisted ? 'The browser won\'t clear your records to free up space.' : 'The browser hasn\'t promised to keep your records if space runs low. Installing the app and using it often helps.'}
        Clearing this site's data in the browser deletes everything here either way, photos included, and also deletes Gig Log's data if you use it, so keep a backup.</p>
        ${app.persisted ? '' : '<button class="button" data-protect>Ask for protected storage</button>'}`)}
      ${fold('Install on your phone', '<ul class="plain"><li><b>Android:</b> open in Chrome, tap the ⋮ menu, then Install app or Add to Home screen.</li><li><b>iPhone:</b> open in Safari, tap Share, then Add to Home Screen. Add your gigs in the Home Screen app.</li></ul>')}
      ${fold(`About ${APP_NAME}`, `<p class="note">${APP_NAME} ${esc(VERSION)}. What you enter stays on this device unless you save or share it. ${canGetSongs ? 'Three' : 'Two'} buttons use the internet. While a Suggest genres lookup you started is running, band names are sent to musicbrainz.org. Find setlist opens a setlist.fm search with one band\'s name and the date.${canGetSongs ? ' Get songs sends one band\'s name and the date to the app\'s own small server, which asks setlist.fm and keeps nothing.' : ''}</p>${CREDIT}`)}</section>
    <section><h2>Erase</h2><button class="danger" data-erase>Erase everything in ${APP_NAME}</button></section>`;
}

// ---------- drawing ----------
function render() {
  const [page = 'home', a = '', b = ''] = where(), form = FORMS.includes(page);
  shownOn = partOfDay();
  document.body.classList.toggle('viewing', page === 'photo');
  const focusSearch = page === 'search' && lastPage !== 'search';
  $('#searchbar').innerHTML = SEARCHABLE[page] ? `<input type="search" id="q" placeholder="${SEARCHABLE[page]}" aria-label="${SEARCHABLE[page]}" value="${esc(ui.query)}" autocomplete="off">` : '';
  $('#view').innerHTML = (form && forms.openForm(page, a, b)) || (page === 'import' ? files.importPage() : page === 'settings' ? settingsPage() : (SHOW[page] || SHOW.home)(a, b));
  banners(form || ['import', 'shared'].includes(page));
  $('#add').hidden = form || ['import', 'addto', 'review', 'photo', 'share', 'shared', 'picture', 'sharing', 'addfrom'].includes(page);        // it would cover their buttons
  $('#back').hidden = MAIN.includes(page || 'home');
  document.querySelectorAll('a[data-page]').forEach(x => { const on = x.dataset.page === (page || 'home'); if (on) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); });
  if (page === 'note' || page === 'notes') { const t = $('#f-text'); t?.focus({ preventScroll: true }); t?.setSelectionRange(t.value.length, t.value.length); }
  showPictures();
  if (focusSearch) $('#q').focus();
  lastPage = page;
}
function banners(quiet) {
  $('#banners').innerHTML = quiet ? '' : forms.draftBanners() + reminder() +
    (updateReady && !app.drafts.length ? '<div class="banner" role="region" aria-label="Update"><b>A new version is ready</b><div class="pair"><button class="button primary" data-update>Update now</button></div></div>' : '');
}
// Redraws what is on screen after something changed, but never while someone is typing in a form.
function redraw() { if (!forms.formOpen()) { const y = scrollY; render(); scrollTo(0, y); } }
const redrawResults = () => { const [page = 'home', a = '', b = ''] = where(); $('#view').innerHTML = (SHOW[page] || SHOW.home)(a, b); showPictures(); };

// ---------- events ----------
let gigScroll = 0;                      // where the gig's page was when a photo was opened from it
addEventListener('hashchange', () => {
  closeDialog(); leaveMenu(); forms.leaveForm(); leaveSharing();
  const [page] = where(), from = lastPage, stay = ['calendar', 'together', 'photo'].includes(page) && lastPage === page, on = document.activeElement?.dataset;
  if (page !== 'import' && lastPage === 'import') files.cancelImport();
  if (page !== 'addto') ui.pick = null;
  if (page !== 'picture') leavePicture();
  ui.query = ''; ui.limit = 100; ui.view = 'bands'; 
  if (page === 'photo' && from !== 'photo') gigScroll = scrollY;
  render(); if (page === 'gig' && from === 'photo') scrollTo(0, gigScroll); else if (!stay) scrollTo(0, 0);
  if (stay && on) for (const k of ['with', 'how', 'step']) if (on[k]) $(`[data-${k}="${CSS.escape(on[k])}"]`)?.focus();     // the ticks were just redrawn
});
addEventListener('gigs:redraw', redraw);
const goMonth = key => location.replace(`#/calendar/${key}`);

document.addEventListener('input', e => {
  if (e.target.id === 'q') { ui.query = e.target.value; ui.limit = 100; redrawResults(); } else { forms.formInput(e); listInput(e); sharingInput(e.target); }
});
function filePicked(t) {
  const all = [...t.files], [file] = all; t.value = '';
  if ('photos' in t.dataset) { closeDialog(); addPhotos(t.dataset.photos, all); }
  if ('friendFile' in t.dataset) openFriendFile(file);
  if ('import' in t.dataset) files.openImport(file);
  if ('restore' in t.dataset) files.openRestore(file);
}
// The screen can be redrawn while the phone's file picker is open, such as when an app update arrives. The button that
// opened the picker is then no longer on the page, so its answer never reaches the listener below. Listen on it directly.
document.addEventListener('click', e => {
  const t = e.target;
  if (t.type === 'file') t.onchange = () => { if (!t.isConnected && t.files.length) filePicked(t); };
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.files?.length) return filePicked(t);
  if ('gigIcons' in t.dataset) setGigIcons(t.checked);
  if (t.dataset.calpart) { const [y, m] = ['y', 'm'].map(p => $(`[data-calpart=${p}]`).value); goMonth(`${y}-${m}`); }
  if (t.dataset.filter) { ui.filters[t.dataset.filter] = t.value; ui.limit = 100; redrawResults(); }
  files.importInput(t); lookupInput(t); listInput(e); pictureInput(t);
});
document.addEventListener('keydown', e => {
  if (menuKey(e) || photoKey(e)) return;
  forms.formKey(e);
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('label.button')) { e.preventDefault(); e.target.click(); }
});
document.addEventListener('toggle', forms.formToggle, true);
document.addEventListener('focusout', forms.formFocusOut);
document.addEventListener('submit', e => { e.preventDefault(); forms.submitForm(); });

const ACTIONS = {
  ...LIST_ACTIONS, ...LOOKUP_ACTIONS, ...PHOTO_ACTIONS, ...RATING_ACTIONS, ...SHARING_ACTIONS, ...SETLIST_ACTIONS, ...PICTURE_ACTIONS,
  addNote: el => { location.hash = link('note', el.dataset.addNote); },
  clear: () => { ui.filters = V.noFilters(); redrawResults(); },
  sort: el => { const { sort } = el.dataset; setSort(...sort.split(':')); ui.limit = 100; redrawResults(); $(`[data-sort="${sort}"]`)?.focus({ preventScroll: true }); },
  more: () => { ui.limit += 200; redrawResults(); },
  startFresh: () => { forms.startFresh(); render(); },
  export: () => files.saveExport(), exportShare: () => files.saveExport(true),
  backup: () => files.saveBackup(), backupShare: () => files.saveBackup({ share: true }), backupSmall: () => files.saveBackup({ photos: false }),
  erase: files.eraseEverything,
  snooze: async () => { try { await change(tx => { tx.state.meta = snoozed(tx.state.meta, todayIso()); }); } catch { app.state = { ...app.state, meta: snoozed(app.state.meta, todayIso()) }; } redraw(); },
  protect: async () => { app.persisted = await navigator.storage?.persist?.().catch(() => null) ?? null; redraw(); if (!app.persisted) toast('The browser said no for now. It may agree later'); },
  update: () => { navigator.serviceWorker.addEventListener('controllerchange', () => location.reload()); updateReady.postMessage('update-now'); },
  cal: el => goMonth(el.dataset.cal),
  themeChoice: el => { Theme.set(el.dataset.themeChoice); redraw(); },
  deleteGig: async el => {
    const rows = M.rowsOf(app.state).filter(r => r.gigId === el.dataset.deleteGig); if (!rows.length) return;
    const photos = M.photoCount(app.state, el.dataset.deleteGig);
    const ok = await ask('Delete this gig?', `<p><b>${esc(V.placeOf(rows[0]))}</b>, ${fmt(rows[0].date)}</p><p>${plural(rows.length, 'band')}: ${esc(rows.map(r => r.band).join(', '))}</p>${photos ? `<p>${photos === 1 ? 'Its photo goes' : `Its ${photos} photos go`} with it.</p>` : ''}<p>You can restore it for 30 days from Settings, then Recently deleted.</p>`,
      [{ label: 'Delete gig', value: true, danger: true }, { label: 'Keep it', value: null, primary: true }]);
    if (ok) await forms.deleteGigNow(rows[0].gigId);
  },
  restoreItem: async el => {
    const [kind, id] = el.dataset.restoreItem.split(/:(.*)/);
    try { if (await change(tx => M.restore(tx, kind, id))) toast('Restored'); } catch (e) { await notSaved(e, 'The change', files.saveBackup); }
    redraw();
  }
};
document.addEventListener('click', async e => {
  const el = e.target.closest(Object.keys(ACTIONS).map(k => `[data-${k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}]`).join(','));
  if (el && !el.disabled) for (const k of Object.keys(ACTIONS)) if (k in el.dataset) { if (el.tagName === 'A') e.preventDefault(); return ACTIONS[k](el); }
  if (await forms.draftClick(e)) return;
  forms.formClick(e); files.importClick(e);
});
$('#menu-button').addEventListener('click', toggleMenu);
$('#back').addEventListener('click', () => history.length > 1 ? history.back() : location.hash = '#/home');

// ---------- keeping up to date ----------
async function catchUp() {
  if (!app.ready || document.hidden) return;
  try { if (await refresh()) { await reloadLookup(); if (!files.importStale()) redraw(); } } catch { /* try again next time */ }
  if (shownOn !== partOfDay()) newDay();
}
async function newDay() {
  await tidy(); redraw(); if (forms.formOpen()) shownOn = partOfDay();
}
const tidy = async () => { try { const probe = new M.Tx(app.state); if (M.purge(probe)) await change(tx => { M.purge(tx); }); } catch { /* next time */ } };
onOtherWindow(e => String(e.data).startsWith('lookup') ? otherWindowLookup(e.data === 'lookup-running') : catchUp());
document.addEventListener('visibilitychange', catchUp);
const checkTime = () => { if (app.ready && shownOn !== partOfDay()) newDay(); };
setInterval(checkTime, 20000);    // left open overnight
// On the dot too, if the phone is awake.
(function atNoonOrMidnight() { const now = new Date(), next = new Date(now); next.setHours(now.getHours() < 12 ? 12 : 24, 0, 0, 50); setTimeout(() => { checkTime(); atNoonOrMidnight(); }, next - now); })();
store.whenOutdated(() => { $('#banners').innerHTML = '<div class="banner"><b>Close and reopen the app to finish updating.</b></div>'; });

function watchForUpdates() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('sw.js').then(reg => {
    const ready = w => { if (w && navigator.serviceWorker.controller) { updateReady = w; redraw(); } };
    ready(reg.waiting);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w.addEventListener('statechange', () => { if (w.state === 'installed') ready(w); }); });
  }).catch(() => {});
}

watchMenu();
(async () => {
  try { await reload(); } catch (e) {
    $('#view').innerHTML = `<h1>${APP_NAME} can't open its records</h1><p>${esc(e.message)}</p><p>Close every ${APP_NAME} window and open it again. ${e instanceof store.UpdateFailed ? 'If this keeps happening, free up some space on the phone first. Don\'t clear this site\'s data: that would delete your records.' : 'Private browsing can also cause this.'}</p>`;
    return;
  }
  app.ready = true;
  await reloadLookup();
  await tidy();
  render();
  if (M.rowsOf(app.state).length) protectStorage().then(() => { if (where()[0] === 'settings') redraw(); });
  watchForUpdates();
})();
