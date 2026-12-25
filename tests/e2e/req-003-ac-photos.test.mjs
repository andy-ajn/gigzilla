// REQ-003 acceptance tests, AC8 to AC13: photos. All pictures are generated.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as S from './steps.mjs';
import * as B from './req-002-steps.mjs';
import * as C from './req-003-steps.mjs';
import * as K from './req-003-check.mjs';
const { go, button, viewText } = S, { PICK, until } = B, { corners, cornersOf, stored } = K;
const heading = (p, x) => p.locator('.viewer h1', { hasText: x }).waitFor(), stage = p => p.locator('#stage img');
const TURNED = [['red', 'green', 'blue', 'white'], ['green', 'white', 'red', 'blue'], ['white', 'blue', 'green', 'red']];       // three pictures that can be told apart
const three = p => Promise.all(TURNED.map(async (o, i) => C.file(`pic-${i + 1}.jpg`, await corners(p, 900, 600, o))));
const deletedPage = async p => (await viewText(p, '#/deleted')).replace(/\s+/g, ' ');

test('ac8_photosWithNoSignal_groupedAndFullScreen', async t => {
  const { p, context, open, errors } = await K.phoneWithGig(t); await K.goOffline(p, context); await S.openGig(p, 'Glass Orchard', '#/upcoming'); await K.add(p, await three(p));
  await C.openPhoto(p, 1); await C.mark(p, 'Ticket stub'); const q = await K.restart(p, open); await S.openGig(q, 'Glass Orchard', '#/upcoming'); await K.loaded(q, 3); assert.deepEqual(await K.groups(q), { Concert: 2, 'Ticket stubs': 1 });
  const thumbs = q.locator('#photos .photos img'); assert.deepEqual([await cornersOf(thumbs.nth(0)), await cornersOf(thumbs.nth(1)), await cornersOf(thumbs.nth(2))], [TURNED[0], TURNED[2], TURNED[1]]);       // in the order added, within each kind
  for (const [i, o] of [TURNED[0], TURNED[2], TURNED[1]].entries()) {
    await C.openPhoto(q, i); assert.deepEqual(await cornersOf(stage(q)), o); const b = await q.locator('.viewer').boundingBox(); assert.deepEqual([b.x, b.y, b.width, b.height].map(Math.round), [0, 0, 384, 832]); assert.ok((await stage(q).boundingBox()).width > 370);
    await C.closePhoto(q);
  }
  await C.openPhoto(q, 0); await button(q, 'Next photo').tap(); await heading(q, '2 of 3'); await q.waitForFunction(() => document.querySelector('#stage img')?.naturalWidth); assert.deepEqual(await cornersOf(stage(q)), TURNED[2]);
  const swipe = async dx => { await q.mouse.move(190, 400); await q.mouse.down(); await q.mouse.move(190 + dx, 402, { steps: 4 }); await q.mouse.up(); }; await swipe(-130); await heading(q, '3 of 3'); await swipe(130); await heading(q, '2 of 3');
  await button(q, 'Zoom in').tap(); assert.ok((await stage(q).boundingBox()).width > 700); await button(q, 'Zoom out').tap();
  await C.mark(q, 'Poster'); const [d] = await Promise.all([q.waitForEvent('download'), button(q, 'Save a copy').tap()]), had = await stored(q); assert.match(d.suggestedFilename(), /\.jpg$/); assert.equal(K.fileSha(await d.path()), had.pictures[had.records.find(r => r.kind === 'poster').id]);
  await C.closePhoto(q); await K.loaded(q, 3); assert.deepEqual(await K.groups(q), { Concert: 1, Posters: 1, 'Ticket stubs': 1 }); assert.deepEqual(errors, []);
});
test('ac8_takePhotoAsksForTheCamera', async t => {
  const { p } = await K.phoneWithGig(t), pick = async (where, name) => { const [f] = await Promise.all([p.waitForEvent('filechooser'), where.locator('label', { hasText: name }).tap()]); return [f, await f.element().evaluate(i => [i.getAttribute('capture') || '', i.accept, i.multiple])]; };
  assert.deepEqual((await pick(p.locator('#photos'), 'Choose photos'))[1], ['', 'image/*', true]); const [camera, how] = await pick(p.locator('#photos'), 'Take photo'); assert.deepEqual(how, ['environment', 'image/*', false]); await camera.setFiles((await three(p))[0]); await K.loaded(p, 1);
  // The same two from Home's Add photo button.
  await go(p, '#/home'); await button(p, 'Add photo').tap(); const [again, same] = await pick(S.dialog(p), 'Take photo'); assert.deepEqual(same, ['environment', 'image/*', false]); await again.setFiles((await three(p))[1]); await K.loaded(p, 2);
  await S.openGig(p, 'Glass Orchard', '#/upcoming'); await K.loaded(p, 2);
});

