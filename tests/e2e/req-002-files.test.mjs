// REQ-002 acceptance tests: the spreadsheet (AC15 to AC17), and keeping data safe (AC18 and AC19).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as S from './steps.mjs';
import * as B from './req-002-steps.mjs';
import { gigLog, here } from '../helpers.mjs';
const { go, button, answer, viewText, dialog, preview, confirm, fold, at, data, SAMPLE } = S, { GIG, PICK, saved, until } = B;

const GENRE = 10, FRIENDS = 11, day = (sheets, d) => data(sheets).filter(r => r[0] instanceof Date && r[0].toISOString().startsWith(d)), counts = n => [n.new, n.changed, n.removed, n['to decide']];
const newApp = async t => { const s = await S.start(t), p = await s.open(); await B.sampleB(p); return { ...s, p }; };
const restore = async (p, file) => { await go(p, '#/settings'); await p.locator('main [data-restore]').setInputFiles(file); };
const OLD = { backup: here('./fixtures/req-001/backup.json'), export: here('./fixtures/req-001/export.xlsx'), database: here('./fixtures/req-001/database.json') };

test('req002_ac15_oneChangedCellChangesTheBandOrGigAndDisagreementsAreSkipped', async t => {
  const { p, errors } = await newApp(t), file = await S.edited(await S.export_(p), s => {
    at(s, '2019-03-14', 'Velvet Harbour')[GENRE] = 'Heavy metal'; day(s, '2020-01-19')[0][FRIENDS] = 'Alex, Sam, Jordan'; at(s, '2019-03-14', 'Velvet Harbour')[FRIENDS] = null; at(s, '2019-03-14', 'Paper Lanterns')[GENRE] = 'Pop'; at(s, '2020-01-19', 'Paper Lanterns')[GENRE] = 'Electronic';
  });
  const before = await B.records(p); assert.deepEqual(counts(await preview(p, file)), ['0', '3', '0', undefined]); assert.match(await fold(p, 'Skipped'), /genre for Paper Lanterns[\s\S]*Pop[\s\S]*Electronic/); assert.match(await S.section(p, /^Changed in the spreadsheet/).innerText(), /3 gigs/); assert.deepEqual(await B.records(p), before);
  await confirm(p); const s = await saved(p); assert.deepEqual(s.genres, { ...B.B_GENRES, 'Velvet Harbour': 'Heavy metal' }); assert.deepEqual(s.who, { ...B.B_WHO, [GIG.jan19]: 'Alex, Jordan, Sam', [GIG.mar]: '' });
  for (const g of [PICK.mar, PICK.jan18]) assert.match(await S.openGig(p, g), /Velvet Harbour[^]*?Heavy metal/); assert.match(await S.openGig(p, PICK.feb, '#/upcoming'), /Heavy metal/); assert.deepEqual(counts(await preview(p, file)), ['0', '0', '0', undefined]); assert.deepEqual(errors, []);
});
test('req002_ac15_aGenreChangedOnBothSidesShowsBothWithTheAppsSelected', async t => {
  const { p } = await newApp(t), file = await S.edited(await S.export_(p), s => { at(s, '2019-03-14', 'Velvet Harbour')[GENRE] = 'Heavy metal'; }); await B.setGenre(p, 'Velvet Harbour', 'Black metal'); assert.equal((await preview(p, file))['to decide'], '1');
  const box = p.locator('fieldset.clash'); assert.match(await box.innerText(), /The app: Black metal[\s\S]*The spreadsheet: Heavy metal/); assert.equal(await box.getByLabel(/The app/).isChecked(), true); assert.equal(await box.getByLabel(/The spreadsheet/).isChecked(), false);
  await box.getByLabel(/The spreadsheet/).check(); await confirm(p); assert.equal((await saved(p)).genres['Velvet Harbour'], 'Heavy metal');
});

