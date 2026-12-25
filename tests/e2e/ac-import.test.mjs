// REQ-001 acceptance tests: import (AC8 to AC12) and editing an exported spreadsheet (AC23 to AC26).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as S from './steps.mjs';
import { gigLog } from '../helpers.mjs';
const { button, go, totals, dump, answer, dialog, preview, confirm, fold, at, col, data, SAMPLE, SAMPLE_TOTALS } = S;

test('ac8_sampleATotalsMatchGigLogsOwnCode', async t => {
  const { open } = await S.start(t), p = await open(); assert.equal(await p.getByRole('link', { name: 'Add your first gig' }).count(), 1); await S.importFile(p, SAMPLE);
  assert.deepEqual(await totals(p), SAMPLE_TOTALS); assert.match(await S.viewText(p, '#/venues'), /Unknown venue/);
  assert.match(await S.viewText(p, '#/upcoming'), /1 gig · 1 band/); assert.equal(await p.locator('.list li').count(), 1);
  const g = gigLog.parseWorkbook(await S.sheetsOf(fs.readFileSync(SAMPLE))), past = g.rows.filter(r => r.date < '2026-12-23'), n = f => new Set(past.map(f).filter(Boolean)).size;
  assert.deepEqual({ gigs: n(gigLog.showKey), headlineSets: past.filter(r => r.headliner).length, bands: n(r => r.band), sets: past.length, venues: n(r => r.venue), festivals: n(r => r.festival), places: n(r => r.city) }, SAMPLE_TOTALS);
  assert.equal(new Set(g.rows.filter(r => r.date >= '2026-12-23').map(gigLog.showKey)).size, 1);
});

test('ac9_previewListsSkippedMergedAndUnreadAndTheReportCanBeReopened', async t => {
  const { open } = await S.start(t), p = await open();
  const file = await S.edited(SAMPLE, s => { data(s).forEach((r, i) => r.push(i ? 'x' : 'Seat number')); });
  const reads = async () => {
    const skipped = await fold(p, 'Skipped'); assert.match(skipped, /^Skipped \(2\)/); assert.match(skipped, /Row 11: missing or unreadable date\s+31\/02\/2021 · Melbourne · Tin Comets · Corner Arcade · Tour · Y/); assert.match(skipped, /Row 12: no band\s+5 May 2021 · Melbourne · Corner Arcade · Tour · Y/);
    assert.match(await fold(p, 'Spellings merged'), /\(1\)\s+“The Velvet Harbour” → Velvet Harbour/); assert.match(await fold(p, 'Columns not read'), /Seat number/);
  };
  const n = await preview(p, file); assert.deepEqual([n.new, n.skipped, n.merged], ['9', '2', '1']); await reads();
  await button(p, 'Cancel').click(); await p.waitForFunction(() => location.hash === '#/settings'); assert.equal((await dump(p)).raw.gigs.length, 0); await S.reload(p); assert.equal((await totals(p)).gigs, 0);
  await preview(p, file); await confirm(p); assert.deepEqual(await totals(p), SAMPLE_TOTALS); await S.reload(p);
  await go(p, '#/settings'); await p.getByRole('link', { name: 'Past imports' }).click(); await p.getByRole('link', { name: /edited\.xlsx/ }).click(); await p.getByRole('heading', { name: 'edited.xlsx' }).waitFor(); await reads();
});
test('ac9_cancellingWithDataInTheAppChangesNothing', async t => {
  const { open } = await S.start(t), p = await open(); await S.importFile(p, SAMPLE); const before = await dump(p), file = await S.edited(SAMPLE, s => { data(s).push([new Date('2021-08-08'), 'Hobart', 'Copper Finch', 'Old Rooms']); });
  assert.equal((await preview(p, file)).new, '1'); assert.equal(await fold(p, 'Columns not read'), null); await button(p, 'Cancel').click(); await p.waitForFunction(() => location.hash === '#/settings'); assert.deepEqual(await dump(p), before);
});

