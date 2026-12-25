// REQ-003 acceptance tests, AC1 to AC7: notes and ratings. They drive the built app on a phone-sized screen, in Melbourne time.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as S from './steps.mjs';
import * as B from './req-002-steps.mjs';
import * as C from './req-003-steps.mjs';
import * as K from './req-003-check.mjs';
import { chromium } from './browser.mjs';
import { serve } from '../../tools/serve.mjs';
const { go, button, viewText } = S, { PICK, until } = B, { NIGHT, line } = K;

const quick = async (p, text) => { await go(p, '#/home'); await button(p, 'Add note').first().click(); await p.locator('#f-text').fill(text); await button(p, 'Save').click(); await p.locator('.prose').first().waitFor(); };
const gigNotes = async p => Object.fromEntries((await C.values(p)).map(g => [g.at, g.notes]));
const rows = async (p, h) => (await S.section(p, h).locator('li').allInnerTexts()).map(line);
const shows = (p, what) => C.group(p, what).locator('b').innerText();
const becomes = (p, what, v) => until(async () => await shows(p, what) === v, `${what} shows ${v}`);
const star = (p, what, n) => C.group(p, what).locator('.stars button').nth(n - 1);

test('ac1_quickNoteInTwoTapsWithNoSignal', async t => {
  const { p, context, open, errors } = await K.phoneWithGig(t);
  await S.editGig(p, 'Glass Orchard', '#/upcoming'); await p.getByLabel('Notes').first().fill('Band note'); await S.saveGig(p); const sets = (await B.records(p)).sets; assert.ok(sets.some(s => s.notes === 'Band note'));
  await K.goOffline(p, context); let q = await K.restart(p, open);
  for (const text of ['Great sound', 'Two encores']) {
    await button(q, 'Add note').tap(); await q.locator('#f-text').waitFor(); await q.keyboard.type(text); await button(q, 'Save').tap();      // two taps: the typing needs none
    await q.locator('.prose').waitFor(); q = await K.restart(q, open);
  }
  await S.openGig(q, 'Glass Orchard', '#/upcoming'); assert.equal(await q.locator('.prose').innerText(), 'Great sound\nTwo encores');
  assert.deepEqual((await B.records(q)).gigs.map(g => g.notes), ['Great sound\nTwo encores']); assert.deepEqual((await B.records(q)).sets, sets); assert.deepEqual(errors, []);
});

test('ac2_homeButtonsFromMidnightUntilNoonTheNextDay', async t => {
  const { p, context } = await S.start(t, { now: '2026-12-22T12:00:00+11:00' }).then(async s => ({ ...s, p: await s.open() }));
  await S.addGig(p, NIGHT); await go(p, '#/home');
  const at = time => context.clock.pauseAt(new Date(time)), n = async () => [await button(p, 'Add note').count(), await button(p, 'Add photo').count()], both = async (want, what) => { await until(async () => JSON.stringify(await n()) === JSON.stringify(want), what, 3000); await S.reload(p); assert.deepEqual(await n(), want, `${what}, after opening again`); };
  await at('2026-12-22T23:59:30+11:00'); await both([0, 0], 'nothing the night before');
  await context.clock.runFor(31000); await both([1, 1], 'there from midnight, with the app left open');
  await at('2026-12-23T21:00:00+11:00'); await both([1, 1], 'there in the evening');
  await at('2026-12-24T11:58:30+11:00'); await both([1, 1], 'there the next morning');
  await context.clock.runFor(89000); assert.deepEqual(await n(), [1, 1], 'still there at 11:59:59');
  await context.clock.runFor(1500); await both([0, 0], 'gone at noon, with the app left open');
});
test('ac2_twoGigsEachGetTheirOwnNote_andNoGigNoButtons', async t => {
  const { p } = await K.phoneWithGig(t); await S.addGig(p, { ...NIGHT, venue: 'Corner Arcade', bands: ['Paper Lanterns'] });
  for (const [venue, text] of [['Corner Arcade', 'For the arcade'], ['Rosella Rooms', 'For the rooms']]) {
    await go(p, '#/home'); assert.equal(await button(p, 'Add note').count(), 2); await p.getByRole('region', { name: venue }).getByRole('button', { name: 'Add note' }).click(); await p.locator('#f-text').fill(text); await button(p, 'Save').click(); await p.getByRole('heading', { name: venue }).waitFor();
  }
  assert.deepEqual(await gigNotes(p), { 'Corner Arcade': 'For the arcade', 'Rosella Rooms': 'For the rooms' });
  const s = await S.start(t), q = await s.open(); await S.importFile(q, S.SAMPLE); await go(q, '#/home'); assert.equal(await button(q, 'Add note').count() + await button(q, 'Add photo').count(), 0);
});

