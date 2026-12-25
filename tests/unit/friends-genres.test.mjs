import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as M from '../../app/js/core/model.js';
import * as V from '../../app/js/core/views.js';
import { planCounts } from '../../app/js/core/plan.js';
import { COPY_SHEET } from '../../app/js/core/importfile.js';
import { makeBackup, readBackup } from '../../app/js/core/backup.js';
import { backupStatus } from '../../app/js/core/reminder.js';
import { startingGenres, pickGenre, starterFor } from '../../app/js/core/genres.js';
import { gigLog, sampleSheets, importInto, plan, exported, done, find, named, totals, data, at, sheetsOf, here, NOW, TODAY } from '../helpers.mjs';

const edit = (s, fn, o = {}) => { const t = new M.Tx(s, { now: NOW, today: TODAY, ...o }); fn(t); return done(t); };
const counts = p => { const c = planCounts(p); return [c.new, c.changed, c.removed, c.clashes]; };
const gid = (s, date, band) => find(s, date, band).gigId;
const who = (s, date, band) => find(s, date, band).friends.join(', ');
const genreOf = (s, band) => s.genres.get(named(s, 'bands', band).genreId)?.name || '';
const GENRE = 10, FRIENDS = 11;
async function sampleB() {
  let s = importInto(M.newState(NOW), await sampleSheets());
  const add = (t, name, gigs) => { const id = M.friendFor(t, { t: name }); M.addFriendToGigs(t, id, gigs.map(g => gid(s, ...g))); };
  s = edit(s, t => {
    add(t, 'Alex', [['2019-03-14', 'Velvet Harbour'], ['2020-01-18', 'Tin Comets'], ['2020-01-19', 'Paper Lanterns'], ['2027-02-20', 'Velvet Harbour']]);
    add(t, 'Sam', [['2020-01-18', 'Tin Comets'], ['2020-01-19', 'Paper Lanterns'], ['2022-07-02', 'Night Ferry']]);
    for (const [b, g] of [['Velvet Harbour', 'thrash'], ['Night Ferry', 'doom'], ['Paper Lanterns', 'rock']]) M.setGenre(t, named(s, 'bands', b).id, `genre-${g}`);
  });
  s.meta = { ...M.newMeta(), rev: s.meta.rev, records: s.meta.records };
  return s;
}
const past = s => V.pastRows(s, TODAY), id = (s, name) => named(s, 'friends', name).id;
const bandsOf = rows => V.top(rows, 'bandId').map(b => [b.name, b.n]);

