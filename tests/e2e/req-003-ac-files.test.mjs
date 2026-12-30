// REQ-003 acceptance tests, AC14 to AC23: prices, setlists, backups, the reminder, spreadsheets, the update and safety.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as S from './steps.mjs';
import * as B from './req-002-steps.mjs';
import * as C from './req-003-steps.mjs';
import * as K from './req-003-check.mjs';
import { gigLog, sheetsOf } from '../helpers.mjs';
const { go, button, viewText, answer } = S, { PICK, until } = B, { line, stored, everything, restoreBackup } = K;
const SONGS = 'Slow Tide\n1. Paper Moon\n\nThe "Long" Way\nHome <again>', LINK = 'https://www.setlist.fm/made-up?a=1&b=2';
const setlist = async (p, i, { songs, link }) => { const d = p.locator('details.setlist').nth(i); if (!await d.evaluate(x => x.open)) await d.locator('summary').click(); if (songs != null) await p.locator(`#f-bands-${i}-setlist`).fill(songs); if (link != null) await p.locator(`#f-bands-${i}-link`).fill(link); };
const refused = async (p, text) => { await button(p, 'Save gig').click(); await p.locator('#form-error', { hasText: text }).waitFor(); };
const withSetlist = async p => { await S.editGig(p, PICK.jan18); await setlist(p, 0, { songs: SONGS, link: LINK }); await S.saveGig(p); await C.editNotes(p, 'Rained all day\n\n=Second <line>'); };

test('ac14_spendingByYear', async t => {
  const { p } = await K.phoneWithSampleC(t, { withPhotos: false }); await go(p, '#/stats'); const cost = S.section(p, 'Ticket prices'); assert.match(line(await cost.innerText()), /\$239\.90 spent across 3 gigs with a price/);
  assert.deepEqual(await cost.locator('tr').evaluateAll(l => l.slice(1).map(r => [...r.cells].map(c => c.textContent))), [['2020', '$150.00', '2', '4', '$37.50'], ['2019', '$89.90', '1', '2', '$44.95']]);
  await p.setViewportSize({ width: 320, height: 700 }); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= 320));
});
test('ac14_whatCanBeTypedAsAPrice', async t => {
  const { p } = await K.phoneWithGig(t); for (const typed of ['$45', '45', '45.00']) { await C.setPrice(p, 'Glass Orchard', '1', '#/upcoming'); await C.setPrice(p, 'Glass Orchard', typed, '#/upcoming'); assert.match(await viewText(p), /Ticket price\s+\$45\.00/); assert.equal((await B.records(p)).gigs[0].price, 4500); }
  for (const bad of ['-5', 'lots']) { await S.editGig(p, 'Glass Orchard', '#/upcoming'); await p.getByLabel('Ticket price').fill(bad); await refused(p, /Not saved.*ticket price as a number/); assert.equal((await B.records(p)).gigs[0].price, 4500); await button(p, 'Cancel').click(); await answer(p, 'Throw away what you typed?', 'Throw it away'); await button(p, 'Delete').waitFor(); }
  await C.setPrice(p, 'Glass Orchard', '0', '#/upcoming'); assert.match(await viewText(p), /Ticket price\s+Free/); await C.setPrice(p, 'Glass Orchard', '', '#/upcoming'); assert.doesNotMatch(await viewText(p), /Ticket price/);
});

test('ac15_aSetlistAndLinkUnderOneBandOnly', async t => {
  const s = await S.start(t), p = await s.open(), sent = K.outside(s.context, s.site); await S.addGig(p, { ...K.NIGHT, bands: ['Glass Orchard', 'Copper Finch'] }); await p.getByRole('link', { name: 'Edit', exact: true }).click(); assert.equal(await p.locator('#f-bands-1-setlist').isVisible(), false);
  const five = 'One\nTwo\nPaper Moon\nFour\nFive'; for (const bad of ['javascript:alert(1)', ' JavaScript:alert(1)', 'data:text/html,hi']) { await setlist(p, 1, { songs: five, link: bad }); await refused(p, /Not saved.*web link/); assert.ok((await B.records(p)).sets.every(x => !x.link && !x.setlist)); }
  await setlist(p, 1, { link: LINK }); await S.saveGig(p); const li = p.locator('.bands li'), other = li.filter({ hasText: 'Glass Orchard' }), mine = li.filter({ hasText: 'Copper Finch' }); assert.equal(await other.locator('details, .songs, a.out').count(), 0); assert.equal(await mine.locator('.songs').isVisible(), false);
  await mine.locator('summary').click(); assert.deepEqual(await mine.locator('.songs > *').allInnerTexts(), five.split('\n')); assert.equal(await mine.locator('a.out').getAttribute('href'), LINK); assert.deepEqual(sent, []);
});

