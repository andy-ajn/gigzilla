// Photos: adding them, showing them on a gig's page, and the full-screen view.
import { app, change, notSaved, protectStorage } from './app.js';
import * as store from './store.js';
import * as M from './core/model.js';
import { KINDS, kindName, photosOf, fitWithin, whyRefused, copyName } from './core/photos.js';
import { fileSize } from './core/values.js';
import { checkCode } from './core/backup.js';
import { fmt } from './core/names.js';
import { $, esc, plural, link, ask, tell, toast, say } from './ui.js';
import { saveBackup, download } from './files.js';

const redraw = () => dispatchEvent(new Event('gigs:redraw'));
const placeOf = g => app.state.festivals.get(g?.festivalId)?.name || app.state.venues.get(g?.venueId)?.name || '';
const live = id => { const p = app.state.photos.get(id), g = p && app.state.gigs.get(p.gigId); return p && !p.deletedAt && g && !g.deletedAt ? { p, g } : null; };

// ---------- adding ----------
class NotAdded extends Error {}
// Makes the app's own copy: the right way up, no bigger than it needs to be, and without hidden details such as the place.
// Drawing the picture afresh does all three.
async function ownCopy(file) {
  const url = URL.createObjectURL(file), img = new Image();
  try {
    img.src = url;
    try { await img.decode(); } catch {
      try { await file.slice(0, 1).arrayBuffer(); } catch { throw new NotAdded('couldn\'t be opened. If it is stored online, download it to the phone first'); }
      throw new NotAdded(whyRefused(file));
    }
    if (!img.naturalWidth) throw new NotAdded(whyRefused(file));
    const { width, height } = fitWithin(img.naturalWidth, img.naturalHeight), canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const c = canvas.getContext('2d', { alpha: false });
    c.fillStyle = '#fff'; c.fillRect(0, 0, width, height);
    c.imageSmoothingQuality = 'high'; c.drawImage(img, 0, 0, width, height);
    const picture = await new Promise(done => canvas.toBlob(done, 'image/jpeg', 0.85));
    canvas.width = canvas.height = 0;                                  // gives the memory back straight away
    if (!picture) throw new NotAdded('couldn\'t be copied. The phone may be short of memory');
    return { picture, info: { type: picture.type, size: picture.size, check: await checkCode(await picture.arrayBuffer()), width, height } };
  } finally { URL.revokeObjectURL(url); }
}

let queue = Promise.resolve();
export const addPhotos = (gigId, files) => { queue = queue.then(() => addAll(gigId, files)).catch(e => notSaved(e, 'The photo', saveBackup)); return queue; };
async function addAll(gigId, files) {
  const refused = [];
  let added = 0, stopped = null;
  // One at a time, each saved on its own, so a problem with one doesn't lose the others.
  for (const [i, file] of files.entries()) {
    toast(files.length > 1 ? `Adding photo ${i + 1} of ${files.length}…` : 'Adding the photo…');
    try {
      const { info, picture } = await ownCopy(file);
      await change(tx => M.addPhoto(tx, gigId, info, picture));
      added++;
    } catch (e) {
      if (e instanceof NotAdded) { refused.push([file.name || 'A file', e.message]); continue; }
      if (!(e instanceof store.StorageFull || e instanceof M.Refused)) console.error(e);
      stopped = e; break;
    }
  }
  if (added) protectStorage();
  if (location.hash === '#/home' && added) location.hash = link('gig', gigId); else redraw();
  const missed = files.length - added;
  if (!missed) return toast(added === 1 ? 'Photo added' : `${added} photos added`);
  toast(added ? `${plural(added, 'photo')} added` : 'No photos added');
  const left = missed - refused.length, why = !stopped ? '' : stopped instanceof store.StorageFull ? 'this phone\'s storage is full. Free up some space, then try again' : stopped instanceof M.Refused ? 'this gig was deleted' : `something went wrong: ${stopped.message || stopped}`;
  await tell(`${missed} ${missed === 1 ? 'file wasn\'t' : 'files weren\'t'} added`, `${refused.length ? `<ul class="plain">${refused.map(([name, x]) => `<li><b>${esc(name)}</b> ${esc(x)}.</li>`).join('')}</ul>` : ''}
    ${left ? `<p>${plural(left, 'photo')} ${left === 1 ? 'wasn\'t' : 'weren\'t'} added, because ${esc(why)}.</p>` : ''}<p>${added ? `${plural(added, 'photo')} ${added === 1 ? 'was' : 'were'} added.` : 'The gig is unchanged.'}</p>`);
}

