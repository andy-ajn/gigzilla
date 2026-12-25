// Steps for the REQ-003 tests: made-up pictures, Sample C from the spec, and a reader for the saved photos.
import fs from 'node:fs';
import * as S from './steps.mjs';
import * as B from './req-002-steps.mjs';
const { go, button } = S;

// A generated picture: coloured halves, so which way up it is can be seen. noise makes the file bigger.
export const picture = async (p, { width = 1200, height = 900, colours = ['#c33', '#36c'], label = '', noise = 0 } = {}) => Buffer.from(await p.evaluate(async o => {
  const c = document.createElement('canvas'); c.width = o.width; c.height = o.height; const x = c.getContext('2d');
  x.fillStyle = o.colours[0]; x.fillRect(0, 0, o.width, o.height); x.fillStyle = o.colours[1]; x.fillRect(o.width / 2, 0, o.width / 2, o.height);
  for (let i = 0; i < o.noise; i++) { x.fillStyle = `hsl(${Math.random() * 360} 70% 50%)`; x.fillRect(Math.random() * o.width, Math.random() * o.height, 9, 9); }
  x.fillStyle = '#fff'; x.font = `bold ${o.height / 8}px sans-serif`; x.fillText(o.label, o.width / 12, o.height / 2);
  const b = new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9))).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 9000) s += String.fromCharCode(...b.subarray(i, i + 9000)); return btoa(s);
}, { width, height, colours, label, noise }), 'base64');
export const file = (name, buffer, mimeType = 'image/jpeg') => ({ name, mimeType, buffer });
export const pictures = async (p, n, o = {}) => { const out = []; for (let i = 0; i < n; i++) out.push(file(`photo-${i + 1}.jpg`, await picture(p, { ...o, label: String(i + 1) }))); return out; };

// Adds the hidden details a phone writes: turn it a quarter clockwise to show it (6), and a made-up place.
export function withDetails(jpeg) {
  const entry = (tag, type, count, value) => { const b = Buffer.alloc(12); b.writeUInt16BE(tag, 0); b.writeUInt16BE(type, 2); b.writeUInt32BE(count, 4); if (Buffer.isBuffer(value)) value.copy(b, 8); else if (type === 3) b.writeUInt16BE(value, 8); else b.writeUInt32BE(value, 8); return b; };
  const count = n => { const b = Buffer.alloc(2); b.writeUInt16BE(n); return b; }, zero = Buffer.alloc(4);
  const tiff = Buffer.concat([Buffer.from('MM\0*\0\0\0\x08', 'latin1'), count(2), entry(0x0112, 3, 1, 6), entry(0x8825, 4, 1, 38), zero, count(1), entry(1, 2, 14, 56), zero, Buffer.from('MADE-UP-PLACE\0')]);
  const body = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]), head = Buffer.alloc(4); head.writeUInt16BE(0xFFE1, 0); head.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([jpeg.subarray(0, 2), head, body, jpeg.subarray(2)]);
}

// The saved photos: their details, and what is stored, each picture as a check code and its size in pixels.
export const photos = p => p.evaluate(async () => {
  const db = await new Promise(ok => { const r = indexedDB.open('gig-diary'); r.onsuccess = () => ok(r.result); }), get = r => new Promise(ok => { r.onsuccess = () => ok(r.result); });
  const records = await get(db.transaction('photos').objectStore('photos').getAll()), keys = await get(db.transaction('pictures').objectStore('pictures').getAllKeys()), stored = {};
  for (const k of keys.slice(0, 50)) {
    const blob = await get(db.transaction('pictures').objectStore('pictures').get(k)), bytes = await blob.arrayBuffer(), i = await createImageBitmap(blob);
    stored[k] = { code: [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].join(), size: blob.size, type: blob.type, width: i.width, height: i.height, place: new TextDecoder('latin1').decode(bytes).includes('MADE-UP-PLACE') };
  }
  db.close(); return { records, keys, stored };
});
export const count = async p => (await photos(p)).records.filter(x => !x.deletedAt).length;
export async function addPhotos(p, files) {
  const was = (await photos(p)).records.length; await p.locator('#photos input[multiple]').setInputFiles(files);
  await B.until(async () => (await photos(p)).records.length === was + files.length, 'the photos are saved', 20000); await p.waitForFunction(() => document.querySelectorAll('#photos img').length && [...document.querySelectorAll('#photos img')].every(i => i.complete && i.naturalWidth));
}
export const viewer = p => p.locator('.viewer');
export const openPhoto = async (p, n) => { await p.locator('#photos .photos a').nth(n).click(); await viewer(p).waitFor(); await p.waitForFunction(() => document.querySelector('#stage img')?.naturalWidth); };
export const mark = async (p, kind) => { await button(p, kind).click(); await p.locator(`[data-kind][aria-pressed=true]:text-is("${kind}")`).waitFor(); };
export const closePhoto = async p => { await button(p, 'Close').click(); await p.locator('#photos').waitFor(); };

