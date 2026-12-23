import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../../app/js/core/model.js';
import { planCounts } from '../../app/js/core/plan.js';
import { parseSheets, COPY_SHEET } from '../../app/js/core/importfile.js';
import { gigLog, sampleSheets, appWithSampleA, importInto, plan, exported, done, find, named, totals, past, data, at, col, makeXlsx, sheetsOf, NOW, TODAY, uniq } from '../helpers.mjs';

const edit = (s, fn) => { const t = new M.Tx(s, { now: NOW, today: TODAY }); fn(t); return done(t); };
const counts = p => { const c = planCounts(p); return [c.new, c.changed, c.removed, c.clashes]; };
const f = t => ({ t, o: '', id: null });
const addGig = (s, date, venue, ...bands) => edit(s, t => M.saveGig(t, { ...M.newGigForm(), date, venue: f(venue), bands: bands.map((b, i) => ({ ...M.newBand(!i), name: f(b) })) }));
const flat = s => M.rowsOf(s).map(({ setId, gigId, bandId, venueId, cityId, festivalId, seq, ...r }) => r);
const D = d => new Date(d + 'T00:00:00Z');

test('Sample A: totals match Gig Log\'s own code', async () => {
  const s = await appWithSampleA(), g = gigLog.parseWorkbook(await sampleSheets()), t = totals(s);
  assert.deepEqual(t, { gigs: 5, head: 4, bands: 4, sets: 8, venues: 5, festivals: 1, places: 3 });
  const gp = g.rows.filter(r => r.date < TODAY);
  assert.deepEqual([new Set(gp.map(gigLog.showKey)).size, gp.filter(r => r.headliner).length, uniq(gp, 'band'), gp.length, uniq(gp, 'venue'), uniq(gp, 'festival'), uniq(gp, 'city')], Object.values(t));
  assert.equal(M.rowsOf(s).length - past(s).length, 1);
});
test('Sample A: the preview\'s lists', async () => {
  const sheets = await sampleSheets(); data(sheets)[0].push('Mood'); 
  const p = plan(M.emptyState(), sheets);
  assert.deepEqual(p.skipped.map(x => [x.row, x.reason]), [[11, 'missing or unreadable date'], [12, 'no band']]);
  assert.match(p.skipped[0].contents, /31\/02\/2021.*Tin Comets/); assert.match(p.skipped[1].contents, /5 May 2021/);
  assert.deepEqual(p.merged, [{ field: 'band', used: 'Velvet Harbour', others: ['The Velvet Harbour'] }]); assert.deepEqual(p.unread, ['Mood']);
});
test('importing again keeps edits, renames and deletions', async () => {
  let s = await appWithSampleA();
  s = edit(s, t => M.renameRecord(t, 'bands', named(s, 'bands', 'Paper Lanterns').id, 'Paper Lantern Club'));
  s = edit(s, t => { const e = M.gigForm(s, find(s, '2019-03-14', 'Paper Lantern Club').gigId); e.bands[1].notes = 'Best opener ever'; M.saveGig(t, e); });
  s = edit(s, t => M.deleteGig(t, find(s, '2022-07-02', 'Tin Comets').gigId));
  s = addGig(s, '2026-12-05', 'Corner Arcade', 'Glass Orchard');
  const sheets = await sampleSheets(); data(sheets).push([D('2023-05-05'), 'Perth', 'Copper Finch', 'Town Hall', 'Tour', 'Y']);
  const p = plan(s, sheets), c = planCounts(p);
  assert.deepEqual([c.new, c.here, c.deleted], [1, 8, 1]); assert.equal(p.different.length, 1); assert.equal(p.different[0].changes[0].field, 'notes');
  const s2 = importInto(s, sheets);
  assert.equal(past(s2).length, 9); assert.equal(find(s2, '2019-03-14', 'Paper Lantern Club').notes, 'Best opener ever'); assert.ok(!find(s2, '2022-07-02', 'Tin Comets'));
  assert.equal(planCounts(plan(s2, sheets)).new, 0);
  // The marker still works after the details have gone.
  const t = new M.Tx(s2, { today: '2027-03-01' }); M.purge(t); const c3 = planCounts(plan(done(t), sheets));
  assert.deepEqual([c3.new, c3.deleted], [0, 1]);
});
test('a gig moved in the app is still recognised, and a new support joins it', async () => {
  let s = await appWithSampleA();
  s = edit(s, t => { const e = M.gigForm(s, find(s, '2019-03-14', 'Paper Lanterns').gigId); e.date = '2019-03-15'; M.saveGig(t, e); });
  const sheets = await sampleSheets(); data(sheets).push([D('2019-03-14'), 'Melbourne', 'Copper Finch', 'Corner Arcade', 'Tour']);
  s = importInto(s, sheets); assert.equal(totals(s).gigs, 5); assert.equal(find(s, '2019-03-15', 'Copper Finch').venue, 'Corner Arcade');
});
test('rows in one gig that disagree on city keep their own; exact duplicates are kept and listed', async () => {
  const r = [D('2020-02-02'), 'Perth', 'Aaaaa', 'Hall', 'Tour'], r2 = [D('2020-02-02'), '', 'Bbbbb', 'Hall', 'Sideshow'];
  const sheets = await sheetsOf(await makeXlsx([['2020-02-02', ...r.slice(1)], ['2020-02-02', ...r.slice(1)], ['02/02/2020', ...r2.slice(1)]]));
  const p = plan(M.emptyState(), sheets); assert.deepEqual(p.duplicates[0].rows, [2, 3]);
  const s = importInto(M.emptyState(), sheets); assert.equal(totals(s).gigs, 1); assert.equal(totals(s).sets, 3); assert.deepEqual([find(s, '2020-02-02', 'Bbbbb').city, find(s, '2020-02-02', 'Bbbbb').type], ['', 'Sideshow']);
  assert.equal(planCounts(plan(s, sheets)).new, 0);
});
test('plain messages for unusable sheets', () => {
  assert.throws(() => parseSheets([{ sheet: 'Data', data: [['Date', 'Venue'], ['x', 'y']] }]), /no "Band" heading/);
  assert.throws(() => parseSheets([{ sheet: 'x', data: [['a']] }]), /no headings I recognise/);
});

