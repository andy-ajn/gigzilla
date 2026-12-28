// Songs, Get songs and the setlist server (REQ-007). Bands, songs and answers are all made up, and setlist.fm is never contacted.
import test from 'node:test';
import assert from 'node:assert/strict';
import { songOn, songsIn, songList, findSong, songMatches, songKey, tidy, isAddress } from '../../app/js/core/songs.js';
import { lookupUrl, readLookup, pickLookup, onSetlistFm } from '../../app/js/core/setlistfm.js';
import { search } from '../../app/js/core/views.js';
import { emptyState } from '../../app/js/core/model.js';
import { handle } from '../../setlist-server/worker.js';

const row = (date, band, setlist, more = {}) => ({ setId: date + band, gigId: date, date, band, bandId: band, venue: 'Tin Shed', venueId: 'v', festival: '', city: '', notes: '', gigNotes: '', setlist, link: '', friendIds: [], ...more });
const D = () => [row('2020-01-18', 'Night Ferry', 'Paper Moon\nHarbour Lights\nEncore:\n1979'), row('2023-03-04', 'Night Ferry', '1. paper moon\n2. Slow Tide\n3. Paper Moon'), row('2023-03-04', 'Velvet Harbour', 'Paper Moon (Night Ferry cover)'), row('2024-05-09', 'Velvet Harbour', '')];

test('one line is one song, without its number or cover note', () => {
  const names = s => songsIn(s).map(x => x.name);
  assert.deepEqual(names('1. Paper Moon\n2) Slow Tide\n- Low Tide\n\nEncore:\n1979\n99 Red Balloons\n7 Days\nHome (Night Ferry cover)\nHome (live)'), ['Paper Moon', 'Slow Tide', 'Low Tide', '1979', '99 Red Balloons', '7 Days', 'Home', 'Home (live)']);
  assert.equal(songOn('Encore:'), null); assert.equal(songOn('   '), null); assert.equal(songOn('(Night Ferry cover)').name, '(Night Ferry cover)');
  for (const [a, b] of [["Don't Stop", 'dont stop'], ['Don’t Stop', "Don't Stop"], ['Déjà Vu', 'deja vu'], ['Salt & Sand', 'Salt and Sand']]) assert.equal(songKey(a), songKey(b));
  assert.notEqual(songKey('The Tide'), songKey('Tide')); assert.equal(songKey('???'), '???');
});
test('songs are counted by set, across bands', () => {
  const all = songList(D()), moon = all[0]; assert.deepEqual([moon.name, moon.n, moon.bands], ['Paper Moon', 3, ['Night Ferry', 'Velvet Harbour']]);
  assert.ok(findSong(D(), '1979')); assert.equal(findSong(D(), 'encore'), null); assert.equal(findSong(D(), 'papermoon').rows.length, 3); assert.equal(findSong(D(), 'nope'), null);
  assert.ok(songMatches({ name: "Don't Stop", key: 'dontstop' }, 'dont st')); assert.ok(!songMatches({ name: 'Paper Moon', key: 'papermoon' }, '?'));
});
test('search lists songs once, and other setlist words under dates and notes', () => {
  const s = q => search(D(), [], q, emptyState()), paper = s('Paper'); assert.equal(paper.songs.length, 1); assert.equal(paper.other.length, 0);
  assert.equal(s('encore').songs.length, 0); assert.equal(s('encore').other.length, 1); assert.equal(s('ferry cover').other.length, 1);
});
test('twenty thousand songs are searched quickly', () => {
  const rows = Array.from({ length: 1000 }, (_, i) => row(`2020-01-${String(i % 28 + 1).padStart(2, '0')}`, `Band ${i}`, Array.from({ length: 20 }, (_, n) => `Song ${(i * 7 + n) % 3000}`).join('\n')));
  const from = performance.now(); search(rows, [], 'song 12', emptyState()); assert.ok(performance.now() - from < 300, `${performance.now() - from} ms`);
});

const PAGE = ['Night Ferry Setlist at Tin Shed, Hobart, Australia', 'Share this setlist', 'Setlist', 'Song played from tape', 'Old Overture', '(Some Orchestra song)', 'Paper Moon', 'Play Video', '', '2. Slow Tide', '(Velvet Harbour cover) (acoustic)', 'Play Video', '1979', '(with a long intro)', 'Encore:', 'Home', 'Play Video', 'Song played from tape', 'Goodnight Tune', 'Note: made up', 'Set Times', 'Doors 7:00', 'Songs on Albums', 'Other'].join('\r\n');
test('copied text is tidied', () => {
  assert.equal(tidy(PAGE), 'Paper Moon\nSlow Tide (Velvet Harbour cover)\n1979\nEncore:\nHome'); assert.equal(tidy(tidy(PAGE)), tidy(PAGE));
  assert.equal(tidy('1.\nPaper Moon\n2.\nHome\nEncore'), 'Paper Moon\nHome\nEncore:');
  for (const x of ['', ' \n ', 'Play Video\nPlay Video', 'Encore:', null]) assert.equal(tidy(x), null);
  for (const x of ['https://www.setlist.fm/a.html', 'www.setlist.fm/a', ' setlist.fm/a ']) assert.ok(isAddress(x)); for (const x of ['Mr.Brightside', '1979', 'https://a.test\nPaper Moon']) assert.ok(!isAddress(x));
});