test('ac10_importingAgainKeepsMyChanges', async t => {
  const { open } = await S.start(t), p = await open(); await S.importFile(p, SAMPLE);
  await S.rename(p, '#/bands', 'Paper Lanterns', 'Paper Lantern Club'); await answer(p, '2 gigs will change', 'Rename everywhere'); await p.getByRole('heading', { name: 'Paper Lantern Club' }).waitFor();
  await S.editGig(p, /14 Mar 2019/); await p.getByLabel('Notes').nth(1).fill('Best opener ever'); await S.saveGig(p);
  await S.openGig(p, /Tin Comets.*2 Jul 2022/s); await button(p, 'Delete').click(); await answer(p, 'Delete this gig?', 'Delete gig'); await p.waitForFunction(() => location.hash === '#/gigs');
  await S.addGig(p, { date: '2026-12-05', venue: 'Corner Arcade', bands: ['Glass Orchard'] });
  const file = await S.edited(SAMPLE, s => { data(s).push([new Date('2021-08-08'), 'Hobart', 'Copper Finch', 'Old Rooms', 'Tour', 'Y']); }), n = await preview(p, file);
  assert.deepEqual([n.new, n['already here'], n['deleted here']], ['1', '8', '1']); assert.equal((await p.locator('[data-confirm-import]').innerText()).trim(), 'Update from the spreadsheet'); await confirm(p);
  const kept = async () => {
    assert.equal((await totals(p)).sets, 9); const gig = await S.openGig(p, /14 Mar 2019/); assert.match(gig, /Paper Lantern Club[\s\S]*Best opener ever/);
    assert.match(await S.openGig(p, /19 Jan 2020/), /Paper Lantern Club/); assert.match(await S.openGig(p, /5 Dec 2026/), /Glass Orchard/); assert.doesNotMatch(await S.viewText(p, '#/gigs'), /Unknown venue/); assert.match(await S.openGig(p, /8 Aug 2021/), /Copper Finch/);
    assert.doesNotMatch(await S.viewText(p, '#/bands'), /Paper Lanterns/);
  };
  await kept(); const after = await dump(p), again = await preview(p, file); assert.deepEqual([again.new, again['already here'], again['deleted here']], ['0', '9', '1']); await button(p, 'Cancel').click(); await p.waitForFunction(() => location.hash !== '#/import'); assert.deepEqual(await dump(p), after); await kept();
});

test('ac11_replaceEverythingWarnsOffersABackupAndCanBeCancelled', async t => {
  const { open, phone } = await S.start(t), p = await open(); await S.importFile(p, SAMPLE); const before = await dump(p);
  const other = await S.edited(SAMPLE, s => { data(s).splice(1, 99, [new Date('2021-08-08'), 'Hobart', 'Copper Finch', 'Old Rooms', 'Tour', 'Y']); }), title = 'Replace everything?';
  const ask = async () => { await preview(p, other); await button(p, 'Replace everything').first().click(); await p.locator('[data-confirm-import]').click(); await dialog(p).waitFor(); };
  await ask(); assert.match(await dialog(p).innerText(), /\b6 gigs\b/); assert.equal(await button(dialog(p), 'Save a backup first').count(), 1); assert.deepEqual(await dump(p), before);
  await button(dialog(p), 'Cancel').click(); assert.deepEqual(await dump(p), before);
  // Saving a backup, then changing your mind.
  await p.locator('[data-confirm-import]').click(); let file = await S.saved(p, () => button(dialog(p), 'Save a backup first').click()); await answer(p, 'Backup saved', 'OK'); await answer(p, title, 'Cancel'); assert.deepEqual(await dump(p), before);
  // Saving a backup, then going ahead. The backup really holds what was replaced.
  await p.locator('[data-confirm-import]').click(); file = await S.saved(p, () => button(dialog(p), 'Save a backup first').click()); await answer(p, 'Backup saved', 'OK'); assert.deepEqual(await dump(p), before); await answer(p, title, 'Replace everything'); await p.waitForFunction(() => location.hash !== '#/import');
  assert.deepEqual((await dump(p)).gigs.map(g => g.date), ['2021-08-08']); const q = await (await phone()).open(); await q.locator('[data-restore]').setInputFiles(S.temp('b.json', fs.readFileSync(file))); await answer(q, 'Restore this backup?', 'Restore'); await q.locator('.tiles').waitFor(); assert.deepEqual((await dump(q)).raw, before.raw);
  // Without a backup.
  await preview(p, SAMPLE); await button(p, 'Replace everything').first().click(); await p.locator('[data-confirm-import]').click(); assert.match(await answer(p, title, 'Replace without a backup'), /\b1 gig\b/); await p.waitForFunction(() => location.hash !== '#/import'); assert.deepEqual(await totals(p), SAMPLE_TOTALS); assert.deepEqual((await dump(p)).gigs, before.gigs);
});

