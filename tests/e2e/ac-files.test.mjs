// REQ-001 acceptance tests: export, backup, the backup reminder, and full storage (AC13 to AC17).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as S from './steps.mjs';
import { gigLog } from '../helpers.mjs';
const { button, go, totals, dump, answer, dialog, preview, confirm, SAMPLE, SAMPLE_TOTALS } = S;

// Sample A, a second gig at Town Hall on 2 July 2022, two look-alike bands, and text that is awkward in a spreadsheet.
async function awkwardApp(p) {
  await S.importFile(p, SAMPLE);
  // A second gig at the same place on the same day keeps its own record.
  await S.addGig(p, { date: '2022-07-02', venue: 'Town Hall', city: 'Sydney', type: 'Matinee', bands: ['=Sum', '1984'] });
  await S.editGig(p, /=Sum/); await p.getByLabel('Notes').nth(0).fill('Tom & "Jerry" <loud> – 100% 🎸'); await p.getByLabel('Notes').nth(1).fill('007'); await p.getByLabel('T-shirt').nth(1).selectOption('Y'); await p.getByLabel('International').nth(1).check(); await S.saveGig(p);
  await go(p, '#/add'); await S.fillGig(p, { date: '2021-06-01', venue: 'Café Zoë', bands: ['Velvet Harbor'] }); await button(p, 'Save gig').click(); await answer(p, 'Did you mean Velvet Harbour?', "No, it's a new band"); await button(p, 'Delete').waitFor();
}
test('ac13_exportAndImportIntoAnEmptyAppGivesTheSameRecords', async t => {
  const { open, phone } = await S.start(t), p = await open(); await awkwardApp(p); const mine = await dump(p); assert.equal(mine.gigs.filter(g => g.date === '2022-07-02' && g.venue === 'Town Hall').length, 2); assert.equal(mine.shirts.length, 1);
  const file = await S.export_(p), q = await (await phone()).open(); await S.importFile(q, file); const theirs = await dump(q);
  assert.deepEqual(theirs.gigs, mine.gigs); assert.deepEqual(theirs.shirts, mine.shirts); for (const x of ['bands', 'venues', 'festivals', 'cities']) assert.deepEqual(theirs.raw[x].map(r => r.name).sort(), mine.raw[x].map(r => r.name).sort(), x);
  assert.deepEqual(await totals(q), await totals(p)); assert.equal(await S.viewText(q, '#/gigs'), await S.viewText(p, '#/gigs')); assert.equal(await S.viewText(q, '#/tshirts'), await S.viewText(p, '#/tshirts'));
  const back = await preview(p, file); assert.deepEqual([back.new, back.changed, back.removed, back['to decide'], back['already here']], ['0', '0', '0', undefined, '12']); const n = await preview(q, file); assert.deepEqual([n.new, n.changed, n.removed], ['0', '0', '0']);
});

test('ac14_gigLogReadsTheExport', async t => {
  const { open } = await S.start(t), p = await open(); await awkwardApp(p); const n = await totals(p), sheets = await S.sheetsOf(fs.readFileSync(await S.export_(p))), g = gigLog.parseWorkbook(sheets), past = g.rows.filter(r => r.date < '2026-12-23');
  assert.deepEqual(sheets[0].data[0].slice(0, 10), ['Date', 'City', 'Band', 'Venue', 'Type', 'Headliner?', 'International?', 'T-Shirt', 'Notes', 'Festival Name']); assert.deepEqual(g.skipped, []);
  assert.equal(past.length, n.sets); assert.equal(past.filter(r => r.headliner).length, n.headlineSets); assert.equal(g.rows.length, 12); assert.equal(g.shirts.length, 1);
  for (const r of S.data(sheets).slice(1)) assert.ok(r[0] instanceof Date); const sum = S.data(sheets).find(r => r[2] === '=Sum'); assert.equal(typeof sum[2], 'string'); assert.equal(S.data(sheets).find(r => r[2] === '1984')[8], '007');
  const first = g.rows[0]; assert.deepEqual([first.date, first.band, first.venue, first.city, first.type, first.headliner, first.intl, first.shirt], ['2019-03-14', 'Velvet Harbour', 'Corner Arcade', 'Melbourne', 'Tour', true, true, 'Y']);
});

