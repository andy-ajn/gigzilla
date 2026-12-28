// Adding gigs from a friend's file, with the ticket price and who went (REQ-004, AC21 to AC28). All data is made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Tx, newState, newGigForm, newBand, saveGig, friendsOf, deleteFriend, rowsOf } from '../../app/js/core/model.js';
import { friendFile, readFriendFile, compare } from '../../app/js/core/compare.js';
import { planFriendGigs, addFriendGigs, peopleIn } from '../../app/js/core/friendgigs.js';
import { checkCode } from '../../app/js/core/backup.js';
import { done, NOW, TODAY } from '../helpers.mjs';

const f = t => ({ t, o: '', id: null });
const change = (state, fn) => { const tx = new Tx(state, { now: NOW, today: TODAY }), out = fn(tx); return [done(tx), out]; };
const form = ({ date, venue = '', festival = '', bands, price = '', friends = [] }) => ({ ...newGigForm(), date, where: festival ? 'festival' : 'venue', venue: f(venue), festival: f(festival), city: f('Hobart'), price, friends: friends.map(t => ({ id: null, t })), bands: bands.map(b => ({ ...newBand(), name: f(b.name || b), stage: f(b.stage || ''), headliner: !!b.headliner })) });
const diary = (...gigs) => gigs.reduce((s, g) => change(s, tx => saveGig(tx, form(g)))[0], newState(NOW));
const file = async (state, from) => readFriendFile(new Blob([await friendFile(state, { from, today: TODAY })]));
const show = s => [...s.gigs.values()].filter(g => !g.deletedAt).sort((a, b) => a.date.localeCompare(b.date)).map(g => [g.date, g.price ?? null, friendsOf(s, g).map(x => x.name).join()]);
const run = (s, d, o) => change(s, tx => addFriendGigs(tx, d, o));
const OLD = { date: '2019-03-14', venue: 'Corner Arcade', bands: ['Velvet Harbour'], price: '89.90', friends: ['Sam', 'Robin'] };
const FEST = { date: '2020-01-18', festival: 'Saltbush Festival', bands: [{ name: 'Night Ferry', stage: 'Hill Stage', headliner: true }, 'Tin Comets'], price: '0' };
const LAST = { date: '2021-05-05', venue: 'Rosella Rooms', bands: ['Glass Orchard'], friends: ['Andy'] };