test('ac12_badFilesAreExplainedAndChangeNothing', async t => {
  const { open } = await S.start(t), p = await open(); await S.importFile(p, SAMPLE); const good = fs.readFileSync(await S.backup(p), 'utf8'), before = await dump(p);
  const refuse = async (input, file, words) => {
    await go(p, '#/settings'); await p.locator(`main ${input}`).setInputFiles(file); await dialog(p).waitFor(); const text = await dialog(p).innerText(); assert.match(text, words); assert.match(text, /records are unchanged/); assert.doesNotMatch(text, /undefined|Error:|JSON|null/);
    await button(dialog(p), 'OK').click(); assert.deepEqual(await dump(p), before); assert.deepEqual(await totals(p), SAMPLE_TOTALS);
  };
  await refuse('[data-import]', S.temp('photo.xlsx', fs.readFileSync(S.GIG_LOG + 'icons/icon-512.png')), /isn't a spreadsheet/);
  await refuse('[data-import]', await S.edited(SAMPLE, s => { data(s)[0][2] = 'Who'; }), /no "Band" heading/);
  await refuse('[data-restore]', S.temp('cut.json', good.slice(0, good.length / 2)), /damaged/);
  await refuse('[data-restore]', S.temp('altered.json', good.replace('Great opener', 'Grim opener')), /damaged/);
  const [head, ...rest] = good.split('\n'), b = JSON.parse(head); await refuse('[data-restore]', S.temp('newer.backup', [JSON.stringify({ ...b, version: b.version + 1 }), ...rest].join('\n')), /newer version of the app/);
});

// Each of these starts with Sample A imported into an empty app, then exported.
async function exported(t) { const { open, phone } = await S.start(t), p = await open(); await S.importFile(p, SAMPLE); return { p, phone, file: await S.export_(p), before: await dump(p) }; }
const PL = s => at(s, '2019-03-14', 'Paper Lanterns'), NF = s => at(s, '2022-07-02', 'Night Ferry'), TC = s => at(s, '2022-07-02', 'Tin Comets');
const change = (p, name) => p.locator('label.change', { hasText: name });

test('ac23_editsAndANewRowInAnExportedFileComeBack', async t => {
  const { p, file, before } = await exported(t), edited = await S.edited(file, s => {
    PL(s)[col('notes')] = 'Best opener ever'; at(s, '2019-03-14', 'Velvet Harbour')[col('shirt')] = null; NF(s)[col('venue')] = 'Harbour Hall';
    data(s).push([new Date('2019-03-14'), 'Melbourne', 'Glass Orchard', 'Corner Arcade', 'Tour']);
  });
  const n = await preview(p, edited); assert.deepEqual([n.new, n.changed, n.removed], ['1', '3', '0']); assert.equal(await p.locator('label.change').count(), 3); assert.equal(await p.locator('label.change input:checked').count(), 3);
  assert.match(await change(p, 'Paper Lanterns').innerText(), /Notes: Great opener → Best opener ever/); assert.match(await change(p, 'Velvet Harbour').innerText(), /T-shirt: Band T-shirt → None/); assert.match(await change(p, '2 Jul 2022').innerText(), /Venue: Town Hall → Harbour Hall/);
  assert.match(await fold(p, 'New'), /Glass Orchard/); assert.deepEqual(await dump(p), before); await p.locator('[data-confirm-import]').click(); assert.match(await dialog(p).innerText(), /backup/i); await button(dialog(p), 'Carry on without a backup').click(); await p.waitForFunction(() => location.hash !== '#/import');
  const all = await totals(p); assert.deepEqual([all.gigs, all.sets], [5, 9]);
  const d = await dump(p), gig = d.gigs.find(g => g.date === '2019-03-14'), band = b => gig.sets.find(s => s.band === b); assert.equal(band('Paper Lanterns').notes, 'Best opener ever'); assert.equal(band('Velvet Harbour').shirt, ''); assert.ok(band('Glass Orchard'));
  assert.match(await S.openGig(p, /14 Mar 2019/), /3 bands[\s\S]*Best opener ever/); await S.openGig(p, /Night Ferry.*2 Jul 2022/s); assert.equal(await p.locator('h1').innerText(), 'Harbour Hall'); await S.openGig(p, /20 Feb 2027/, '#/upcoming'); assert.equal(await p.locator('h1').innerText(), 'Town Hall');
  const again = await preview(p, edited); assert.deepEqual([again.new, again.changed, again.removed, again['to decide']], ['0', '0', '0', undefined]);
});
test('ac23_anUntickedChangeIsNotMade', async t => {
  const { p, file, before } = await exported(t), edited = await S.edited(file, s => { PL(s)[col('notes')] = 'Best opener ever'; NF(s)[col('venue')] = 'Harbour Hall'; });
  await preview(p, edited); await change(p, 'Paper Lanterns').getByRole('checkbox').uncheck(); await confirm(p); const d = await dump(p);
  assert.deepEqual(d.gigs.find(g => g.date === '2019-03-14'), before.gigs.find(g => g.date === '2019-03-14')); assert.ok(d.gigs.some(g => g.venue === 'Harbour Hall')); assert.match(await S.openGig(p, /14 Mar 2019/), /Great opener/);
});

const both = async t => {
  const x = await exported(t), { p, file } = x; await S.editGig(p, /14 Mar 2019/); await p.getByLabel('Notes').nth(1).fill('Loud'); await S.saveGig(p); await S.editGig(p, /19 Jan 2020/); await p.getByLabel('Notes').fill('Only in the app'); await S.saveGig(p);
  return { ...x, quiet: s => { PL(s)[col('notes')] = 'Quiet'; NF(s)[col('city')] = 'Newcastle'; }, file, before: await dump(p) };
};
const note = (d, date) => d.gigs.find(g => g.date === date).sets.find(s => s.band === 'Paper Lanterns').notes;
test('ac24_changedOnBothSidesAsksWithTheAppsValueSelected', async t => {
  const { p, file, quiet } = await both(t), edited = await S.edited(file, quiet), clash = p.locator('fieldset.clash');
  let n = await preview(p, edited); assert.deepEqual([n['to decide'], n.changed, n.new, n.removed], ['1', '1', '0', '0']); assert.equal(await clash.count(), 1); assert.match(await clash.innerText(), /Loud[\s\S]*Quiet/);
  assert.equal(await clash.getByRole('radio', { name: /The app: Loud/ }).isChecked(), true); assert.equal(await clash.getByRole('radio', { name: /Quiet/ }).isChecked(), false); assert.doesNotMatch(await section_(p), /Only in the app/);
  await confirm(p); let d = await dump(p); assert.equal(note(d, '2019-03-14'), 'Loud'); assert.equal(note(d, '2020-01-19'), 'Only in the app'); assert.ok(d.gigs.some(g => g.sets[0].city === 'Newcastle'));
  await preview(p, edited); await clash.getByRole('radio', { name: /Quiet/ }).check(); await confirm(p); d = await dump(p); assert.equal(note(d, '2019-03-14'), 'Quiet'); assert.equal(note(d, '2020-01-19'), 'Only in the app');
});
const section_ = p => p.locator('#view').innerText();
test('ac24_withoutTheHiddenCopyEveryDifferenceAsks', async t => {
  const { p, file, quiet, before } = await both(t), edited = await S.edited(file, s => { quiet(s); return s.slice(0, 2); }), clash = p.locator('fieldset.clash');
  const n = await preview(p, edited); assert.deepEqual([n['to decide'], n.changed, n.new], ['3', '0', '0']); assert.equal(await clash.count(), 3); assert.equal(await clash.getByRole('radio', { name: /^The app/, checked: true }).count(), 3);
  assert.deepEqual(await dump(p), before); await clash.filter({ hasText: 'Quiet' }).getByRole('radio', { name: /Quiet/ }).check(); await confirm(p); const d = await dump(p);
  assert.equal(note(d, '2019-03-14'), 'Quiet'); assert.equal(note(d, '2020-01-19'), 'Only in the app'); assert.ok(!d.gigs.some(g => g.sets[0].city === 'Newcastle'));
});

test('ac25_aRemovedRowIsListedButOnlyRemovedIfTicked', async t => {
  const { p, file, before } = await exported(t), removed = await S.edited(file, s => S.dropRow(s, TC(s))), box = S.section(p, /^Removed from/).getByRole('checkbox');
  assert.equal((await preview(p, removed)).removed, '1'); assert.equal(await box.count(), 1); assert.equal(await box.isChecked(), false); assert.match(await S.section(p, /^Removed from/).innerText(), /2 Jul 2022 · Unknown venue · Tin Comets/);
  await p.locator('[data-confirm-import]').click({ force: true }); assert.equal(await dialog(p).count(), 0); let n = await totals(p); assert.deepEqual([n.gigs, n.sets], [5, 8]); assert.deepEqual(await dump(p), before);
  // Confirming another change with the removal still unticked.
  await preview(p, await S.edited(file, s => { S.dropRow(s, TC(s)); PL(s)[col('notes')] = 'Best opener ever'; })); assert.equal(await box.isChecked(), false); await confirm(p); n = await totals(p); assert.deepEqual([n.gigs, n.sets], [5, 8]);
  await preview(p, removed); await box.check(); await confirm(p); n = await totals(p); assert.deepEqual([n.gigs, n.sets], [4, 7]);
  await go(p, '#/deleted'); await button(p, 'Restore Unknown venue, 2 Jul 2022').click(); await p.getByText('Nothing here.').waitFor(); n = await totals(p); assert.deepEqual([n.gigs, n.sets], [5, 8]);
});
test('ac25_anUnreadableDateIsSkippedAndTheRecordIsUnchanged', async t => {
  const { p, file, before } = await exported(t), n = await preview(p, await S.edited(file, s => { TC(s)[0] = '31/02/2022'; }));
  assert.deepEqual([n.skipped, n.new, n.changed, n.removed], ['1', '0', '0', '0']); assert.match(await fold(p, 'Skipped'), /date can't be read[\s\S]*31\/02\/2022[\s\S]*Tin Comets/);
  await p.locator('[data-confirm-import]').click({ force: true }); assert.deepEqual(await dump(p), before); assert.match(await S.viewText(p, '#/gigs'), /Tin Comets\s+2 Jul 2022/);
});

test('ac26_theSameNewNameOnEveryRowIsOneRename', async t => {
  const { p, file } = await exported(t), n = await preview(p, await S.edited(file, s => { PL(s)[col('band')] = 'Paper Lantern Club'; at(s, '2020-01-19', 'Paper Lanterns')[col('band')] = 'Paper Lantern Club'; }));
  assert.deepEqual([n.changed, n.new, n.removed], ['1', '0', '0']); assert.match(await p.locator('label.change').innerText(), /Rename everywhere[\s\S]*Paper Lanterns → Paper Lantern Club[\s\S]*2 gigs/); await confirm(p);
  assert.equal((await totals(p)).bands, 4); for (const g of [/14 Mar 2019/, /19 Jan 2020/]) assert.match(await S.openGig(p, g), /Paper Lantern Club/);
});
test('ac26_theNewNameOnOneRowChangesOnlyThatGig', async t => {
  const { p, file } = await exported(t); await preview(p, await S.edited(file, s => { PL(s)[col('band')] = 'Paper Lantern Club'; })); assert.doesNotMatch(await section_(p), /Rename everywhere/); await confirm(p);
  assert.equal((await totals(p)).bands, 5); assert.match(await S.openGig(p, /14 Mar 2019/), /Paper Lantern Club/); assert.match(await S.openGig(p, /19 Jan 2020/), /Paper Lanterns/);
});