const pickers = gigId => `<div class="pair"><label class="button" role="button" tabindex="0">Take photo<input type="file" data-photos="${esc(gigId)}" accept="image/*" capture="environment" hidden></label>
  <label class="button" role="button" tabindex="0">Choose photos<input type="file" data-photos="${esc(gigId)}" accept="image/*" multiple hidden></label></div>
  <p class="note">A photo taken here may not be saved in your gallery. For shots that matter, use the camera app first, then Choose photos.</p>`;

// ---------- on the gig's page ----------
const altText = (p, g, n, of) => `${kindName(p.kind)}${p.kind === 'concert' ? ' photo' : ''}${of > 1 ? ` ${n} of ${of}` : ''}, ${placeOf(g)}, ${fmt(g.date)}`;
export function gigPhotos(gigId) {
  const all = photosOf(app.state, gigId), g = app.state.gigs.get(gigId);
  const groups = KINDS.map(([kind, one, more]) => ({ title: more, list: all.filter(p => p.kind === kind) })).filter(x => x.list.length);
  return `<section id="photos"><h2>Photos${all.length ? ` (${all.length})` : ''}</h2>${groups.map(({ title, list }) => `<h3>${title}</h3><div class="photos">${list.map((p, i) =>
    `<a href="${link('photo', p.id)}" data-open-photo><img data-picture="${esc(p.id)}" alt="${esc(altText(p, g, i + 1, list.length))}" loading="lazy"></a>`).join('')}</div>`).join('')}${pickers(gigId)}</section>`;
}
export const thumb = id => `<img class="thumb" data-picture="${esc(id)}" alt="">`;

// Pictures are only read from storage when something on screen shows them, and let go when it no longer does.
const shown = new Map();                // photo id -> temporary address
export async function showPictures() {
  const wanted = new Set([...document.querySelectorAll('img[data-picture]')].map(i => i.dataset.picture));
  for (const [id, url] of shown) if (!wanted.has(id)) { URL.revokeObjectURL(url); shown.delete(id); }
  const need = [...wanted].filter(id => !shown.has(id));
  if (need.length) {
    let got = new Map();
    try { got = await store.loadPictures(need); } catch (e) { console.error(e); }
    for (const [id, blob] of got) if (!shown.has(id)) shown.set(id, URL.createObjectURL(blob));
  }
  for (const i of document.querySelectorAll('img[data-picture]:not([src])')) { const url = shown.get(i.dataset.picture); if (url) i.src = url; else unreadable(i); }
}
const unreadable = i => { const p = document.createElement('span'); p.className = 'unreadable'; p.textContent = 'This photo can\'t be read'; i.replaceWith(p); };
document.addEventListener('error', e => { if (e.target.matches?.('img[data-picture][src]')) unreadable(e.target); }, true);

