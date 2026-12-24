// REQ-005: the Friends area beside Gigs, Venues and Bands. Sample B is in req-002-steps.mjs, and here it also has Jordan, who is on no gigs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as S from './steps.mjs';
import * as B from './req-002-steps.mjs';
const { go, button, viewText } = S, { rows, openFriend } = B;

const EVERYONE = ['Alex Last together 19 Jan 2020 · 1 upcoming 3', 'Sam Last together 2 Jul 2022 3', 'Jordan 0'];
const TOP = ['Home', 'Bands', 'Gigs', 'Venues', 'Friends'], BOTTOM = ['Upcoming', 'Calendar', 'Stats', 'More'];
async function sample(t) { const app = await S.start(t), p = await app.open(); await B.sampleB(p); await B.addFriend(p, 'Jordan'); await go(p, '#/friends'); return { ...app, p }; }
const filter = (p, key, choice) => p.locator(`[data-filter=${key}]`).selectOption(choice);
const names = async p => (await rows(p)).map(x => x.replace(/ Last together.*?\d{4}| · \d+ upcoming/g, ''));

test('req005_ac1_friendsIsInTheTopRowOfTheBar', async t => {
  const { open, errors } = await S.start(t), p = await open();
  for (const width of [320, 384]) {
    await p.setViewportSize({ width, height: 832 });
    for (const h of ['#/friends', '#/home', '#/bands', '#/gigs', '#/venues', '#/upcoming', '#/calendar', '#/stats', '#/more']) {
      await go(p, h);
      const links = await p.locator('nav a').evaluateAll(l => l.map(a => { const r = a.getBoundingClientRect(), w = document.createRange(); w.selectNodeContents(a); const x = w.getBoundingClientRect(); return { text: a.textContent, top: Math.round(r.top), left: x.left, right: x.right, height: x.height, fits: x.left >= r.left && x.right <= r.right }; }));
      const tops = [...new Set(links.map(l => l.top))]; assert.equal(tops.length, 2, h);
      const row = n => links.filter(l => l.top === tops[n]).sort((a, b) => a.left - b.left);
      assert.deepEqual([row(0), row(1)].map(r => r.map(l => l.text)), [TOP, BOTTOM]);
      for (const r of [row(0), row(1)]) r.forEach((l, i) => { assert.ok(l.fits, `${l.text} is cut off at ${width}`); assert.ok(l.height < 25, `${l.text} wraps at ${width}`); if (i) assert.ok(l.left - r[i - 1].right >= 4, `${r[i - 1].text} and ${l.text} are too close at ${width}`); });
      assert.deepEqual(await p.locator('nav [aria-current=page]').allInnerTexts(), [h[2].toUpperCase() + h.slice(3)]);
    }
    assert.equal(Math.round((await p.locator('nav').boundingBox()).height), 89, 'as tall as when it had eight links');
  }
  await go(p, '#/home'); await p.locator('nav').getByRole('link', { name: 'Friends' }).click(); await p.getByRole('heading', { name: 'Friends', exact: true }).waitFor(); assert.deepEqual(errors, []);
});

test('req005_ac2_ac3_theListAndFindAFriend', async t => {
  const { p, errors } = await sample(t); assert.deepEqual(await rows(p), EVERYONE);
  await p.getByLabel('Find a friend').fill('jo'); assert.deepEqual(await rows(p), ['Jordan 0']);
  await p.getByLabel('Find a friend').fill('zz'); assert.deepEqual(await rows(p), []); assert.match(await viewText(p), /0 results/);
  await go(p, '#/bands'); await go(p, '#/friends'); assert.deepEqual(await rows(p), EVERYONE); assert.equal(await p.getByLabel('Find a friend').inputValue(), ''); assert.deepEqual(errors, []);
});

test('req005_ac4_filtersNarrowTheList', async t => {
  const { p, errors } = await sample(t);
  for (const [key, choice, want] of [['year', '2019', ['Alex 1']], ['year', '2020', ['Alex 2', 'Sam 2']], ['year', '2022', ['Sam 1']], ['city', { label: 'Sydney' }, ['Sam 1']], ['genre', { label: 'Thrash metal' }, ['Alex 2', 'Sam 1']]]) {
    await filter(p, key, choice); assert.deepEqual(await names(p), want, JSON.stringify(choice));
    await button(p, 'Clear').click(); assert.deepEqual(await rows(p), EVERYONE);
  }
  // The date covers only the matching gigs, and the upcoming count ignores the filter.
  await filter(p, 'year', '2019'); assert.deepEqual(await rows(p), ['Alex Last together 14 Mar 2019 · 1 upcoming 1']); assert.deepEqual(errors, []);
});