export const group = (p, what) => p.getByRole('group', { name: `Rating for ${what}:` });
export async function rate(p, what, n) {
  const g = group(p, what), star = g.locator('.stars button').nth(Math.ceil(n) - 1); await star.click(); if (n % 1) { await p.waitForTimeout(150); await star.click(); }
  await g.locator('b', { hasText: new RegExp(`^${Math.floor(n) || ''}${n % 1 ? '½' : ''}$`) }).waitFor();
}
export async function setPrice(p, pick, price, from) { await S.editGig(p, pick, from); await p.getByLabel('Ticket price').fill(price); await S.saveGig(p); }
export async function editNotes(p, text) { await p.getByRole('link', { name: /^(Add|Edit) notes$/ }).click(); await p.locator('#f-text').fill(text); await button(p, 'Save').click(); await p.locator('#photos').waitFor(); }

// Sample C: Sample B, plus ratings, prices, a gig note and three photos.
export async function sampleC(p, { withPhotos = true } = {}) {
  const { PICK } = B; await B.sampleB(p);
  await S.openGig(p, PICK.mar); await rate(p, 'the gig', 4.5); await rate(p, 'Velvet Harbour', 5); await setPrice(p, PICK.mar, '89.90');
  await setPrice(p, PICK.jan18, '150'); await rate(p, 'the gig', 4); await rate(p, 'Night Ferry', 4); await rate(p, 'Velvet Harbour', 4); await rate(p, 'Tin Comets', 3); await editNotes(p, 'Rained all day');
  if (withPhotos) {
    await addPhotos(p, [file('one.jpg', await picture(p, { label: 'Concert' })), file('two.jpg', await picture(p, { width: 700, height: 1000, colours: ['#285', '#eb3'], label: 'Poster' })), file('three.jpg', await picture(p, { width: 1000, height: 500, colours: ['#a4b', '#fa6'], label: 'Ticket' }))]);
    await openPhoto(p, 1); await mark(p, 'Poster'); await closePhoto(p); await p.getByRole('heading', { name: 'Posters' }).waitFor();
    await p.getByRole('link', { name: /^Concert photo 2/ }).click(); await viewer(p).waitFor(); await mark(p, 'Ticket stub'); await closePhoto(p);
  }
  await setPrice(p, PICK.jan19, '0'); await S.openGig(p, PICK.hall); await rate(p, 'the gig', 3); await rate(p, 'Night Ferry', 5); await setPrice(p, PICK.feb, '95', '#/upcoming');
}
// Every saved value on gigs and sets, by name, for comparing two apps.
export async function values(p) {
  const r = await B.records(p), name = (s, id) => r[s].find(x => x.id === id)?.name || '';
  return r.gigs.filter(g => !g.deletedAt).map(g => ({ date: g.date, at: name('festivals', g.festivalId) || name('venues', g.venueId), rating: g.rating, notes: g.notes, price: g.price,
    sets: r.sets.filter(s => s.gigId === g.id && !s.deletedAt).map(s => ({ band: name('bands', s.bandId), rating: s.rating, setlist: s.setlist, link: s.link })).sort((a, b) => a.band < b.band ? -1 : 1) })).sort((a, b) => a.date + a.at < b.date + b.at ? -1 : 1);
}
export const restore = async (p, f) => { await go(p, '#/settings'); await p.locator('main [data-restore]').setInputFiles(f); await S.dialog(p).waitFor(); };
export const saveBackup = async (p, name = 'Save a backup') => { await go(p, '#/settings'); const f = await S.saved(p, () => button(p, name).last().click()); await S.answer(p, 'Backup saved', 'OK'); return S.temp('made.backup', fs.readFileSync(f)); };
