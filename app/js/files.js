// Files in and out: import with its preview, export, backup and restore.
import { app, change, saveTx, notSaved, protectStorage } from './app.js';
import * as store from './store.js';
import { APP_NAME, FILE_NAME, PREFIX } from './config.js';
import { Tx, RECORDS, rowsOf, liveGigCount, liveFriends } from './core/model.js';
import { startingGenres } from './core/genres.js';
import { newId, isoDay, todayIso, fmt } from './core/names.js';
import { parseSheets, FileProblem, FIELD_LABEL } from './core/importfile.js';
import { planImport, applyPlan, planCounts, hasWork, makesChanges } from './core/plan.js';
import { exportFile } from './core/export.js';
import { makeBackup, readBackup, BackupProblem } from './core/backup.js';
import { backedUp } from './core/reminder.js';
import { photoTotals, photosToKeep } from './core/photos.js';
import { fileSize } from './core/values.js';
import { gigCount, pastRows } from './core/views.js';
import { esc, num, plural, ask, tell, toast, hideToast, tiles, fold, link } from './ui.js';
import { resetLookup } from './lookup.js';
import { reportView, itemTitle, changeLine, makeReport, shownValue, rowLine } from './reports.js';

const redraw = () => dispatchEvent(new Event('gigs:redraw'));

// ---------- saving files ----------
export function download(file) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = file.name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export const canShare = (name, type) => { try { return !!navigator.canShare?.({ files: [new File(['x'], name, { type })] }); } catch { return false; } };
const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${isoDay(d)}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };
// A backup is the app's own kind of file. Chrome can't share it to another app, so there it can only be saved.
const BACKUP_TYPE = 'application/octet-stream', XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export const canShareBackup = () => canShare('a.backup', BACKUP_TYPE), canShareExport = () => canShare('a.xlsx', XLSX_TYPE);

// Returns true once the file has been handed over, or false if sharing was cancelled.
export async function handOver(file, share) {
  if (!share) { download(file); return true; }
  try { await navigator.share({ files: [file] }); return true; } catch (e) {
    if (e.name === 'AbortError') return false;
    download(file); return true;                                    // sharing was refused: saving always works
  }
}

export async function saveExport(share) {
  try {
    const file = new File([await exportFile(app.state)], `${FILE_NAME}-${stamp()}.xlsx`, { type: XLSX_TYPE });
    if (await handOver(file, share) && !share) toast(`Saved ${file.name} to your downloads`);
  } catch (e) { await tell('The export didn\'t work', `<p>${esc(e.message || e)}</p><p>Your records are unchanged.</p>`); }
}

export async function saveBackup({ share = false, photos = true } = {}) {
  const at = new Date().toISOString(), state = app.state;
  let file, missing;
  try {
    const made = await makeBackup(state, { theme: Theme.get(), now: at, pictures: photos ? await store.loadPictures([...state.photos.keys()]) : null });
    missing = made.missing; file = new File([made.file], `${FILE_NAME}-backup-${photos ? '' : 'without-photos-'}${stamp()}.backup`, { type: BACKUP_TYPE });
    if (!await handOver(file, share)) return false;
  } catch (e) {
    await tell('The backup didn\'t work', `<p>${esc(e.message || e)}</p><p>Your records are unchanged.</p>`); return false;
  }
  // Note when it was made. If the phone is full this can't be saved, but the backup itself is fine.
  try { await change(tx => { const m = backedUp(tx.state.meta, at, { photos }); tx.state.meta = tx.base.meta.rev === state.meta.rev ? m : { ...m, changes: tx.state.meta.changes }; }); } catch { app.state = { ...app.state, meta: backedUp(app.state.meta, at, { photos }) }; }
  const about = `${!photos ? '<p>It holds everything except the photos.</p>' : ''}${missing ? `<p class="warn">${plural(missing, 'photo')} couldn't be read from this phone, so ${missing === 1 ? 'it isn\'t' : 'they aren\'t'} in the backup.</p>` : ''}`;
  await tell('Backup saved', share ? `<p>${esc(file.name)}</p>${about}<p>Check that it arrived where you sent it.</p>`
    : `<p><b>${esc(file.name)}</b> (${fileSize(file.size)}) is in this phone's downloads.</p>${about}<p>It doesn't protect you from losing the phone until you copy it somewhere else, such as OneDrive or Google Drive.</p>`);
  redraw();
  return true;
}
// "Save a backup first?" Returns true to carry on.
async function offerBackup(title, body, goLabel, withoutLabel, danger) {
  const v = await ask(title, body, [{ label: 'Save a backup first', value: 'backup', primary: true }, { label: withoutLabel, value: 'go', danger }, { label: 'Cancel', value: null }]);
  if (v === 'go') return true;
  if (v !== 'backup' || !await saveBackup()) return false;
  return !!await ask(title, '<p>The backup is saved. Carry on?</p>', [{ label: goLabel, value: true, danger, primary: !danger }, { label: 'Cancel', value: null }]);
}