test('gigs arrive with price and people, including the sender and not the reader, and only once', async () => {
  const d = await file(diary(OLD, FEST, LAST), 'Andy'); assert.deepEqual(peopleIn(d), ['Robin', 'Sam']);
  let [s, n] = run(newState(NOW), d, { me: 'sam' }); assert.deepEqual(n, { added: 3, updated: 0 });
  assert.deepEqual(show(s), [['2019-03-14', 8990, 'Andy,Robin'], ['2020-01-18', 0, 'Andy'], ['2021-05-05', null, 'Andy']]);
  const r = rowsOf(s).find(x => x.band === 'Night Ferry'); assert.deepEqual([r.festival, r.venue, r.headliner], ['Saltbush Festival', 'Hill Stage', true]);
  assert.deepEqual(run(s, d, { me: 'Sam' })[1], { added: 0, updated: 0 }); assert.equal(compare(s, d, TODAY).both.length, 3);
  // Still the same gig after its date and place are corrected here.
  const [id, g] = [...s.gigs].find(([, x]) => x.date === '2021-05-05'); [s] = change(s, tx => tx.put('gigs', { ...g, id, date: '2021-05-06', venueId: null })); assert.equal(planFriendGigs(s, d, 'Sam').news.length, 0);
});
test('a gig already here only has its gaps filled', async () => {
  const d = await file(diary(OLD, FEST), 'Andy'), s = diary({ ...OLD, price: '50', friends: ['Robin', 'Kim'] }, { ...FEST, price: '', friends: ['Andy'] });
  const p = planFriendGigs(s, d, 'Sam'); assert.equal(p.news.length, 0); assert.deepEqual(p.updates.map(x => [x.date, x.price, x.people]), [['2020-01-18', 0, []], ['2019-03-14', null, ['Andy']]]);
  const [t, n] = run(s, d, { me: 'Sam' }); assert.deepEqual(n, { added: 0, updated: 2 }); assert.deepEqual(show(t), [['2019-03-14', 5000, 'Andy,Kim,Robin'], ['2020-01-18', 0, 'Andy']]);
});
test('unticked gigs stay out, and two gigs on one day at one place both arrive', async () => {
  const d = await file(diary(OLD, LAST, { ...LAST, bands: ['Copper Finch'] }), 'Andy'); assert.deepEqual(show(run(newState(NOW), d, { off: new Set([0]) })[0]).map(x => x[0]), ['2021-05-05', '2021-05-05']);
});
test('look-alike and deleted names', async () => {
  const d = await file(diary({ ...OLD, venue: 'Corner Arcada', friends: ['Robyn', 'Alex'] }), 'Andy'); let s = diary({ date: '2018-01-01', venue: 'Corner Arcade', bands: ['Other'], friends: ['Robin', 'Alex'] });
  [s] = change(s, tx => deleteFriend(tx, [...s.friends.values()].find(x => x.name === 'Alex').id));
  const p = planFriendGigs(s, d); assert.deepEqual([p.back, p.similar.map(x => [x.name, x.match])], [['Alex'], [['Corner Arcada', 'Corner Arcade'], ['Robyn', 'Robin']]]);
  assert.equal(run(s, d)[0].venues.size, 2); const [t] = run(s, d, { use: Object.fromEntries(p.similar.map(x => [x.key, x.matchId])) }); assert.equal(t.venues.size, 1); assert.deepEqual(show(t)[1], ['2019-03-14', 8990, 'Alex,Andy,Robin']);
});
test('the sender\'s name is needed, and goes on each gig once', async () => {
  await assert.rejects(friendFile(diary(OLD), { from: ' ', today: TODAY }), /needs a name/);
  assert.deepEqual((await file(diary({ ...OLD, friends: ['andy', 'Sam'] }), 'Andy')).gigs[0].full.friends, ['andy', 'Sam']);
});
test('a file from the earlier version can be compared, and offers nothing to add', async () => {
  const pack = async (data, version) => new Blob([JSON.stringify({ about: '', format: 'gig-diary-friend-file', version, check: await checkCode(JSON.stringify(data)), data })]);
  const d = await readFriendFile(await pack({ from: '', gigs: [{ date: '2019-03-14', place: 'Corner Arcade', city: 'Hobart', bands: ['Velvet Harbour'] }] }, 1)), s = diary({ ...OLD, price: '' });
  assert.equal(compare(s, d, TODAY).both.length, 1); const p = planFriendGigs(newState(NOW), d); assert.deepEqual([p.news, p.updates], [[], []]);
  for (const bad of [{ d: '2020-02-31', v: 'X', b: [{ n: 'Y' }] }, { d: '2020-02-01', v: 'X', b: [{ n: 'Y' }], p: -5 }, { d: '2020-02-01', v: 'X', b: [] }, { d: '2020-02-01', v: 'X', b: [{ n: 'Y' }], w: 'Sam' }]) await assert.rejects(readFriendFile(await pack({ from: 'Andy', gigs: [bad] }, 2)), /damaged/);
});
test('a big file is quick enough', async () => {
  const many = Array.from({ length: 600 }, (_, i) => ({ date: new Date(Date.UTC(2000, 0, 1 + i * 9)).toISOString().slice(0, 10), venue: `Venue ${i % 90} ${(i * 7919).toString(36)}`, bands: [`Band ${(i * 104729).toString(36)}`, `Group ${(i * 1299709).toString(36)}`], friends: ['Robin'], price: '10' }));
  let s = newState(NOW); [s] = change(s, tx => { for (const g of many) saveGig(tx, form(g)); }); const d = await file(s, 'Andy'); let t = newState(NOW); [t] = change(t, tx => { for (const g of many.slice(0, 300)) saveGig(tx, form(g)); });
  const at = performance.now(); planFriendGigs(t, d); const mid = performance.now(); assert.equal(run(t, d)[1].added, 300); console.log(`plan ${Math.round(mid - at)} ms, add ${Math.round(performance.now() - mid)} ms`); assert.ok(performance.now() - at < 5000);
});
