// Sorting the Bands and Friends lists by most gigs or A to Z. Sample B is in req-002-steps.mjs. Here it has one
// more gig, so Velvet Harbour has the most, and a friend who is on no gigs.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from './steps.mjs';
import * as B from './req-002-steps.mjs';
const { go, button } = S;

const names = async p => (await p.locator('.list b').allTextContents());
const pressed = p => p.getByRole('group', { name: 'Sort by' }).locator('[aria-pressed=true]').allTextContents();
const heading = (p, name) => p.getByRole('heading', { name, exact: true }).waitFor();
async function sample(t) { const app = await S.start(t), p = await app.open(); await B.sampleB(p); await B.addFriend(p, 'Aaron'); await S.addGig(p, { date: '2018-05-05', venue: 'Corner Arcade', bands: ['Velvet Harbour'] }); return { ...app, p }; }

test('Bands and Friends sort by most gigs or A to Z, and each remembers its choice', async t => {
  const { p, errors } = await sample(t);
  await go(p, '#/bands'); await heading(p, 'Bands'); const most = await names(p), az = [...most].sort();
  assert.deepEqual(await pressed(p), ['Most gigs']); assert.equal(most[0], 'Velvet Harbour'); assert.notDeepEqual(most, az);
  await button(p, 'A to Z').click(); assert.deepEqual(await names(p), az); assert.deepEqual(await pressed(p), ['A to Z']);
  assert.equal(await p.evaluate(() => document.activeElement.textContent), 'A to Z');
  await go(p, '#/friends'); await heading(p, 'Friends'); assert.deepEqual(await pressed(p), ['Most gigs']); assert.deepEqual(await names(p), ['Alex', 'Sam', 'Aaron']);
  await button(p, 'A to Z').click(); assert.deepEqual(await names(p), ['Aaron', 'Alex', 'Sam']);
  await S.reload(p); await heading(p, 'Friends'); assert.deepEqual(await names(p), ['Aaron', 'Alex', 'Sam']);
  await button(p, 'Most gigs').click(); assert.deepEqual(await names(p), ['Alex', 'Sam', 'Aaron']);
  await go(p, '#/bands'); await heading(p, 'Bands'); assert.deepEqual(await names(p), az); await button(p, 'Most gigs').click(); assert.deepEqual(await names(p), most);
  assert.deepEqual(errors, []);
});

test('A to Z works with the search and filters, and only Bands and Friends have it', async t => {
  const { p, errors } = await sample(t);
  await go(p, '#/bands'); await heading(p, 'Bands'); await button(p, 'A to Z').click();
  await p.locator('[data-filter=year]').selectOption('2019'); assert.deepEqual(await names(p), ['Paper Lanterns', 'Velvet Harbour']);
  await p.getByLabel('Find a band').fill('velvet'); assert.deepEqual(await names(p), ['Velvet Harbour']); assert.deepEqual(await pressed(p), ['A to Z']);
  for (const [page, title] of [['venues', 'Venues'], ['festivals', 'Festivals'], ['cities', 'Places']]) { await go(p, `#/${page}`); await heading(p, title); assert.equal(await p.locator('[data-sort]').count(), 0); }
  assert.deepEqual(errors, []);
});