test('req005_ac5_homeHasAFriendsTile', async t => {
  const { p, phone, errors } = await sample(t), tile = p.locator('.tile', { hasText: /friends?$/ });
  await go(p, '#/home'); assert.equal((await S.tiles(p)).friends, '2'); assert.equal(await p.locator('.tile').count(), 8);
  await filter(p, 'year', '2019'); assert.equal((await S.tiles(p)).friend, '1'); await tile.click(); await p.getByRole('heading', { name: 'Friends', exact: true }).waitFor(); assert.deepEqual(await names(p), ['Alex 1']);
  const q = await (await phone()).open(); await S.importFile(q, S.SAMPLE); await go(q, '#/home'); assert.deepEqual(Object.keys(await S.tiles(q)), ['gigs', 'headline sets', 'different bands', 'sets', 'venues & stages', 'festival', 'places']); assert.deepEqual(errors, []);
});

test('req005_ac6_nobodyOnTheListYet', async t => {
  const { open, errors } = await S.start(t), p = await open('#/friends');
  assert.match(await viewText(p), /Nobody yet/); assert.equal(await p.locator('[data-filter]').count(), 0); await p.getByRole('link', { name: 'Add a friend' }).waitFor();
  await B.addFriend(p, 'Alex'); await go(p, '#/friends'); assert.deepEqual(await rows(p), ['Alex 0']); assert.deepEqual(errors, []);
});

test('req005_ac7_moreNoLongerListsFriendsAndTheRestStillWorks', async t => {
  const { p, errors } = await sample(t);
  await go(p, '#/more'); assert.equal(await p.locator('#view a', { hasText: 'Friends' }).count(), 0); assert.equal(await p.locator('#view a', { hasText: 'Genres' }).count(), 1);
  await go(p, '#/friends'); await p.getByRole('link', { name: 'Look up friends together' }).click(); await p.getByRole('heading', { name: 'Look up friends' }).waitFor();
  await S.rename(p, '#/friends', 'Alex', 'Lex'); await button(S.dialog(p), 'Rename everywhere').click(); await p.getByRole('heading', { name: 'Lex', exact: true }).waitFor(); await go(p, '#/friends'); assert.deepEqual(await names(p), ['Lex 3', 'Sam 3', 'Jordan 0']);
  await openFriend(p, 'Sam'); await button(p, 'Delete').click(); await S.answer(p, 'Delete Sam?', 'Delete friend'); await p.waitForFunction(() => location.hash === '#/friends'); assert.deepEqual(await names(p), ['Lex 3', 'Jordan 0']);
  await p.getByLabel('Find a friend').fill('sam'); assert.deepEqual(await rows(p), []); await go(p, '#/home'); assert.equal((await S.tiles(p)).friend, '1'); assert.deepEqual(errors, []);
});

test('req005_ac8_worksOfflineAndFilesKeepEverything', async t => {
  const { p, context, phone, errors } = await sample(t), before = await B.saved(p), backup = await S.backup(p), sheet = await S.export_(p);
  await p.waitForFunction(() => navigator.serviceWorker.controller || navigator.serviceWorker.ready); await context.setOffline(true); await S.reload(p);
  await go(p, '#/friends'); assert.deepEqual(await rows(p), EVERYONE); await filter(p, 'year', '2020'); assert.deepEqual(await names(p), ['Alex 2', 'Sam 2']); await B.addFriend(p, 'Riley'); await button(p, 'Delete').click(); await S.answer(p, 'Delete Riley?', 'Delete friend');
  const q = await (await phone()).open(); await q.locator('#view [data-restore]').setInputFiles(S.temp('backup.json', fs.readFileSync(backup))); await button(S.dialog(q), 'Restore').click(); await q.locator('.tiles').waitFor(); assert.deepEqual(await B.saved(q), before);
  const r = await (await phone()).open(); await S.importFile(r, S.temp('export.xlsx', fs.readFileSync(sheet))); assert.deepEqual((await B.saved(r)).who, before.who); assert.deepEqual(errors, []);
});