// ---------- the server ----------
const APP = 'https://andy-ajn.github.io', KEY = 'made-up-key', env = { SETLISTFM_KEY: KEY, ALLOWED_ORIGINS: APP };
const list = (o = {}) => ({ artist: { name: 'Night Ferry' }, venue: { name: 'Tin Shed', city: { name: 'Hobart' } }, eventDate: '18-01-2020', url: 'https://www.setlist.fm/setlist/made-up.html', sets: { set: [{ song: [{ name: 'Overture', tape: true }, { name: 'Paper Moon' }, { name: 'Home', cover: { name: 'Velvet Harbour' } }] }, { encore: 1, song: [{ name: '1979' }, { name: '' }] }] }, ...o });
const call = async (path, { from = APP, method = 'GET', settings = env, answer = () => Response.json({ setlist: [list()] }) } = {}) => {
  const asked = [], r = await handle(new Request(`https://server.test${path}`, { method, headers: from ? { origin: from } : {} }), settings, async (url, o) => { asked.push({ url, o }); return answer(); });
  return { status: r.status, allow: r.headers.get('access-control-allow-origin'), text: await r.text(), asked };
};
const GOOD = '/setlists?artist=Salt+%26+Sand&date=2020-01-18';
test('the server passes on one band and date, with the key, and sends back only what is needed', async () => {
  const r = await call(GOOD), u = new URL(r.asked[0].url); assert.equal(r.status, 200); assert.equal(r.allow, APP);
  assert.equal(u.origin, 'https://api.setlist.fm'); assert.deepEqual(Object.fromEntries(u.searchParams), { artistName: 'Salt & Sand', date: '18-01-2020' }); assert.equal(r.asked[0].o.headers['x-api-key'], KEY); assert.ok(!r.text.includes(KEY));
  const flat = await call(GOOD, { answer: () => Response.json({ setlist: [list({ sets: undefined, set: list().sets.set })] }) }); assert.equal(flat.text, r.text, 'both ways of writing the sets');
});
test('the server refuses everything else', async () => {
  for (const [path, o, status] of [[GOOD, { from: 'https://elsewhere.test' }, 403], [GOOD, { from: '' }, 403], [GOOD, { settings: { SETLISTFM_KEY: KEY } }, 403], ['/other', {}, 404], [GOOD, { method: 'POST' }, 405], ['/setlists?artist=&date=2020-01-18', {}, 400], [`/setlists?artist=${'x'.repeat(201)}&date=2020-01-18`, {}, 400], ['/setlists?artist=A&date=2020-02-31', {}, 400], ['/setlists?artist=A&date=18-01-2020', {}, 400], ['/setlists?artist=A&date=2020-13-01', {}, 400], [GOOD, { settings: { ALLOWED_ORIGINS: APP } }, 503], [GOOD, { settings: { ...env, LIMITER: { limit: async () => ({ success: false }) } } }, 429]]) {
    const r = await call(path, o); assert.equal(r.status, status, path); assert.equal(r.asked.length, 0); assert.equal(r.allow, o.from === undefined && !(o.settings && !o.settings.ALLOWED_ORIGINS) ? APP : null);
  }
  for (const [answer, status] of [[() => new Response('', { status: 404 }), 200], [() => new Response('', { status: 429 }), 429], [() => new Response('', { status: 403 }), 502], [() => new Response('', { status: 500 }), 502], [() => new Response('<html>'), 502], [() => { throw new Error(KEY); }, 502]]) { const r = await call(GOOD, { answer }); assert.equal(r.status, status); assert.ok(!r.text.includes(KEY)); if (status === 200) assert.equal(r.text, '{"setlists":[]}'); }
});

// ---------- reading the answer ----------
const answer = async (...l) => readLookup(JSON.parse((await call(GOOD, { answer: () => Response.json({ setlist: l }) })).text), '2020-01-18');
test('an answer becomes a setlist, and the venue picks between several', async () => {
  const mine = row('2020-01-18', 'Night Ferry', ''), at = (name, o) => list({ venue: { name }, ...o });
  const [one] = await answer(list()); assert.deepEqual(one, { band: 'Night Ferry', venue: 'Tin Shed', city: 'Hobart', songs: 'Paper Moon\nHome (Velvet Harbour cover)\nEncore:\n1979', link: 'https://www.setlist.fm/setlist/made-up.html' });
  assert.equal(new URL(lookupUrl('https://s.test', { ...mine, notes: 'private' })).search, '?artist=Night+Ferry&date=2020-01-18');
  const pick = async (...l) => pickLookup(await answer(...l), mine);
  assert.equal((await pick(at('Elsewhere'), at('tin shed'))).use.venue, 'tin shed'); assert.equal((await pick(at('Elsewhere'))).use.venue, 'Elsewhere'); assert.equal((await pick(at('A'), at('B'))).choose.length, 2);
  assert.equal((await pick(list({ artist: { name: 'Night Ferry Tribute' } }))).choose.length, 1); assert.equal((await pick(list(), list({ artist: { name: 'Night Ferry Tribute' } }))).use.band, 'Night Ferry');
  assert.deepEqual(await pick(), { none: true }); assert.deepEqual(await pick(list({ sets: { set: [] } })), { noSongs: true }); assert.deepEqual(await pick(list({ eventDate: '19-01-2020' })), { none: true });
  for (const url of ['javascript:alert(1)', 'https://setlist.fm.evil.test/', '']) assert.equal((await answer(list({ url })))[0].link, ''); assert.ok(onSetlistFm('www.setlist.fm/x')); assert.throws(() => readLookup({ error: 'x' }, '2020-01-18')); assert.throws(() => readLookup(null, ''));
});
