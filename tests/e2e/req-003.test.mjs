// Notes, ratings and photos in a real browser (REQ-003): the builder's own checks. All data and pictures are made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as S from './steps.mjs';
import * as B from './req-002-steps.mjs';
import * as C from './req-003-steps.mjs';
import { here } from '../helpers.mjs';
const { go, button, answer, dialog, viewText } = S, { PICK, until } = B, { group } = C;

const NIGHT = { date: '2026-12-23', venue: 'Rosella Rooms', city: 'Hobart', bands: ['Glass Orchard', 'Copper Finch', 'Tin Comets'] };
const night = async (t, o) => { const s = await S.start(t, o), p = await s.open(); await S.addGig(p, NIGHT); await go(p, '#/home'); return { ...s, p }; };
const noteNow = async (p, text) => { await button(p, 'Add note').click(); await p.locator('#f-text').waitFor(); await p.keyboard.type(text); await button(p, 'Save').click(); await p.locator('.prose').first().waitFor(); };
const notes = async p => (await B.records(p)).gigs.map(g => g.notes || '');
const hash = p => p.evaluate(() => location.hash);
const sampleC = async (t, o) => { const s = await S.start(t), p = await s.open(); await C.sampleC(p, o); return { ...s, p }; };

test('quick notes: two taps with no signal, each on a new line, shown as typed', async t => {
  const { p, context, errors } = await night(t); await p.evaluate(() => navigator.serviceWorker.ready); await S.reload(p); await context.setOffline(true); await S.reload(p);
  await noteNow(p, 'Great <b>sound</b>'); await go(p, '#/home'); await noteNow(p, 'Two encores'); await S.reload(p); assert.equal(await p.locator('.prose').innerText(), 'Great <b>sound</b>\nTwo encores');
  await p.locator('#q').count(); await go(p, '#/search'); await p.locator('#q').fill('two encores'); await p.getByRole('heading', { name: 'Upcoming' }).waitFor(); assert.deepEqual(errors, []);
});
test('Home shows the buttons until noon the next day, for each gig', async t => {
  const { p, context } = await night(t), n = () => button(p, 'Add note').count(); assert.equal(await n(), 1); await S.addGig(p, { ...NIGHT, venue: 'Corner Arcade' }); await go(p, '#/home'); assert.equal(await n(), 2);
  await p.getByRole('region', { name: 'Corner Arcade' }).getByRole('button', { name: 'Add note' }).click(); await p.locator('#f-text').fill('Here'); await button(p, 'Save').click(); await p.getByRole('heading', { name: 'Corner Arcade' }).waitFor(); assert.equal(await p.locator('.prose').innerText(), 'Here'); await go(p, '#/home');
  await context.clock.pauseAt(new Date('2026-12-24T11:59:00+11:00')); await until(async () => /Last night/.test(await viewText(p)), 'the next morning'); assert.equal(await n(), 2); await context.clock.runFor(59000); assert.equal(await n(), 2); await context.clock.runFor(1500); await until(async () => await n() === 0, 'gone at noon', 3000);
});
test('an unfinished note is offered again, and nothing is lost between windows or edits', async t => {
  const { p, open } = await night(t); await button(p, 'Add note').click(); await p.locator('#f-text').fill('Half a tho'); await p.waitForTimeout(200); await p.close();
  const q = await open(), r = await open(); assert.match(await q.locator('#banners').innerText(), /Rosella Rooms[\s\S]*Half a tho/); await button(q, 'Continue').click(); assert.equal(await q.locator('#f-text').inputValue(), 'Half a tho');
  await button(r, 'Add note').click(); await button(r, 'Start a different one').click(); await r.locator('#f-text').fill('From the other window'); await button(q, 'Save').click(); await q.locator('.prose').waitFor(); await button(r, 'Save').click(); await r.locator('.prose').waitFor(); assert.deepEqual(await notes(r), ['Half a tho\nFrom the other window']);
  // An unfinished edit of the gig, and one of its notes, each with a quick note in between.
  await r.close(); await q.getByRole('link', { name: 'Edit', exact: true }).click(); await q.getByLabel('City').fill('Launceston'); await q.waitForTimeout(150); await go(q, '#/home'); await noteNow(q, 'Third'); await q.getByRole('link', { name: 'Edit', exact: true }).click(); await button(q, 'Continue').first().click(); await S.saveGig(q); assert.equal(await dialog(q).count(), 0); assert.match(await viewText(q), /Launceston[\s\S]*Third/);
  await q.getByRole('link', { name: 'Edit notes' }).click(); await q.locator('#f-text').fill('Rewritten'); await q.waitForTimeout(150); await go(q, '#/home'); await noteNow(q, 'Fourth'); await q.getByRole('link', { name: 'Edit notes' }).click(); await button(q, 'Continue').first().click(); await button(q, 'Save').click(); await q.locator('.prose').waitFor(); assert.deepEqual(await notes(q), ['Rewritten\nFourth']);
});