test('ac15_backupAndRestoreBringBackEverything', async t => {
  const { open, phone } = await S.start(t), p = await open(); await S.importFile(p, SAMPLE); await go(p, '#/settings'); await button(p, 'Light mode').click();
  await S.rename(p, '#/bands', 'Paper Lanterns', 'Paper Lantern Club'); await answer(p, '2 gigs will change', 'Rename everywhere'); await p.getByRole('heading', { name: 'Paper Lantern Club' }).waitFor();
  await S.openGig(p, /Tin Comets.*2 Jul 2022/s); await button(p, 'Delete').click(); await answer(p, 'Delete this gig?', 'Delete gig'); await p.waitForFunction(() => location.hash === '#/gigs'); await S.editGig(p, /14 Mar 2019/); await p.getByLabel('Notes').nth(1).fill('Edited'); await S.saveGig(p);
  const file = S.temp('backup.json', fs.readFileSync(await S.backup(p))), mine = await dump(p), q = await (await phone()).open(); await q.locator('[data-restore]').setInputFiles(file); await answer(q, 'Restore this backup?', 'Restore'); await q.locator('.tiles').waitFor();
  const look = async x => [await totals(x), await S.viewText(x, '#/deleted'), await S.viewText(x, '#/upcoming'), await S.viewText(x, '#/gigs'), await S.viewText(x, '#/tshirts'), await S.viewText(x, '#/imports'), await x.evaluate(() => document.documentElement.dataset.theme)];
  assert.deepEqual((await dump(q)).raw, mine.raw); assert.deepEqual(await look(q), await look(p)); assert.equal((await look(q)).at(-1), 'light'); await S.reload(q); assert.deepEqual(await look(q), await look(p)); assert.match(await S.viewText(q, '#/deleted'), /Unknown venue, 2 Jul 2022/);
  await go(q, '#/bands'); await q.getByRole('link', { name: /Paper Lantern Club/ }).click(); await q.getByText('Also known as: Paper Lanterns').waitFor();
  const n = await preview(q, SAMPLE); assert.deepEqual([n.new, n['already here'], n['deleted here']], ['0', '8', '1']);      // old names and deletions still work
});
test('ac15_restoringOverDataComparesFirstAndOffersABackup', async t => {
  const { open, context } = await S.start(t, { now: '2026-12-20T12:00:00+11:00' }), p = await open(); await S.importFile(p, SAMPLE); const file = S.temp('backup.json', fs.readFileSync(await S.backup(p))), old = await dump(p);
  await context.clock.setFixedTime(new Date(S.NOON)); await S.reload(p); await S.addGig(p, { date: '2026-12-05', venue: 'Elsewhere', bands: ['Solo Act'] }); const now = await dump(p);
  await go(p, '#/settings'); const ask = async () => { await p.locator('[data-restore]').setInputFiles(file); await dialog(p).waitFor(); }; await ask();
  const rows = await dialog(p).locator('tr').evaluateAll(l => l.map(r => [...r.children].map(c => c.innerText.trim()))); assert.deepEqual(rows[0].slice(1), ['Backup', 'This app now']); assert.equal(rows[1][1], '20 Dec 2026'); assert.match(rows[1][2], /23 Dec 2026/); assert.deepEqual(rows[2].slice(1), ['6', '7']);
  assert.equal(await button(dialog(p), 'Save a backup first').count(), 1); await button(dialog(p), 'Cancel').click(); assert.deepEqual(await dump(p), now);
  await ask(); await S.saved(p, () => button(dialog(p), 'Save a backup first').click()); await answer(p, 'Backup saved', 'OK'); assert.deepEqual(await dump(p), now); await answer(p, 'Restore this backup?', 'Restore the backup'); await p.waitForFunction(() => location.hash === '#/home'); assert.deepEqual((await dump(p)).raw, old.raw);
});