test('req002_ac16_exportIntoAnEmptyAppAndBackAndIntoGigLog', async t => {
  const { p, phone, errors } = await newApp(t), file = await S.export_(p), q = await (await phone()).open(); await S.importFile(q, file); assert.deepEqual(await saved(q), await saved(p)); assert.deepEqual((await S.dump(q)).gigs, (await S.dump(p)).gigs);
  assert.deepEqual(counts(await preview(p, file)), ['0', '0', '0', undefined]); assert.deepEqual(counts(await preview(q, file)), ['0', '0', '0', undefined]);
  const sheets = await S.sheetsOf(fs.readFileSync(file)), heads = data(sheets)[0]; assert.deepEqual(heads.slice(0, 12), ['Date', 'City', 'Band', 'Venue', 'Type', 'Headliner?', 'International?', 'T-Shirt', 'Notes', 'Festival Name', 'Genre', 'Friends']); assert.deepEqual(heads.slice(12), ['Gig rating', 'Band rating', 'Gig notes', 'Ticket price', 'Setlist', 'Setlist link', 'Set id', 'Gig id']);
  const g = gigLog.parseWorkbook(sheets), was = gigLog.parseWorkbook(await S.sheetsOf(fs.readFileSync(SAMPLE))), plain = x => x.rows.map(r => JSON.stringify([r.date, r.band, r.venue, r.city, r.type, r.headliner, r.intl, r.shirt, r.notes, r.festival])).sort(); assert.deepEqual(g.skipped, []); assert.equal(g.rows.length, 9); assert.deepEqual(plain(g), plain(was)); assert.equal(g.shirts.length, was.shirts.length); assert.deepEqual(errors, []);
});
test('req002_ac16_filesWithoutTheNewColumnsChangeNothing', async t => {
  const { p, phone } = await newApp(t), cut = await S.edited(await S.export_(p), s => { for (const r of data(s)) r.splice(GENRE, 2); }), before = await B.records(p); assert.deepEqual(counts(await preview(p, cut)), ['0', '0', '0', undefined]); assert.deepEqual(await B.records(p), before);
  // The app the old export came from, updated and since given friends and genres.
  const q = await (await phone()).open(); await restore(q, OLD.backup); await answer(q, 'Restore this backup?', 'Restore'); await q.locator('.tiles').waitFor(); await B.addFriend(q, 'Alex'); await B.addTo(q, 'Alex', [PICK.mar, PICK.jan18]); await B.setGenre(q, 'Velvet Harbour', 'Thrash metal'); const mine = await B.records(q);
  const n = await preview(q, OLD.export); assert.deepEqual(counts(n), ['0', '0', '0', undefined]); assert.ok(+n['already here'] > 0); assert.deepEqual(await B.records(q), mine);
  // With a real edit in the old file too, friends and genres still stay.
  const edit = await S.edited(OLD.export, s => { at(s, '2020-01-18', 'Night Ferry')[8] = 'Loud'; }); assert.equal((await preview(q, edit)).changed, '1'); await confirm(q); const s = await saved(q); assert.equal(s.who[GIG.jan18], 'Alex'); assert.equal(s.who[GIG.mar], 'Alex'); assert.equal(s.genres['Velvet Harbour'], 'Thrash metal');
});

test('req002_ac17_newRowsFillBlanksAndNeverChangeWhatIsThere', async t => {
  const { p, errors } = await newApp(t), row = band => [new Date('2026-12-05T00:00:00Z'), 'Melbourne', band, 'Corner Arcade', 'Tour', null, null, null, null, null, 'Pop', 'Jordan'];
  const file = await S.edited(SAMPLE, s => { const d = data(s); d.forEach((r, i) => { while (r.length < 10) r.push(null); r[GENRE] = i ? 'Pop' : 'Genre'; r[FRIENDS] = i ? 'Jordan' : 'Friends'; }); d.push(row('Glass Orchard'), row('Velvet Harbour')); });
  assert.equal((await preview(p, file)).new, '2'); await confirm(p); const s = await saved(p); assert.deepEqual(s.who, { ...B.B_WHO, '2026-12-05 Corner Arcade': 'Jordan' }); assert.deepEqual(s.genres, { ...B.B_GENRES, 'Glass Orchard': 'Pop' }); assert.deepEqual(errors, []);
});