test('friends together: and, or, bands first and most seen first', async () => {
  const s = await sampleB(), ids = [id(s, 'Alex'), id(s, 'Sam')], dates = rows => [...new Set(rows.map(r => r.date))];
  const and = V.withFriends(past(s), ids, 'and'), or = V.withFriends(past(s), ids, 'or');
  assert.deepEqual(bandsOf(and), [['Night Ferry', 1], ['Paper Lanterns', 1], ['Tin Comets', 1], ['Velvet Harbour', 1]]); assert.deepEqual(dates(and), ['2020-01-18', '2020-01-19']);
  assert.deepEqual(bandsOf(or), [['Night Ferry', 2], ['Paper Lanterns', 2], ['Velvet Harbour', 2], ['Tin Comets', 1]]); assert.equal(V.gigCount(or), 4);
  assert.deepEqual(V.friendCounts(s, past(s)).map(f => [f.name, f.n]), [['Alex', 3], ['Sam', 3]]);
});
test('genre stats and filter', async () => {
  const s = await sampleB();
  assert.deepEqual(V.genreStats(s, past(s)).map(g => [g.name, g.gigs, g.bands, g.sets]), [['Metal (all)', 3, 2, 4], ['Doom and stoner metal', 2, 1, 2], ['Thrash metal', 2, 1, 2], ['Rock', 2, 1, 2], ['No genre yet', 2, 1, 2]]);
  const f = o => V.filterRows(s, past(s), { ...V.noFilters(), ...o }).length;
  assert.deepEqual([f({ genre: 'metal' }), f({ genre: 'none' }), f({ genre: 'genre-rock' }), f({ genre: 'metal', year: '2020' })], [4, 2, 2, 2]);
});
test('renaming, joining, deleting and restoring a friend', async () => {
  let s = await sampleB(); const alex = id(s, 'Alex'), sam = id(s, 'Sam');
  let t = edit(s, x => M.renameRecord(x, 'friends', alex, 'Lex')); assert.equal(M.gigsUsing(t, 'friends', alex).size, 4); assert.deepEqual([t.meta.changes.gigs.length, t.meta.changes.other], [0, true]);
  t = edit(s, x => M.renameRecord(x, 'friends', sam, 'Alex')); assert.equal(M.liveFriends(t).length, 1); assert.equal(M.gigsUsing(t, 'friends', alex).size, 5); assert.ok([...t.gigs.values()].every(g => new Set(g.friendIds).size === (g.friendIds || []).length));
  t = edit(s, x => M.deleteFriend(x, sam)); assert.equal(who(t, '2020-01-18', 'Tin Comets'), 'Alex'); assert.equal(M.checkName(t, 'friends', 'sam').status, 'deleted'); assert.equal(M.recentlyDeleted(t, TODAY)[0].gigs, 3);
  // The gig is edited while Sam is deleted, then Sam comes back.
  t = edit(t, x => { const f = M.gigForm(t, gid(t, '2020-01-18', 'Tin Comets')); f.type = 'Outdoor'; M.saveGig(x, f); }); t = edit(t, x => M.restore(x, 'friends', sam));
  assert.equal(M.gigsUsing(t, 'friends', sam).size, 3); assert.equal(find(t, '2020-01-18', 'Tin Comets').type, 'Outdoor');
  // After 30 days Sam is gone for good, but unused friends and genres stay.
  t = edit(s, x => { M.deleteFriend(x, sam); M.friendFor(x, { t: 'Jordan' }); }); t = edit(t, x => assert.ok(M.purge(x)), { today: '2027-01-22' });
  assert.equal(t.friends.has(sam), false); assert.ok(named(t, 'friends', 'Jordan')); assert.equal(t.genres.size, 22); assert.ok(!JSON.stringify([...t.gigs.values()]).includes(sam)); await readBackup((await makeBackup(t, {})).file);
});
test('a gig form keeps friends, and its code notices a change to them', async () => {
  const s = await sampleB(), g = gid(s, '2022-07-02', 'Night Ferry'), f = M.gigForm(s, g); f.friends.push({ id: id(s, 'Alex'), t: 'Alex' }, { id: null, t: 'Jordan', isNew: true });
  const t = edit(s, x => M.saveGig(x, f)); assert.equal(who(t, '2022-07-02', 'Night Ferry'), 'Alex, Jordan, Sam'); assert.notEqual(M.gigFingerprint(t, g), M.gigFingerprint(s, g));
  assert.equal(M.gigFingerprint(edit(s, x => M.deleteFriend(x, id(s, 'Sam'))), g), M.gigFingerprint(s, g));
  assert.match(M.friendProblem('Alex, Sam'), /commas/);
});
test('the genre list: 10 metal at most, rename, join and delete', async () => {
  const s = await sampleB(); assert.throws(() => edit(s, t => M.addGenre(t, 'Folk metal', true)), /up to 10 metal/);
  let t = edit(s, x => M.renameRecord(x, 'genres', 'genre-rock', 'Rock and roll')); assert.equal(genreOf(t, 'Paper Lanterns'), 'Rock and roll'); assert.equal(pickGenre([['hard rock', 1]], t.genres.values()), 'genre-rock');
  t = edit(s, x => M.renameRecord(x, 'genres', 'genre-thrash', 'Heavy metal')); assert.equal(genreOf(t, 'Velvet Harbour'), 'Heavy metal'); assert.equal(pickGenre([['thrash metal', 5]], t.genres.values()), 'genre-heavy');
  t = edit(t, x => M.addGenre(x, 'Folk metal', true)); assert.equal(M.metalCount(t), 10);
  t = edit(s, x => M.deleteGenre(x, 'genre-doom', 'genre-heavy')); assert.equal(genreOf(t, 'Night Ferry'), 'Heavy metal'); t = edit(s, x => M.deleteGenre(x, 'genre-doom')); assert.equal(genreOf(t, 'Night Ferry'), ''); assert.equal(pickGenre([['doom metal', 5], ['rock', 1]], t.genres.values()), 'genre-rock');
});
test('joining bands keeps a genre', async () => {
  const s = await sampleB(), join = (a, b) => edit(s, x => M.renameRecord(x, 'bands', named(s, 'bands', a).id, b));
  assert.equal(genreOf(join('Paper Lanterns', 'Velvet Harbour'), 'Velvet Harbour'), 'Thrash metal'); assert.equal(genreOf(join('Night Ferry', 'Tin Comets'), 'Tin Comets'), 'Doom and stoner metal');
});
test('accepting suggestions never overwrites, and skipped bands are not asked about again', async () => {
  const s = await sampleB(), tc = named(s, 'bands', 'Tin Comets'), vh = named(s, 'bands', 'Velvet Harbour'), p = (b, genreId, name = b.name) => ({ bandId: b.id, name, genreId });
  assert.deepEqual(M.bandsToLookUp(s).map(b => b.name), ['Tin Comets']);
  let t = edit(s, x => assert.equal(M.acceptGenres(x, [p(vh, 'genre-pop'), p(tc, 'genre-pop', 'Old name')]), 0)); assert.equal(genreOf(t, 'Velvet Harbour'), 'Thrash metal'); assert.equal(genreOf(t, 'Tin Comets'), '');
  t = edit(s, x => assert.equal(M.acceptGenres(x, [p(tc, null)]), 1)); assert.equal(M.bandsToLookUp(t).length, 0);
  assert.equal(M.bandsToLookUp((await readBackup((await makeBackup(t, {})).file)).state).length, 0);
});

