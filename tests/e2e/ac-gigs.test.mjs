// REQ-001 acceptance tests: adding and editing gigs (AC1 to AC7) and dates (AC18).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { serve } from '../../tools/serve.mjs';
import { chromium } from './browser.mjs';
import * as S from './steps.mjs';
const { button, go, totals, dump, answer, dialog, SAMPLE, SAMPLE_TOTALS } = S;

// A browser with a real profile folder, so it can be closed or killed and opened again.
async function realPhone(t) {
  const site = await serve({ '/gigzilla/': S.DIST }), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gig-ac-profile-')); let context;
  t.after(async () => { await context?.close().catch(() => {}); await site.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const open = async (hash = '') => { context = await chromium.launchPersistentContext(dir, S.MELBOURNE); context.setDefaultTimeout(8000); await context.clock.install({ time: new Date(S.NOON) }); const p = context.pages()[0] || await context.newPage(); await p.goto(`${site.origin}/gigzilla/${hash}`); await S.ready(p); return p; };
  const kill = async () => { const gone = new Promise(r => context.on('close', r)); for (const pid of execFileSync('pgrep', ['-f', dir]).toString().trim().split('\n')) try { process.kill(+pid, 'SIGKILL'); } catch { /* already gone */ } await gone; };
  return { open, kill, close: () => context.close() };
}

test('ac1_addAGigCountsItAndItIsThereAfterReopening', async t => {
  const phone = await realPhone(t); let p = await phone.open();
  await p.getByRole('link', { name: 'Add your first gig' }).click();
  await S.fillGig(p, { date: '2026-12-05', venue: 'Corner Arcade', city: 'Melbourne', bands: ['Glass Orchard', 'Paper Lanterns'] }); await p.getByLabel('Type').fill('Tour');
  assert.deepEqual([await p.getByLabel('Headliner').nth(0).isChecked(), await p.getByLabel('Headliner').nth(1).isChecked()], [true, false]);
  await S.saveGig(p);
  const check = async () => {
    const n = await totals(p); assert.deepEqual([n.gigs, n.headlineSets, n.bands, n.sets], [1, 1, 2, 2]);
    const text = await S.openGig(p, /Corner Arcade/); for (const w of ['Corner Arcade', '5 Dec 2026', 'Melbourne', 'Tour', 'Paper Lanterns']) assert.ok(text.includes(w), w);
    assert.match(text, /Glass Orchard\s+★ Headliner/); assert.equal(text.match(/★ Headliner/g).length, 1);
  };
  await check(); await phone.close(); p = await phone.open(); await check();
});

test('ac2_savingWithSomethingMissingNamesItAndKeepsTheTyping', async t => {
  const { open } = await S.start(t), p = await open('#/add'), error = p.locator('#form-error');
  const values = () => p.locator('[data-form] input:not([type=checkbox])').evaluateAll(l => l.map(i => i.value)), save = async () => { await button(p, 'Save gig').click(); await error.waitFor(); const v = await values(); assert.equal((await dump(p)).raw.gigs.length, 0); return v; };
  await S.fillGig(p, { date: '', venue: 'Corner Arcade', city: 'Melbourne', bands: ['Glass Orchard'] });
  assert.ok((await save()).join().includes('Corner Arcade,Melbourne,,,Glass Orchard')); assert.match(await error.innerText(), /date/i); assert.doesNotMatch(await error.innerText(), /band|venue/i);
  await p.getByLabel('Date').fill('2026-12-05'); await p.getByLabel('Band name').fill('');
  assert.ok((await save()).join().startsWith('2026-12-05,Corner Arcade,Melbourne')); assert.match(await error.innerText(), /band/i); assert.doesNotMatch(await error.innerText(), /date|venue/i);
  await p.getByLabel('Band name').fill('Glass Orchard'); await p.getByLabel('Venue').fill('');
  assert.ok((await save()).join().includes('Melbourne,,,Glass Orchard')); assert.match(await error.innerText(), /venue or a festival/i); assert.doesNotMatch(await error.innerText(), /date|band/i);
  await button(p, 'At a festival').click(); await save(); assert.match(await error.innerText(), /festival or a venue/i);
  assert.deepEqual(await totals(p), { gigs: 0, headlineSets: 0, bands: 0, sets: 0, venues: 0, festivals: 0, places: 0 });
});

test('ac2_cancellingAnEditLeavesTheGigUnchanged', async t => {
  const { open } = await S.start(t), p = await open(); await S.importFile(p, SAMPLE); const before = await dump(p);
  await S.editGig(p, /14 Mar 2019/); await p.getByLabel('Venue').fill('Somewhere Else'); await p.getByLabel('Notes').nth(1).fill('Changed'); await button(p, 'Remove band 1').click();
  await button(p, 'Cancel').click(); if (await dialog(p).count()) await button(p, 'Throw it away').click();
  await button(p, 'Delete').waitFor(); assert.deepEqual(await dump(p), before);
  await go(p, '#/home'); assert.equal(await button(p, 'Continue').count(), 0); await S.reload(p); assert.deepEqual(await dump(p), before); assert.match(await S.openGig(p, /14 Mar 2019/), /Corner Arcade[\s\S]*Great opener/);
});

test('ac3_namesAreSuggestedReusedAndQuestioned', async t => {
  const { open } = await S.start(t), p = await open(); await S.importFile(p, SAMPLE);
  const names = async () => (await dump(p)).raw.bands.map(b => b.name).sort(), four = ['Night Ferry', 'Paper Lanterns', 'Tin Comets', 'Velvet Harbour'];
  await go(p, '#/add'); await p.getByLabel('Band name').pressSequentially('velv'); assert.deepEqual(await p.getByRole('listbox').getByRole('button').allInnerTexts(), ['Velvet Harbour']);
  await S.fillGig(p, { date: '2026-12-05', venue: 'Corner Arcade', bands: ['the velvet harbour'] }); await S.saveGig(p); assert.equal(await dialog(p).count(), 0);
  assert.deepEqual(await names(), four); assert.match(await p.locator('#view').innerText(), /Velvet Harbour/); assert.doesNotMatch(await p.locator('#view').innerText(), /the velvet harbour/);
  await go(p, '#/add'); await S.fillGig(p, { date: '2026-12-06', venue: 'Corner Arcade', bands: ['Velvet Harbor'] }); await button(p, 'Save gig').click();
  await answer(p, 'Did you mean Velvet Harbour?', 'Yes, use Velvet Harbour'); await button(p, 'Delete').waitFor(); assert.deepEqual(await names(), four);
  await go(p, '#/add'); await S.fillGig(p, { date: '2026-12-07', venue: 'Corner Arcade', bands: ['Velvet Harbor'] }); await button(p, 'Save gig').click();
  await answer(p, 'Did you mean Velvet Harbour?', "No, it's a new band"); await button(p, 'Delete').waitFor(); assert.deepEqual(await names(), [...four, 'Velvet Harbor'].sort());
  assert.equal((await totals(p)).bands, 5); await go(p, '#/bands'); for (const n of ['Velvet Harbour', 'Velvet Harbor']) assert.equal(await p.locator(`.list b:text-is("${n}")`).count(), 1);
});

test('ac4_renameABandEverywhereAfterSayingHowManyGigs', async t => {
  const { open } = await S.start(t), p = await open(); await S.importFile(p, SAMPLE); const before = await dump(p);
  await S.rename(p, '#/bands', 'Paper Lanterns', 'Paper Lantern Club'); await dialog(p).waitFor(); assert.match(await dialog(p).innerText(), /^2 gigs will change/); assert.deepEqual(await dump(p), before);
  await button(dialog(p), 'Rename everywhere').click(); await p.getByRole('heading', { name: 'Paper Lantern Club' }).waitFor();
  for (const gig of [/14 Mar 2019/, /19 Jan 2020/]) { const text = await S.openGig(p, gig); assert.match(text, /Paper Lantern Club/); assert.doesNotMatch(text, /Paper Lanterns/); }
  assert.deepEqual(await totals(p), SAMPLE_TOTALS);
});

test('ac4_renamingOntoAnotherBandAsksToJoin', async t => {
  const { open } = await S.start(t), p = await open(); await S.importFile(p, SAMPLE); const before = await dump(p);
  await S.rename(p, '#/bands', 'Night Ferry', 'Tin Comets'); await answer(p, /Join these two bands\?/, 'No, change nothing'); assert.deepEqual(await dump(p), before); await button(p, 'Cancel').click(); await answer(p, /Throw away/, 'Throw it away'); await p.getByRole('heading', { name: 'Night Ferry' }).waitFor();
  await S.rename(p, '#/bands', 'Night Ferry', 'Tin Comets'); await answer(p, /Join these two bands\?/, 'Yes, join them'); await p.getByRole('heading', { name: 'Tin Comets' }).waitFor();
  const after = await dump(p), all = after.gigs.flatMap(g => g.sets.map(s => s.band)); assert.equal(all.filter(b => b === 'Tin Comets').length, 4); assert.ok(!all.includes('Night Ferry')); assert.equal(after.raw.bands.length, 3);
  assert.deepEqual(await totals(p), { ...SAMPLE_TOTALS, bands: 3 }); await go(p, '#/bands'); assert.equal(await p.locator('.list li').count(), 3);
});

for (let [what, list, from, to, gigs, other, tile] of [['venue', '#/venues', 'Town Hall', 'Grand Hall', 2, 'Corner Arcade', 'venues'], ['festival', '#/festivals', 'Saltbush Festival', 'Desert Weekend', 2, null, 'festivals'], ['city', '#/cities', 'Geelong', 'Torquay', 2, 'Sydney', 'places']])
  test(`ac4_a${what[0].toUpperCase()}${what.slice(1)}CanBeRenamedAndJoinedTheSameWay`, async t => {
    const { open } = await S.start(t), p = await open(); await S.importFile(p, SAMPLE); const field = { venue: g => g.venue, festival: g => g.festival, city: g => g.sets[0].city }[what];
    await S.rename(p, list, from, to); await dialog(p).waitFor(); assert.match(await dialog(p).innerText(), new RegExp(`^${gigs} gigs will change`)); await button(dialog(p), 'Rename everywhere').click(); await p.getByRole('heading', { name: to }).waitFor();
    let d = await dump(p); assert.equal(d.gigs.filter(g => field(g) === to).length, gigs); assert.equal(d.gigs.filter(g => field(g) === from).length, 0); assert.deepEqual(await totals(p), SAMPLE_TOTALS);
    if (!other) { await S.addGig(p, { date: '2021-01-16', venue: 'Elsewhere', bands: ['Solo Act'] }); await S.editGig(p, /16 Jan 2021/); await button(p, 'At a festival').click(); await p.getByLabel('Festival', { exact: true }).fill('Driftwood'); await S.saveGig(p); other = 'Driftwood'; }
    const before = await dump(p), had = (await totals(p))[tile]; await S.rename(p, list, other, to); await answer(p, /^Join these two/, 'No, change nothing'); assert.deepEqual(await dump(p), before);
    await button(p, 'Next').click(); await answer(p, /^Join these two/, 'Yes, join them'); await p.getByRole('heading', { name: to }).waitFor();
    d = await dump(p); assert.equal(d.gigs.filter(g => field(g) === other).length, 0); assert.equal(d.gigs.filter(g => field(g) === to).length, gigs + before.gigs.filter(g => field(g) === other).length); assert.equal((await totals(p))[tile], had - 1);
  });

test('ac5_changingTheVenueOnOneGigLeavesTheOther', async t => {
  const { open } = await S.start(t), p = await open(); await S.importFile(p, SAMPLE);
  await S.editGig(p, /20 Feb 2027/, '#/upcoming'); await p.getByLabel('Venue').fill('Town Hall Geelong'); await S.saveGig(p); await p.getByRole('heading', { name: 'Town Hall Geelong' }).waitFor();
  await S.openGig(p, /Night Ferry.*2 Jul 2022/s); assert.equal(await p.locator('#view h1').innerText(), 'Town Hall');
  await S.openGig(p, /20 Feb 2027/, '#/upcoming'); assert.equal(await p.locator('#view h1').innerText(), 'Town Hall Geelong');
});

test('ac6_deleteAsksFirstAndRestoreBringsTheGigBack', async t => {
  const { open } = await S.start(t), p = await open(); await S.importFile(p, SAMPLE); const before = (await dump(p)).gigs;
  await S.openGig(p, /14 Mar 2019/); await button(p, 'Delete').click(); const text = await answer(p, 'Delete this gig?', 'Keep it'); for (const w of ['Corner Arcade', '14 Mar 2019', '2 bands', 'Velvet Harbour', 'Paper Lanterns']) assert.ok(text.includes(w), w);
  assert.deepEqual(await totals(p), SAMPLE_TOTALS);
  await S.openGig(p, /14 Mar 2019/); await button(p, 'Delete').click(); await answer(p, 'Delete this gig?', 'Delete gig'); await p.waitForFunction(() => location.hash === '#/gigs');
  let n = await totals(p); assert.deepEqual([n.gigs, n.sets], [4, 6]); await S.reload(p);
  await go(p, '#/settings'); await p.getByRole('link', { name: /Recently deleted/ }).click(); await button(p, 'Restore Corner Arcade, 14 Mar 2019').click(); await p.getByText('Nothing here.').waitFor();
  n = await totals(p); assert.deepEqual([n.gigs, n.sets], [5, 8]); assert.match(await S.openGig(p, /14 Mar 2019/), /Great opener/); assert.deepEqual((await dump(p)).gigs, before);
});

test('ac6_removingTheOnlyBandOffersToDeleteTheGig', async t => {
  const { open } = await S.start(t), p = await open(); await S.importFile(p, SAMPLE); const before = await dump(p);
  await S.editGig(p, /19 Jan 2020/); await button(p, 'Remove band 1').click(); await answer(p, /Delete the gig instead/, 'Keep it'); assert.equal(await p.getByLabel('Band name').inputValue(), 'Paper Lanterns'); assert.deepEqual(await dump(p), before);
  await button(p, 'Remove band 1').click(); await answer(p, /Delete the gig instead/, 'Delete the gig'); await p.waitForFunction(() => location.hash === '#/gigs'); const n = await totals(p); assert.deepEqual([n.gigs, n.sets], [4, 7]);
  assert.match(await S.viewText(p, '#/deleted'), /Saltbush Festival, 19 Jan 2020/);
});

test('ac6_aBandRemovedFromAGigCanBeRestored', async t => {
  const { open } = await S.start(t), p = await open(); await S.importFile(p, SAMPLE); await S.editGig(p, /14 Mar 2019/); await button(p, 'Remove band 2').click(); await S.saveGig(p); assert.equal((await totals(p)).sets, 7);
  await go(p, '#/deleted'); await button(p, 'Restore Paper Lanterns').click(); await p.getByText('Nothing here.').waitFor(); assert.deepEqual(await totals(p), SAMPLE_TOTALS); assert.match(await S.openGig(p, /14 Mar 2019/), /Great opener/);
});

const typed = async p => [await p.getByLabel('Date').inputValue(), await p.getByLabel('Venue').inputValue(), ...await p.getByLabel('Band name').evaluateAll(l => l.map(i => i.value))];
test('ac7_forceClosingKeepsAnUnsavedNewGig', async t => {
  const phone = await realPhone(t); let p = await phone.open(); await S.importFile(p, SAMPLE); await go(p, '#/add');
  const entry = ['2026-12-05', 'Corner Arcade', 'Glass Orchard', 'Paper Lanterns']; await S.fillGig(p, { date: entry[0], venue: entry[1], bands: entry.slice(2) }); await p.waitForTimeout(200); await phone.kill();
  p = await phone.open(); assert.equal(await button(p, 'Discard').count(), 1); assert.deepEqual(await totals(p), SAMPLE_TOTALS); await button(p, 'Continue').click(); assert.deepEqual(await typed(p), entry); assert.deepEqual(await totals(p), SAMPLE_TOTALS);
  await button(p, 'Continue').click(); await S.saveGig(p); const n = await totals(p); assert.deepEqual([n.gigs, n.sets], [6, 10]); assert.equal(await button(p, 'Continue').count(), 0);
  await go(p, '#/add'); await S.fillGig(p, { date: '2026-12-06', venue: 'Elsewhere', bands: ['Solo Act'] }); await p.waitForTimeout(200); await phone.kill();
  p = await phone.open(); await button(p, 'Discard').click(); assert.equal((await totals(p)).gigs, 6); await S.reload(p); assert.equal(await button(p, 'Continue').count(), 0); await go(p, '#/add'); assert.deepEqual(await typed(p), ['', '', '']);
});
test('ac7_forceClosingKeepsAnUnfinishedEditAndTheSavedGig', async t => {
  const phone = await realPhone(t); let p = await phone.open(); await S.importFile(p, SAMPLE); const before = await dump(p);
  await S.editGig(p, /14 Mar 2019/); await p.getByLabel('Venue').fill('Another Room'); await p.getByLabel('Notes').nth(1).fill('Half a thought'); await p.getByLabel('International').nth(1).check(); await p.waitForTimeout(200); await phone.kill();
  p = await phone.open(); assert.deepEqual(await dump(p), before); assert.match(await S.openGig(p, /14 Mar 2019/), /Corner Arcade[\s\S]*Great opener/); await button(p, 'Continue').click();
  assert.deepEqual(await typed(p), ['2019-03-14', 'Another Room', 'Velvet Harbour', 'Paper Lanterns']); assert.equal(await p.getByLabel('Notes').nth(1).inputValue(), 'Half a thought'); assert.equal(await p.getByLabel('International').nth(1).isChecked(), true);
  await S.saveGig(p); assert.match(await p.locator('#view').innerText(), /Another Room[\s\S]*Half a thought/); assert.deepEqual(await totals(p).then(n => [n.gigs, n.sets]), [5, 8]);
});

test('ac18_todayIsUpcomingAndCountsFromTomorrowEvenIfLeftOpen', async t => {
  const { open, context } = await S.start(t), p = await open('#/add'); await S.fillGig(p, { date: '2026-12-23', venue: 'Corner Arcade', bands: ['Glass Orchard'] }); await S.saveGig(p); assert.equal(await dialog(p).count(), 0);
  assert.match(await S.viewText(p, '#/upcoming'), /Glass Orchard[\s\S]*Today/); assert.equal((await totals(p)).gigs, 0);
  await S.editGig(p, /Glass Orchard/, '#/upcoming'); await p.getByLabel('Notes').fill('Tonight'); await S.saveGig(p);
  await go(p, '#/home'); await context.clock.runFor('11:59:00'); assert.equal(await p.locator('.tiles').count(), 0);          // 11:59 pm Melbourne time
  await context.clock.runFor('00:02:00'); await p.locator('.tiles').waitFor(); assert.doesNotMatch(await p.locator('#view').innerText(), /Next up|Today/);   // nothing was tapped
  const n = await totals(p); assert.deepEqual([n.gigs, n.sets], [1, 1]); assert.match(await S.viewText(p, '#/upcoming'), /No upcoming gigs/);
  await S.editGig(p, /23 Dec 2026/); await p.getByLabel('Notes').fill('Great night'); await S.saveGig(p); assert.match(await p.locator('#view').innerText(), /Great night/);
});
test('ac18_aDateMoreThanTwoYearsAheadIsQuestioned', async t => {
  const { open } = await S.start(t), p = await open('#/add'); await S.fillGig(p, { date: '2028-12-24', venue: 'Corner Arcade', bands: ['Glass Orchard'] }); await button(p, 'Save gig').click();
  await answer(p, 'Check the date', 'Change it'); assert.equal((await dump(p)).raw.gigs.length, 0); assert.equal(await p.getByLabel('Band name').inputValue(), 'Glass Orchard');
  await button(p, 'Save gig').click(); await answer(p, 'Check the date', "Yes, that's right"); await button(p, 'Delete').waitFor(); await S.addGig(p, { date: '2028-12-23', venue: 'Corner Arcade', bands: ['Glass Orchard'] });   // exactly two years: no question
  assert.equal((await dump(p)).raw.gigs.length, 2);
});
