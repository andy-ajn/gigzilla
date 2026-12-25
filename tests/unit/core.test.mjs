import test from 'node:test';
import assert from 'node:assert/strict';
import { keyOf, toDate, isSimilar, isFarAhead, until, hash } from '../../app/js/core/names.js';
import * as M from '../../app/js/core/model.js';
import { makeBackup, readBackup } from '../../app/js/core/backup.js';
import { backupStatus, snoozed, backedUp } from '../../app/js/core/reminder.js';
import { gigLog, appWithSampleA, done, find, named, totals, NOW, TODAY, uniq } from '../helpers.mjs';

const tx = (s, o = {}) => new M.Tx(s, { now: NOW, today: TODAY, ...o });
const f = t => ({ t, o: '', id: null });
const form = (o, ...bands) => ({ ...M.newGigForm(), date: '2026-12-05', venue: f('Corner Arcade'), city: f('Melbourne'), type: 'Tour',
  bands: bands.map((b, i) => ({ ...M.newBand(i === 0), name: f(b) })), ...o });
const save = (s, fm, choices) => { const t = tx(s); const id = M.saveGig(t, fm, choices); return [done(t), id]; };

test('names and dates follow Gig Log', () => {
  for (const n of ['The Velvet Harbour', 'Café & Co', 'cafe and co', '!!!', 'Björk', 'the the', '']) assert.equal(keyOf(n), gigLog.keyOf(n));
  for (const d of ['31/02/2021', '1/2/2020', '2020-01-02', 43831, 5, 'x', new Date(Date.UTC(1993, 0, 5)), '1.2.1999']) assert.equal(toDate(d), gigLog.toDate(d));
});
test('similar names differ by one letter and have five or more', () => {
  for (const [a, b] of [['Velvet Harbour', 'Velvet Harbor'], ['Muses', 'Musez'], ['Ferry', 'xFerry'], ['Night Ferry', 'Night Fery']]) assert.ok(isSimilar(a, b) && isSimilar(b, a), a);
  for (const [a, b] of [['Muse', 'Mused'], ['The Velvet Harbour', 'velvet harbour'], ['Night Ferry', 'Nihgt Ferry'], ['Abcdef', 'Abcxyz'], ['Tin Comets', 'Tin Cometsxx']]) assert.ok(!isSimilar(a, b), a);
});
test('dates: far ahead, and until', () => {
  assert.equal(isFarAhead('2028-12-23', TODAY), false); assert.equal(isFarAhead('2028-12-24', TODAY), true);
  assert.equal(until('2026-12-23', TODAY), 'Today'); assert.equal(until('2026-12-24', TODAY), 'Tomorrow');
});