test('ac16_aFullBackupBringsEverythingBack', async t => {
  const { p, phone, errors } = await K.phoneWithSampleC(t); await withSetlist(p); await K.loaded(p, 3); await K.removePhoto(p, 0); await K.loaded(p, 2); const mine = await everything(p), shown = await C.values(p), file = await C.saveBackup(p);
  const q = await (await phone()).open(); await restoreBackup(q, file, 'Restore'); await S.reload(q); assert.deepEqual(await everything(q), mine); assert.deepEqual(await C.values(q), shown); const g = shown.find(v => v.date === '2020-01-18'); assert.deepEqual([g.notes, g.sets.filter(s => s.setlist === SONGS && s.link === LINK).length], ['Rained all day\n\n=Second <line>', 1]);
  await go(q, '#/deleted'); await q.getByRole('button', { name: /^Restore Concert/ }).click(); await q.getByText('Nothing here.').waitFor(); await S.openGig(q, PICK.jan18); await K.loaded(q, 3); assert.deepEqual(errors, []);
});
test('ac17_aBackupWithoutPhotos', async t => {
  const { p, phone } = await K.phoneWithSampleC(t), mine = await everything(p), small = await C.saveBackup(p, 'Save without photos'), full = await C.saveBackup(p); assert.ok(fs.statSync(small).size < fs.statSync(full).size - mine.photos.reduce((n, x) => n + x.size, 0) + 2000);
  const q = await (await phone()).open(); assert.match(await restoreBackup(q, small, 'Restore'), /without photos.*3 photos won't come back/); assert.deepEqual(await everything(q), { ...mine, photos: [], pictures: {} });
  await S.addGig(p, K.NIGHT); await K.add(p, await C.pictures(p, 1)); assert.equal((await stored(p)).keys.length, 4); await C.restore(p, small); assert.match(await S.dialog(p).innerText(), /3 will be kept and 1 removed/); assert.equal((await stored(p)).keys.length, 4);
  await answer(p, 'Restore this backup?', 'Restore without a backup'); await p.locator('#toast', { hasText: 'Restored' }).waitFor(); assert.deepEqual(await everything(p), mine);
});
test('ac18_oneDamagedPhoto', async t => {
  const { p, phone } = await K.phoneWithSampleC(t), mine = await everything(p), bytes = fs.readFileSync(await C.saveBackup(p)), hurt = Buffer.from(bytes); hurt[hurt.length - 100] ^= 1;
  const q = await (await phone()).open(); await C.restore(q, S.temp('hurt.backup', hurt)); await answer(q, "1 photo can't be read", 'Cancel'); assert.equal((await B.records(q)).gigs.length, 0); await C.restore(q, S.temp('hurt.backup', hurt)); await answer(q, "1 photo can't be read", 'Restore everything else'); await answer(q, 'Restore this backup?', 'Restore'); await q.locator('#toast', { hasText: 'Restored' }).waitFor();
  const got = await everything(q), lost = mine.photos.filter(x => !got.photos.some(y => y.id === x.id)); assert.equal(lost.length, 1); assert.ok(bytes.subarray(-lost[0].size).equals((await stored(p, { bytes: true })).whole[lost[0].id])); const { [lost[0].id]: _, ...rest } = mine.pictures; assert.deepEqual(got, { ...mine, photos: mine.photos.filter(x => x !== lost[0]), pictures: rest });
});
test('ac18_damagedRecordsOrACutFileChangeNothing', async t => {
  const { p } = await K.phoneWithSampleC(t), mine = await everything(p), bytes = fs.readFileSync(await C.saveBackup(p)), at = bytes.indexOf('Rained'), records = Buffer.from(bytes); records[at] ^= 1; assert.ok(at > 0);
  for (const [name, bad] of [['records', records], ['cut in a photo', bytes.subarray(0, -200)], ['cut by one byte', bytes.subarray(0, -1)], ['cut in the records', bytes.subarray(0, at)], ['almost nothing', bytes.subarray(0, 60)]]) { await C.restore(p, S.temp('bad.backup', bad)); assert.match(await answer(p, "That backup can't be restored", 'OK'), /damaged or incomplete[\s\S]*unchanged/, name); }
  assert.deepEqual(await everything(p), mine);
});
test('ac18_olderBackupsStillRestore', async t => {
  const s = await S.start(t); for (const v of ['001', '002', '005', '006']) {
    const file = K.fixture(v, 'backup.json'), { data } = JSON.parse(fs.readFileSync(file, 'utf8')), p = await (await s.phone()).open(); await restoreBackup(p, S.temp('old.json', fs.readFileSync(file)), 'Restore'); const got = await everything(p), sort = l => [...l].sort((a, b) => a.id < b.id ? -1 : 1);
    for (const k of ['gigs', 'sets', 'bands', 'venues', 'festivals', 'cities', 'shirts', ...(v === '001' ? [] : ['friends', 'genres'])]) assert.deepEqual(sort(got[k]), sort(data[k]), `${v} ${k}`); assert.ok(got.gigs.length); assert.deepEqual(got.photos, []);
    await S.openGig(p, PICK.mar); await C.rate(p, 'the gig', 3.5); await K.add(p, await C.pictures(p, 1)); await C.saveBackup(p);       // and the new features work on it
  }
});
test('ac19_theTwentiethPhotoBringsTheReminder', async t => {
  const { p } = await K.phoneWithGig(t), due = async () => { await go(p, '#/home'); await S.reload(p); return p.getByRole('region', { name: 'Backup reminder' }).count(); }; await C.saveBackup(p); await S.openGig(p, 'Glass Orchard', '#/upcoming'); await K.add(p, await C.pictures(p, 19, { width: 200, height: 100 })); assert.equal(await due(), 0);
  await S.openGig(p, 'Glass Orchard', '#/upcoming'); await K.loaded(p, 19); await K.add(p, await C.pictures(p, 1)); assert.equal(await due(), 1); await C.saveBackup(p, 'Save without photos'); assert.equal(await due(), 1); await C.saveBackup(p); assert.equal(await due(), 0);
});

test('ac20_exportIntoAnEmptyAppAndBack', async t => {
  const { p, phone, errors } = await K.phoneWithSampleC(t, { withPhotos: false }); await withSetlist(p); const mine = await C.values(p), file = await S.export_(p), sheets = await sheetsOf(fs.readFileSync(file)); assert.deepEqual(S.data(sheets)[0].slice(10, 18), ['Genre', 'Friends', 'Gig rating', 'Band rating', 'Gig notes', 'Ticket price', 'Setlist', 'Setlist link']);
  const q = await (await phone()).open(); await S.importFile(q, file); assert.deepEqual(await C.values(q), mine); assert.ok(mine.some(g => g.sets.some(s => s.setlist === SONGS && s.link === LINK)) && mine.some(g => g.notes === 'Rained all day\n\n=Second <line>'));
  const n = await S.preview(p, file); assert.deepEqual([n.new, n.changed, n.removed, n.skipped], ['0', '0', '0', '0']); assert.deepEqual(errors, []);
});
test('ac20_editsInExcel', async t => {
  const { p } = await K.phoneWithSampleC(t, { withPhotos: false }), was = await C.values(p), head = S.data(await sheetsOf(fs.readFileSync(await S.export_(p))))[0], c = h => head.indexOf(h), file = await S.edited(await S.export_(p), s => { S.at(s, '2022-07-02', 'Night Ferry')[c('Band rating')] = 2; S.at(s, '2020-01-18', 'Velvet Harbour')[c('Gig rating')] = 6; S.at(s, '2019-03-14', 'Paper Lanterns')[c('Ticket price')] = 95; });
  const n = await S.preview(p, file); assert.deepEqual([n.new, n.changed, n.removed, n.skipped], ['0', '2', '0', '1']); assert.match(await S.fold(p, 'Skipped'), /gig rating[\s\S]*\b6\b/); await S.confirm(p);
  const want = structuredClone(was); want.find(g => g.date === '2022-07-02' && g.at === 'Town Hall').sets[0].rating = 2; want.find(g => g.date === '2019-03-14').price = 9500; assert.deepEqual(await C.values(p), want);
});
test('ac20_aLongNoteEditedInExcel_andAMissingColumn', async t => {
  const { p } = await K.phoneWithSampleC(t, { withPhotos: false }); await withSetlist(p); const was = await C.values(p), file = await S.export_(p), c = S.data(await sheetsOf(fs.readFileSync(file)))[0].indexOf('Gig notes');
  // All six new columns deleted in Excel: nothing changes.
  const none = await S.preview(p, await S.edited(file, s => { for (const r of S.data(s)) r.splice(12, 6); })); assert.deepEqual([none.new, none.changed, none.removed, none.skipped, none['to decide']], ['0', '0', '0', '0', undefined]);
  // One of the three rows changed is enough, and it isn't mistaken for a change made in both places.
  const n = await S.preview(p, await S.edited(file, s => { S.at(s, '2020-01-18', 'Tin Comets')[c] = 'Rained\n\nthen cleared'; })); assert.deepEqual([n.new, n.changed, n.removed, n.skipped, n['to decide']], ['0', '1', '0', '0', undefined]); await S.confirm(p);
  const want = structuredClone(was); want.find(g => g.date === '2020-01-18').notes = 'Rained\n\nthen cleared'; assert.deepEqual(await C.values(p), want);
});
test('ac21_anExportFromTheReq002VersionLosesNothing', async t => {
  // Both files came from the same phone, so this is that phone after the update, with Sample C's values added since.
  const { p } = await S.start(t).then(async s => ({ ...s, p: await s.open() })); await restoreBackup(p, S.temp('old.json', fs.readFileSync(K.fixture('002', 'backup.json'))), 'Restore');
  await S.openGig(p, PICK.mar); await C.rate(p, 'the gig', 4.5); await C.rate(p, 'Velvet Harbour', 5); await C.setPrice(p, PICK.mar, '89.90'); await withSetlist(p); await C.rate(p, 'the gig', 4); await C.rate(p, 'Tin Comets', 3); await C.setPrice(p, PICK.jan18, '150'); await C.setPrice(p, PICK.jan19, '0');
  const mine = await C.values(p), n = await S.preview(p, K.fixture('002', 'export.xlsx')); assert.deepEqual([n.new, n.changed, n.removed, n.skipped], ['0', '0', '0', '0']); assert.equal(n['to decide'], undefined); assert.equal(n['already here'], '9'); assert.equal(await p.locator('[data-confirm-import]').isEnabled(), false); assert.deepEqual(await C.values(p), mine); assert.ok(mine.some(g => g.price === 0));
});
test('ac21_gigLogReadsANewExport', async t => {
  const { p } = await K.phoneWithSampleC(t, { withPhotos: false }); await withSetlist(p); const read = async f => gigLog.parseWorkbook(await sheetsOf(fs.readFileSync(f))), now = await read(await S.export_(p)), before = await read(K.fixture('002', 'export.xlsx')); assert.equal(now.skipped.length, 0); assert.equal(now.rows.length, 9);
  const plain = r => JSON.stringify(r.rows.map(x => JSON.stringify(x)).sort()); assert.equal(plain(now), plain(before)); assert.deepEqual(await S.totals(p), S.SAMPLE_TOTALS);
});

async function req006Phone(t) {
  const s = await S.start(t), p = await s.context.newPage(); await p.goto(`${s.site.origin}/gigzilla/manifest.webmanifest`); const d = JSON.parse(fs.readFileSync(K.fixture('006', 'database.json'), 'utf8'));
  await p.evaluate(d => new Promise((ok, no) => { const r = indexedDB.open('gig-diary', d.version); r.onerror = () => no(r.error); r.onupgradeneeded = () => { for (const [n, l] of Object.entries(d.stores)) { const st = r.result.createObjectStore(n, n === 'meta' ? undefined : { keyPath: n === 'drafts' ? 'key' : 'id' }); for (const [k, v] of l) n === 'meta' ? st.put(v, k) : st.put(v); } }; r.onsuccess = () => { r.result.close(); ok(); }; }), d);
  return { ...s, p, d };
}
test('ac22_updatingKeepsEveryRecordAndTheUnfinishedEdit', async t => {
  const { p, open, d, errors } = await req006Phone(t); await p.close(); const q = await open(), got = await B.records(q), sort = l => [...l].sort((a, b) => a.id < b.id ? -1 : 1); for (const k of Object.keys(got)) assert.deepEqual(sort(got[k]), sort(d.stores[k].map(x => x[1])), k); assert.equal(got.gigs.length, 6); assert.equal(got.gigs.filter(g => g.deletedAt).length, 1);
  await go(q, '#/deleted'); assert.equal(await q.getByRole('button', { name: /^Restore/ }).count(), 1); await go(q, '#/home'); await button(q, 'Continue').click(); assert.equal(await q.getByLabel('Notes').nth(1).inputValue(), 'Half typed'); await q.getByLabel('Who came?').fill(''); await S.saveGig(q); assert.equal(await S.dialog(q).count(), 0);
  const after = await B.records(q); assert.ok(after.sets.some(s => s.notes === 'Half typed')); for (const s of after.sets) assert.ok(!('rating' in s || 'setlist' in s || 'link' in s)); assert.deepEqual(errors, []);
});
test('ac22_aFailedUpdateLeavesTheOldData', async t => {
  const { p, context, site, open, d } = await req006Phone(t), before = await B.records(p), q = await context.newPage(); await q.addInitScript(() => { const make = IDBDatabase.prototype.createObjectStore; let n = 0; IDBDatabase.prototype.createObjectStore = function (...a) { if (++n > 1) throw new DOMException('simulated', 'QuotaExceededError'); return make.apply(this, a); }; });
  await q.goto(`${site.origin}/gigzilla/`); await q.getByText(/didn't finish[\s\S]*Nothing was changed/).waitFor(); await q.close(); assert.deepEqual(await p.evaluate(async () => { const v = (await indexedDB.databases()).find(x => x.name === 'gig-diary').version; return new Promise(ok => { const r = indexedDB.open('gig-diary'); r.onsuccess = () => { const s = [...r.result.objectStoreNames]; r.result.close(); ok([v, s]); }; }); }), [2, Object.keys(d.stores).sort()]); assert.deepEqual(await B.records(p), before);
  await p.close(); assert.deepEqual(await B.records(await open()), before);
});

test('ac23_replacingOrErasingSaysThreePhotosWillBeLost', async t => {
  for (const how of ['replace', 'erase']) {
    const { p } = await K.phoneWithSampleC(t); if (how === 'replace') { await S.preview(p, S.SAMPLE); await button(p, 'Replace everything').first().click(); await p.locator('[data-confirm-import]').click(); assert.match(await answer(p, 'Replace everything?', 'Cancel'), /3 photos will be lost/); assert.equal((await stored(p)).keys.length, 3); await p.locator('[data-confirm-import]').click(); await answer(p, 'Replace everything?', 'Replace without a backup'); await p.waitForFunction(() => location.hash !== '#/import'); assert.equal((await B.records(p)).gigs.length, 6); } else { await go(p, '#/settings'); await button(p, 'Erase everything in Gigzilla').click(); assert.match(await answer(p, 'Erase everything?', 'Cancel'), /3 photos will be lost/); assert.equal((await stored(p)).keys.length, 3); await button(p, 'Erase everything in Gigzilla').click(); await answer(p, 'Erase everything?', 'Erase without a backup'); await p.locator('.welcome').waitFor(); }
    assert.deepEqual((await stored(p)).keys, [], how);
  }
});
test('ac23_photosSendNothingOutside', async t => {
  const s = await S.start(t), sent = K.outside(s.context, s.site), p = await s.open(); await S.addGig(p, K.NIGHT); await K.add(p, await C.pictures(p, 3)); await C.openPhoto(p, 0); await button(p, 'Next photo').click(); await until(async () => /2 of 3/.test(await p.locator('.viewer h1').innerText()), 'the next photo'); await C.closePhoto(p); const full = await C.saveBackup(p); await C.saveBackup(p, 'Save without photos'); await C.restore(p, full); await answer(p, 'Restore this backup?', 'Restore without a backup'); await p.locator('#toast', { hasText: 'Restored' }).waitFor(); assert.deepEqual(sent, []);
  // The page itself is only allowed to contact its own address and MusicBrainz, which is for genre suggestions.
  assert.match(await p.locator('meta[http-equiv=Content-Security-Policy]').getAttribute('content'), /connect-src 'self' https:\/\/musicbrainz\.org;/);
});