// ---------- full screen ----------
let fromGig = false;                    // opened from the gig's page, so closing goes back to it
const icon = d => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${d}"/></svg>`;
function photoPage(id) {
  const x = live(id);
  if (!x) return `<p class="empty">Not found. This photo may have been deleted: see Settings, then Recently deleted.</p><a class="button" href="#/home">Go to Home</a>`;
  const { p, g } = x, all = photosOf(app.state, g.id), at = all.indexOf(p);
  zoom.set(1);
  const step = (n, label, d) => all[at + n] ? `<button type="button" class="step ${n > 0 ? 'next' : ''}" data-step="${n}" aria-label="${label}">${icon(d)}</button>` : '';
  return `<div class="viewer"><div class="viewbar"><button type="button" data-close-photo aria-label="Close">${icon('M5 5l14 14M19 5L5 19')}</button>
      <h1>${kindName(p.kind)} <small>${at + 1} of ${all.length} · ${esc(placeOf(g))}, ${fmt(g.date)}</small></h1><button type="button" id="zoom" data-zoom aria-pressed="false">Zoom in</button></div>
    <div id="stage"><img data-picture="${esc(id)}" alt="${esc(altText(p, g, 1, 1))}" draggable="false">${step(-1, 'Previous photo', 'M15 4l-8 8 8 8')}${step(1, 'Next photo', 'M9 4l8 8-8 8')}</div>
    <div class="viewtools"><div class="toggle three" role="group" aria-label="Kind of photo">${KINDS.map(([k, t]) => `<button type="button" data-kind="${k}" aria-pressed="${p.kind === k}">${t}</button>`).join('')}</div>
      <div class="pair"><button type="button" class="button" data-save-copy>Save a copy</button><button type="button" class="danger" data-delete-photo>Delete</button></div></div></div>`;
}
const current = () => { const [page, id] = location.hash.slice(2).split('/').map(decodeURIComponent); return page === 'photo' ? id : null; };
function close(gigId) {
  if (fromGig) { fromGig = false; history.back(); } else location.replace(gigId ? link('gig', gigId) : '#/home');
}
function step(n) {
  const x = live(current()); if (!x) return;
  const all = photosOf(app.state, x.g.id), next = all[all.indexOf(x.p) + n]; if (!next) return;
  location.replace(link('photo', next.id)); say(`${kindName(next.kind)}, photo ${all.indexOf(next) + 1} of ${all.length}`);
}
export function photoKey(e) {
  if (!current() || $('dialog')) return false;
  const act = { ArrowLeft: () => step(-1), ArrowRight: () => step(1), Escape: () => close(live(current())?.g.id) }[e.key];
  if (act) { e.preventDefault(); act(); }
  return !!act;
}
async function forget(id) {
  const p = app.state.photos.get(id); if (!p) return false;
  if (!await ask('Delete this photo for good?', `<p>This frees ${fileSize(p.size)} and can't be undone. Any copy in your gallery stays.</p>`, [{ label: 'Delete for good', value: true, danger: true }, { label: 'Keep it', value: null, primary: true }])) return false;
  try { await change(tx => M.forgetPhoto(tx, id)); } catch (e) { await notSaved(e, 'The change', saveBackup); return false; }
  toast('Photo deleted for good');
  return true;
}

export const PHOTO_PAGES = { photo: photoPage };
export const PHOTO_ACTIONS = {
  openPhoto: el => { fromGig = true; location.hash = el.hash; },
  addPhoto: el => ask('Add photo', pickers(el.dataset.addPhoto), [{ label: 'Cancel', value: null }]),
  closePhoto: () => close(live(current())?.g.id),
  step: el => step(+el.dataset.step),
  zoom: () => zoom.set(zoom.on() ? 1 : 2.5),
  kind: async el => {
    const id = current(), kind = el.dataset.kind;
    try { await change(tx => M.setKind(tx, id, kind)); } catch (e) { return notSaved(e, 'The change', saveBackup); }
    redraw(); $(`[data-kind="${kind}"]`)?.focus(); say(`Marked as ${kindName(kind)}`);
  },
  saveCopy: async () => {
    const x = live(current()); if (!x) return;
    const picture = (await store.loadPictures([x.p.id])).get(x.p.id), same = photosOf(app.state, x.g.id).filter(p => p.kind === x.p.kind);
    if (!picture) return tell('The copy wasn\'t saved', '<p>This photo can\'t be read.</p>');
    const file = new File([picture], copyName(placeOf(x.g), x.g.date, x.p.kind, same.indexOf(x.p) + 1), { type: x.p.type });
    download(file); toast(`Saved ${file.name} to your downloads`);
  },
  deletePhoto: async () => {
    const x = live(current()); if (!x) return;
    const v = await ask('Delete this photo?', '<p>You can restore it for 30 days from Settings, then Recently deleted. Until then it still takes up space.</p><p>The original in your gallery is not touched.</p>',
      [{ label: 'Delete', value: 'delete', danger: true }, { label: 'Delete for good', value: 'forget', danger: true }, { label: 'Keep it', value: null, primary: true }]);
    if (v === 'forget') { if (!await forget(x.p.id)) return; } else if (v === 'delete') {
      try { await change(tx => M.deletePhoto(tx, x.p.id)); } catch (e) { return notSaved(e, 'The change', saveBackup); }
      toast('Photo deleted. Restore it from Settings, then Recently deleted');
    } else return;
    close(x.g.id);
  },
  forgetPhoto: async el => { if (await forget(el.dataset.forgetPhoto)) redraw(); }
};