test('add a gig, then edit it', () => {
  let [s, id] = save(M.emptyState(), form({}, 'Glass Orchard', 'Paper Lanterns'));
  assert.deepEqual(totals(s), { gigs: 1, head: 1, bands: 2, sets: 2, venues: 1, festivals: 0, places: 1 });
  const e = M.gigForm(s, id);
  e.bands[1].notes = 'Loud'; e.bands.push({ ...M.newBand(), name: f('the glass orchard') });
  assert.deepEqual(M.repeatedBands(e), ['the glass orchard']);
  [s] = save(s, e);
  assert.equal(totals(s).bands, 2); assert.equal(totals(s).sets, 3);
  assert.equal(find(s, '2026-12-05', 'Paper Lanterns').notes, 'Loud');
});
test('problems name the missing field', () => {
  const p = o => M.gigProblems(form(o, 'A')).map(x => x.field);
  assert.deepEqual(p({ date: '' }), ['date']); assert.deepEqual(p({ venue: f(' ') }), ['venue']);
  assert.deepEqual(p({ where: 'festival' }), ['festival']); assert.deepEqual(p({ bands: [M.newBand(true)] }), ['band-0']);
});
test('name questions: similar and old names ask, same names do not', async () => {
  let s = await appWithSampleA();
  assert.equal(M.nameQuestions(s, form({}, 'the velvet harbour')).length, 0);
  const q = M.nameQuestions(s, form({}, 'Velvet Harbor'));
  assert.equal(q[0].status, 'similar'); assert.equal(q[0].matches[0].name, 'Velvet Harbour');
  assert.equal(M.nameQuestions(s, form({}, 'Velvet Harbor'), { [q[0].key]: 'new' }).length, 0);
  const [s2] = save(s, form({}, 'Velvet Harbor'), { [q[0].key]: 'new' });
  assert.ok(named(s2, 'bands', 'Velvet Harbor'));
  const t = tx(s); M.renameRecord(t, 'bands', named(s, 'bands', 'Paper Lanterns').id, 'Paper Lantern Club'); s = done(t);
  assert.equal(M.nameQuestions(s, form({}, 'paper lanterns'))[0].status, 'old');
});
test('a mistyped venue swapped for the one it meant leaves nothing behind', async () => {
  let s = await appWithSampleA();
  const typo = form({ venue: f('Corner Arcadee') }, 'Glass Orchard'), [q] = M.nameQuestions(s, typo);
  let id; [s, id] = save(s, typo, { [q.key]: q.matches[0].id });
  assert.equal(s.gigs.get(id).venueId, named(s, 'venues', 'Corner Arcade').id);
  assert.equal(named(s, 'venues', 'Corner Arcadee'), undefined);
  assert.equal(M.nameQuestions(s, typo).length, 1);                // the same slip is questioned next time too
  [s, id] = save(s, form({ venue: f('?') }, 'Glass Orchard'));
  assert.equal(s.venues.get(s.gigs.get(id).venueId).name, 'Unknown venue');
});
test('rename everywhere, join, and remember old names', async () => {
  const s = await appWithSampleA(), pl = named(s, 'bands', 'Paper Lanterns').id;
  assert.equal(M.gigsUsing(s, 'bands', pl).size, 2);
  let t = tx(s); M.renameRecord(t, 'bands', pl, 'Paper Lantern Club'); let s2 = done(t);
  assert.ok(find(s2, '2019-03-14', 'Paper Lantern Club') && find(s2, '2020-01-19', 'Paper Lantern Club'));
  assert.equal(new M.Tx(s2).find('bands', 'paper lanterns').rec.id, pl);
  assert.equal(s2.meta.changes.gigs.length >= 2, true);
  t = tx(s2); M.renameRecord(t, 'bands', named(s2, 'bands', 'Night Ferry').id, 'Tin Comets'); s2 = done(t);
  assert.equal(M.rowsOf(s2).filter(r => r.band === 'Tin Comets').length, 4); assert.equal(totals(s2).bands, 3);
  t = tx(s2); M.renameRecord(t, 'cities', named(s2, 'cities', 'Geelong').id, 'Melbourne'); s2 = done(t);
  assert.equal(uniq(M.rowsOf(s2), 'city'), 2);
  t = tx(s2); M.renameRecord(t, 'festivals', named(s2, 'festivals', 'Saltbush Festival').id, 'Saltbush Fest'); s2 = done(t);
  assert.equal(M.shirtsOf(s2)[0].festival, 'Saltbush Fest');
  assert.ok(find(s, '2019-03-14', 'Paper Lanterns'), 'the earlier state is untouched');
});
test('changing one gig\'s venue leaves other gigs alone', async () => {
  const s = await appWithSampleA(), e = M.gigForm(s, find(s, '2027-02-20', 'Velvet Harbour').gigId);
  e.venue.t = 'Town Hall Geelong';
  const [s2] = save(s, e);
  assert.equal(find(s2, '2027-02-20', 'Velvet Harbour').venue, 'Town Hall Geelong'); assert.equal(find(s2, '2022-07-02', 'Night Ferry').venue, 'Town Hall');
});
test('a festival gig edited without changes stays the same, blank stages included', async () => {
  const s = await appWithSampleA(), id = find(s, '2020-01-18', 'Tin Comets').gigId;
  const [s2] = save(s, M.gigForm(s, id));
  assert.equal(M.gigFingerprint(s2, id), M.gigFingerprint(s, id));
  const e = M.gigForm(s, id); e.where = 'venue'; e.venue = f('Showgrounds');
  const [s3] = save(s, e);
  assert.equal(find(s3, '2020-01-18', 'Tin Comets').festival, ''); assert.equal(find(s3, '2020-01-18', 'Night Ferry').venue, 'Showgrounds');
});
test('delete, restore, and forget after 30 days', async () => {
  const s = await appWithSampleA(), gig = find(s, '2019-03-14', 'Velvet Harbour').gigId, nf = find(s, '2020-01-18', 'Night Ferry');
  let t = tx(s); M.deleteGig(t, gig); M.deleteSet(t, nf.setId); let s2 = done(t);
  assert.deepEqual([totals(s2).gigs, totals(s2).sets], [4, 5]);
  assert.equal(M.recentlyDeleted(s2, TODAY).length, 2); assert.equal(M.recentlyDeleted(s2, TODAY)[0].left, 30);
  t = tx(s2); M.restore(t, 'gigs', gig); M.restore(t, 'sets', nf.setId);
  assert.deepEqual(totals(done(t)), totals(s)); assert.equal(find(t.state, '2019-03-14', 'Paper Lanterns').notes, 'Great opener');
  assert.equal(M.purge(tx(s2, { today: '2027-01-21' })), 0);
  t = tx(s2, { today: '2027-01-22' }); assert.ok(M.purge(t) > 0); const s3 = done(t);
  assert.equal(M.recentlyDeleted(s3, '2027-01-22').length, 0);
  const text = JSON.stringify([...s3.sets.values()].filter(x => x.purged));
  assert.equal(JSON.parse(text).length, 3); assert.ok(!/great|velvet|lantern|ferry/i.test(text));
  assert.ok(!named(s3, 'venues', 'Corner Arcade'));
  await readBackup((await makeBackup(s3, { theme: 'dark' })).file);
});
test('deleting the only band deletes the gig', async () => {
  const s = await appWithSampleA(), r = find(s, '2022-07-02', 'Tin Comets'), t = tx(s);
  M.deleteSet(t, r.setId); assert.ok(t.get('gigs', r.gigId).deletedAt); assert.ok(!t.get('sets', r.setId).deletedAt);
});
test('one band\'s own city survives editing the gig', () => {
  let [s, id] = save(M.emptyState(), form({}, 'Aaa', 'Bbb'));
  let t = tx(s); const melb = named(s, 'cities', 'Melbourne').id, set = find(s, '2026-12-05', 'Bbb').setId;
  M.setCityAndType(t, id, new Map([[set, { cityId: null, type: 'Other' }]])); s = done(t);
  assert.equal(find(s, '2026-12-05', 'Bbb').city, ''); assert.equal(find(s, '2026-12-05', 'Aaa').cityId, melb);
  const e = M.gigForm(s, id); e.city.t = 'Hobart'; [s] = save(s, e);
  assert.deepEqual(M.rowsOf(s).map(r => [r.city, r.type]), [['Hobart', 'Tour'], ['', 'Other']]);
});