test('spreadsheet: genre and friends come back, one changed row is enough', async () => {
  const s = await sampleB(), sheets = await exported(s), pl = ['2019-03-14', '2020-01-19'].map(d => at(sheets, d, 'Paper Lanterns'));
  assert.deepEqual(data(sheets)[0].slice(10), ['Genre', 'Friends', 'Gig rating', 'Band rating', 'Gig notes', 'Ticket price', 'Setlist', 'Setlist link', 'Set id', 'Gig id']); assert.deepEqual(counts(plan(s, sheets)), [0, 0, 0, 0]);
  at(sheets, '2019-03-14', 'Velvet Harbour')[GENRE] = 'Heavy metal'; pl[1][FRIENDS] = 'Alex, Sam, Jordan'; at(sheets, '2019-03-14', 'Velvet Harbour')[FRIENDS] = null; pl[0][GENRE] = 'Pop'; pl[1][GENRE] = 'Electronic';
  const p = plan(s, sheets); assert.deepEqual(counts(p), [0, 3, 0, 0]); assert.match(p.skipped[0].reason, /genre for Paper Lanterns/); assert.deepEqual(p.newNames.map(n => n.name), ['Jordan']);
  const t = importInto(s, sheets); assert.equal(genreOf(t, 'Velvet Harbour'), 'Heavy metal'); assert.equal(who(t, '2020-01-19', 'Paper Lanterns'), 'Alex, Jordan, Sam'); assert.equal(who(t, '2019-03-14', 'Paper Lanterns'), ''); assert.equal(genreOf(t, 'Paper Lanterns'), 'Rock');
  assert.deepEqual(counts(plan(t, sheets)), [0, 0, 0, 0]);
  const u = edit(s, x => M.setGenre(x, named(s, 'bands', 'Velvet Harbour').id, 'genre-black')), q = plan(u, sheets), i = q.items.find(x => x.kind === 'genre'); assert.deepEqual([i.clash, i.apply, i.changes[0].from, i.changes[0].to], [true, false, 'Black metal', 'Heavy metal']);
});
test('spreadsheet: the order of friends, a rename since, and a deleted friend are not changes', async () => {
  let s = await sampleB(); const sheets = await exported(s); at(sheets, '2020-01-19', 'Paper Lanterns')[FRIENDS] = 'sam,  Alex'; assert.deepEqual(counts(plan(s, sheets)), [0, 0, 0, 0]);
  s = edit(s, x => { M.renameRecord(x, 'friends', id(s, 'Alex'), 'Lex'); M.renameRecord(x, 'genres', 'genre-rock', 'Rock and roll'); M.deleteFriend(x, id(s, 'Sam')); }); assert.deepEqual(counts(plan(s, sheets)), [0, 0, 0, 0]);
  at(sheets, '2022-07-02', 'Night Ferry')[FRIENDS] = 'Sam, Alex'; const p = plan(s, sheets); assert.deepEqual(counts(p), [0, 0, 0, 1]); assert.deepEqual(p.newNames, [{ field: 'friends', name: 'Sam', back: true }]);
  at(sheets, '2022-07-02', 'Night Ferry')[FRIENDS] = 'Alex, Jordam'; s = edit(s, x => M.friendFor(x, { t: 'Jordan' })); const q = plan(s, sheets); assert.deepEqual(q.similar.map(x => [x.name, x.match]), [['Jordam', 'Jordan']]);
  q.similar[0].use = true; q.items[0].apply = true; const t = importInto(s, sheets, { edit: z => { z.similar[0].use = true; z.items[0].apply = true; } }); assert.equal(who(t, '2022-07-02', 'Night Ferry'), 'Jordan, Lex');
});
test('spreadsheet: into an empty app, and old or trimmed files leave friends and genres alone', async () => {
  const s = await sampleB(), sheets = await exported(s), t = importInto(M.newState(NOW), sheets), flat = x => M.rowsOf(x).map(r => [r.date, r.band, r.genre, r.metal, r.friends]);
  assert.deepEqual(flat(t), flat(s)); assert.equal(M.liveFriends(t).length, 2); assert.equal(t.genres.size, 22);
  const g = gigLog.parseWorkbook(sheets); assert.equal(g.skipped.length, 0); assert.equal(g.rows.length, 9);
  for (const x of sheets) if (x.sheet === 'Data') x.data = x.data.map(r => [...r.slice(0, 10), ...r.slice(12)]); assert.deepEqual(counts(plan(s, sheets)), [0, 0, 0, 0]);
  const bare = (await exported(s)).filter(x => x.sheet !== COPY_SHEET); assert.deepEqual(counts(plan(s, bare)), [0, 0, 0, 0]); at(bare, '2020-01-19', 'Paper Lanterns')[FRIENDS] = null; assert.deepEqual(counts(plan(s, bare)), [0, 0, 0, 1]);
});
test('spreadsheet: an export made by the REQ-001 version', async () => {
  const old = (await readBackup(fs.readFileSync(here('./fixtures/req-001/backup.json'), 'utf8'))).state, sheets = await sheetsOf(fs.readFileSync(here('./fixtures/req-001/export.xlsx')));
  assert.deepEqual([old.genres.size, old.friends.size, M.rowsOf(old).some(r => r.genre)], [22, 0, false]); assert.equal(M.recentlyDeleted(old, TODAY).length, 1);
  const s = edit(old, x => { M.setGenre(x, named(old, 'bands', 'Tin Comets').id, 'genre-pop'); const f = M.friendFor(x, { t: 'Alex' }); M.addFriendToGigs(x, f, [gid(old, '2020-01-19', 'Paper Lanterns')]); });
  const p = plan(s, sheets); assert.ok(p.hasCopy); assert.deepEqual(counts(p), [0, 0, 0, 0]); assert.deepEqual(M.rowsOf(importInto(s, sheets)), M.rowsOf(s));
});
test('spreadsheet: a row moved to another band, and a gig that splits', async () => {
  const s = await sampleB(), sheets = await exported(s), row = at(sheets, '2019-03-14', 'Paper Lanterns'); row[2] = 'Tin Comets';
  let t = importInto(s, sheets); assert.equal(genreOf(t, 'Tin Comets'), '');                    // its Genre cell still says Rock, but nobody edited it
  row[GENRE] = 'Pop'; assert.deepEqual(counts(plan(s, sheets)), [0, 1, 0, 0]); t = importInto(s, sheets); assert.equal(genreOf(t, 'Tin Comets'), 'Pop'); assert.equal(genreOf(t, 'Paper Lanterns'), 'Rock');
  row[2] = 'Night Ferry'; assert.match(plan(s, sheets).skipped[0].reason, /already has a genre/); t = importInto(s, sheets); assert.equal(genreOf(t, 'Night Ferry'), 'Doom and stoner metal'); assert.deepEqual(counts(plan(t, sheets)), [0, 0, 0, 0]);
  const again = await exported(s); at(again, '2020-01-18', 'Tin Comets')[0] = new Date('2020-01-17T00:00:00Z'); t = importInto(s, again); assert.equal(who(t, '2020-01-17', 'Tin Comets'), 'Alex, Sam'); assert.equal(who(t, '2020-01-18', 'Night Ferry'), 'Alex, Sam'); assert.deepEqual(counts(plan(t, again)), [0, 0, 0, 0]);
});
test('spreadsheet: rows from another file only fill in blanks', async () => {
  const s = await sampleB(), sheets = await sampleSheets(), d = data(sheets); d[0][10] = 'Genre'; d[0][11] = 'Friends'; for (const r of d.slice(1)) { r[10] = 'Pop'; r[11] = 'Jordan'; }
  for (const b of ['Glass Orchard', 'Velvet Harbour']) { const r = [new Date('2026-12-05T00:00:00Z'), 'Melbourne', b, 'Corner Arcade', 'Tour']; r[10] = 'Pop'; r[11] = 'Jordan'; d.push(r); }
  const t = importInto(s, sheets); assert.equal(who(t, '2026-12-05', 'Glass Orchard'), 'Jordan'); assert.deepEqual(['Glass Orchard', 'Velvet Harbour', 'Tin Comets'].map(b => genreOf(t, b)), ['Pop', 'Thrash metal', '']); assert.equal(M.gigsUsing(t, 'friends', id(t, 'Jordan')).size, 1);
  // A new row for a band and a gig that have none fills them in; rows that disagree fill in nothing.
  const add = (...rows) => { const x = structuredClone(sheets), a = x.find(y => y.sheet === 'Data').data; a.splice(-2); a.push(...rows); return x; }, row = (b, g, f) => { const r = [new Date('2022-07-02T00:00:00Z'), '', b, '?', 'Tour']; r[10] = g; r[11] = f; return r; };
  const n = importInto(s, add(row('Copper Finch', 'Folk', 'Jordan'))); assert.equal(who(n, '2022-07-02', 'Tin Comets'), 'Jordan'); assert.equal(named(n, 'genres', 'Folk').metal, false);
  const p = plan(s, add(row('Copper Finch', 'Pop', 'Jordan'), row('Copper Finch', 'Rock', 'Alex'))); assert.equal(p.skipped.filter(x => /left blank/.test(x.reason)).length, 2);
});

