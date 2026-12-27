// A picture of a gig or a year, drawn on the phone, to share or save.
import { app } from './app.js';
import { APP_NAME, FILE_NAME } from './config.js';
import * as store from './store.js';
import { gigPicture, yearPicture, layout, WIDTH, HEIGHT, EDGE } from './core/picture.js';
import { photosOf, copyName } from './core/photos.js';
import { todayIso } from './core/names.js';
import { $, esc, link, toast } from './ui.js';
import { handOver, download, canShare } from './files.js';

const FONT = 'system-ui, -apple-system, Roboto, sans-serif', TONE = { text: '#fff', dim: '#cbbfe6', accent: '#d3bdff' };
let now = null;                         // { key, kind, id, photo, rating, file, url, turn }

async function load(src) { const i = new Image(); i.src = src; await i.decode(); return i; }
async function draw(data, photo) {
  const canvas = document.createElement('canvas'); canvas.width = WIDTH; canvas.height = HEIGHT;
  const c = canvas.getContext('2d', { alpha: false }), g = c.createLinearGradient(0, 0, WIDTH * 0.6, HEIGHT);
  g.addColorStop(0, '#5a2bb5'); g.addColorStop(0.6, '#1d0b3d'); g.addColorStop(1, '#150f22'); c.fillStyle = g; c.fillRect(0, 0, WIDTH, HEIGHT);
  if (photo) {
    const url = URL.createObjectURL(photo);
    try {
      const i = await load(url), by = Math.max(WIDTH / i.naturalWidth, HEIGHT / i.naturalHeight), w = i.naturalWidth * by, h = i.naturalHeight * by;
      c.drawImage(i, (WIDTH - w) / 2, (HEIGHT - h) / 2, w, h); c.fillStyle = '#0d0618b0'; c.fillRect(0, 0, WIDTH, HEIGHT);       // darkened, so the words can be read
    } finally { URL.revokeObjectURL(url); }
  }
  const icon = await load('icons/icon-192.png');
  c.save(); c.beginPath(); c.roundRect(EDGE, 130, 140, 140, 32); c.clip(); c.drawImage(icon, EDGE, 130, 140, 140); c.restore();
  const font = (size, bold) => { c.font = `${bold ? 800 : 400} ${size}px ${FONT}`; };
  for (const t of layout({ ...data, foot: `Made with ${APP_NAME}` }, (s, size, bold) => { font(size, bold); return c.measureText(s).width; })) { font(t.size, t.bold); c.fillStyle = TONE[t.tone]; c.fillText(t.text, t.x, t.y); }
  const file = await new Promise(done => canvas.toBlob(done, 'image/png')); canvas.width = canvas.height = 0;
  if (!file) throw new Error('No picture was made');
  return file;
}
const dataFor = n => n.kind === 'gig' ? gigPicture(app.state, n.id, todayIso(), { rating: n.rating }) : yearPicture(app.state, n.id, todayIso());

function picturePage(kind, id) {
  const key = `${kind}/${id}`;
  if (now?.key !== key) { leavePicture(); now = { key, kind, id, photo: '', rating: false, file: null, url: '', turn: 0 }; }
  const data = ['gig', 'year'].includes(kind) && dataFor(now); if (!data) return '<p class="empty">There is nothing to make a picture of here.</p>';
  const photos = kind === 'gig' ? photosOf(app.state, id).filter(p => p.kind === 'concert') : [], rated = kind === 'gig' && app.state.gigs.get(id).rating;
  if (!photos.some(p => p.id === now.photo)) now.photo = '';
  setTimeout(prepare);
  return `<h1>Share a picture</h1><div class="picture"><img id="picture" alt="${esc(`Picture: ${data.title}`)}" width="${WIDTH}" height="${HEIGHT}" ${now.url ? `src="${now.url}"` : ''}></div><p class="warn" id="picture-problem" role="alert" hidden></p>
    ${photos.length ? `<h2 id="behind">Background</h2><div class="backgrounds" role="group" aria-labelledby="behind"><button type="button" data-background="" aria-pressed="${!now.photo}">None</button>${photos.map((p, i) => `<button type="button" data-background="${esc(p.id)}" aria-pressed="${now.photo === p.id}" aria-label="Concert photo ${i + 1}"><img data-picture="${esc(p.id)}" alt=""></button>`).join('')}</div>` : ''}
    ${rated ? `<label class="tick"><input type="checkbox" data-picture-rating ${now.rating ? 'checked' : ''}><span>Show my rating</span></label>` : ''}
    ${canShare('a.png', 'image/png') ? '<button type="button" class="button primary" data-picture-share disabled>Share picture</button>' : ''}<button type="button" class="button" data-picture-save disabled>Save picture</button><p class="note">It never shows notes, prices or friends' names.</p>`;
}
// Drawn before the buttons can be tapped, because the phone only allows sharing straight after a tap.
async function prepare() {
  const n = now; if (!n || !$('#picture')) return;
  const turn = ++n.turn, data = dataFor(n), on = v => document.querySelectorAll('[data-picture-share],[data-picture-save]').forEach(b => { b.disabled = !v; });
  on(false); if (!data) return;
  try {
    const photo = n.photo ? (await store.loadPictures([n.photo])).get(n.photo) : null, blob = await draw(data, photo);
    if (now !== n || turn !== n.turn) return;
    if (n.url) URL.revokeObjectURL(n.url);
    n.url = URL.createObjectURL(blob); n.file = new File([blob], n.kind === 'gig' ? copyName(data.title, app.state.gigs.get(n.id).date, '', '').replace(/photo\.jpg$/, 'picture.png') : `${FILE_NAME}-${n.id}.png`, { type: 'image/png' });
    const img = $('#picture'); if (img) img.src = n.url;
    $('#picture-problem').hidden = !(n.photo && !photo); if (n.photo && !photo) $('#picture-problem').textContent = 'That photo can\'t be read, so it was left out.';
    on(true);
  } catch (e) { console.error(e); const p = $('#picture-problem'); if (p && now === n) { p.textContent = 'The picture couldn\'t be made. The phone may be short of memory.'; p.hidden = false; } }
}
export function leavePicture() { if (now?.url) URL.revokeObjectURL(now.url); now = null; }
export const pictureInput = t => { if ('pictureRating' in t.dataset && now) { now.rating = t.checked; prepare(); } };
export const pictureLink = (kind, id) => `<a class="button" href="${link('picture', kind, id)}">Share a picture</a>`;
export const PICTURE_PAGES = { picture: picturePage };
export const PICTURE_ACTIONS = {
  background: el => { now.photo = el.dataset.background; document.querySelectorAll('[data-background]').forEach(b => b.setAttribute('aria-pressed', b === el)); prepare(); },
  pictureShare: () => now?.file && handOver(now.file, true),
  pictureSave: () => { if (now?.file) { download(now.file); toast(`Saved ${now.file.name} to your downloads`); } }
};
