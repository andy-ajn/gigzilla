// REQ-003 rules: ratings, notes, prices, setlists, photos, the backup file, the reminder and the spreadsheet. All data is made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { webcrypto } from 'node:crypto';
import * as M from '../../app/js/core/model.js';
import * as V from '../../app/js/core/views.js';
import * as X from '../../app/js/core/values.js';
import * as P from '../../app/js/core/photos.js';
import { makeBackup, readBackup, checkCode, backupSize } from '../../app/js/core/backup.js';
import { backupStatus, backedUp } from '../../app/js/core/reminder.js';
import { COPY_SHEET, EXTRA_FIELDS, FIELDS } from '../../app/js/core/importfile.js';
import { planCounts } from '../../app/js/core/plan.js';
import { makeReport } from '../../app/js/reports.js';
import { NOW, TODAY, gigLog, here, appWithSampleA, importInto, plan, exported, find, data, at, sheetsOf, past, totals, done } from '../helpers.mjs';

const edit = (s, fn, o) => { const t = new M.Tx(s, { now: NOW, today: TODAY, ...o }); fn(t); return done(t); };
const gig = (s, date, band) => find(s, date, band).gigId, set = (s, date, band) => find(s, date, band).setId;
const C = f => [...FIELDS, ...EXTRA_FIELDS].indexOf(f), counts = p => { const c = planCounts(p); return [c.new, c.changed, c.removed, c.clashes]; };
const jpeg = n => new Blob([webcrypto.getRandomValues(new Uint8Array(n))], { type: 'image/jpeg' });
const info = async b => ({ type: b.type, size: b.size, check: await checkCode(await b.arrayBuffer()), width: 8, height: 6 });
async function sampleC() {
  let s = await appWithSampleA(); const m = gig(s, '2019-03-14', 'Velvet Harbour'), f = gig(s, '2020-01-18', 'Night Ferry'), h = gig(s, '2022-07-02', 'Night Ferry'), blobs = [jpeg(500), jpeg(600), jpeg(700)], infos = await Promise.all(blobs.map(info)), pictures = new Map();
  s = edit(s, t => {
    const g = (id, k, v) => M.setValue(t, 'gigs', id, k, v), b = (d, n, v) => M.setValue(t, 'sets', set(s, d, n), 'rating', v);
    g(m, 'rating', 4.5); g(m, 'price', 8990); b('2019-03-14', 'Velvet Harbour', 5);
    g(f, 'rating', 4); g(f, 'price', 15000); M.addNote(t, f, 'Rained all day'); b('2020-01-18', 'Night Ferry', 4); b('2020-01-18', 'Velvet Harbour', 4); b('2020-01-18', 'Tin Comets', 3);
    g(gig(s, '2020-01-19', 'Paper Lanterns'), 'price', 0); g(h, 'rating', 3); b('2022-07-02', 'Night Ferry', 5); g(gig(s, '2027-02-20', 'Velvet Harbour'), 'price', 9500);
    blobs.forEach((x, i) => { const id = M.addPhoto(t, f, infos[i], x); pictures.set(id, x); M.setKind(t, id, P.KINDS[i][0]); });
  });
  return { s, pictures, m, f, h };
}
const flat = s => M.rowsOf(s).map(({ setId, gigId, seq, bandId, venueId, festivalId, cityId, genreId, friendIds, ...r }) => r);