// ---------- import ----------
let pending = null;        // { fileName, file (parsed), plan, fresh, busy }
export const importPending = () => !!pending;
export const cancelImport = () => { pending = null; };

const NOT_XLSX = 'This isn\'t a spreadsheet I can read. Use an .xlsx file saved from Excel, Google Sheets or this app.';
const UNREADABLE = 'The phone couldn\'t open this file. If it is in OneDrive or Google Drive, download it to the phone first, then choose the downloaded copy.';
async function readSheets(file) {
  let bytes;
  try { bytes = await file.arrayBuffer(); } catch { throw new FileProblem(UNREADABLE); }
  const head = new Uint8Array(bytes.slice(0, 4));
  if (head[0] !== 0x50 || head[1] !== 0x4B) throw new FileProblem(NOT_XLSX);        // every .xlsx starts with "PK"
  let sheets;
  try { sheets = await readXlsxFile(new Blob([bytes])); } catch { throw new FileProblem(NOT_XLSX); }
  if (sheets.length && !sheets[0].data) sheets = [{ sheet: 'Data', data: sheets }];
  return sheets;
}
export async function openImport(file) {
  toast('Reading the spreadsheet…');
  try {
    const parsed = parseSheets(await readSheets(file));
    hideToast();
    pending = { fileName: file.name, file: parsed, plan: planImport(app.state, parsed), at: new Date().toISOString() };
    if (location.hash === '#/import') redraw(); else location.hash = '#/import';
  } catch (e) {
    if (!(e instanceof FileProblem)) console.error(e);
    hideToast();
    await tell('That file can\'t be imported', `<p>${esc(e instanceof FileProblem ? e.message : NOT_XLSX)}</p><p>Your records are unchanged.</p>`);
  }
}