test('backup round trip, damage, and newer versions', async () => {
  const s = await appWithSampleA(), b = await (await makeBackup(s, { theme: 'light', now: NOW })).file.text();
  const r = await readBackup(b);
  assert.equal(r.gigCount, 6); assert.equal(r.theme, 'light');
  for (const x of M.RECORDS) assert.deepEqual([...r.state[x].values()], [...s[x].values()]);
  await assert.rejects(readBackup(b.slice(0, 900)), /damaged/); await assert.rejects(readBackup(b.replace('Great', 'Grate')), /damaged/);
  await assert.rejects(readBackup(b.replace('"version":3', '"version":4')), /newer version/); await assert.rejects(readBackup('hello'), /isn't a backup/);
});
test('backup reminder', () => {
  const m = { ...M.newMeta(), lastBackup: { at: '2026-12-23T01:00:00Z' } }, ch = n => ({ ...m, changes: { gigs: Array.from({ length: n }, (_, i) => `g${i}`), other: false, since: TODAY } });
  assert.equal(backupStatus(ch(9), TODAY).due, false); assert.equal(backupStatus(ch(10), TODAY).due, true);
  assert.equal(backupStatus(ch(1), '2027-01-21').due, false); assert.equal(backupStatus(ch(1), '2027-01-22').due, true);
  assert.equal(backupStatus(m, '2030-01-01').due, false);
  const z = snoozed(ch(10), TODAY); assert.equal(backupStatus(z, '2026-12-29').due, false); assert.equal(backupStatus(z, '2026-12-30').due, true);
  assert.equal(backupStatus(backedUp(z, NOW), '2027-12-30').due, false);
});
test('markers are one-way codes', () => assert.match(hash('2020-01-01|a|b|'), /^#[0-9a-z]+$/));