test('ratings: tap, tap again for the half, clear, and not before the day', async t => {
  const { p, errors } = await night(t); await S.openGig(p, 'Glass Orchard', '#/upcoming'); await C.rate(p, 'the gig', 4); await C.rate(p, 'Copper Finch', 3.5); await S.reload(p);
  const read = what => group(p, what).locator('b').innerText(); assert.deepEqual([await read('the gig'), await read('Copper Finch'), await read('Glass Orchard'), await read('Tin Comets')], ['4', '3½', 'Not rated', 'Not rated']);
  await group(p, 'the gig').getByRole('button', { name: /^Clear/ }).click(); await until(async () => await read('the gig') === 'Not rated', 'cleared'); assert.ok((await B.records(p)).gigs.every(g => !('rating' in g)));
  // As fast as a finger can go, without waiting for the first tap to be saved.
  await group(p, 'Tin Comets').locator('.stars button').nth(3).dblclick(); await until(async () => await read('Tin Comets') === '3½', 'a fast double tap');
  await S.addGig(p, { ...NIGHT, date: '2026-12-24' }); assert.equal(await p.locator('.stars').count(), 0); assert.match(await viewText(p), /rate it from the day/); assert.deepEqual(errors, []);
});
test('ratings with a keyboard, a screen reader and a narrow screen', async t => {
  const { p } = await night(t); await p.setViewportSize({ width: 320, height: 700 }); await S.openGig(p, 'Glass Orchard', '#/upcoming');
  for (const b of await p.locator('.stars button').all()) { const x = await b.boundingBox(); assert.ok(x.width >= 44 && x.height >= 44 && x.x >= 0 && x.x + x.width <= 320, JSON.stringify(x)); } assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= 320));
  const g = group(p, 'Glass Orchard'); await g.getByRole('button', { name: '4 stars' }).focus(); await p.keyboard.press('Enter'); await g.getByRole('button', { name: 'Change to 3½ stars' }).waitFor(); await p.waitForFunction(() => document.activeElement.getAttribute('aria-label') === 'Change to 3½ stars'); await p.keyboard.press('Enter');
  await p.getByRole('group', { name: 'Rating for Glass Orchard: 3½ stars' }).waitFor(); await until(async () => await p.locator('#say').innerText() === 'Glass Orchard: 3½ stars', 'read out');
});

