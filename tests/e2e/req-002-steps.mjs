// Steps for the REQ-002 acceptance tests (req-002-*.test.mjs): Sample B from the spec, a reader for everything saved,
// and a stand-in for MusicBrainz. All bands and friends are made up, and the real service is never called.
import assert from 'node:assert/strict';
import * as S from './steps.mjs';
import { writeXlsx, dateCell } from '../../app/js/core/xlsx.js';
import { HEADINGS } from '../helpers.mjs';
const { go, button } = S;

export const GIG = { mar: '2019-03-14 Corner Arcade', jan18: '2020-01-18 Saltbush Festival', jan19: '2020-01-19 Saltbush Festival', hall: '2022-07-02 Town Hall', unknown: '2022-07-02 Unknown venue', feb: '2027-02-20 Town Hall' };
export const PICK = { mar: /14 Mar 2019/, jan18: /18 Jan 2020/, jan19: /19 Jan 2020/, hall: /Town Hall[\s\S]*2 Jul 2022|2 Jul 2022[\s\S]*Town Hall/, feb: /20 Feb 2027/ };
export const B_WHO = { [GIG.mar]: 'Alex', [GIG.jan18]: 'Alex, Sam', [GIG.jan19]: 'Alex, Sam', [GIG.hall]: 'Sam', [GIG.unknown]: '', [GIG.feb]: 'Alex' };
export const B_GENRES = { 'Velvet Harbour': 'Thrash metal', 'Night Ferry': 'Doom and stoner metal', 'Paper Lanterns': 'Rock', 'Tin Comets': '' };
export const METAL = ['Heavy metal', 'Thrash metal', 'Death metal', 'Black metal', 'Doom and stoner metal', 'Power and symphonic metal', 'Progressive metal', 'Metalcore and deathcore', 'Nu and alternative metal', 'Other metal'];
export const NOT_METAL = ['Rock', 'Alternative and indie', 'Punk and hardcore', 'Pop', 'Electronic', 'Hip hop', 'Soul and R&B', 'Blues and jazz', 'Folk and country', 'Reggae and ska', 'Classical', 'Other'];

export const card = (p, what) => p.locator('label.change', { hasText: what }).getByRole('checkbox');
export const addFriend = async (p, name) => { await go(p, '#/newfriend'); await p.getByLabel("Friend's name").fill(name); await button(p, 'Save friend').click(); await p.getByRole('heading', { name, exact: true }).waitFor(); };
export const openFriend = async (p, name) => { await go(p, '#/friends'); await p.locator('.list a').filter({ has: p.locator(`b:text-is("${name}")`) }).click(); await p.getByRole('heading', { name, exact: true }).waitFor(); };
export async function addTo(p, name, gigs) {
  await openFriend(p, name); await p.getByRole('link', { name: 'Add to gigs' }).click(); await p.locator('#pick-list').waitFor();
  for (const g of gigs) await card(p, g).check(); await p.locator('[data-save-pick]').click(); await p.getByRole('link', { name: 'Add to gigs' }).waitFor();
}
export const openBand = async (p, band) => { await go(p, '#/bands'); await p.locator('.list a').filter({ has: p.locator(`b:text-is("${band}")`) }).click(); await p.getByRole('heading', { name: band, exact: true }).waitFor(); };
export async function setGenre(p, band, genre) { await openBand(p, band); await p.getByLabel('Genre').selectOption({ label: genre }); await until(async () => (await saved(p)).genres[band] === genre, `${band} set to ${genre}`); }
export async function sampleB(p) {
  await S.importFile(p, S.SAMPLE); await addFriend(p, 'Alex'); await addTo(p, 'Alex', [PICK.mar, PICK.jan18, PICK.jan19, PICK.feb]); await addFriend(p, 'Sam'); await addTo(p, 'Sam', [PICK.jan18, PICK.jan19, PICK.hall]);
  for (const [b, g] of Object.entries(B_GENRES)) if (g) await setGenre(p, b, g);
  const s = await saved(p); assert.deepEqual(s.who, B_WHO); assert.deepEqual(s.genres, B_GENRES);
}
export async function until(fn, what, ms = 8000) { const end = Date.now() + ms; for (;;) { if (await fn()) return; if (Date.now() > end) assert.fail(`Never happened: ${what}`); await new Promise(r => setTimeout(r, 50)); } }