// Puts the database exactly as the REQ-001 version left it, then opens the new app on it.
async function oldPhone(t) {
  const s = await S.start(t), p = await s.context.newPage(); await p.goto(`${s.site.origin}/gigzilla/manifest.webmanifest`); const old = JSON.parse(fs.readFileSync(OLD.database, 'utf8'));
  await p.evaluate(d => new Promise((ok, no) => {
    const r = indexedDB.open('gig-diary', d.version); r.onerror = () => no(r.error); r.onupgradeneeded = () => { for (const [n, l] of Object.entries(d.stores)) { const st = r.result.createObjectStore(n, n === 'meta' ? undefined : { keyPath: n === 'drafts' ? 'key' : 'id' }); for (const [k, v] of l) n === 'meta' ? st.put(v, k) : st.put(v); } }; r.onsuccess = () => { r.result.close(); ok(); };
  }), old); const before = await B.records(p); assert.equal(before.gigs.length, 6); assert.ok(!before.genres); await p.close(); return { ...s, before };
}
const oldParts = ({ friends, genres, ...rest }) => rest;
test('req002_ac18_updatingKeepsEveryRecordTheDeletedGigAndTheUnfinishedEdit', async t => {
  const { open, before, errors } = await oldPhone(t), p = await open(), after = await B.records(p); assert.deepEqual(oldParts(after), before); assert.deepEqual(after.friends, []); assert.deepEqual((await saved(p)).list, [...B.METAL, ...B.NOT_METAL].sort()); assert.deepEqual((await saved(p)).metal, [...B.METAL].sort());
  await button(p, 'Continue').click(); assert.equal(await p.getByLabel('Notes').nth(1).inputValue(), 'Half typed'); await p.getByLabel('Who came?').fill('Alex'); await S.saveGig(p); assert.equal(await dialog(p).count(), 0); assert.match(await p.locator('#view').innerText(), /Half typed/); assert.equal((await saved(p)).who[GIG.mar], 'Alex');
  await go(p, '#/deleted'); await p.getByRole('button', { name: /^Restore / }).click(); await p.getByText('Nothing here.').waitFor(); assert.equal((await saved(p)).who[GIG.unknown], ''); assert.deepEqual(errors, []);
});
test('req002_ac18_aFailedUpdateSaysSoAndLeavesTheOldDataAlone', async t => {
  const { context, site, open, before } = await oldPhone(t), p = await context.newPage(); await p.addInitScript(() => { const put = IDBObjectStore.prototype.put; let n = 0; IDBObjectStore.prototype.put = function (...a) { if (this.name === 'genres' && ++n > 5) throw new Error('simulated'); return put.apply(this, a); }; });
  await p.goto(`${site.origin}/gigzilla/`); await p.getByText(/didn't finish[\s\S]*Nothing was changed/).waitFor(); assert.equal(await p.evaluate(async () => (await indexedDB.databases()).find(d => d.name === 'gig-diary').version), 1); assert.deepEqual(await B.records(p), before); await p.close();
  const q = await open(); assert.deepEqual(oldParts(await B.records(q)), before, 'the next try works'); assert.equal(await button(q, 'Continue').count(), 1);
});
test('req002_ac18_anOldBackupRestoresWithTheStartingGenresAndNoFriends', async t => {
  const { open, errors } = await S.start(t), p = await open(), d = JSON.parse(fs.readFileSync(OLD.backup, 'utf8')).data; await restore(p, OLD.backup); await answer(p, 'Restore this backup?', 'Restore'); await p.locator('.tiles').waitFor(); const r = await B.records(p), sort = l => [...l].sort((a, b) => a.id < b.id ? -1 : 1);
  for (const k of ['gigs', 'sets', 'bands', 'venues', 'festivals', 'cities', 'shirts']) assert.deepEqual(sort(r[k]), sort(d[k]), k); const s = await saved(p); assert.deepEqual(s.friends, []); assert.deepEqual([s.list, s.metal], [[...B.METAL, ...B.NOT_METAL].sort(), [...B.METAL].sort()]); assert.ok(Object.values(s.genres).every(x => !x)); assert.deepEqual(errors, []);
});
test('req002_ac18_aNewBackupBringsBackEverythingIncludingASkippedBand', async t => {
  const { p, context, phone, errors } = await newApp(t), svc = await B.fakeService(context, () => []); await go(p, '#/suggest'); await button(p, 'Look up 1 band').click(); await context.clock.runFor(3000); await B.progress(p, 'Finished. 1 of 1 band done.'); assert.equal(svc.asked.length, 1); await go(p, '#/review'); await p.locator('[data-accept-genres]').click(); await p.getByText('Nothing to review.').waitFor();
  await S.rename(p, '#/genres', 'Pop', 'Popular'); await button(dialog(p), 'Rename everywhere').click(); await until(async () => (await saved(p)).list.includes('Popular'), 'the rename'); await go(p, '#/newgenre'); await p.getByLabel('Genre name').fill('Polka'); await button(p, 'Save genre').click(); await p.getByRole('heading', { name: 'Polka' }).waitFor();
  const file = S.temp('b.json', fs.readFileSync(await S.backup(p))), mine = await B.records(p), q = await (await phone()).open(); await restore(q, file); await answer(q, 'Restore this backup?', 'Restore'); await q.locator('.tiles').waitFor(); assert.deepEqual(await B.records(q), mine); await go(q, '#/suggest'); assert.equal(await q.locator('[data-lookup-start]').count(), 0, 'the skipped band is not asked about again');
  // Over existing data, the numbers for both come first: 1 friend, 23 genres and 1 band with a genre here, against 2, 23 and 3.
  const r = await (await phone()).open(); await S.importFile(r, SAMPLE); await B.addFriend(r, 'Robin'); await B.setGenre(r, 'Tin Comets', 'Classical'); await restore(r, file); await dialog(r).waitFor(); const table = Object.fromEntries((await dialog(r).locator('tr').evaluateAll(l => l.map(x => [...x.children].map(c => c.innerText.trim())))).map(([a, ...b]) => [a, b]));
  assert.deepEqual(table.Friends, ['2', '1']); assert.deepEqual(table['Bands with a genre'], ['3', '1']); assert.deepEqual(table['Genres on the list'], ['23', '22']); await button(dialog(r), 'Cancel').click(); assert.deepEqual((await saved(r)).friends, ['Robin']); assert.deepEqual(errors, []);
});

// Storage that runs out part way through a save: the second record of one kind is refused.
const runOut = (p, store) => p.evaluate(store => { const put = IDBObjectStore.prototype.put; let n = 0; IDBObjectStore.prototype.put = function (...a) { if (this.name === store && ++n > 1) throw new DOMException('simulated', 'QuotaExceededError'); return put.apply(this, a); }; }, store);
test('req002_ac19_fullStorageSavesNoFriendsAndKeepsTheTicks', async t => {
  const { p } = await newApp(t); await B.addFriend(p, 'Jordan'); await p.getByRole('link', { name: 'Add to gigs' }).click(); for (const g of [PICK.mar, PICK.jan18, PICK.hall]) await B.card(p, g).check(); const before = await B.records(p); await runOut(p, 'gigs'); await button(p, 'Add to 3 gigs').click();
  assert.match(await answer(p, /not saved/, 'OK'), /storage is full/); assert.deepEqual(await B.records(p), before); assert.equal(await p.locator('[data-pick-gig]:checked').count(), 3); await S.reload(p); assert.deepEqual(await B.records(p), before);
});
test('req002_ac19_fullStorageSavesNoGenresAndKeepsTheChoices_andAcceptingTwentyBringsTheReminder', async t => {
  const { open, context } = await S.start(t, { now: null }), names = B.madeUp(20), svc = await B.fakeService(context, n => [B.artist(n, { ska: 5 })]), p = await open(), due = async x => { await go(x, '#/home'); return await x.getByRole('region', { name: 'Backup reminder' }).count() > 0; }; await S.importFile(p, await B.bandFile(names)); await S.backup(p); await go(p, '#/suggest'); await button(p, 'Look up 20 bands').click(); await B.progress(p, 'Finished. 20 of 20 bands done.'); assert.equal(svc.asked.length, 20); assert.equal(await due(p), false);
  await go(p, '#/review'); const one = p.locator('[data-fix]').nth(3); await one.selectOption({ label: 'Pop' }); await p.waitForTimeout(200); const before = await B.records(p); await runOut(p, 'bands'); await button(p, 'Accept these 20').click(); assert.match(await answer(p, /not saved/, 'OK'), /storage is full/); assert.deepEqual(await B.records(p), before); assert.equal(await p.locator('[data-fix]').count(), 20); assert.equal(await one.evaluate(x => x.selectedOptions[0].text), 'Pop');
  await S.reload(p); assert.deepEqual(await B.records(p), before); await go(p, '#/review'); assert.equal(await one.evaluate(x => x.selectedOptions[0].text), 'Pop'); await button(p, 'Accept these 20').click(); await p.getByText('Nothing to review.').waitFor(); assert.equal(await due(p), true);
});
test('req002_ac19_addingAFriendToTheTenthGigBringsTheReminder', async t => {
  const { open } = await S.start(t), p = await open(), due = async () => { await go(p, '#/home'); return await p.getByRole('region', { name: 'Backup reminder' }).count() > 0; }; await S.importFile(p, await B.bandFile(B.madeUp(12))); await B.addFriend(p, 'Alex'); await S.backup(p); assert.equal(await due(), false);
  const add = async n => { await B.openFriend(p, 'Alex'); await p.getByRole('link', { name: 'Add to gigs' }).click(); const free = p.locator('[data-pick-gig]:not([disabled])'); await until(async () => await p.locator('[data-pick-gig]').count() === 12, 'all 12 gigs listed'); for (let i = 0; i < n; i++) await free.nth(i).check(); await p.locator('[data-save-pick]').click(); await p.getByRole('link', { name: 'Add to gigs' }).waitFor(); };
  await add(9); assert.equal(await due(), false); await add(1); assert.equal(await due(), true); await S.backup(p); assert.equal(await due(), false);
});