test('ac9_smallerRightWayUpAndWithNoLocation', async t => {
  const { p } = await K.phoneWithGig(t), upright = await corners(p, 3000, 4000), sideways = C.withDetails(upright); assert.ok(sideways.includes('Exif') && sideways.includes('MADE-UP-PLACE'));
  // Stored 3,000 wide and 4,000 high, with a note to turn it a quarter clockwise: 4,000 by 3,000 to look at.
  assert.deepEqual(await p.evaluate(async s => { const b = await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${s}`).catch(() => null))?.blob() ?? new Blob([Uint8Array.from(atob(s), c => c.charCodeAt(0))], { type: 'image/jpeg' })); return [b.width, b.height]; }, sideways.toString('base64')), [4000, 3000]);
  await K.add(p, [C.file('big.jpg', sideways), C.file('small.jpg', C.withDetails(await corners(p, 600, 800))), C.file('small.png', await corners(p, 600, 800, undefined, 'image/png'), 'image/png')]);
  const size = i => p.locator('#photos .photos img').nth(i).evaluate(x => [x.naturalWidth, x.naturalHeight]); assert.deepEqual([await size(0), await size(1), await size(2)], [[2048, 1536], [800, 600], [600, 800]]);
  assert.deepEqual(await cornersOf(p.locator('#photos .photos img').first()), ['blue', 'red', 'white', 'green']);       // a quarter turn clockwise
  const { whole } = await stored(p, { bytes: true }); assert.equal(Object.keys(whole).length, 3); for (const b of Object.values(whole)) for (const x of ['Exif', 'MADE-UP-PLACE', 'http://ns.adobe.com/xap']) assert.equal(b.includes(x), false, x);
});

test('ac10_otherFilesAreNamedAndExplained', async t => {
  const { p } = await K.phoneWithGig(t), [a, b] = await three(p); await p.locator('#photos input[multiple]').setInputFiles([a, C.file('encore.mp4', Buffer.from('00000018667479706d703432', 'hex'), 'video/mp4'), C.file('songs.pdf', Buffer.from('%PDF-1.4 made up'), 'application/pdf'), b]);
  const d = S.dialog(p); await d.waitFor(); const items = await d.locator('li').allInnerTexts(); assert.equal(items.length, 2); assert.match(items[0], /encore\.mp4 is a video/); assert.match(items[1], /songs\.pdf isn't a picture/); assert.doesNotMatch(await d.innerText(), /pic-\d/); await button(d, 'OK').click();
  await K.loaded(p, 2); assert.equal((await stored(p)).keys.length, 2);
});

test('ac11_aDeletedPhotoCanBeRestoredForThirtyDays', async t => {
  const { p, context } = await K.phoneWithSampleC(t), all = await stored(p); await S.openGig(p, PICK.jan18); await K.loaded(p, 3); await K.removePhoto(p, 1); assert.deepEqual(await K.groups(p), { Concert: 1, 'Ticket stubs': 1 }); assert.match(await deletedPage(p), /Poster.*Saltbush Festival.*30 days left/);
  await context.clock.pauseAt(new Date('2027-01-21T12:00:00+11:00')); await context.clock.resume(); await S.reload(p); assert.match(await deletedPage(p), /Poster.*1 day left/); await p.getByRole('button', { name: /^Restore Poster/ }).click(); await p.getByText('Nothing here.').waitFor(); assert.deepEqual((await stored(p)).pictures, all.pictures);
  await S.openGig(p, PICK.jan18); await K.loaded(p, 3); assert.deepEqual(await K.groups(p), { Concert: 1, Posters: 1, 'Ticket stubs': 1 });
  await K.removePhoto(p, 1); await context.clock.pauseAt(new Date('2027-02-21T12:00:00+11:00')); await context.clock.resume(); await S.reload(p); assert.match(await deletedPage(p), /Nothing here/); assert.equal((await stored(p)).keys.length, 2);       // 31 days: the picture itself has gone too
});
test('ac11_deletingForGoodFreesTheSpace', async t => {
  const { p } = await K.phoneWithSampleC(t), space = async () => K.line(await p.locator('#photo-space').innerText()); await go(p, '#/settings'); assert.match(await space(), /^3 photos, using \d+ KB\.$/);
  await S.openGig(p, PICK.jan18); await K.loaded(p, 3); await K.removePhoto(p, 0, 'Delete for good'); assert.equal((await stored(p)).keys.length, 2); assert.match(await deletedPage(p), /Nothing here/); await go(p, '#/settings'); assert.match(await space(), /^2 photos, using \d+ KB\.$/);
  // And from Recently deleted, where it still takes up space until then.
  await S.openGig(p, PICK.jan18); await K.loaded(p, 2); await K.removePhoto(p, 0); assert.equal((await stored(p)).keys.length, 2); await go(p, '#/deleted'); await p.getByRole('button', { name: /^Delete for good/ }).click(); await S.answer(p, 'Delete this photo for good?', 'Delete for good'); await p.getByText('Nothing here.').waitFor(); assert.equal((await stored(p)).keys.length, 1);
});
test('ac11_aDeletedGigComesBackWhole', async t => {
  const { p } = await K.phoneWithSampleC(t), values = await C.values(p), before = await stored(p); await S.openGig(p, PICK.jan18); await button(p, 'Delete').click(); assert.match(await S.answer(p, 'Delete this gig?', 'Delete gig'), /Its 3 photos go with it/); await until(async () => (await C.values(p)).length === values.length - 1, 'the gig has gone');
  await go(p, '#/settings'); assert.match(await p.locator('#photo-space').innerText(), /^0 photos/); await S.reload(p); await go(p, '#/deleted'); await p.getByRole('button', { name: /^Restore Saltbush/ }).click(); await p.getByText('Nothing here.').waitFor(); assert.deepEqual(await C.values(p), values); assert.deepEqual(await stored(p), before);
  const g = values.find(v => v.date === '2020-01-18'); assert.deepEqual([g.notes, g.rating, g.price, g.sets.map(s => s.rating)], ['Rained all day', 4, 15000, [4, 3, 4]]); await S.openGig(p, PICK.jan18); await K.loaded(p, 3); assert.match(await viewText(p), /Rained all day[\s\S]*\$150\.00/);
});

test('ac12_fullStorageAddsNothing', async t => {
  // As a browser reports it: everything seems to be written, then the whole save is thrown out because there is no room.
  const { p } = await K.phoneWithGig(t), before = await K.everything(p); await p.evaluate(() => { const put = IDBObjectStore.prototype.put; window.full = true; IDBObjectStore.prototype.put = function (...a) { const r = put.apply(this, a), tx = this.transaction; if (window.full && this.name === 'meta') { Object.defineProperty(tx, 'error', { value: new DOMException('simulated', 'QuotaExceededError') }); r.addEventListener('success', () => tx.abort()); } return r; }; });
  await p.locator('#photos input[multiple]').setInputFiles([(await three(p))[0]]); const said = await S.answer(p, "1 file wasn't added", 'OK'); assert.match(said, /1 photo wasn't added, because this phone's storage is full/); assert.match(said, /unchanged/);
  assert.deepEqual(await K.everything(p), before); assert.equal(await p.locator('#photos .photos').count(), 0); await p.evaluate(() => { window.full = false; }); await K.add(p, [(await three(p))[0]]); await S.reload(p); await K.loaded(p, 1);       // and it works again once there is room
});
test('ac12_theThirdOfFiveFails', async t => {
  // Storage fills up as the third photo is being finished, after its details were written.
  const { p } = await K.phoneWithGig(t); await p.evaluate(() => { let n = 0; const put = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (...a) { const r = put.apply(this, a); if (this.name === 'pictures' && ++n >= 3) throw new DOMException('simulated', 'QuotaExceededError'); return r; }; });
  const files = [...await three(p), ...await C.pictures(p, 2)]; await p.locator('#photos input[multiple]').setInputFiles(files); assert.match(await S.answer(p, "3 files weren't added", 'OK'), /3 photos weren't added, because this phone's storage is full[\s\S]*2 photos were added/); await S.reload(p); await K.loaded(p, 2);
  assert.equal((await stored(p)).records.length, 2); assert.deepEqual([await cornersOf(p.locator('#photos .photos img').nth(0)), await cornersOf(p.locator('#photos .photos img').nth(1))], TURNED.slice(0, 2));
});

test('ac13_ac16_fiveHundredPhotos', { timeout: 600000 }, async t => {
  const { p, phone, open, errors } = await K.phoneWithGig(t, { now: null }); await S.addGig(p, { ...NIGHT_BEFORE }); await K.add(p, await three(p)); await S.openGig(p, 'Glass Orchard'); await K.addMany(p, 497);
  const all = await stored(p), bytes = all.records.reduce((n, r) => n + r.size, 0); assert.equal(all.keys.length, 500); assert.ok(bytes / 497 > 0.4e6 && bytes / 497 < 0.8e6, `${bytes / 497} each`); t.diagnostic(`500 photos, ${Math.round(bytes / 1e6)} MB`);
  await p.close(); const q = await (async () => { const x = await p.context().newPage(); await x.addInitScript(() => { window.reads = []; for (const k of ['get', 'getAll', 'openCursor', 'getAllRecords']) { const was = IDBObjectStore.prototype[k]; if (was) IDBObjectStore.prototype[k] = function (...a) { if (this.name === 'pictures') window.reads.push([k, a[0]]); return was.apply(this, a); }; } }); return x; })();
  const origin = (await open()).url().split('#')[0]; const from = Date.now(); await q.goto(origin); await S.ready(q); const took = Date.now() - from; t.diagnostic(`Home opened in ${took} ms`); assert.ok(took < 3000); assert.deepEqual(await q.evaluate(() => window.reads), []);
  await S.openGig(q, 'Paper Lanterns'); await K.loaded(q, 3); const gig = (await B.records(q)).gigs.find(g => g.date === NIGHT_BEFORE.date).id, own = all.records.filter(r => r.gigId === gig).map(r => r.id).sort(); assert.equal(own.length, 3); assert.deepEqual((await q.evaluate(() => window.reads)).map(r => r[1]).sort(), own);
  await go(q, '#/settings'); assert.equal(await q.locator('#photo-space').innerText(), `500 photos, using ${Math.round(bytes / 1e6)} MB.`);
  const file = await C.saveBackup(q); t.after(() => fs.rmSync(file, { force: true })); const r = await (await phone({ at: null })).open(); await go(r, '#/settings'); await r.locator('main [data-restore]').setInputFiles(file); await S.dialog(r).waitFor({ timeout: 90000 }); assert.match(await S.dialog(r).innerText(), /500 photos/); await button(S.dialog(r), 'Restore').click(); await r.locator('#toast', { hasText: 'Restored' }).waitFor({ timeout: 90000 });
  assert.deepEqual(await stored(r), all); assert.deepEqual(errors, []);
});
const NIGHT_BEFORE = { date: '2021-05-08', venue: 'Corner Arcade', city: 'Hobart', bands: ['Paper Lanterns'] };