test('stats: top rated, averages and ticket prices; a price and setlist on the form', async t => {
  const { p, errors } = await sampleC(t, { withPhotos: false }), rows = async h => (await S.section(p, h).locator('li').allInnerTexts()).map(x => x.replace(/\s+/g, ' ').trim()); await go(p, '#/stats');
  assert.deepEqual(await rows('Top rated bands'), ['Night Ferry 2 ratings ★ 4½', 'Velvet Harbour 2 ratings ★ 4½', 'Tin Comets 1 rating ★ 3']); assert.deepEqual((await rows('Top rated gigs')).map(x => x.match(/\d+ \w+ \d{4}/)[0]), ['14 Mar 2019', '18 Jan 2020', '2 Jul 2022']);
  const cost = await S.section(p, 'Ticket prices').innerText(); assert.match(cost, /\$239\.90 spent across 3 gigs with a price/); assert.match(cost, /2020\s+\$150\.00\s+2\s+2019\s+\$89\.90\s+1/); await B.openBand(p, 'Velvet Harbour'); assert.match(await viewText(p), /★ 4½ average from 2 ratings/);
  await S.editGig(p, PICK.mar); for (const bad of ['-5', 'lots']) { await p.getByLabel('Ticket price').fill(bad); await button(p, 'Save gig').click(); await p.locator('#form-error', { hasText: 'ticket price as a number' }).waitFor(); } await p.getByLabel('Ticket price').fill('$45');
  assert.equal(await p.locator('#f-bands-1-setlist').isVisible(), false); await p.locator('details.setlist summary').nth(1).click(); await p.locator('#f-bands-1-setlist').fill('One\nTwo\nPaper Moon\nFour\nFive'); await p.locator('#f-bands-1-link').fill('javascript:alert(1)'); await button(p, 'Save gig').click(); await p.locator('#form-error', { hasText: 'web link' }).waitFor();
  await p.locator('#f-bands-1-link').fill('https://www.setlist.fm/made-up'); await S.saveGig(p); assert.match(await viewText(p), /\$45\.00/); const li = p.locator('.bands li'); assert.equal(await li.locator('details').count(), 1); await li.locator('summary').click(); assert.match(await li.nth(1).innerText(), /Paper Lanterns[\s\S]*One\nTwo\nPaper Moon\nFour\nFive/); assert.equal(await li.locator('a.out').getAttribute('href'), 'https://www.setlist.fm/made-up');
  await go(p, '#/search'); await p.locator('#q').fill('paper moon'); assert.match(await viewText(p), /14 Mar 2019/); await p.locator('#q').fill('rained'); assert.match(await viewText(p), /18 Jan 2020/); assert.deepEqual(errors, []);
});