test('values: ratings, prices, links and long text', () => {
  assert.deepEqual(['4', '4.5', '½', '4½', '0.5', '5', 3.5].map(X.parseRating), [4, 4.5, 0.5, 4.5, 0.5, 5, 3.5]); assert.deepEqual(['6', '0', '4.2', 'lots', '', '-1', '5½', '.', '4.5½'].map(X.parseRating), Array(9).fill(null));
  assert.deepEqual([0.5, 1, 3.5, 5, 4.25, 13 / 3].map(X.fmtRating), ['½', '1', '3½', '5', '4.3', '4.3']); assert.equal(X.stars(0), 'Not rated'); assert.equal(X.tapStar(4, 4), 3.5); assert.equal(X.tapStar(3.5, 4), 4); assert.equal(X.tapStar(0, 4), 4);
  assert.deepEqual(['$45', '45', '45.00', '1,250.5', '0', 89.9, '$ 5'].map(X.parsePrice), [4500, 4500, 4500, 125050, 0, 8990, 500]); assert.deepEqual(['-5', 'lots', '4.555', '1,2', '', '€5'].map(X.parsePrice), Array(6).fill(null)); assert.equal(X.fmtPrice(125050), '$1,250.50'); assert.equal(X.priceText(0), '0.00');
  assert.deepEqual(['https://www.setlist.fm/a', 'www.setlist.fm/a', 'http://a.test/'].map(X.parseLink), ['https://www.setlist.fm/a', 'https://www.setlist.fm/a', 'http://a.test/']); assert.deepEqual(['javascript:alert(1)', ' JavaScript:alert(1)', 'java\nscript:alert(1)', 'data:text/html,x', 'file:///a', 'hello', ''].map(X.parseLink), Array(7).fill(null));
  assert.equal(X.prose('  One\r\ntwo  \n\n three\u0007 \n'), 'One\ntwo  \n\n three'); assert.ok(X.tooLong('x'.repeat(10001)) && !X.tooLong('x'.repeat(10000)));
  assert.deepEqual([500, 45000, 1.25e6, 25e6, 3e9].map(X.fileSize), ['1 KB', '45 KB', '1.3 MB', '25 MB', '3 GB']);
});
test('photo rules: size, refusals, names, and when Home shows a gig', () => {
  assert.deepEqual([P.fitWithin(4000, 3000), P.fitWithin(800, 600), P.fitWithin(3000, 4000), P.fitWithin(9000, 2)], [{ width: 2048, height: 1536 }, { width: 800, height: 600 }, { width: 1536, height: 2048 }, { width: 2048, height: 1 }]);
  assert.match(P.whyRefused({ name: 'a.mp4', type: 'video/mp4' }), /video/); assert.match(P.whyRefused({ name: 'a.HEIC', type: '' }), /HEIF/); assert.match(P.whyRefused({ name: 'a.txt', type: 'text/plain' }), /isn't a picture/); assert.equal(P.copyName('Café Zoë', '2020-01-18', 'ticket', 2), 'cafe-zoe-2020-01-18-ticket-stub-2.jpg');
  const on = (...x) => P.onNow('2026-12-23', new Date(...x)); assert.deepEqual([on(2026, 11, 22, 23, 59), on(2026, 11, 23), on(2026, 11, 23, 23, 59), on(2026, 11, 24, 11, 59), on(2026, 11, 24, 12)], [false, true, true, true, false]);
});
test('ratings: tapping, clearing, not before the day, and the averages', async () => {
  const { s, h } = await sampleC(), feb = gig(s, '2027-02-20', 'Velvet Harbour'); let t = edit(s, x => { M.tapRating(x, 'gigs', h, 4); M.tapRating(x, 'gigs', h, 4); }); assert.equal(t.gigs.get(h).rating, 3.5); t = edit(t, x => M.clearRating(x, 'gigs', h)); assert.equal('rating' in t.gigs.get(h), false);
  assert.throws(() => edit(s, x => M.tapRating(x, 'gigs', feb, 4)), M.Refused); assert.throws(() => edit(s, x => M.tapRating(x, 'sets', set(s, '2027-02-20', 'Velvet Harbour'), 4)), M.Refused); assert.equal(edit(s, x => M.tapRating(x, 'gigs', feb, 4), { today: '2027-02-20' }).gigs.get(feb).rating, 4);
  assert.deepEqual(V.topRatedBands(past(s)).map(b => [b.name, b.average, b.n]), [['Night Ferry', 4.5, 2], ['Velvet Harbour', 4.5, 2], ['Tin Comets', 3, 1]]);
  assert.deepEqual(V.spending(past(s)), { total: 23990, gigs: 3, years: [{ year: '2020', total: 15000, gigs: 2, bands: 4, perBand: 3750 }, { year: '2019', total: 8990, gigs: 1, bands: 2, perBand: 4495 }] });
});
test('notes: a quick note goes on the end, and survives an edit of the whole text', async () => {
  const { s, f } = await sampleC(), a = edit(s, t => M.addNote(t, f, ' Two encores\n')); assert.equal(M.notesNow(a, f), 'Rained all day\nTwo encores');
  assert.equal(M.notesNow(edit(a, t => M.editNotes(t, f, 'Poured all day', 'Rained all day')), f), 'Poured all day\nTwo encores'); assert.equal(M.addedSince('Rained all day', 'Something else'), null); assert.equal(M.addedSince('', 'New'), 'New'); assert.equal(M.addedSince('A', 'Ab'), null);
  assert.throws(() => edit(s, t => M.addNote(t, f, 'x'.repeat(9990))), /10,000/); const found = V.search(past(a), [], 'day two  ENC', a).other; assert.ok(found.length && found.every(r => r.gigId === f));
});
test('an edit left unfinished in an earlier version doesn\'t look changed', async () => {
  const s = await appWithSampleA(), id = gig(s, '2019-03-14', 'Velvet Harbour'), { price, ...old } = M.gigForm(s, id), was = M.gigFingerprint(s, id); old.bands = old.bands.map(({ setlist, link, ...b }) => b); assert.deepEqual(M.upToDate(s, old), M.gigForm(s, id));
  const t = edit(s, x => { M.addNote(x, id, 'Hi'); M.tapRating(x, 'gigs', id, 4); M.tapRating(x, 'sets', set(s, '2019-03-14', 'Velvet Harbour'), 4); }); assert.equal(M.gigFingerprint(t, id), was); assert.notEqual(M.gigFingerprint(edit(t, x => M.setValue(x, 'gigs', id, 'price', 100)), id), was);
  const form = M.gigForm(t, id); form.price = '$45'; form.bands[0].setlist = 'One\nTwo'; form.bands[0].link = 'www.setlist.fm/x'; const u = edit(t, x => M.saveGig(x, form)); assert.deepEqual([u.gigs.get(id).price, u.gigs.get(id).notes, u.gigs.get(id).rating], [4500, 'Hi', 4]); const b = u.sets.get(form.bands[0].setId); assert.deepEqual([b.setlist, b.link], ['One\nTwo', 'https://www.setlist.fm/x']);
  const problems = o => M.gigProblems({ ...form, ...o }).map(p => p.field); assert.deepEqual(problems({ price: '-5' }), ['price']); assert.deepEqual(problems({ price: '' }), []); form.bands[0].link = 'javascript:alert(1)'; assert.deepEqual(problems({}), ['bands-0-link']);
});
test('photos: deleting, restoring, forgetting after 30 days, and going with the gig', async () => {
  const { s, f, pictures } = await sampleC(), [a] = pictures.keys(); let t = edit(s, x => M.deletePhoto(x, a)); assert.equal(P.photosOf(t, f).length, 2); assert.deepEqual(P.photoTotals(t), { count: 2, bytes: 1300, deleted: 1, deletedBytes: 500 }); assert.equal(M.recentlyDeleted(t, TODAY)[0].store, 'photos');
  const purge = (st, today) => { const x = new M.Tx(st, { now: NOW, today }); M.purge(x); return x; }; assert.equal(purge(t, '2027-01-21').state.photos.size, 3); const gone = purge(t, '2027-01-22'); assert.equal(gone.state.photos.size, 2); assert.deepEqual([...gone.dirty.photos], [a]);
  t = edit(s, x => M.deleteGig(x, f)); assert.equal(P.photoTotals(t).count, 0); assert.equal(M.recentlyDeleted(t, TODAY)[0].photos, 3); const back = edit(t, x => M.restore(x, 'gigs', f)); assert.deepEqual(P.photosOf(back, f).map(p => p.kind), ['concert', 'poster', 'ticket']); assert.equal(purge(t, '2027-02-01').state.photos.size, 0);
});
test('backup: everything comes back, byte for byte, and damage is found', async () => {
  const { s, pictures } = await sampleC(), t = edit(s, x => M.deletePhoto(x, [...pictures.keys()][0])), { file, missing } = await makeBackup(t, { theme: 'light', now: NOW, pictures }), b = await readBackup(file); assert.equal(missing, 0); assert.ok(Math.abs(backupSize(t).full - file.size) < 500);
  for (const r of M.RECORDS) assert.deepEqual([...b.state[r].values()], [...t[r].values()], r); for (const [id, x] of pictures) assert.deepEqual(new Uint8Array(await b.pictures.get(id).arrayBuffer()), new Uint8Array(await x.arrayBuffer())); assert.deepEqual([b.theme, b.noPhotos, b.damaged], ['light', false, 0]);
  const bytes = new Uint8Array(await file.arrayBuffer()), change = i => { const x = bytes.slice(); x[i] ^= 1; return new Blob([x]); }, start = file.size - 1800;
  const one = await readBackup(change(file.size - 1)); assert.deepEqual([one.damaged, one.state.photos.size, one.pictures.size], [1, 2, 2]);
  for (const bad of [file.slice(0, -1), file.slice(0, start), file.slice(0, 40), new Blob([file, 'x']), change(3000), change(60), change(5)]) await assert.rejects(readBackup(bad), /damaged|isn't a backup/);
  const lost = await makeBackup(t, { now: NOW, pictures: new Map([...pictures].slice(1)) }); assert.equal(lost.missing, 1); assert.equal((await readBackup(lost.file)).state.photos.size, 2);
});
test('backup without photos, and older backups, keep the photos already here', async () => {
  const { s, f, h, pictures } = await sampleC(), { file } = await makeBackup(s, { now: NOW }), b = await readBackup(file); assert.deepEqual([b.noPhotos, b.leftOut, b.state.photos.size], [true, 3, 0]);
  const extra = jpeg(50), i = await info(extra), now = edit(s, t => { const g = t.makeId(); t.put('gigs', { ...s.gigs.get(h), id: g }); M.addPhoto(t, g, i, extra); }), k = P.photosToKeep(now, b.state); assert.deepEqual([k.kept, k.removed, k.photos.length], [3, 1, 3]);
  for (const v of ['001', '005', '006']) { const old = await readBackup(fs.readFileSync(here(`./fixtures/req-${v}/backup.json`), 'utf8')); assert.equal(old.noPhotos, true); assert.equal(old.state.photos.size, 0); assert.equal(old.state.gigs.size, 6); }
  assert.equal(pictures.size, 3); assert.ok(f);
});
test('reminder: the twentieth new photo, and the two kinds of backup', () => {
  const s = M.newMeta(), ids = n => Array.from({ length: n }, (_, i) => `p${i}`), m = backedUp(s, NOW), w = n => ({ ...m, changes: { ...m.changes, photos: ids(n), photosSince: TODAY } });
  assert.equal(backupStatus(w(19), TODAY).due, false); assert.equal(backupStatus(w(20), TODAY).due, true); const small = backedUp(w(20), NOW, { photos: false }); assert.equal(backupStatus(small, TODAY).due, true); assert.equal(backupStatus(backedUp(small, NOW), TODAY).changed, false);
  const later = backedUp(w(1), '2027-01-10T01:00:00Z', { photos: false }); assert.equal(backupStatus(later, '2027-01-21').due, false); assert.equal(backupStatus(later, '2027-01-22').due, true, '30 days since the last one with photos');
  const old = { rev: 1, changes: { gigs: ['a'], bands: [], other: false, since: TODAY }, lastBackup: { at: NOW } }; assert.equal(backupStatus(old, TODAY).due, false);     // as an earlier version saved it
});

test('spreadsheet: into an empty app and back', async () => {
  let { s, f } = await sampleC(); s = edit(s, t => { M.addNote(t, f, '=Second <line>\n\nFourth'); const id = set(s, '2020-01-18', 'Tin Comets'); M.setValue(t, 'sets', id, 'setlist', 'Paper Moon\n1. Slow Tide'); M.setValue(t, 'sets', id, 'link', 'https://www.setlist.fm/made-up?a=1&b=2'); });
  const sheets = await exported(s), t = importInto(M.newState(NOW), sheets); assert.deepEqual(flat(t), flat(s)); assert.deepEqual(counts(plan(s, sheets)), [0, 0, 0, 0]); assert.deepEqual(counts(plan(t, sheets)), [0, 0, 0, 0]);
  const row = at(sheets, '2019-03-14', 'Velvet Harbour'); assert.deepEqual([row[C('gigRating')], row[C('rating')], row[C('price')]], [4.5, 5, 89.9]); assert.equal(at(sheets, '2020-01-19', 'Paper Lanterns')[C('price')], 0);
  const g = gigLog.parseWorkbook(sheets), was = gigLog.parseWorkbook(await exported(await appWithSampleA())); assert.deepEqual([g.skipped.length, g.rows.length], [0, was.rows.length]); assert.deepEqual(g.rows.map(r => r.notes), was.rows.map(r => r.notes)); assert.deepEqual(totals(t), totals(s));
  // Without the columns, and without the hidden copy.
  const cut = structuredClone(sheets); for (const x of cut) if (x.sheet === 'Data') x.data = x.data.map(r => [...r.slice(0, 10), ...r.slice(18)]); assert.deepEqual(counts(plan(s, cut)), [0, 0, 0, 0]); assert.deepEqual(counts(plan(s, sheets.filter(x => x.sheet !== COPY_SHEET))), [0, 0, 0, 0]);
});
test('spreadsheet: edits come back, bad values are listed, and rows that disagree are skipped', async () => {
  const { s, m } = await sampleC(), sheets = await exported(s), row = (d, b) => at(sheets, d, b); row('2022-07-02', 'Night Ferry')[C('rating')] = 2; row('2020-01-18', 'Night Ferry')[C('gigRating')] = 6; row('2019-03-14', 'Paper Lanterns')[C('price')] = 95;
  const p = plan(s, sheets); assert.deepEqual(counts(p), [0, 2, 0, 0]); assert.equal(p.skipped.length, 1); assert.match(p.skipped[0].reason, /gig rating can't be used/); assert.equal(p.skipped[0].contents, '6');
  const t = importInto(s, sheets); assert.equal(t.gigs.get(m).price, 9500); assert.equal(find(t, '2022-07-02', 'Night Ferry').rating, 2); assert.equal(find(t, '2020-01-18', 'Night Ferry').gigRating, 4); assert.deepEqual(counts(plan(t, sheets)), [0, 0, 0, 0]); assert.equal(find(t, '2020-01-18', 'Night Ferry').gigNotes, 'Rained all day');
  row('2019-03-14', 'Velvet Harbour')[C('price')] = 70; const q = plan(s, sheets); assert.deepEqual(counts(q), [0, 1, 0, 0]); assert.match(q.skipped.map(x => x.reason).join(), /ticket price for 14 Mar 2019, Corner Arcade is different from row to row/);
  const both = edit(s, x => M.setValue(x, 'gigs', m, 'price', 100)); row('2019-03-14', 'Velvet Harbour')[C('price')] = 95; const i = plan(both, sheets).items.find(x => x.field === 'price'); assert.deepEqual([i.clash, i.apply, i.changes[0]], [true, false, { field: 'price', from: '1.00', to: '95.00' }]);
  const later = await exported(s); at(later, '2027-02-20', 'Velvet Harbour')[C('gigRating')] = 4; at(later, '2020-01-18', 'Tin Comets')[C('gigNotes')] = 'x'.repeat(10001); at(later, '2020-01-18', 'Tin Comets')[C('rating')] = null; const z = plan(s, later); assert.deepEqual(counts(z), [0, 1, 0, 0]); assert.equal(z.skipped.length, 2); assert.equal(find(importInto(s, later), '2020-01-18', 'Tin Comets').rating, 0);
  assert.ok(JSON.stringify(makeReport(z, { id: 'r', fileName: 'f', at: NOW })).length < 5000);
});
test('spreadsheet: a band that moves to a day of its own doesn\'t take the price with it', async () => {
  const { s, f } = await sampleC(), sheets = await exported(s); at(sheets, '2020-01-18', 'Tin Comets')[0] = new Date('2020-01-17T00:00:00Z'); const t = importInto(s, sheets), r = find(t, '2020-01-17', 'Tin Comets'); assert.deepEqual([r.price, r.gigRating, r.rating], [null, 0, 3]); assert.deepEqual([t.gigs.get(f).price, P.photosOf(t, f).length], [15000, 3]); assert.equal(V.spending(past(t)).total, 23990); assert.deepEqual(counts(plan(t, sheets)), [0, 0, 0, 0]);
});
test('spreadsheet: rows from another file fill in new gigs and new bands only', async () => {
  const { s, f } = await sampleC(), sheets = (await exported(s)).slice(0, 1), d = data(sheets); for (const r of d) r.splice(18); const row = (date, band, o) => { const r = [new Date(`${date}T00:00:00Z`), 'Geelong', band, 'Hill Stage', 'Festival', '', '', '', '', 'Saltbush Festival']; for (const [k, v] of Object.entries(o)) r[C(k)] = v; return r; };
  for (const r of d.slice(1)) { r[C('gigRating')] = 1; r[C('price')] = 7; r[C('setlist')] = 'Not this'; }
  d.push(row('2020-01-18', 'Copper Finch', { rating: 4.5, setlist: 'A\nB', price: 20 }), row('2021-01-16', 'Copper Finch', { rating: 3, gigRating: '4½', price: '$45', gigNotes: 'New one', link: 'javascript:alert(1)' }));
  const p = plan(s, sheets), t = importInto(s, sheets), a = find(t, '2020-01-18', 'Copper Finch'), b = find(t, '2021-01-16', 'Copper Finch'); assert.equal(p.news.length, 2); assert.deepEqual([a.rating, a.setlist, a.price], [4.5, 'A\nB', 15000]); assert.deepEqual([b.rating, b.gigRating, b.price, b.gigNotes, b.link], [3, 4.5, 4500, 'New one', '']);
  assert.deepEqual(p.skipped.map(x => x.contents).sort(), ['20.00', 'javascript:alert(1)']); assert.deepEqual(flat(t).filter(r => r.band !== 'Copper Finch'), flat(s)); assert.equal(P.photosOf(t, f).length, 3);
});
test('spreadsheet: an export made before these columns changes nothing', async () => {
  const old = (await readBackup(fs.readFileSync(here('./fixtures/req-006/backup.json'), 'utf8'))).state, sheets = await sheetsOf(fs.readFileSync(here('./fixtures/req-006/export.xlsx'))), id = gig(old, '2019-03-14', 'Velvet Harbour'), s = edit(old, t => { M.setValue(t, 'gigs', id, 'price', 8990); M.addNote(t, id, 'Mine'); M.tapRating(t, 'sets', set(old, '2019-03-14', 'Velvet Harbour'), 5); });
  const p = plan(s, sheets); assert.ok(p.hasCopy); assert.deepEqual(counts(p), [0, 0, 0, 0]); assert.deepEqual(M.rowsOf(importInto(s, sheets)), M.rowsOf(s));
});
test('price per band: repeats, festival days, free gigs, no price, and filters', () => {
  const row = (date, gigId, price, bandId, o = {}) => ({ date, gigId, price, bandId, festivalId: '', cityId: 'm', headliner: false, ...o }), fest = { festivalId: 'f' };
  const years = (rows, all) => V.spending(rows, all).years.map(y => [y.year, y.total, y.gigs, y.bands, y.perBand]);
  // A band seen at two gigs counts twice. A gig with no price adds no bands. A free gig adds its bands and no money.
  const club = [row('2024-03-01', 1, 6000, 'a'), row('2024-03-01', 1, 6000, 'b'), row('2024-05-01', 2, 3000, 'a'), row('2024-06-01', 3, null, 'c'), row('2024-07-01', 4, 0, 'd')];
  assert.deepEqual(years(club), [['2024', 9000, 3, 4, 2250]]); assert.deepEqual(years(club.slice(3, 4)), []); assert.deepEqual(years(club.slice(4)), [['2024', 0, 1, 1, 0]]);
  // Each festival day has its own price. A band on both days counts twice, and a day with no price is left out.
  const days = [row('2024-12-30', 5, 10000, 'a', fest), row('2024-12-31', 6, 10000, 'a', fest), row('2024-12-31', 6, 10000, 'b', fest), row('2024-12-29', 7, null, 'c', fest)];
  assert.deepEqual(years(days), [['2024', 20000, 2, 3, 20000 / 3]]);
  // A filter chooses the gigs, but each price is still shared between every band on the bill.
  const heads = [row('2023-03-01', 1, 6000, 'a', { headliner: true }), row('2023-03-01', 1, 6000, 'b')]; assert.deepEqual(years(heads.filter(r => r.headliner), heads), [['2023', 6000, 1, 2, 3000]]);
});
test('price records: dearest, cheapest, bands, best value, free gigs, ties and filters', () => {
  const row = (date, gigId, price, band, o = {}) => ({ date, gigId, price, bandId: band, band, intl: false, ...o }), intl = { intl: true };
  const show = (rows, all) => Object.values(V.priceRecords(rows, all)).map(x => x && [x.id, x.amount, x.ties]);
  const rows = [
    row('2023-01-01', 1, 10000, 'Ash', intl), row('2023-01-01', 1, 10000, 'Birch'),
    row('2023-02-01', 2, 12000, 'Cedar', intl), row('2023-02-01', 2, 12000, 'Dogwood', intl), row('2023-02-01', 2, 12000, 'Elm', intl),
    row('2023-03-01', 3, 4000, 'Ash', intl), row('2023-04-01', 4, 0, 'Fir', intl), row('2023-05-01', 5, null, 'Gum', intl)
  ];
  // Ash: half of $100, then all of $40. The free gig and the one with no price are never the cheapest or best value. $120 for 3 ties with $40 for 1.
  assert.deepEqual(show(rows), [[2, 12000, 0], [3, 4000, 0], ['Birch', 5000, 0], ['Ash', 9000, 0], [3, 4000, 1]]);
  // A free gig counts in a band's average, as nothing.
  assert.equal(V.priceRecords([...rows, row('2023-06-01', 6, 0, 'Birch')]).dearestBand.id, 'Ash');
  // A filter hides bands, but the ticket is still shared between the whole bill.
  assert.deepEqual(show(rows.filter(r => !r.intl), rows), [[1, 10000, 0], [1, 10000, 0], ['Birch', 5000, 0], ['Birch', 5000, 0], [1, 10000, 0]]);
  assert.deepEqual(show(rows.slice(6)), [null, null, null, null, null]);
});