test('ac3_typingSurvivesAForceClose', async t => {
  // A real browser with its own folder, killed part way, as a phone kills an app.
  const site = await serve({ '/gigzilla/': S.DIST }), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gig-kill-')); let context;
  t.after(async () => { await context?.close().catch(() => {}); await site.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const open = async () => { context = await chromium.launchPersistentContext(dir, S.MELBOURNE); context.setDefaultTimeout(8000); const p = await context.newPage(); await p.goto(`${site.origin}/gigzilla/`); await S.ready(p); return p; };
  const p = await open(), today = await p.evaluate(() => new Date().toLocaleDateString('sv')); await S.addGig(p, { ...NIGHT, date: today }); await go(p, '#/home'); await button(p, 'Add note').click(); await p.locator('#f-text').fill('First line\nHalf a tho'); await p.waitForTimeout(300);
  const mine = fs.readdirSync('/proc').filter(n => /^\d+$/.test(n)).filter(n => { try { return fs.readFileSync(`/proc/${n}/cmdline`, 'utf8').includes(dir); } catch { return false; } }); assert.ok(mine.length, 'found the browser'); const gone = new Promise(ok => context.on('close', ok));
  for (const n of mine) try { process.kill(+n, 'SIGKILL'); } catch { /* already gone with its parent */ } await gone; fs.rmSync(path.join(dir, 'SingletonLock'), { force: true });
  const q = await open(); assert.match(await q.locator('#banners').innerText(), /Unfinished entry[\s\S]*Rosella Rooms/); await button(q, 'Continue').click(); assert.equal(await q.locator('#f-text').inputValue(), 'First line\nHalf a tho'); await button(q, 'Save').click(); await q.locator('.prose').waitFor(); assert.equal((await B.records(q)).gigs[0].notes, 'First line\nHalf a tho');
});
test('ac3_twoWindowsBothKeepTheirNote', async t => {
  const { p, open, errors } = await K.phoneWithGig(t), q = await open(); await go(p, '#/home');
  for (const [x, text] of [[p, 'Window one'], [q, 'Window two']]) { await button(x, 'Add note').click(); const fresh = button(x, 'Start a different one'); if (await fresh.count()) await fresh.click(); await x.locator('#f-text').fill(text); }
  await Promise.all([p, q].map(x => button(x, 'Save').click())); for (const x of [p, q]) await x.locator('.prose').waitFor(); assert.deepEqual((await B.records(p)).gigs[0].notes.split('\n').sort(), ['Window one', 'Window two']); assert.equal((await S.dialog(p).count()) + (await S.dialog(q).count()), 0); assert.deepEqual(errors, []);
});
test('ac3_aQuickNoteAndAnUnfinishedEditAreBothKept', async t => {
  const { p } = await K.phoneWithGig(t); await p.getByRole('link', { name: 'Edit', exact: true }).click(); await p.getByLabel('Ticket price').fill('45'); await p.getByLabel('Notes').first().fill('Late start'); await p.waitForTimeout(200);
  await quick(p, 'Great sound'); await p.getByRole('link', { name: 'Edit', exact: true }).click(); await button(p, 'Continue').first().click(); assert.equal(await p.getByLabel('Ticket price').inputValue(), '45'); await S.saveGig(p); assert.equal(await S.dialog(p).count(), 0);
  const { gigs: [g], sets } = await B.records(p); assert.deepEqual([g.notes, g.price], ['Great sound', 4500]); assert.ok(sets.some(s => s.notes === 'Late start'));
});

test('ac4_searchFindsNotesAndSetlists', async t => {
  const { p } = await K.phoneWithSampleC(t, { withPhotos: false }), found = async q => { await go(p, '#/search'); await p.locator('#q').fill(q); return (await p.locator('#view .list a').allInnerTexts()).map(line); };
  assert.deepEqual(await found('paper moon'), []); const rained = await found('rained'); assert.equal(rained.length, 1); assert.match(rained[0], /Saltbush Festival.*18 Jan 2020/);
  await S.editGig(p, PICK.jan18); await p.locator('details.setlist summary').first().click(); await p.locator('#f-bands-0-setlist').fill('Slow Tide\nPaper Moon'); await S.saveGig(p); const moon = await found('paper moon'); assert.equal(moon.length, 1); assert.match(moon[0], /18 Jan 2020/);
});
test('ac4_aNoteAppearsExactlyAsTyped', async t => {
  const { p } = await K.phoneWithGig(t), text = 'A <b>bold</b> start & "finish"\n\n<img src=x onerror=alert(1)>\n  - indented  twice\n&amp; done'; await C.editNotes(p, text);
  const note = p.locator('.prose'); assert.equal(await note.innerText(), text); assert.equal(await note.locator('*').count(), 0); await p.getByRole('link', { name: 'Edit notes' }).click(); assert.equal(await p.locator('#f-text').inputValue(), text);
});

test('ac5_tapForWholeStarsAndAgainForTheHalf', async t => {
  const s = await S.start(t), p = await s.open(); await B.sampleB(p); await S.openGig(p, PICK.jan18); const all = ['the gig', 'Night Ferry', 'Tin Comets', 'Velvet Harbour']; for (const w of all) assert.equal(await shows(p, w), 'Not rated');
  await star(p, 'the gig', 4).tap(); await becomes(p, 'the gig', '4'); await star(p, 'Tin Comets', 4).tap(); await becomes(p, 'Tin Comets', '4'); await star(p, 'Tin Comets', 4).tap(); await becomes(p, 'Tin Comets', '3½');
  const q = await K.restart(p, s.open); await S.openGig(q, PICK.jan18); assert.deepEqual(await Promise.all(all.map(w => shows(q, w))), ['4', 'Not rated', '3½', 'Not rated']);
  await C.group(q, 'Tin Comets').getByRole('button', { name: /^Clear/ }).tap(); await becomes(q, 'Tin Comets', 'Not rated'); const r = await K.restart(q, s.open); await S.openGig(r, PICK.jan18); assert.deepEqual(await Promise.all(all.map(w => shows(r, w))), ['4', 'Not rated', 'Not rated', 'Not rated']);
});
test('ac5_aGigCanBeRatedOnItsDayButNotBefore', async t => {
  const { p } = await K.phoneWithGig(t); assert.equal(await p.locator('.stars').count(), 4); await star(p, 'the gig', 3).tap(); await becomes(p, 'the gig', '3');
  await S.addGig(p, { ...NIGHT, date: '2026-12-24' }); assert.equal(await p.locator('.stars').count(), 0); assert.equal((await B.records(p)).gigs.find(g => g.date === '2026-12-24').rating, undefined);
});

test('ac6_topRatedAndAverages', async t => {
  const { p } = await K.phoneWithSampleC(t, { withPhotos: false }); await go(p, '#/stats');
  assert.deepEqual(await rows(p, 'Top rated bands'), ['Night Ferry 2 ratings ★ 4½', 'Velvet Harbour 2 ratings ★ 4½', 'Tin Comets 1 rating ★ 3']);
  assert.deepEqual((await rows(p, 'Top rated gigs')).map(x => [x.match(/\d+ \w+ \d{4}/)[0], x.match(/★ (.*)$/)[1]]), [['14 Mar 2019', '4½'], ['18 Jan 2020', '4'], ['2 Jul 2022', '3']]);
  await B.openBand(p, 'Velvet Harbour'); assert.match(await viewText(p), /4½ average from 2 ratings/); await B.openBand(p, 'Paper Lanterns'); assert.doesNotMatch(await viewText(p), /average/);
  // The same average from fewer ratings comes after, although its name isn't last.
  await S.openGig(p, PICK.jan19); await C.rate(p, 'Paper Lanterns', 4.5); await go(p, '#/stats'); assert.deepEqual((await rows(p, 'Top rated bands')).map(x => x.replace(/ \d+ rating.*/, '')), ['Night Ferry', 'Velvet Harbour', 'Paper Lanterns', 'Tin Comets']);
});

test('ac7_ratingsByKeyboardAndScreenReader', async t => {
  const { p } = await K.phoneWithGig(t), says = async what => (await C.group(p, what).ariaSnapshot()).split('\n')[0]; assert.match(await says('Glass Orchard'), /group "Rating for Glass Orchard: Not rated"/);
  assert.deepEqual(await C.group(p, 'the gig').getByRole('button').evaluateAll(l => l.map(b => b.getAttribute('aria-label'))), ['1 star', '2 stars', '3 stars', '4 stars', '5 stars']);
  // Only the Tab, Enter and space keys, starting from the top of the page.
  await p.evaluate(() => document.activeElement.blur()); const tabTo = async name => { for (let i = 0; i < 60; i++) { await p.keyboard.press('Tab'); if (await p.evaluate(() => { const a = document.activeElement, g = a.closest('[role=group]'); return g ? `${g.dataset.what}|${a.getAttribute('aria-label')}` : ''; }) === name) return; } assert.fail(`never reached ${name}`); };
  await tabTo('the gig|4 stars'); await p.keyboard.press('Enter'); await until(async () => /: 4 stars"/.test(await says('the gig')), 'set to 4'); await p.keyboard.press('Space'); await until(async () => /: 3½ stars"/.test(await says('the gig')), 'set to 3½');
  await tabTo('Glass Orchard|1 star'); await p.keyboard.press('Enter'); await until(async () => /: 1 star"/.test(await says('Glass Orchard')), 'set to 1'); await p.keyboard.press('Enter'); await until(async () => /: ½ star"/.test(await says('Glass Orchard')), 'set to ½');
  await tabTo('Glass Orchard|Clear the rating for Glass Orchard'); await p.keyboard.press('Enter'); await until(async () => /Not rated"/.test(await says('Glass Orchard')), 'cleared');
});
test('ac7_everyStarIsBigEnoughOnANarrowScreen', async t => {
  const { p } = await K.phoneWithGig(t); await p.setViewportSize({ width: 320, height: 640 }); await C.rate(p, 'Copper Finch', 3.5); const boxes = await p.locator('.stars button').evaluateAll(l => l.map(b => { const r = b.getBoundingClientRect(); return { x: r.x, y: r.y + scrollY, w: r.width, h: r.height }; })); assert.equal(boxes.length, 20);
  for (const [i, b] of boxes.entries()) { assert.ok(b.w >= 44 && b.h >= 44 && b.x >= 0 && b.x + b.w <= 320, JSON.stringify(b)); if (i % 5) assert.ok(b.x >= boxes[i - 1].x + boxes[i - 1].w - 0.01 || b.y > boxes[i - 1].y, 'stars overlap'); }
  // Nothing covers a star: a tap in the middle, or near any edge, reaches it.
  for (const b of await p.locator('.stars button').all()) { await b.evaluate(x => x.scrollIntoView({ block: 'center' })); assert.ok(await b.evaluate(x => { const r = x.getBoundingClientRect(); return [[22, 22], [2, 22], [41, 22], [22, 2], [22, 41]].every(([a, c]) => x.contains(document.elementFromPoint(r.x + a, r.y + c))); })); }
});