test('export and import into an empty app gives the same records; Gig Log reads it too', async () => {
  let s = addGig(await appWithSampleA(), '2022-07-02', 'Town Hall', '=Sum', 'Velvet Harbor');
  const sheets = await exported(s), s2 = importInto(M.emptyState(), sheets);
  assert.deepEqual(flat(s2), flat(s)); assert.deepEqual(M.shirtsOf(s2).map(x => [x.festival, x.year, x.type, x.description]), M.shirtsOf(s).map(x => [x.festival, x.year, x.type, x.description]));
  assert.deepEqual(totals(s2), totals(s)); assert.ok(named(s2, 'bands', 'Velvet Harbor') && named(s2, 'bands', 'Velvet Harbour'));
  assert.equal(new Set(M.rowsOf(s2).filter(r => r.venue === 'Town Hall' && r.date === '2022-07-02').map(r => r.gigId)).size, 2);
  assert.deepEqual(counts(plan(s, sheets)), [0, 0, 0, 0]); assert.deepEqual(plan(s, sheets).similar, []);
  const g = gigLog.parseWorkbook(sheets);
  assert.equal(g.skipped.length, 0); assert.equal(g.rows.filter(r => r.headliner && r.date < TODAY).length, totals(s).head); assert.equal(g.rows.length, M.rowsOf(s).length);
  assert.ok(data(sheets)[1][0] instanceof Date); assert.ok(g.rows.some(r => r.band === '=Sum')); assert.equal(g.shirts[0].year, '2020');
});