// Zooming and swiping. One finger swipes to the next photo, or moves a zoomed one. Two fingers zoom, and so does a double tap.
const zoom = (() => {
  const MOST = 6, fingers = new Map();
  let scale = 1, x = 0, y = 0, from = null, lastTap = null;
  const stage = () => $('#stage'), picture = () => $('#stage img');
  const show = (moving = false) => {
    const img = picture(), s = stage(); if (!img) return;
    if (scale > 1) {
      const limit = (size, space) => Math.max(0, (size * scale - space) / 2), lx = limit(img.offsetWidth, s.clientWidth), ly = limit(img.offsetHeight, s.clientHeight);
      x = Math.max(-lx, Math.min(lx, x)); y = Math.max(-ly, Math.min(ly, y));
    } else if (!moving) x = y = 0;
    img.style.transform = `translate(${x}px,${y}px) scale(${scale})`;
    const b = $('#zoom'); b.textContent = scale > 1 ? 'Zoom out' : 'Zoom in'; b.setAttribute('aria-pressed', scale > 1);
    s.classList.toggle('zoomed', scale > 1);
  };
  // Positions are measured from the middle of the stage.
  const place = e => { const r = stage().getBoundingClientRect(); return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 }; };
  const about = (to, p, was = { scale, x, y }, p0 = p) => { scale = Math.max(1, Math.min(MOST, to)); x = p.x - (p0.x - was.x) * scale / was.scale; y = p.y - (p0.y - was.y) * scale / was.scale; };
  const middle = ([a, b]) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }), apart = ([a, b]) => Math.hypot(a.x - b.x, a.y - b.y);
  const begin = () => { const f = [...fingers.values()]; from = f.length ? { f, x, y, scale, at: Date.now(), pinched: from?.pinched || f.length > 1 } : null; };
  document.addEventListener('pointerdown', e => {
    if (!e.target.closest('#stage') || e.target.closest('button') || e.button) return;
    stage().setPointerCapture(e.pointerId); fingers.set(e.pointerId, place(e)); begin();
  });
  document.addEventListener('pointermove', e => {
    if (!fingers.has(e.pointerId) || !stage()) return;
    fingers.set(e.pointerId, place(e));
    const f = [...fingers.values()];
    if (f.length > 1 && from.f.length > 1) about(from.scale * apart(f) / Math.max(1, apart(from.f)), middle(f), from, middle(from.f));
    else { x = from.x + f[0].x - from.f[0].x; y = scale > 1 ? from.y + f[0].y - from.f[0].y : 0; }
    show(true);
  });
  const up = e => {
    if (!fingers.has(e.pointerId)) return;
    if (!stage()) { fingers.clear(); from = null; return; }
    const was = from, p = fingers.get(e.pointerId), dx = p.x - was.f[0].x, dy = p.y - was.f[0].y;
    fingers.delete(e.pointerId); begin();
    if (!fingers.size && !was.pinched && e.type === 'pointerup') {
      if (Math.hypot(dx, dy) < 12) {
        const twice = lastTap && Date.now() - lastTap.at < 350 && Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < 40;
        lastTap = twice ? null : { ...p, at: Date.now() };
        if (twice) about(scale > 1 ? 1 : 2.5, p);
      } else if (scale === 1 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
    }
    show();
  };
  document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
  return { on: () => scale > 1, set: n => { scale = n; x = y = 0; show(); } };
})();