test('backup: this version, and one made by the REQ-001 version', async () => {
  const s = edit(await sampleB(), t => { M.renameRecord(t, 'genres', 'genre-pop', 'Popular'); M.deleteGenre(t, 'genre-other'); M.deleteFriend(t, [...t.state.friends.values()][1].id); }), b = await readBackup((await makeBackup(s, { now: NOW })).file);
  for (const x of M.RECORDS) assert.deepEqual([...b.state[x].values()], [...s[x].values()], x);
  const raw = JSON.parse(fs.readFileSync(here('./fixtures/req-001/backup.json'), 'utf8')), old = await readBackup(JSON.stringify(raw)); assert.equal(raw.version, 1);
  for (const x of Object.keys(raw.data).filter(k => M.RECORDS.includes(k))) assert.deepEqual([...old.state[x].values()], raw.data[x]);
  assert.deepEqual([...old.state.genres.values()].map(g => g.name), startingGenres('').map(g => g.name));
});
test('reminder: friends count by gig, genres by band', async () => {
  const m = c => ({ ...M.newMeta(), lastBackup: { at: NOW }, changes: { gigs: [], bands: [], other: false, since: TODAY, ...c } }), n = k => Array.from({ length: k }, (_, i) => `x${i}`);
  assert.equal(backupStatus(m({ bands: n(9), gigs: n(9) }), TODAY).due, false); assert.equal(backupStatus(m({ bands: n(10) }), TODAY).due, true); assert.equal(backupStatus({ ...m({}), changes: { gigs: ['a'], other: false, since: TODAY } }, TODAY).due, false);
  const s = await sampleB(), t = edit(s, x => { M.addFriendToGigs(x, id(s, 'Alex'), [gid(s, '2022-07-02', 'Night Ferry')]); M.setGenre(x, named(s, 'bands', 'Tin Comets').id, 'genre-pop'); }); assert.deepEqual([t.meta.changes.gigs.length, t.meta.changes.bands.length], [1, 1]);
});

test('choosing a genre from the votes', () => {
  const g = startingGenres(''), pick = votes => pickGenre(Object.entries(votes), g);
  assert.equal(pick({ 'thrash metal': 67, 'heavy metal': 41, metal: 34, 'hard rock': 21 }), 'genre-thrash'); assert.equal(pick({ 'industrial metal': 4 }), 'genre-othermetal'); assert.equal(pick({ metal: 2 }), 'genre-othermetal');
  assert.equal(pick({ metal: 10, 'death metal': 3 }), 'genre-death'); assert.equal(pick({ metal: 10, rock: 3 }), 'genre-othermetal'); assert.equal(pick({ australian: 9, rock: 0, pop: -2 }), null); assert.equal(pick({}), null); assert.equal(pick({ 'Space Metal': 1 }), 'genre-othermetal');
  assert.equal(starterFor('constructor'), undefined);
});
