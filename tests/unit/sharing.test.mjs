// Sharing (REQ-004): the link, the friend's file and what goes on a picture. All data is made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Tx, newState, newGigForm, newBand, saveGig, setValue, addNote, rowsOf, nameQuestions } from '../../app/js/core/model.js';
import { packGig, extrasFor, gigCode, readCode, codeIn, linkFor, tooLongBecause, formFrom, alreadyHere, maybeHere, MAX_LINK, EXTRAS } from '../../app/js/core/share.js';
import { friendFile, readFriendFile, compare } from '../../app/js/core/compare.js';
import { gigPicture, yearPicture, layout, WIDTH, HEIGHT, EDGE } from '../../app/js/core/picture.js';
import { checkCode, makeBackup, readBackup } from '../../app/js/core/backup.js';
import { done, NOW, TODAY } from '../helpers.mjs';

const BASE = 'https://andy-ajn.github.io/gigzilla/', ALL = EXTRAS.map(([k]) => k), f = t => ({ t, o: '', id: null });
const change = (state, fn) => { const tx = new Tx(state, { now: NOW, today: TODAY }), out = fn(tx); return [done(tx), out]; };
const form = ({ date, venue, festival, city = 'Hobart', bands, price = '', friends = [], type = 'Tour' }) => ({ ...newGigForm(), date, where: festival ? 'festival' : 'venue', venue: f(venue || ''), festival: f(festival || ''), city: f(city), type, price, friends: friends.map(t => ({ id: null, t })), bands: bands.map((b, i) => ({ ...newBand(!i && !festival), ...(typeof b === 'string' ? { name: f(b) } : { ...b, name: f(b.name), stage: f(b.stage || '') }) })) });
const add = (state, g) => change(state, tx => saveGig(tx, form(g)));
const accept = (state, g, choices) => change(state, tx => { const id = saveGig(tx, formFrom(g), choices); tx.put('gigs', { ...tx.get('gigs', id), sharedId: g.id }); return id; });
const forged = async o => { const s = await new Response(new Blob([JSON.stringify(o)]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer(), d = Buffer.from(s).toString('base64url'); return `1.${(await checkCode(d)).slice(0, 8)}.${d}`; };
const damaged = { message: /damaged or cut short/ };

function full() {
  let [s, id] = add(newState(NOW), { date: '2020-01-18', festival: 'Saltbush Festival', price: '150', friends: ['Alex'], bands: [{ name: 'Night Ferry', stage: 'Hill Stage', headliner: true, link: 'https://www.setlist.fm/made-up', setlist: 'SongOne\nSongTwo', notes: 'BandNote' }, { name: 'Tin Comets', intl: true }] });
  [s] = change(s, tx => { addNote(tx, id, 'GigNote'); setValue(tx, 'gigs', id, 'rating', 4.5); setValue(tx, 'sets', rowsOf(s)[0].setId, 'rating', 3); });
  return { s, id };
}

test('nothing private is in a link unless it is ticked, and then only that', async () => {
  const { s, id } = full(), marks = { ratings: /"r":/, notes: /GigNote.*BandNote|BandNote.*GigNote/, price: /15000/, friends: /Alex/, setlists: /SongOne/ };
  assert.deepEqual(extrasFor(s, id).map(([k]) => k), ALL);
  for (const on of [[], ...ALL.map(x => [x]), ALL]) { const sent = JSON.stringify(packGig(s, id, { extras: on })); for (const k of ALL) assert.equal(marks[k].test(sent), on.includes(k), `${k} with ${on}`); }
  const g = await readCode(await gigCode(packGig(s, id, { extras: ALL, from: 'Andy' })));
  assert.deepEqual([g.festival, g.date, g.city, g.type, g.from, g.rating, g.notes, g.price, g.friends], ['Saltbush Festival', '2020-01-18', 'Hobart', 'Tour', 'Andy', 4.5, 'GigNote', 15000, ['Alex']]);
  assert.deepEqual(g.bands[0], { name: 'Night Ferry', stage: 'Hill Stage', headliner: true, intl: false, link: 'https://www.setlist.fm/made-up', setlist: 'SongOne\nSongTwo', rating: 3, notes: 'BandNote' });
  assert.deepEqual([g.bands[1].stage, g.bands[1].intl], ['', true]);                 // "Unknown venue" is left blank
});
test('an added gig is the same, without the sender\'s own details, and is found again', async () => {
  const { s, id } = full(), g = await readCode(await gigCode(packGig(s, id, { extras: ALL })));
  let [mine, got] = accept(newState(NOW), g); const gig = mine.gigs.get(got), rows = rowsOf(mine);
  for (const k of ['rating', 'notes', 'price', 'friendIds']) assert.ok(!(k in gig), k);
  assert.deepEqual(rows.map(r => [r.band, r.venue, r.headliner, r.intl, r.setlist, r.link, r.rating, r.notes]), [['Night Ferry', 'Hill Stage', true, false, 'SongOne\nSongTwo', 'https://www.setlist.fm/made-up', 0, ''], ['Tin Comets', 'Unknown venue', false, true, '', '', 0, '']]);
  assert.equal(alreadyHere(mine, g).id, got); assert.equal(alreadyHere(s, g).id, id);                 // also when it comes back to its sender
  [mine] = change(mine, tx => tx.put('gigs', { ...tx.get('gigs', got), date: '2020-01-19' })); assert.equal(alreadyHere(mine, g).id, got, 'after its date is corrected');
  const back = await readBackup((await makeBackup(mine, { now: NOW })).file); assert.equal(back.state.gigs.get(got).sharedId, id);
  [mine] = change(mine, tx => tx.put('gigs', { ...tx.get('gigs', got), deletedAt: NOW })); assert.equal(alreadyHere(mine, g), null);
});
test('a gig typed in by hand counts as the same one', async () => {
  const { s, id } = full(), g = await readCode(await gigCode(packGig(s, id)));
  assert.ok(alreadyHere(add(newState(NOW), { date: '2020-01-18', festival: 'The SALTBUSH festival', bands: ['Someone'] })[0], g));
  const [other] = add(newState(NOW), { date: '2020-01-18', festival: 'Saltbsh Festival', bands: ['Night Ferry'] });
  assert.equal(alreadyHere(other, g), null); assert.ok(maybeHere(other, g)); const q = nameQuestions(other, formFrom(g)); assert.equal(q[0].store, 'festivals');
  assert.ok(alreadyHere(other, g, { [q[0].key]: q[0].matches[0].id }), 'once the look-alike is chosen');
  assert.equal(alreadyHere(add(newState(NOW), { date: '2020-01-19', festival: 'Saltbush Festival', bands: ['Night Ferry'] })[0], g), null);
});
test('damaged, forged and newer links are refused', async () => {
  const { s, id } = full(), code = await gigCode(packGig(s, id)), good = { d: '2020-01-18', v: 'Hall', b: [{ n: 'Band' }] }; assert.equal((await readCode(await forged(good))).venue, 'Hall');
  for (const x of [code.slice(0, -5), code.replace(/.$/, c => c === 'A' ? 'B' : 'A'), '1.', 'junk', '', '1.00000000.AAAA']) await assert.rejects(readCode(x), damaged, x);
  for (const x of ['2.whatever', '12.x.y']) await assert.rejects(readCode(x), /newer version/);
  for (const x of [null, [], { ...good, d: '2020-02-31' }, { ...good, d: 5 }, { ...good, b: [] }, { ...good, b: [{}] }, { ...good, b: [null] }, { ...good, v: {} }, { ...good, v: '' }, { ...good, f: 'Both' }, { ...good, p: -1 }, { ...good, r: 9 }, { ...good, w: 'x' }, { ...good, v: 'x'.repeat(501) }, { ...good, m: 'x'.repeat(10001) }]) await assert.rejects(readCode(await forged(x)), damaged, JSON.stringify(x)?.slice(0, 60));
  await assert.rejects(readCode(await forged({ ...good, z: 'x'.repeat(3e6) })), damaged);                  // unpacks to something huge
  const g = await readCode(await forged({ ...good, b: [{ n: '<b>Band</b>', l: 'javascript:alert(1)' }], junk: 1 })); assert.deepEqual([g.bands[0].name, g.bands[0].link, g.badLinks, 'junk' in g], ['<b>Band</b>', '', 1, false]);
});
test('a link is found inside a message', () => {
  assert.equal(codeIn(`Look! ${BASE}#/shared/1.abcd1234.xy-_Z.`), '1.abcd1234.xy-_Z'); for (const x of ['', 'hello', BASE]) assert.throws(() => codeIn(x), /isn't a gig link/);
});
test('forty bands fit in a link, and extras that don\'t are named', async () => {
  const name = i => `${['Copper', 'Velvet', 'Glass', 'Paper', 'Iron'][i % 5]} ${Math.abs(Math.sin(i + 1)).toString(36).slice(2, 12)}`, noise = n => Array.from({ length: n }, (_, i) => Math.abs(Math.sin(i * 7.3 + n)).toString(36).slice(2, 10)).join('\n');
  let [s, id] = add(newState(NOW), { date: '2020-01-18', festival: 'Saltbush Festival', price: '10', bands: Array.from({ length: 40 }, (_, i) => ({ name: name(i), stage: `Stage ${i % 4}`, link: `https://www.setlist.fm/setlist/${name(i).replace(' ', '-')}/2020/made-up.html`, setlist: i < 2 ? noise(900) : '' })) });
  const size = async extras => linkFor(BASE, await gigCode(packGig(s, id, { extras }))).length; assert.ok(await size([]) < MAX_LINK, `${await size([])}`);
  assert.equal(await tooLongBecause(s, id, { extras: ['price'], from: '', base: BASE }), null); assert.deepEqual(await tooLongBecause(s, id, { extras: ['price', 'setlists'], from: '', base: BASE }), ['setlists']);
  [s] = change(s, tx => addNote(tx, id, noise(1100))); assert.deepEqual(new Set(await tooLongBecause(s, id, { extras: ['notes', 'price', 'setlists'], from: '', base: BASE })), new Set(['setlists', 'notes']));
});

test('a friend\'s file holds past gigs with price and people but nothing else private, and matches the way the plan says', async () => {
  let { s } = full(); for (const g of [{ date: '2019-03-14', venue: 'Corner Arcade', bands: ['Velvet Harbour'] }, { date: '2021-05-05', venue: 'Rosella Rooms', bands: ['Glass Orchard', 'Copper Finch'] }, { date: '2022-07-02', venue: 'Town Hall', bands: ['Night Ferry'] }, { date: '2023-01-01', venue: 'Unknown venue', bands: ['Mine Only'] }, { date: '2027-02-20', venue: 'Future Hall', bands: ['Soon'] }]) [s] = add(s, g);
  const own = await friendFile(s, { today: TODAY, from: 'Andy' }); assert.doesNotMatch(own, /SongOne|GigNote|BandNote|4\.5|Future|Soon|2027-02-20/); assert.ok(JSON.parse(own).data.gigs.every(g => g.w.at(-1) === 'Andy')); assert.deepEqual([JSON.parse(own).data.gigs[1].p, JSON.parse(own).data.gigs[1].w], [15000, ['Alex', 'Andy']]); assert.equal((await readFriendFile(new Blob([own]))).gigs.length, 5);
  let [t] = add(newState(NOW), { date: '2020-01-18', festival: 'saltbush festival', bands: ['Nobody'] });
  for (const g of [{ date: '2019-03-14', venue: 'The Corner Arcade', bands: ['Velvet Harbour'] }, { date: '2021-05-05', venue: 'Rosella Bar', bands: ['Copper Finch'] }, { date: '2022-07-02', venue: 'Elsewhere', bands: ['Other'] }, { date: '2018-01-01', venue: 'Town Hall', bands: ['Night Ferry'] }, { date: '2023-01-01', venue: 'Unknown venue', bands: ['Theirs Only'] }]) [t] = add(t, g);
  const before = JSON.stringify([...s.gigs, ...s.sets, s.meta]), c = compare(s, await readFriendFile(new Blob([await friendFile(t, { today: TODAY, from: 'Sam' })])), TODAY);
  assert.deepEqual([c.from, c.both.map(g => g.date), c.onlyThem.map(g => g.date), c.onlyMe], ['Sam', ['2021-05-05', '2020-01-18', '2019-03-14'], ['2023-01-01', '2022-07-02', '2018-01-01'], 2]);
  assert.deepEqual(c.bands.map(b => [b.name, b.n, b.theirs]), [['Copper Finch', 1, 1], ['Night Ferry', 2, 1], ['Velvet Harbour', 1, 1]]); assert.equal(JSON.stringify([...s.gigs, ...s.sets, s.meta]), before);
});
test('other files are refused', async () => {
  const { s } = full(), own = await friendFile(s, { today: TODAY, from: 'Andy' }), read = x => readFriendFile(new Blob([x]));
  await assert.rejects(readFriendFile((await makeBackup(s, { now: NOW })).file), /isn't a file made/); await assert.rejects(read('hello'), /isn't a file made/); await assert.rejects(read(own.slice(0, -9)), /damaged/); await assert.rejects(read(own.replace('Night', 'Knight')), /damaged/); await assert.rejects(read(own.replace('"version":2', '"version":3')), /newer/);
});

// Every letter is counted as wide as a wide capital, so real text is narrower than this.
const wide = (t, size) => [...t].length * size * 0.75;
const inside = lines => { for (const l of lines) assert.ok(l.x >= EDGE && l.x + wide(l.text, l.size) <= WIDTH - EDGE + 1 && l.y - l.size > 0 && l.y < HEIGHT - 60, JSON.stringify(l)); const ys = lines.slice(0, -1).map(l => l.y); assert.ok(Math.max(...ys) < lines.at(-1).y - 34, 'clear of the last line'); };
test('pictures hold only what they should, and long ones stay inside the edges', () => {
  const { s, id } = full(), g = gigPicture(s, id, TODAY); assert.deepEqual(g, { kind: 'gig', intro: 'I was at', title: 'Saltbush Festival', sub: ['Saturday 18 Jan 2020', 'Hobart'], bands: ['Night Ferry', 'Tin Comets'] }); assert.equal(gigPicture(s, id, TODAY, { rating: true }).rating, '★ 4½ out of 5');
  assert.deepEqual(yearPicture(s, '2020', TODAY).numbers, [['1', 'gig'], ['2', 'bands'], ['2', 'venues & stages']]); assert.equal(yearPicture(s, '2019', TODAY), null); inside(layout({ ...g, foot: 'x' }, wide));
  const long = 'An Extraordinarily Long Name For A Band Or A Festival That Goes On And On And On', bands = Array.from({ length: 40 }, (_, i) => `${i} ${long}`);
  const lines = layout({ ...g, title: `${long} ${'W'.repeat(60)}`, sub: [long, long], rating: '★ 5 out of 5', bands, foot: 'x' }, wide); inside(lines);
  const shown = lines.filter(l => /^\d+ An/.test(l.text)).length, more = lines.find(l => /^and \d+ more$/.test(l.text)); assert.ok(shown > 3); assert.equal(more.text, `and ${40 - shown} more`);
  inside(layout({ kind: 'year', intro: 'My year in gigs', title: '2026', numbers: [['1,234', 'gigs'], ['12,345', 'bands'], ['1,234', 'venues & stages']], most: bands.slice(0, 5).map(name => ({ name, n: 9 })), genres: [long, long, long], foot: 'x' }, wide));
});