export function importPage() {
  if (!pending) return `<h1>Import a spreadsheet</h1><p class="note">Nothing is changed until you have seen a preview and confirmed it.</p><label class="button primary" tabindex="0">Choose a spreadsheet<input type="file" data-import accept=".xlsx" hidden></label>`;
  const p = pending.plan, c = planCounts(p), has = rowsOf(app.state).length > 0, items = p.items;
  const changes = items.filter(i => !i.removed && !i.clash), clashes = items.filter(i => i.clash), removed = items.filter(i => i.removed);
  const box = i => `<label class="tick change"><input type="checkbox" data-item="${i.id}" ${i.apply ? 'checked' : ''}><span><b>${itemTitle(i)}</b>${i.changes.map(x => `<small>${changeLine(x)}</small>`).join('')}${itemNote(i)}</span></label>`;
  return `<h1>Import preview</h1><p class="note">${esc(pending.fileName)}. Nothing has changed yet.</p>
    ${has ? `<div class="toggle" role="group" aria-label="What to do">${[[false, 'Update'], [true, 'Replace everything']].map(([v, t]) => `<button type="button" data-fresh="${v}" aria-pressed="${p.fresh === v}">${t}</button>`).join('')}</div>
      <p class="note">${p.fresh ? 'Removes everything in the app, then imports this file.' : p.isExport ? 'Adds new rows, and brings back the edits you tick below.' : 'Adds new rows. Nothing already in the app is changed or deleted, but a new row can fill in a blank genre or blank friends, and brings its own ratings, notes, price and setlist.'}</p>` : ''}
    ${tiles([[c.new, 'new'], [c.here, 'already here'], [c.changed, 'changed'], [c.removed, 'removed'], [c.skipped, 'skipped'], [c.merged, 'merged'],
      ...(c.deleted ? [[c.deleted, 'deleted here']] : []), ...(c.clashes ? [[c.clashes, 'to decide']] : []), ...(c.newShirts ? [[c.newShirts, c.newShirts === 1 ? 'new festival T-shirt' : 'new festival T-shirts']] : [])])}
    ${p.warnings.map(w => `<p class="warn" role="alert">${esc(w)}</p>`).join('')}
    ${clashes.length ? `<section><h2>Please decide (${clashes.length})</h2><p class="note">${p.hasCopy ? 'These changed in both the app and the spreadsheet.' : 'These are different in the app and the spreadsheet.'}</p>${clashes.map(clash).join('')}</section>` : ''}
    ${changes.length ? `<section><h2>Changed in the spreadsheet (${changes.length})</h2><p class="note">Untick one to keep the app's value.</p>${changes.map(box).join('')}</section>` : ''}
    ${removed.length ? `<section><h2>Removed from the spreadsheet (${removed.length})</h2><p class="note">${p.hasCopy ? 'These stay in the app unless you tick them. Ticked ones move to Recently deleted.' : 'These are in the app but not in the file. They may have been added since the export. Ticked ones move to Recently deleted.'}</p>${removed.map(box).join('')}</section>` : ''}
    ${p.similar.length ? `<section><h2>Did you mean…? (${p.similar.length})</h2>${p.similar.map((s, i) => `<fieldset class="clash"><legend>“${esc(s.name)}” looks like ${esc(s.match)}</legend>
      <label class="tick"><input type="radio" name="like-${i}" data-like="${i}" value="" ${s.use ? '' : 'checked'}><span>Keep ${esc(s.name)} as a separate name</span></label>
      <label class="tick"><input type="radio" name="like-${i}" data-like="${i}" value="1" ${s.use ? 'checked' : ''}><span>Use ${esc(s.match)}</span></label></fieldset>`).join('')}</section>` : ''}
    <section><h2>Details</h2>${c.new > 20 ? fold(`New (${num(c.new)})`, `<ul class="plain">${p.news.map(x => `<li>${rowLine(x.v)}<small>Row ${x.row}</small></li>`).join('')}</ul>`) : reportView(p, ['news'])}${reportView(p, ['newNames', 'fills', 'newShirts', 'different', 'deleted', 'deletedShirts', 'skipped', 'merged', 'duplicates', 'unread', 'here'])}</section>
    <div class="pair ends sticky"><button class="button primary" data-confirm-import ${hasWork(p) ? '' : 'disabled'}>${confirmLabel(p, has)}</button><button class="button" data-cancel-import>Cancel</button></div>
    ${hasWork(p) ? '' : '<p class="note">There is nothing to bring in from this file.</p>'}`;
}
const confirmLabel = (p, has) => !has ? 'Import' : p.fresh ? 'Replace everything' : 'Update from the spreadsheet';
function itemNote(i) {
  const n = [];
  if (i.kind === 'rename') n.push(`Covers ${plural(i.gigs, 'gig')}.${i.join ? ` ${i.join} is already in the app, so the two become one. This can't be undone, except by restoring a backup.` : ''}`);
  if (i.kind === 'move') n.push(i.whole ? 'The whole gig moves.' : `Only ${i.bands.join(', ')} moves, so this becomes a separate gig.`);
  if (i.kind === 'genre') n.push(`Changes this band at every gig: ${plural(i.gigs, 'gig')}.`);
  if (i.kind === 'friends') n.push(i.where.band ? 'Changes the friends on this separate gig.' : 'Changes the friends for the whole gig: 1 gig.');
  if (i.kind === 'gigValue') n.push(i.where.band ? 'Changes this separate gig.' : 'Changes the whole gig: 1 gig.');
  if (i.genre) n.push(`Also gives ${i.changes[0].to} the genre ${i.genre}.`);
  return n.map(t => `<small>${esc(t)}</small>`).join('');
}
const clash = i => {
  const show = side => i.changes.map(c => (i.changes.length > 1 ? `${FIELD_LABEL[c.field]}: ` : '') + esc(shownValue(c.field, c[side]))).join('<br>');
  return `<fieldset class="clash"><legend>${itemTitle(i)}: ${esc(i.changes.map(c => ({ intl: 'international', shirt: 'T-shirt' }[c.field] || (FIELD_LABEL[c.field] || c.field).toLowerCase())).join(', '))}</legend>
    <label class="tick"><input type="radio" name="${i.id}" data-clash="${i.id}" value="" ${i.apply ? '' : 'checked'}><span>The app: <b>${show('from')}</b></span></label>
    <label class="tick"><input type="radio" name="${i.id}" data-clash="${i.id}" value="1" ${i.apply ? 'checked' : ''}><span>The spreadsheet: <b>${show('to')}</b></span></label>${itemNote(i)}</fieldset>`;
};

export function importInput(t) {
  if (!pending) return;
  const { plan } = pending, id = t.dataset.item || t.dataset.clash;
  if (id) plan.items.find(i => i.id === id).apply = t.dataset.item ? t.checked : t.value === '1';
  if (t.dataset.like) plan.similar[+t.dataset.like].use = t.value === '1';
  const go = document.querySelector('[data-confirm-import]'); if (go) go.disabled = !hasWork(plan);
}
const replan = fresh => { pending.plan = planImport(app.state, pending.file, { fresh }); };
export async function importClick(e) {
  if (!pending) return;
  const f = e.target.closest('[data-fresh]');
  if (f && String(pending.plan.fresh) !== f.dataset.fresh) { replan(f.dataset.fresh === 'true'); redraw(); }
  if (e.target.closest('[data-cancel-import]')) { pending = null; if (history.length > 1) history.back(); else location.hash = '#/home'; }
  if (e.target.closest('[data-confirm-import]') && !pending.busy) { const p = pending; p.busy = true; try { await confirmImport(p); } finally { p.busy = false; } }
}
// Another window saved something while the preview was open: work it out again rather than apply an old plan.
export function importStale() {
  if (!pending || pending.busy || pending.plan.rev === app.state.meta.records) return false;
  replan(pending.plan.fresh); redraw(); toast('Something changed in another window, so the preview was updated');
  return true;
}

export const losing = state => { const all = liveGigCount(state), past = gigCount(pastRows(state, todayIso())); return `${plural(all, 'gig')}${all > past ? ` (${num(past)} past and ${num(all - past)} upcoming)` : ''}`; };
const photosLost = state => { const { count } = photoTotals(state); return count ? `<p><b>${plural(count, 'photo')} will be lost.</b></p>` : ''; };
async function confirmImport(p) {
  const { plan } = p, has = rowsOf(app.state).length > 0;
  if (plan.fresh && has) {
    if (!await offerBackup('Replace everything?', `<p><b>${losing(app.state)}</b> in the app will be lost, along with any edits, old names and recently deleted items.</p>${photosLost(app.state)}`, 'Replace everything', 'Replace without a backup', true)) return;
  } else if (makesChanges(plan)) {
    if (!await offerBackup('Save a backup first?', `<p>This changes or removes records already in the app: ${num(plan.items.filter(i => i.apply).length)} in all.</p>`, 'Update now', 'Carry on without a backup')) return;
  }
  if (pending !== p) return;
  const recheck = () => { replan(plan.fresh); redraw(); return tell('Please check again', '<p>Something changed in another window, so the preview was updated. Nothing has been imported yet.</p>'); };
  if (plan.rev !== app.state.meta.records) return recheck();
  try {
    const tx = applyPlan(app.state, plan), id = newId(), at = new Date().toISOString();
    tx.state.reports = [makeReport(plan, { id, fileName: p.fileName, at }), ...app.state.reports].slice(0, 10);
    await saveTx(tx);
    if (plan.fresh) resetLookup();
    pending = null; protectStorage();
    toast(plan.fresh || !has ? `Imported ${plural(plan.news.length, 'set')}` : 'Updated from the spreadsheet');
    location.replace(has ? link('report', id) : '#/home');
  } catch (e) {
    if (e instanceof store.Stale) { app.state = await store.load(); return recheck(); }
    await notSaved(e, 'The import', saveBackup);
  }
}

// ---------- restore ----------
// Anything of Andy's own: gigs, T-shirts, friends, or a genre list that is no longer the starting one.
const genreNames = genres => [...genres].map(g => `${g.name}${g.metal}`).sort().join('|');
const holdsAnything = s => s.gigs.size > 0 || s.shirts.size > 0 || s.friends.size > 0 || genreNames(s.genres.values()) !== genreNames(startingGenres(''));
// Photos that were kept through a restore may still need a backup of their own.
function withPhotosWaiting(meta, tx) {
  const was = app.state.meta, c = was.changes, waiting = (c.photos || []).filter(id => tx.state.photos.has(id));
  const full = was.lastBackup?.noPhotos ? was.lastFull : was.lastBackup;
  return { ...meta, ...(tx.state.photos.size && full ? { lastFull: full } : {}), lastBackup: { ...meta.lastBackup, noPhotos: true }, changes: { ...meta.changes, photos: waiting, photosOther: !!(c.photosOther && tx.state.photos.size), photosSince: c.photosSince || null } };
}
export async function openRestore(file) {
  let b;
  toast('Checking the backup…');
  try { b = await readBackup(file, { progress: (n, of) => { if (n % 25 === 0) toast(`Checking the backup: photo ${num(n)} of ${num(of)}…`); } }); hideToast(); } catch (e) {
    hideToast();
    if (!(e instanceof BackupProblem)) console.error(e);
    return tell('That backup can\'t be restored', `<p>${esc(e instanceof BackupProblem ? e.message : 'The file couldn\'t be read.')}</p><p>Your records are unchanged.</p>`);
  }
  if (b.damaged && !await ask(`${plural(b.damaged, 'photo')} can't be read`, `<p>${b.damaged === 1 ? 'One photo in this backup is' : `${num(b.damaged)} photos in this backup are`} damaged. All the records are fine${b.state.photos.size ? `, and so ${b.state.photos.size === 1 ? 'is the other photo' : `are the other ${num(b.state.photos.size)} photos`}` : ''}.</p><p>You can restore everything else, or try another copy of the backup.</p>`,
    [{ label: 'Restore everything else', value: true, primary: true }, { label: 'Cancel', value: null }])) return;
  const when = fmt(isoDay(new Date(b.created))), has = holdsAnything(app.state);
  const changed = ['gigs', 'sets', 'bands', 'friends', 'genres'].flatMap(s => [...app.state[s].values()]).map(r => r.updatedAt || r.deletedAt || '').reduce((a, b) => a > b ? a : b, '');
  const about = `<table class="compare"><tr><th></th><th>Backup</th><th>This app now</th></tr><tr><th>Date</th><td>${when}</td><td>${changed ? `${fmt(isoDay(new Date(changed)))}<small>last changed</small>` : 'Empty'}</td></tr><tr><th>Gigs</th><td>${num(b.gigCount)}</td><td>${num(liveGigCount(app.state))}</td></tr>${[['Photos', s => photoTotals(s).count], ['Friends', s => liveFriends(s).length], ['Genres on the list', s => s.genres.size], ['Bands with a genre', s => [...s.bands.values()].filter(x => x.genreId).length]]
    .map(([t, n]) => `<tr><th>${t}</th><td>${num(n(b.state))}</td><td>${num(n(app.state))}</td></tr>`).join('')}</table>`;
  // A backup without photos, or from before there were any, leaves the photos here alone where it can.
  const keep = photosToKeep(app.state, b.state), mine = keep.kept + keep.removed;
  const pictures = !b.noPhotos ? '' : `<p>This backup was made without photos${b.leftOut ? `, so its ${plural(b.leftOut, 'photo')} won't come back from it` : ''}.${mine ? ` Of the photos in this app now, <b>${num(keep.kept)} will be kept</b> and <b>${num(keep.removed)} removed</b>.${keep.removed ? ' Photos are removed when their gig isn\'t in the backup.' : ''}` : ''}${keep.deleted ? ' Photos in Recently deleted are treated the same way.' : ''}</p>`;
  const ok = has ? await offerBackup('Restore this backup?', `${about}<p>Everything in the app now will be replaced by the backup${b.noPhotos && keep.kept ? ', except the photos that are kept' : ''}.</p>${pictures}`, 'Restore the backup', 'Restore without a backup', true)
    : await ask('Restore this backup?', `<p>Made on ${when}, with ${plural(b.gigCount, 'gig')}${b.noPhotos ? '' : ` and ${plural(photoTotals(b.state).count, 'photo')}`}.</p>${pictures}`, [{ label: 'Restore', value: true, primary: true }, { label: 'Cancel', value: null }]);
  if (!ok) return;
  try {
    for (let tries = 0; ; tries++) {
      const tx = new Tx(app.state, { fresh: 'bare' });          // the backup brings its own genre list
      for (const r of RECORDS) for (const x of b.state[r].values()) tx.put(r, x);
      tx.pictures = new Map(b.pictures);
      if (b.noPhotos) for (const p of photosToKeep(app.state, b.state).photos) tx.put('photos', p);
      tx.nothingToBackUp();                                     // it matches the backup
      tx.state.meta = b.noPhotos ? withPhotosWaiting(b.state.meta, tx) : b.state.meta; tx.state.reports = b.state.reports;
      try { await saveTx(tx); break; } catch (e) { if (!(e instanceof store.Stale) || tries > 3) throw e; app.state = await store.load(); }
    }
    resetLookup(); Theme.set(b.theme); protectStorage();
    toast(`Restored ${plural(b.gigCount, 'gig')}${b.noPhotos ? ', without photos' : ''}`);
    if (location.hash === '#/home') redraw(); else location.hash = '#/home';
  } catch (e) { await notSaved(e, 'The backup', saveBackup); }
}

export async function eraseEverything() {
  if (!await offerBackup('Erase everything?', `<p><b>${losing(app.state)}</b> and everything else in ${APP_NAME} will be removed from this device. Files you have saved are not affected.</p>${photosLost(app.state)}`, 'Erase everything', 'Erase without a backup', true)) return;
  try { await store.eraseAll(app.state.meta.rev); app.state = await store.load(); app.drafts = []; resetLookup(); try { localStorage.removeItem(`${PREFIX}-my-name`); } catch { /* nothing was kept */ } } catch (e) { return notSaved(e, 'The change'); }
  toast('Everything was erased'); location.hash = '#/home';
}
