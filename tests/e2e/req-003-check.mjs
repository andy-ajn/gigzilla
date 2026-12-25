// More steps for the REQ-003 acceptance tests (req-003-ac-*.test.mjs). Pictures are generated, and what is stored is read
// straight from the database, without the app's own code.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import * as S from './steps.mjs';
import * as B from './req-002-steps.mjs';
import * as C from './req-003-steps.mjs';
import { here } from '../helpers.mjs';
const { button } = S;

export const NIGHT = { date: '2026-12-23', venue: 'Rosella Rooms', city: 'Hobart', bands: ['Glass Orchard', 'Copper Finch', 'Tin Comets'] };
export const phoneWithGig = async (t, o) => { const s = await S.start(t, o), p = await s.open(); await S.addGig(p, NIGHT); return { ...s, p }; };
export const phoneWithSampleC = async (t, o) => { const s = await S.start(t), p = await s.open(); await C.sampleC(p, o); return { ...s, p }; };
export const line = s => s.replace(/\s+/g, ' ').trim();
export const fixture = (v, name) => here(`./fixtures/req-${v}/${name}`);
// After this, the app opens with no signal at all.
export async function goOffline(p, context) { await p.evaluate(() => navigator.serviceWorker.ready); await S.reload(p); await context.setOffline(true); await S.reload(p); }
// Closing the app and opening it again.
export async function restart(p, open, hash) { await p.close(); return open(hash); }
// Every request that leaves the app's own address, whatever page or worker made it.
export function outside(context, site) { const sent = []; context.on('request', r => { if (!/^(blob|data):/.test(r.url()) && !r.url().startsWith(site.origin)) sent.push(r.url()); }); return sent; }

// A picture with a different colour in each corner: top left, top right, bottom left, bottom right.
export const CORNERS = ['red', 'green', 'blue', 'white'];
export const corners = async (p, width, height, order = CORNERS, type = 'image/jpeg') => Buffer.from(await p.evaluate(async ([w, h, o, type]) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  o.forEach((k, i) => { x.fillStyle = { red: '#d00', green: '#0a0', blue: '#00d', white: '#fff' }[k]; x.fillRect(i % 2 * w / 2, (i >> 1) * h / 2, w / 2, h / 2); });
  const b = new Uint8Array(await (await new Promise(r => c.toBlob(r, type, 0.92))).arrayBuffer()); let s = ''; for (const n of b) s += String.fromCharCode(n); return btoa(s);
}, [width, height, order, type]), 'base64');
// The colours in the corners of a picture on screen, in the same order.
export const cornersOf = img => img.evaluate(async i => {
  await i.decode(); const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const x = c.getContext('2d'); x.drawImage(i, 0, 0);
  return [[0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]].map(([a, b]) => { const [r, g, bl] = x.getImageData(a * c.width | 0, b * c.height | 0, 1, 1).data; return r > 128 && g > 128 && bl > 128 ? 'white' : r > 128 ? 'red' : g > 128 ? 'green' : 'blue'; });
});

// The photos' details and a check code of each stored picture's bytes, and the pictures themselves if asked for.
export async function stored(p, { bytes = false } = {}) {
  const x = await p.evaluate(async bytes => {
    const db = await new Promise(ok => { const r = indexedDB.open('gig-diary'); r.onsuccess = () => ok(r.result); }), get = r => new Promise(ok => { r.onsuccess = () => ok(r.result); });
    const records = await get(db.transaction('photos').objectStore('photos').getAll()), keys = await get(db.transaction('pictures').objectStore('pictures').getAllKeys()), pictures = {}, whole = {};
    for (const k of keys) {
      const b = new Uint8Array(await (await get(db.transaction('pictures').objectStore('pictures').get(k))).arrayBuffer());
      pictures[k] = [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(n => n.toString(16).padStart(2, '0')).join('');
      if (bytes) { let s = ''; for (let i = 0; i < b.length; i += 9000) s += String.fromCharCode(...b.subarray(i, i + 9000)); whole[k] = btoa(s); }
    }
    db.close(); return { records, keys, pictures, whole };
  }, bytes);
  assert.deepEqual(x.records.map(r => r.id).sort(), [...x.keys].sort(), 'every photo has a picture, and every picture a photo');
  x.whole = Object.fromEntries(Object.entries(x.whole).map(([k, v]) => [k, Buffer.from(v, 'base64')])); return x;
}
export const everything = async p => { const { records, pictures } = await stored(p); return { ...await B.records(p), photos: records, pictures }; };
export const sha = b => crypto.createHash('sha256').update(b).digest('hex');
export const fileSha = f => sha(fs.readFileSync(f));
// Each group of photos on a gig's page, with how many are in it and have loaded.
export const groups = p => p.locator('#photos').evaluate(async s => {
  const out = {}; let title; for (const x of s.children) { if (x.tagName === 'H3') title = x.textContent; if (x.matches('.photos')) out[title] = [...x.querySelectorAll('img')].filter(i => i.complete && i.naturalWidth).length; } return out;
});
export const loaded = (p, n) => p.waitForFunction(n => [...document.querySelectorAll('#photos img')].filter(i => i.complete && i.naturalWidth).length === n, n);
export const add = async (p, files, n = files.length) => { const was = await p.locator('#photos .photos img').count(); await p.locator('#photos input[multiple]').setInputFiles(files); await loaded(p, was + n); };
export const removePhoto = async (p, n, how = 'Delete') => {
  await C.openPhoto(p, n); await button(p, 'Delete').click(); const said = await S.answer(p, 'Delete this photo?', how);
  if (how !== 'Delete') await S.answer(p, 'Delete this photo for good?', how); await p.locator('#photos').waitFor(); return said;
};
export const restoreBackup = async (p, file, choice) => { await C.restore(p, file); const said = await S.answer(p, 'Restore this backup?', choice); await p.waitForFunction(() => !document.querySelector('dialog[open]') && /^Restored/.test(document.querySelector('#toast').textContent)); return line(said); };

// Adds n pictures of about 0.5 MB each through the app's own file button.
export async function addMany(p, n, from = 0) {
  await p.evaluate(async ([n, from]) => {
    const c = document.createElement('canvas'); c.width = 1000; c.height = 750; const x = c.getContext('2d'), d = new DataTransfer(), noise = x.createImageData(1000, 750), px = new Uint32Array(noise.data.buffer);
    for (let i = 0; i < px.length; i++) px[i] = 0xFF000000 | Math.random() * 0xFFFFFF; x.putImageData(noise, 0, 0);
    for (let i = from; i < from + n; i++) { x.fillStyle = `hsl(${i * 7} 80% 50%)`; x.fillRect(0, 0, 500, 100); x.fillStyle = '#000'; x.font = '80px sans-serif'; x.fillText(i, 20, 80); d.items.add(new File([await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85))], `made-${i}.jpg`, { type: 'image/jpeg' })); }
    const input = document.querySelector('#photos input[multiple]'); input.files = d.files; input.dispatchEvent(new Event('change', { bubbles: true }));
  }, [n, from]);
  await p.locator('#toast', { hasText: `${n} photos added` }).waitFor({ timeout: 240000 });
}