test('edits in an exported file come back', async () => {
  const s = await appWithSampleA(), sheets = await exported(s);
  at(sheets, '2019-03-14', 'Paper Lanterns')[col('notes')] = 'Best opener ever'; at(sheets, '2019-03-14', 'Velvet Harbour')[col('shirt')] = null;
  at(sheets, '2022-07-02', 'Night Ferry')[col('venue')] = 'Harbour Hall';
  data(sheets).push([D('2019-03-14'), 'Melbourne', 'Glass Orchard', 'Corner Arcade', 'Tour', null, null, null, null, null, null, null]);
  const p = plan(s, sheets); assert.deepEqual(counts(p), [1, 3, 0, 0]); assert.ok(p.items.every(i => i.apply));
  const s2 = importInto(s, sheets);
  assert.deepEqual([totals(s2).gigs, totals(s2).sets], [5, 9]); assert.equal(find(s2, '2019-03-14', 'Velvet Harbour').shirt, ''); assert.equal(find(s2, '2022-07-02', 'Night Ferry').venue, 'Harbour Hall');
  assert.equal(find(s2, '2027-02-20', 'Velvet Harbour').venue, 'Town Hall'); assert.equal(find(s2, '2019-03-14', 'Glass Orchard').gigId, find(s2, '2019-03-14', 'Velvet Harbour').gigId);
  assert.deepEqual(counts(plan(s2, sheets)), [0, 0, 0, 0]);
  const s3 = importInto(s, sheets, { edit: q => { q.items.find(i => i.field === 'notes').apply = false; } }); assert.equal(find(s3, '2019-03-14', 'Paper Lanterns').notes, 'Great opener');
});
test('changed on both sides asks; changed only in the app is kept', async () => {
  let s = await appWithSampleA(); const sheets = await exported(s);
  s = edit(s, t => { const e = M.gigForm(s, find(s, '2019-03-14', 'Paper Lanterns').gigId); e.bands[1].notes = 'Loud'; e.bands[0].notes = 'App only'; M.saveGig(t, e); });
  at(sheets, '2019-03-14', 'Paper Lanterns')[col('notes')] = 'Quiet';
  const p = plan(s, sheets); assert.deepEqual(counts(p), [0, 0, 0, 1]); assert.deepEqual([p.items[0].apply, p.items[0].changes[0].from, p.items[0].changes[0].to], [false, 'Loud', 'Quiet']);
  assert.equal(find(importInto(s, sheets), '2019-03-14', 'Paper Lanterns').notes, 'Loud');
  const s2 = importInto(s, sheets, { edit: q => { q.items[0].apply = true; } }); assert.equal(find(s2, '2019-03-14', 'Paper Lanterns').notes, 'Quiet'); assert.equal(find(s2, '2019-03-14', 'Velvet Harbour').notes, 'App only');
  const bare = sheets.filter(x => x.sheet !== COPY_SHEET), q = plan(s, bare); assert.deepEqual(counts(q), [0, 0, 0, 2]); assert.ok(q.items.every(i => i.clash && !i.apply));
});
test('removed rows are listed but not ticked; unreadable dates are skipped', async () => {
  const s = await appWithSampleA(), sheets = await exported(s), row = at(sheets, '2022-07-02', 'Tin Comets'), all = data(sheets);
  all.splice(all.indexOf(row), 1);
  const p = plan(s, sheets); assert.deepEqual(counts(p), [0, 0, 1, 0]); assert.equal(p.items[0].apply, false);
  assert.deepEqual([totals(importInto(s, sheets)).gigs, totals(importInto(s, sheets)).sets], [5, 8]);
  const s2 = importInto(s, sheets, { edit: q => { q.items[0].apply = true; } }); assert.deepEqual([totals(s2).gigs, totals(s2).sets], [4, 7]); assert.equal(M.recentlyDeleted(s2, TODAY).length, 1);
  const again = await exported(s); at(again, '2022-07-02', 'Tin Comets')[0] = '31/02/2022';
  const q = plan(s, again); assert.deepEqual(counts(q), [0, 0, 0, 0]); assert.match(q.skipped[0].contents, /31\/02\/2022/); assert.equal(q.skipped[0].kept, true);
  const cleared = await exported(s), r3 = at(cleared, '2022-07-02', 'Tin Comets'); for (let i = 0; i < 10; i++) r3[i] = null;
  assert.equal(planCounts(plan(s, cleared)).removed, 1);
});
test('the same new name on every row is a rename; on one row it is not', async () => {
  const s = await appWithSampleA(), sheets = await exported(s);
  at(sheets, '2019-03-14', 'Paper Lanterns')[2] = 'Paper Lantern Club';
  const s1 = importInto(s, sheets); assert.equal(totals(s1).bands, 5); assert.ok(find(s1, '2020-01-19', 'Paper Lanterns'));
  at(sheets, '2020-01-19', 'Paper Lanterns')[2] = 'Paper Lantern Club';
  const p = plan(s, sheets); assert.deepEqual(counts(p), [0, 1, 0, 0]); assert.deepEqual([p.items[0].kind, p.items[0].gigs], ['rename', 2]);
  const s2 = importInto(s, sheets); assert.equal(totals(s2).bands, 4); assert.deepEqual(counts(plan(s2, sheets)), [0, 0, 0, 0]);
});
test('swapping two names in the file swaps them, and does not join them', async () => {
  const s = await appWithSampleA(), sheets = await exported(s);
  for (const r of data(sheets).slice(1)) r[2] = { 'Night Ferry': 'Tin Comets', 'Tin Comets': 'Night Ferry' }[r[2]] || r[2];
  const s2 = importInto(s, sheets); assert.equal(totals(s2).bands, 4); assert.equal(find(s2, '2022-07-02', 'Tin Comets').venue, 'Town Hall'); assert.deepEqual(counts(plan(s2, sheets)), [0, 0, 0, 0]);
});
test('a gig moves when all of its rows change, and splits when some do', async () => {
  const s = await appWithSampleA(), sheets = await exported(s), day = ['Tin Comets', 'Velvet Harbour', 'Night Ferry'].map(b => at(sheets, '2020-01-18', b));
  day[0][0] = D('2020-01-17');
  const p = plan(s, sheets); assert.equal(p.items[0].whole, false); let s2 = importInto(s, sheets); assert.equal(totals(s2).gigs, 6); assert.deepEqual(counts(plan(s2, sheets)), [0, 0, 0, 0]);
  day.forEach(r => { r[0] = D('2020-01-17'); });
  s2 = importInto(s, sheets); assert.equal(totals(s2).gigs, 5); assert.equal(find(s2, '2020-01-17', 'Night Ferry').gigId, find(s, '2020-01-18', 'Night Ferry').gigId); assert.deepEqual(counts(plan(s2, sheets)), [0, 0, 0, 0]);
  // Each band to a different day: no empty gig is left behind.
  day[0][0] = D('2020-01-10'); day[1][0] = D('2020-01-11'); day[2][0] = D('2020-01-12'); s2 = importInto(s, sheets); assert.equal(totals(s2).gigs, 7);
  assert.ok([...s2.gigs.values()].every(g => M.rowsOf(s2).some(r => r.gigId === g.id))); assert.deepEqual(counts(plan(s2, sheets)), [0, 0, 0, 0]);
});
test('festival cleared or added, city and type for a whole gig or one band', async () => {
  const s = await appWithSampleA(), sheets = await exported(s);
  for (const b of ['Tin Comets', 'Velvet Harbour', 'Night Ferry']) at(sheets, '2020-01-18', b)[col('type')] = 'Outdoor';
  at(sheets, '2020-01-19', 'Paper Lanterns')[col('festival')] = null; at(sheets, '2019-03-14', 'Paper Lanterns')[col('city')] = null;
  const g = at(sheets, '2022-07-02', 'Night Ferry'); g[col('festival')] = 'Harbour Fest'; g[col('venue')] = 'Big Tent';
  const p = plan(s, sheets); assert.deepEqual(counts(p), [0, 4, 0, 0]);
  const s2 = importInto(s, sheets); assert.deepEqual(counts(plan(s2, sheets)), [0, 0, 0, 0]);
  assert.equal(find(s2, '2019-03-14', 'Paper Lanterns').city, ''); assert.equal(find(s2, '2019-03-14', 'Velvet Harbour').city, 'Melbourne');
  assert.deepEqual([find(s2, '2022-07-02', 'Night Ferry').festival, find(s2, '2022-07-02', 'Night Ferry').venue], ['Harbour Fest', 'Big Tent']); assert.equal(find(s2, '2020-01-19', 'Paper Lanterns').venue, 'Hill Stage');
});
test('a copied row is a new row, once', async () => {
  const s = await appWithSampleA(), sheets = await exported(s), c = [...at(sheets, '2022-07-02', 'Night Ferry')]; c[2] = 'Copper Finch'; data(sheets).splice(1, 0, c);
  assert.deepEqual(counts(plan(s, sheets)), [1, 0, 0, 0]); const s2 = importInto(s, sheets); assert.equal(find(s2, '2022-07-02', 'Copper Finch').gigId, find(s2, '2022-07-02', 'Night Ferry').gigId); assert.deepEqual(counts(plan(s2, sheets)), [0, 0, 0, 0]);
});
test('festival T-shirts: change, add, remove, deleted here', async () => {
  let s = await appWithSampleA(); const sheets = await exported(s), t = sheets.find(x => x.sheet === 'Festival t-shirts').data;
  t[1][3] = 'White'; t.push(['Saltbush Festival', 2021, 'Hoodie', 'Grey', null]);
  const p = plan(s, sheets); assert.equal(p.newShirts.length, 1); assert.deepEqual(counts(p), [0, 1, 0, 0]);
  const s2 = importInto(s, sheets); assert.deepEqual(M.shirtsOf(s2).map(x => x.description), ['White', 'Grey']); assert.equal(plan(s2, sheets).newShirts.length, 0); assert.deepEqual(counts(plan(s2, sheets)), [0, 0, 0, 0]);
  t.splice(1, 2); assert.equal(planCounts(plan(s, sheets)).removed, 1);
  s = edit(s, x => M.deleteShirt(x, M.shirtsOf(s)[0].id)); assert.equal(plan(s, await sampleSheets()).newShirts.length, 0); assert.equal(plan(s, await sampleSheets()).deletedShirts.length, 1);
});
test('look-alike names in an update are asked about', async () => {
  const s = await appWithSampleA(), sheets = await sampleSheets(); data(sheets).push([D('2023-05-05'), 'Perth', 'Night Fery', 'Town Hall', 'Tour', 'Y']);
  const p = plan(s, sheets); assert.deepEqual([p.similar[0].name, p.similar[0].match, p.similar[0].use], ['Night Fery', 'Night Ferry', false]);
  assert.ok(find(importInto(s, sheets), '2023-05-05', 'Night Fery')); assert.ok(find(importInto(s, sheets, { edit: q => { q.similar[0].use = true; } }), '2023-05-05', 'Night Ferry'));
});
test('replace everything starts from nothing', async () => {
  const s = addGig(await appWithSampleA(), '2026-12-05', 'Hall', 'Solo'), s2 = importInto(s, await sampleSheets(), { fresh: true }); assert.equal(M.rowsOf(s2).length, 9);
});