test('photos: added with no signal, seen full screen, swiped, marked, copied, deleted and restored', async t => {
  const { p, context, errors } = await night(t), sent = []; context.on('request', r => { if (!/^(blob|data):|localhost/.test(r.url())) sent.push(r.url()); }); await p.evaluate(() => navigator.serviceWorker.ready); await S.reload(p); await context.setOffline(true);
  await button(p, 'Add photo').click(); const camera = dialog(p).locator('input[capture=environment]'); assert.equal(await camera.getAttribute('accept'), 'image/*'); await dialog(p).locator('input[multiple]').setInputFiles(await C.pictures(p, 3)); await p.locator('#photos img').nth(2).waitFor(); await S.reload(p); await p.waitForFunction(() => [...document.querySelectorAll('#photos img')].filter(i => i.naturalWidth).length === 3);
  await C.openPhoto(p, 0); assert.match(await p.locator('.viewer h1').innerText(), /1 of 3/); await button(p, 'Next photo').click(); await p.locator('.viewer h1', { hasText: '2 of 3' }).waitFor(); assert.equal(await p.evaluate(() => document.activeElement.dataset.step), '1');
  const swipe = async dx => { await p.mouse.move(190, 400); await p.mouse.down(); await p.mouse.move(190 + dx / 2, 402); await p.mouse.move(190 + dx, 404); await p.mouse.up(); }; await swipe(-120); await p.locator('.viewer h1', { hasText: '3 of 3' }).waitFor(); await p.keyboard.press('ArrowLeft'); await p.locator('.viewer h1', { hasText: '2 of 3' }).waitFor();
  await button(p, 'Zoom in').click(); assert.match(await p.locator('#stage img').evaluate(i => i.style.transform), /scale\(2\.5\)/); await swipe(-60); await p.locator('.viewer h1', { hasText: '2 of 3' }).waitFor(); assert.match(await p.locator('#stage img').evaluate(i => i.style.transform), /translate\(-60px/); await button(p, 'Zoom out').click();
  await C.mark(p, 'Ticket stub'); assert.match(await p.locator('.viewer h1').innerText(), /Ticket stub\s+3 of 3/); const [d] = await Promise.all([p.waitForEvent('download'), button(p, 'Save a copy').click()]), had = await C.photos(p); assert.equal(d.suggestedFilename(), 'rosella-rooms-2026-12-23-ticket-stub-1.jpg'); assert.equal(fs.statSync(await d.path()).size, had.stored[had.records.find(x => x.kind === 'ticket').id].size);
  await p.goBack(); await p.locator('#photos h3', { hasText: 'Ticket stubs' }).waitFor(); assert.match(await hash(p), /#\/gig\//);
  await C.openPhoto(p, 0); await button(p, 'Delete').click(); await answer(p, 'Delete this photo?', 'Delete'); await p.locator('#photos').waitFor(); assert.equal(await p.locator('#photos img').count(), 2); await go(p, '#/deleted'); await p.getByRole('button', { name: /^Restore Concert/ }).click(); await p.getByText('Nothing here.').waitFor(); assert.equal(await C.count(p), 3);
  await go(p, '#/upcoming'); await p.locator('.list a').first().click(); await C.openPhoto(p, 2); await button(p, 'Delete').click(); await answer(p, 'Delete this photo?', 'Delete for good'); await answer(p, 'Delete this photo for good?', 'Delete for good'); await p.locator('#photos').waitFor(); assert.equal((await C.photos(p)).keys.length, 2); assert.deepEqual([sent, errors], [[], []]);
});
test('photos: the app\'s copy is the right way up, smaller, and holds no place', async t => {
  const { p } = await night(t); await S.openGig(p, 'Glass Orchard', '#/upcoming'); const sideways = C.withDetails(await C.picture(p, { width: 3000, height: 4000 })); assert.ok(sideways.includes('MADE-UP-PLACE')); await C.addPhotos(p, [C.file('big.jpg', sideways), C.file('small.jpg', await C.picture(p, { width: 800, height: 600 }))]);
  const { records, stored } = await C.photos(p), [big, small] = records.sort((a, b) => a.seq - b.seq).map(r => stored[r.id]); assert.deepEqual([big.width, big.height, big.place, small.width, small.height], [2048, 1536, false, 800, 600]);
  // Left half red as stored, so red is at the top once turned a quarter clockwise.
  assert.deepEqual(await p.locator('#photos img').first().evaluate(i => { const c = document.createElement('canvas'); c.width = 4; c.height = 4; const x = c.getContext('2d'); x.drawImage(i, 0, 0, 4, 4); const at = (a, b) => { const d = x.getImageData(a, b, 1, 1).data; return d[0] > d[2] ? 'red' : 'blue'; }; return [at(0, 0), at(3, 0), at(0, 3), at(3, 3)]; }), ['red', 'red', 'blue', 'blue']);
});
test('photos: other files are refused by name, and full storage keeps what fitted', async t => {
  const { p } = await night(t); await S.openGig(p, 'Glass Orchard', '#/upcoming'); const [a, b] = await C.pictures(p, 2), input = p.locator('#photos input[multiple]');
  await input.setInputFiles([a, C.file('clip.mp4', Buffer.from('not really'), 'video/mp4'), b, C.file('list.txt', Buffer.from('hello'), 'text/plain')]); const text = await answer(p, "2 files weren't added", 'OK'); assert.match(text, /clip\.mp4 is a video/); assert.match(text, /list\.txt isn't a picture/); assert.equal(await C.count(p), 2);
  await p.evaluate(() => { const put = IDBObjectStore.prototype.put; let n = 0; IDBObjectStore.prototype.put = function (...x) { if (this.name === 'pictures' && ++n > 2) throw new DOMException('simulated', 'QuotaExceededError'); return put.apply(this, x); }; });
  await input.setInputFiles(await C.pictures(p, 5)); assert.match(await answer(p, "3 files weren't added", 'OK'), /3 photos weren't added, because this phone's storage is full[\s\S]*2 photos were added/); const x = await C.photos(p); assert.deepEqual([x.records.length, x.keys.length], [4, 4]); assert.equal(await p.locator('#photos img').count(), 4);
});

test('backup: with and without photos, damage, and restoring over other data', async t => {
  const { p, phone, errors } = await sampleC(t); await S.openGig(p, PICK.jan18); await C.addPhotos(p, await C.pictures(p, 1)); await C.openPhoto(p, 1); await button(p, 'Delete').click(); await answer(p, 'Delete this photo?', 'Delete'); await p.locator('#photos').waitFor();
  const small = await C.saveBackup(p, 'Save without photos'), full = await C.saveBackup(p), mine = [await B.records(p), await C.photos(p)], q = await (await phone()).open();
  await C.restore(q, full); await answer(q, 'Restore this backup?', 'Restore'); await q.locator('.tiles').waitFor(); assert.deepEqual([await B.records(q), await C.photos(q)], mine); await S.reload(q); await S.openGig(q, PICK.jan18); await q.waitForFunction(() => [...document.querySelectorAll('#photos img')].filter(i => i.naturalWidth).length === 3);
  const r = await (await phone()).open(); await C.restore(r, small); assert.match(await answer(r, 'Restore this backup?', 'Restore'), /made without photos, so its 4 photos won't come back/); await r.locator('.tiles').waitFor(); assert.match(await r.locator('#toast').innerText(), /without photos/); assert.deepEqual(await B.records(r), mine[0]); assert.deepEqual((await C.photos(r)).keys, []);
  await S.addGig(p, NIGHT); await C.addPhotos(p, await C.pictures(p, 1)); await C.restore(p, small); assert.match(await answer(p, 'Restore this backup?', 'Restore without a backup'), /3 will be kept and 1 removed/); await p.waitForFunction(() => location.hash === '#/home'); assert.deepEqual([await B.records(p), await C.photos(p)], mine);
  const bytes = fs.readFileSync(full), hurt = Buffer.from(bytes); hurt[hurt.length - 9] ^= 1; const before = [await B.records(r), await C.photos(r)];
  for (const [name, bad] of [['cut.backup', bytes.subarray(0, -500)], ['records.backup', Buffer.from(bytes.toString('latin1').replace('Rained', 'Drained').replace('all day', 'al day'), 'latin1')]]) { await C.restore(r, S.temp(name, bad)); assert.match(await answer(r, "That backup can't be restored", 'OK'), /damaged/); } assert.deepEqual([await B.records(r), await C.photos(r)], before);
  await C.restore(r, S.temp('hurt.backup', hurt)); await answer(r, "1 photo can't be read", 'Restore everything else'); await answer(r, 'Restore this backup?', 'Restore without a backup'); await r.waitForFunction(() => location.hash === '#/home'); assert.equal((await C.photos(r)).keys.length, 3); assert.deepEqual(errors, []);
});
test('the reminder comes with the twentieth photo, and only a full backup clears it', async t => {
  const { p } = await night(t), due = async () => { await go(p, '#/home'); return await p.getByRole('region', { name: 'Backup reminder' }).count() > 0; }; await C.saveBackup(p); await S.openGig(p, 'Glass Orchard', '#/upcoming'); await C.addPhotos(p, await C.pictures(p, 19, { width: 200, height: 100 })); assert.equal(await due(), false);
  await S.openGig(p, 'Glass Orchard', '#/upcoming'); await C.addPhotos(p, await C.pictures(p, 1)); assert.equal(await due(), true); assert.match(await p.locator('#banners').innerText(), /20 photos added since your last backup/); await C.saveBackup(p, 'Save without photos'); assert.equal(await due(), true); await C.saveBackup(p); assert.equal(await due(), false);
});
test('replacing or erasing everything says how many photos go, and none is left', async t => {
  const { p } = await sampleC(t); await S.preview(p, S.SAMPLE); await button(p, 'Replace everything').first().click(); await p.locator('[data-confirm-import]').click(); assert.match(await answer(p, 'Replace everything?', 'Cancel'), /3 photos will be lost/); assert.equal((await C.photos(p)).keys.length, 3);
  await go(p, '#/settings'); assert.match(await p.locator('#photo-space').innerText(), /^3 photos, using \d+ KB/); await button(p, 'Erase everything in Gigzilla').click(); assert.match(await answer(p, 'Erase everything?', 'Erase without a backup'), /3 photos will be lost/); await p.locator('.welcome').waitFor(); assert.deepEqual((await C.photos(p)).keys, []);
});
test('spreadsheet: edits to the new columns, through a real file', async t => {
  const { p, phone, errors } = await sampleC(t, { withPhotos: false }), file = await S.export_(p), q = await (await phone()).open(); await S.importFile(q, file); assert.deepEqual(await C.values(q), await C.values(p));
  const edit = await S.edited(file, s => { S.at(s, '2022-07-02', 'Night Ferry')[13] = 2; S.at(s, '2020-01-18', 'Night Ferry')[12] = 6; S.at(s, '2019-03-14', 'Paper Lanterns')[15] = 95; }), n = await S.preview(p, edit); assert.deepEqual([n.new, n.changed, n.removed, n.skipped], ['0', '2', '0', '1']); assert.match(await S.section(p, /^Changed in/).innerText(), /Ticket price: \$89\.90 → \$95\.00[\s\S]*Band rating: 5 stars → 2 stars|Band rating: 5 stars → 2 stars[\s\S]*Ticket price: \$89\.90 → \$95\.00/); assert.match(await S.fold(p, 'Skipped'), /gig rating can't be used[\s\S]*6/); await S.confirm(p); assert.deepEqual(errors, []);
});

// The database exactly as the REQ-006 version left it.
async function oldPhone(t) {
  const s = await S.start(t), p = await s.context.newPage(); await p.goto(`${s.site.origin}/gigzilla/manifest.webmanifest`);
  await p.evaluate(d => new Promise((ok, no) => { const r = indexedDB.open('gig-diary', d.version); r.onerror = () => no(r.error); r.onupgradeneeded = () => { for (const [n, l] of Object.entries(d.stores)) { const st = r.result.createObjectStore(n, n === 'meta' ? undefined : { keyPath: n === 'drafts' ? 'key' : 'id' }); for (const [k, v] of l) n === 'meta' ? st.put(v, k) : st.put(v); } }; r.onsuccess = () => { r.result.close(); ok(); }; }), JSON.parse(fs.readFileSync(here('./fixtures/req-006/database.json'), 'utf8')));
  const before = await B.records(p); assert.equal(before.gigs.length, 6); return { ...s, p, before };
}
test('updating from the REQ-006 version keeps everything, and a failed update changes nothing', async t => {
  const { p, context, site, open, before, errors } = await oldPhone(t), q = await context.newPage(); await q.addInitScript(() => { const make = IDBDatabase.prototype.createObjectStore; IDBDatabase.prototype.createObjectStore = function (n, ...a) { if (n === 'pictures') throw new Error('simulated'); return make.call(this, n, ...a); }; });
  await q.goto(`${site.origin}/gigzilla/`); await q.getByText(/didn't finish[\s\S]*Nothing was changed/).waitFor(); await q.close(); assert.equal(await p.evaluate(async () => (await indexedDB.databases()).find(d => d.name === 'gig-diary').version), 2); assert.deepEqual(await B.records(p), before); await p.close();
  const r = await open(); assert.deepEqual(await B.records(r), before); await button(r, 'Continue').click(); assert.equal(await r.getByLabel('Notes').nth(1).inputValue(), 'Half typed'); assert.equal(await r.getByLabel('Who came?').inputValue(), 'Jor'); await r.getByLabel('Who came?').fill(''); await S.saveGig(r); assert.equal(await dialog(r).count(), 0); assert.match(await viewText(r), /Half typed/); assert.deepEqual(errors, []);
});

test('500 photos: Home reads none, a gig reads its own, and a backup saves and restores', async t => {
  const { open, phone, errors } = await S.start(t, { now: null }), p = await open(); await S.importFile(p, S.SAMPLE); const byDate = d => S.openGig(p, d);
  await p.evaluate(async () => {
    const db = await new Promise(ok => { const r = indexedDB.open('gig-diary'); r.onsuccess = () => ok(r.result); }), gigs = await new Promise(ok => { const r = db.transaction('gigs').objectStore('gigs').getAll(); r.onsuccess = () => ok(r.result); }), first = gigs.find(g => g.date === '2019-03-14').id, rest = gigs.find(g => g.date === '2020-01-18').id;
    const c = document.createElement('canvas'); c.width = 64; c.height = 48; const x = c.getContext('2d');
    for (let i = 0; i < 500; i++) {
      x.fillStyle = `hsl(${i} 70% 50%)`; x.fillRect(0, 0, 64, 48); const blob = await new Promise(r => c.toBlob(r, 'image/jpeg')), noise = new Uint8Array(500000 - blob.size); for (let k = 0; k < noise.length; k += 65536) crypto.getRandomValues(noise.subarray(k, k + 65536));
      const pic = new Blob([blob, noise], { type: 'image/jpeg' }), check = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await pic.arrayBuffer()))].map(b => b.toString(16).padStart(2, '0')).join(''), tx = db.transaction(['photos', 'pictures'], 'readwrite');
      tx.objectStore('photos').put({ id: `made-${i}`, gigId: i < 4 ? first : rest, kind: 'concert', seq: i + 1, type: 'image/jpeg', size: pic.size, check, width: 64, height: 48, createdAt: '2026-12-23T00:00:00Z' }); tx.objectStore('pictures').put(pic, `made-${i}`); await new Promise((ok, no) => { tx.oncomplete = ok; tx.onabort = () => no(tx.error); });
    }
    db.close();
  });
  await p.addInitScript(() => { window.read = []; const get = IDBObjectStore.prototype.get; IDBObjectStore.prototype.get = function (k) { if (this.name === 'pictures') window.read.push(k); return get.call(this, k); }; });
  const from = Date.now(); await S.reload(p); await go(p, '#/home'); await p.locator('.tiles').waitFor(); assert.ok(Date.now() - from < 5000); assert.deepEqual(await p.evaluate(() => window.read), []); await byDate(PICK.mar); await p.waitForFunction(() => [...document.querySelectorAll('#photos img')].filter(i => i.naturalWidth).length === 4); assert.deepEqual(await p.evaluate(() => window.read.sort()), ['made-0', 'made-1', 'made-2', 'made-3']);
  await go(p, '#/settings'); assert.equal(await p.locator('#photo-space').innerText(), '500 photos, using 250 MB.'); assert.match(await p.locator('#size-full').innerText(), /about 250 MB/);
  const file = await C.saveBackup(p); assert.ok(fs.statSync(file).size > 250e6); const q = await (await phone({ at: null })).open(); await go(q, '#/settings'); await q.locator('main [data-restore]').setInputFiles(file); await dialog(q).waitFor({ timeout: 90000 }); assert.match(await dialog(q).innerText(), /500 photos/); await button(dialog(q), 'Restore').click(); await q.locator('.tiles').waitFor({ timeout: 90000 });
  const a = await C.photos(p), b = await C.photos(q); assert.equal(b.keys.length, 500); assert.deepEqual(b, a); assert.deepEqual(errors, []); fs.rmSync(file);
});

test("Stats shows its sections in Andy's order, then the rest", async t => {
  const { p } = await sampleC(t, { withPhotos: false }); await go(p, '#/stats');
  assert.deepEqual(await p.locator('#view section h2').allTextContents(), ['Genres', 'Gig types', 'Top venues', 'Top rated bands', 'Friends', 'Festivals', 'Top rated gigs', 'Biggest days', 'Ticket prices',
    'Longest spans', 'New bands per year', 'Band milestones', 'Busiest months', 'Days of the week', 'Streaks and gaps']);
});