// Everything in the database, record for record, read without the app's own code.
export const records = p => p.evaluate(async () => {
  const db = await new Promise((ok, no) => { const r = indexedDB.open('gig-diary'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }), out = {};
  for (const s of ['gigs', 'sets', 'bands', 'venues', 'festivals', 'cities', 'shirts', 'friends', 'genres']) if (db.objectStoreNames.contains(s)) out[s] = await new Promise(ok => { const r = db.transaction(s).objectStore(s).getAll(); r.onsuccess = () => ok(r.result); });
  db.close(); return out;
});
// The same, with names: who was at each gig, each band's genre, and both lists.
export async function saved(p) {
  const r = await records(p), name = (s, id) => r[s].find(x => x.id === id && !x.deletedAt)?.name || '', live = r.gigs.filter(g => !g.deletedAt);
  const who = {}; for (const g of live) { const ids = g.friendIds || []; assert.equal(new Set(ids).size, ids.length, 'a friend is on a gig twice'); who[`${g.date} ${name('festivals', g.festivalId) || name('venues', g.venueId)}`] = ids.map(i => name('friends', i)).filter(Boolean).sort().join(', '); }
  return { who, genres: Object.fromEntries(r.bands.map(b => [b.name, name('genres', b.genreId)])), friends: r.friends.filter(f => !f.deletedAt).map(f => f.name).sort(), list: r.genres.map(g => g.name).sort(), metal: r.genres.filter(g => g.metal).map(g => g.name).sort() };
}
export const rows = p => p.locator('#view .list li').allInnerTexts().then(l => l.map(x => x.replace(/\s+/g, ' ').trim()));
export const dates = l => l.map(x => x.match(/\d{1,2} \w{3} \d{4}/)[0]);

export async function bandFile(names) {
  return S.temp('bands.xlsx', Buffer.from(await (await writeXlsx([{ name: 'Data', rows: [HEADINGS, ...names.map((n, i) => [dateCell(`${2001 + i % 20}-0${1 + i % 9}-10`), 'Hobart', n, `Room ${i % 7}`, 'Tour', '', '', '', 'SecretNote'])] }])).arrayBuffer()));
}
const AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const madeUp = n => Array.from({ length: n }, (_, i) => `Invented ${AZ[i % 26].repeat(4)} ${AZ[(i / 26 | 0) + 3].repeat(3)}`);

// A strict stand-in: answer(name, count) gives a list of artists, "busy", "gateway" (the real service's 504, which a web page can't read) or "offline" (the phone loses its signal). It refuses a badly quoted search, as the real one does.
export async function fakeService(context, answer) {
  const asked = [], sent = [];
  context.on('request', r => { if (/^(https?|wss?):/.test(r.url()) && new URL(r.url()).hostname !== 'localhost') sent.push(r.url()); });
  await context.route(u => u.hostname !== 'localhost', async route => {
    const u = new URL(route.request().url()), m = /^artist:"((?:[^"\\]|\\.)*)"$/.exec(u.searchParams.get('query') || ''), reply = (status, body, headers = {}) => route.fulfill({ status, headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'retry-after', 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
    if (u.origin !== 'https://musicbrainz.org') return route.abort();
    const name = m && m[1].replace(/\\(.)/g, '$1'); asked.push({ name, url: u.href, body: route.request().postData(), at: Date.now() }); if (!m) return reply(400, { error: 'bad query' });
    const a = await answer(name, asked.length); if (a === 'offline') await context.setOffline(true); if (a === 'gateway') return route.fulfill({ status: 504, headers: { 'access-control-allow-origin': 'https://not-this-app.invalid' }, contentType: 'text/html', body: 'Gateway timeout' });   // Playwright adds a header that allows reading if there is none
    return a === 'offline' ? route.abort('internetdisconnected') : a === 'busy' ? reply(503, { error: 'busy' }, { 'retry-after': '1' }) : reply(200, { artists: a });
  });
  return { asked, sent, names: () => asked.map(a => a.name) };
}
export const artist = (name, tags = {}, more = {}) => ({ id: 'made-up', name, country: 'NO', disambiguation: 'made up', tags: Object.entries(tags).map(([n, count]) => ({ name: n, count })), ...more });
export const apart = asked => asked.slice(1).forEach((a, i) => assert.ok(a.at - asked[i].at >= 1000, `request ${i + 2} came ${a.at - asked[i].at} ms after the one before`));
export const progress = (p, text, timeout = 90000) => p.locator('#lookup-progress', { hasText: text }).waitFor({ timeout });