const LETTERS = 'ABCDEFGHIJKL', banner = p => p.getByRole('region', { name: 'Backup reminder' });
const addNumber = (p, i) => S.addGig(p, { date: `2026-11-${10 + i}`, venue: `Room ${LETTERS[i].repeat(6)}`, bands: ['Glass Orchard'] });
test('ac16_reminderAtTheTenthGigNotNowForSevenDaysAndClearedByABackup', async t => {
  const { open, context } = await S.start(t), p = await open(), shows = async () => { await go(p, '#/home'); return await banner(p).count() > 0; }, day = async d => { await context.clock.setFixedTime(new Date(`${d}T12:00:00+11:00`)); await S.reload(p); return shows(); };
  await S.backup(p); for (let i = 0; i < 9; i++) { await addNumber(p, i); assert.equal(await shows(), false, `after gig ${i + 1}`); }
  await addNumber(p, 9); assert.equal(await shows(), true); assert.match(await banner(p).innerText(), /Keep the file off this phone, such as in OneDrive or Google Drive/); await S.reload(p); assert.equal(await shows(), true);
  await button(banner(p), 'Not now').click(); await banner(p).waitFor({ state: 'detached' }); assert.equal(await day('2026-12-24'), false); assert.equal(await day('2026-12-29'), false); assert.equal(await day('2026-12-30'), true);
  await S.saved(p, () => button(banner(p), 'Save a backup').click()); await answer(p, 'Backup saved', 'OK'); assert.equal(await shows(), false); assert.equal(await day('2027-06-30'), false);
});
test('ac16_oneChangeRemindsAfterThirtyDaysAndNoChangesNever', async t => {
  const { open, phone, context } = await S.start(t), p = await open(), other = await phone(), q = await other.open(); for (const x of [p, q]) { await S.importFile(x, SAMPLE); await S.backup(x); } await addNumber(p, 0);
  const day = async (c, x, d) => { await c.clock.setFixedTime(new Date(`${d}T12:00:00+11:00`)); await S.reload(x); await go(x, '#/home'); return await banner(x).count() > 0; };
  assert.equal(await day(context, p, '2027-01-21'), false); assert.equal(await day(context, p, '2027-01-22'), true); for (const d of ['2027-01-22', '2027-03-01', '2028-12-23']) assert.equal(await day(other.context, q, d), false, d);
});

// The browser itself refuses to store more, as a full phone does. It takes up to a minute to start refusing.
const fillPhone = async (p, context, origin) => {
  const cdp = await context.newCDPSession(p); await cdp.send('Storage.overrideQuotaForOrigin', { origin, quotaSize: 1 });
  const refused = () => p.evaluate(() => new Promise(done => { const r = indexedDB.open('test-probe', 1); r.onupgradeneeded = () => r.result.createObjectStore('x'); r.onerror = () => done(r.error.name); r.onsuccess = () => { const db = r.result, tx = db.transaction('x', 'readwrite'); tx.objectStore('x').put('y'.repeat(1000), 1); tx.oncomplete = () => { db.close(); done(''); }; tx.onabort = () => { db.close(); done(tx.error.name); }; }; }));
  for (let i = 0; i < 90; i++) { if (await refused() === 'QuotaExceededError') return; await new Promise(r => setTimeout(r, 1000)); }
  assert.fail('Could not make the browser run out of storage');
};
test('ac17_fullStorageSavesNothingLosesNothingAndExportStillWorks', async t => {
  const { open, context, phone, site } = await S.start(t), p = await open(); await S.importFile(p, SAMPLE); await go(p, '#/add'); await S.fillGig(p, { date: '2026-12-05', venue: 'Corner Arcade', city: 'Melbourne', bands: ['Glass Orchard', 'Solo Act'] }); const before = await dump(p);
  await fillPhone(p, context, site.origin);
  const full = async () => { const text = await answer(p, /was not saved/, 'OK'); assert.match(text, /storage is full/); };
  await button(p, 'Save gig').click(); await full(); assert.equal(await p.getByLabel('Date').inputValue(), '2026-12-05'); assert.equal(await p.getByLabel('Venue').inputValue(), 'Corner Arcade'); assert.deepEqual(await p.getByLabel('Band name').evaluateAll(l => l.map(i => i.value)), ['Glass Orchard', 'Solo Act']); assert.deepEqual(await dump(p), before);
  const more = await S.edited(SAMPLE, s => { for (let i = 0; i < 300; i++) S.data(s).push([new Date(Date.UTC(2021, 0, 1 + i)), 'Hobart', `Band Number ${i}`, `Room ${i}`, 'Tour', 'Y']); }); assert.equal((await preview(p, more)).new, '300'); await p.locator('[data-confirm-import]').click(); await full();
  assert.deepEqual(await dump(p), before); assert.deepEqual(await totals(p), SAMPLE_TOTALS);
  const sheet = await S.export_(p), file = S.temp('b.json', fs.readFileSync(await S.backup(p))); await S.reload(p); assert.deepEqual((await dump(p)).raw, before.raw); assert.deepEqual(await totals(p), SAMPLE_TOTALS);
  const q = await (await phone()).open(); await S.importFile(q, sheet); assert.deepEqual((await dump(q)).gigs, before.gigs); const r = await (await phone()).open(); await r.locator('[data-restore]').setInputFiles(file); await answer(r, 'Restore this backup?', 'Restore'); await r.locator('.tiles').waitFor(); assert.deepEqual((await dump(r)).raw, before.raw);
});
