// Friends, genres and suggestions on the real screens. MusicBrainz is always a stand-in with made-up bands.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as S from './steps.mjs';
import { writeXlsx, dateCell } from '../../app/js/core/xlsx.js';
import { HEADINGS, here } from '../helpers.mjs';
const { go, button, answer, viewText, dialog, SAMPLE } = S;

// answer(name, n) returns an artist list, "busy" or "offline". Every request is noted with its time.
async function fakeService(context, answer) {
  const asked = [], other = [];
  await context.route(u => u.hostname !== 'localhost', async route => {
    const u = new URL(route.request().url()); if (u.origin !== 'https://musicbrainz.org') { other.push(u.href); return route.abort(); }
    const name = u.searchParams.get('query').replace(/^artist:"|"$/g, '').replace(/\\(.)/g, '$1'); asked.push({ name, url: u.href, at: Date.now() });
    const a = await answer(name, asked.length); if (a === 'offline') await context.setOffline(true); if (a === 'offline') return route.abort('internetdisconnected');
    return route.fulfill({ status: a === 'busy' ? 503 : 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify(a === 'busy' ? { error: 'busy' } : { artists: a }) });
  });
  return { asked, other };
}
const artist = (name, ...tags) => ({ name, country: 'NO', disambiguation: 'made up', tags: tags.map(([n, count]) => ({ name: n, count })) });
const bandFile = async n => S.temp('bands.xlsx', Buffer.from(await (await writeXlsx([{ name: 'Data', rows: [HEADINGS, ...Array.from({ length: n }, (_, i) => [dateCell(`2021-0${1 + i % 9}-10`), 'Hobart', `Made Up ${String.fromCharCode(65 + i % 26).repeat(3)}${i}`, `Room ${i % 9}`, 'Tour'])] }])).arrayBuffer()));
const who = p => p.getByLabel('Who came?');
const chips = p => p.locator('form .chips button').allInnerTexts().then(l => l.map(x => x.replace(/ ×$/, '')));
const addFriend = async (p, name) => { await go(p, '#/newfriend'); await p.getByLabel("Friend's name").fill(name); await button(p, 'Save friend').click(); await p.getByRole('heading', { name }).waitFor(); };
const addTo = async (p, gigs) => { await p.getByRole('link', { name: 'Add to gigs' }).click(); for (const g of gigs) await p.locator('label.change', { hasText: g }).getByRole('checkbox').check(); await button(p, `Add to ${gigs.length} gig${gigs.length > 1 ? 's' : ''}`).click(); await p.getByRole('link', { name: 'Add to gigs' }).waitFor(); };
const setGenre = async (p, band, genre) => { await go(p, '#/bands'); await p.locator('.list a').filter({ has: p.locator(`b:text-is("${band}")`) }).click(); await p.getByLabel('Genre').selectOption({ label: genre }); await p.getByText(`Genre set to ${genre}`).waitFor(); };
async function sampleB(p) {
  await S.importFile(p, SAMPLE); await addFriend(p, 'Alex'); await addTo(p, ['14 Mar 2019', '18 Jan 2020', '19 Jan 2020', '20 Feb 2027']); await addFriend(p, 'Sam'); await addTo(p, ['18 Jan 2020', '19 Jan 2020', /Town Hall.*2 Jul 2022/s]);
  await setGenre(p, 'Velvet Harbour', 'Thrash metal'); await setGenre(p, 'Night Ferry', 'Doom and stoner metal'); await setGenre(p, 'Paper Lanterns', 'Rock');
}
const openFriend = async (p, name) => { await go(p, '#/friends'); await p.locator('.list a').filter({ hasText: name }).click(); await p.getByRole('heading', { name }).waitFor(); };

test('who came: suggested, new, look-alike, comma, kept while unsaved, and two windows', async t => {
  const { open, errors } = await S.start(t); let p = await open(); await sampleB(p);
  await S.editGig(p, /Night Ferry.*2 Jul 2022/s); await who(p).fill('al'); await button(p, 'Alex').click(); await who(p).fill('Alex, Sam'); await button(p, 'Save gig').click(); await p.locator('[data-field=friendTyped] .error', { hasText: /commas/ }).waitFor();
  await who(p).fill('alex'); await who(p).press('Enter'); assert.deepEqual(await chips(p), ['Sam', 'Alex']); await who(p).fill('Jordan'); await button(p, 'Add friend').click(); await p.waitForTimeout(200); await p.close();
  p = await open('#/friends'); assert.doesNotMatch(await p.locator('main').innerText(), /Jordan/); await button(p, 'Continue').click(); await who(p).waitFor(); assert.deepEqual(await chips(p), ['Sam', 'Alex', 'Jordan (new)']); await S.saveGig(p);
  assert.match(await p.locator('#view').innerText(), /Who came\s+Alex\s+Jordan\s+Sam/); await S.editGig(p, /14 Mar 2019/); await who(p).fill('Jordam'); await button(p, 'Save gig').click(); await answer(p, 'Did you mean Jordan?', 'Yes, use Jordan');
  await button(p, 'Delete').waitFor(); assert.match(await p.locator('#view').innerText(), /Who came\s+Alex\s+Jordan/);
  await p.getByRole('link', { name: 'Edit', exact: true }).click(); const q = await open(new URL(p.url()).hash); await who(q).waitFor(); await who(p).fill('Sam'); await S.saveGig(p); await who(q).fill('Robin'); await button(q, 'Save gig').click(); await answer(q, 'This was changed in another window', 'Go back to my typing'); assert.deepEqual(errors, []);
});

test('friends: bands first, and/or, search, stats, rename to join, delete and restore', async t => {
  const { open, errors } = await S.start(t), p = await open(); await sampleB(p); await openFriend(p, 'Alex');
  const rows = () => p.locator('.list li').allInnerTexts().then(l => l.map(x => x.replace(/\s+/g, ' ').trim())); assert.deepEqual(await rows(), ['Paper Lanterns 2', 'Velvet Harbour 2', 'Night Ferry 1', 'Tin Comets 1']);
  assert.match(await p.locator('#view').innerText(), /3\s+gigs together[\s\S]*First 14 Mar 2019 · Last 19 Jan 2020/); await button(p, 'Gigs').click(); assert.equal(await p.locator('.list li').count(), 4); assert.match(await S.section(p, 'Coming up').innerText(), /20 Feb 2027/); await openFriend(p, 'Alex'); assert.equal((await rows())[0], 'Paper Lanterns 2');
  await go(p, '#/friends'); await p.getByRole('link', { name: 'Look up friends together' }).click(); await p.getByLabel('Alex').check(); await p.getByLabel('Sam').check(); await p.getByRole('heading', { name: 'Alex and Sam' }).waitFor(); assert.deepEqual(await rows(), ['Night Ferry 1', 'Paper Lanterns 1', 'Tin Comets 1', 'Velvet Harbour 1']);
  await button(p, 'Gigs').click(); assert.deepEqual((await rows()).map(x => x.match(/\d+ \w+ \d{4}/)[0]), ['19 Jan 2020', '18 Jan 2020']); await p.locator('[data-how=or]').click(); await p.getByRole('heading', { name: 'Alex or Sam' }).waitFor(); assert.deepEqual(await rows(), ['Night Ferry 2', 'Paper Lanterns 2', 'Velvet Harbour 2', 'Tin Comets 1']);
  assert.match(await viewText(p, '#/stats'), /Friends\s+Gigs together\s+Alex\s+3\s+Sam\s+3/); assert.match((await S.section(p, 'Genres').innerText()).replace(/\s+/g, ' '), /Metal \(all\) 3 2 4 .*Thrash metal 2 1 2 Rock 2 1 2 No genre yet 2 1 2/); await go(p, '#/search'); await p.locator('#q').fill('sam'); assert.match(await S.section(p, 'Friends').innerText(), /Sam/); await p.locator('#q').fill('thrash'); assert.match(await S.section(p, 'Genres').innerText(), /Thrash metal/);
  await openFriend(p, 'Sam'); await button(p, 'Delete').click(); assert.match(await answer(p, 'Delete Sam?', 'Delete friend'), /3 gigs are affected/); await p.waitForFunction(() => location.hash === '#/friends'); assert.doesNotMatch(await viewText(p, '#/stats'), /Sam/);
  await S.editGig(p, /18 Jan 2020/); await p.getByLabel('Type').fill('Outdoor'); await who(p).fill('sam'); await button(p, 'Save gig').click(); await answer(p, 'Restore Sam?', 'Use a different name'); await who(p).fill(''); await S.saveGig(p); await go(p, '#/deleted'); await button(p, 'Restore Sam').click(); await p.getByText('Nothing here.').waitFor();
  assert.match(await S.openGig(p, /18 Jan 2020/), /Outdoor[\s\S]*Who came\s+Alex\s+Sam/); await openFriend(p, 'Sam'); await p.getByRole('link', { name: 'Rename everywhere' }).click(); await p.getByLabel('New name').fill('Alex'); await button(p, 'Next').click(); await answer(p, 'Join these two friends?', 'Yes, join them'); await p.getByText('gigs together').waitFor(); assert.equal((await S.tiles(p))['gigs together'], '4'); assert.deepEqual(errors, []);
});

test('the genre list: an 11th metal genre is refused, deleting asks where bands go, and the filter', async t => {
  const { open, errors } = await S.start(t), p = await open(); await sampleB(p); await go(p, '#/newgenre'); await p.getByLabel('Genre name').fill('Folk metal'); await p.getByLabel('This is a metal genre').check(); await button(p, 'Save genre').click(); await p.locator('[data-field=metal] .error', { hasText: /up to 10/ }).waitFor(); await button(p, 'Cancel').click(); await answer(p, 'Throw away what you typed?', 'Throw it away'); await p.getByRole('link', { name: 'Edit', exact: true }).or(p.getByLabel('Genre', { exact: true })).first().waitFor();
  await go(p, '#/genre/genre-doom'); await button(p, 'Delete').click(); assert.match(await dialog(p).innerText(), /1 band uses it/); await dialog(p).getByLabel('Move that band to').selectOption({ label: 'Black metal' }); await button(dialog(p), 'Delete genre').click(); await p.waitForFunction(() => location.hash === '#/genres'); await S.reload(p); assert.doesNotMatch(await viewText(p), /Doom/); assert.match(await viewText(p, '#/genre/genre-black'), /Night Ferry/);
  await go(p, '#/bands'); await p.getByLabel('All genres').selectOption('metal'); assert.equal(await p.locator('.list li').count(), 2); await p.getByLabel('All genres').selectOption('none'); assert.match(await p.locator('.list').innerText(), /Tin Comets/); assert.deepEqual(errors, []);
});

test('suggesting genres: notice, progress, no signal, continue, review 20 then the rest', async t => {
  const { open, context, errors } = await S.start(t, { now: null }), svc = await fakeService(context, (name, n) => n === 11 ? 'offline' : [artist(name, ['thrash metal', 5], ['metal', 9])]);
  let p = await open(); await S.importFile(p, await bandFile(25)); await setGenre(p, 'Made Up AAA0', 'Pop'); assert.equal(svc.asked.length, 0);
  await go(p, '#/genres'); await p.getByRole('link', { name: 'Suggest genres' }).click(); await p.getByText('Band names will be sent to musicbrainz.org').waitFor(); assert.equal(svc.asked.length, 0); await button(p, 'Look up 24 bands').click(); await p.getByText('Stopped: there is no signal. 10 of 24 bands done.').waitFor({ timeout: 30000 });
  await p.close(); await context.setOffline(false); p = await open('#/review'); assert.equal(await p.locator('[data-fix]').count(), 10); assert.match(await p.locator('main li').first().innerText(), /Norway · made up/); await p.locator('[data-fix]').nth(1).selectOption({ label: 'Pop' }); await p.waitForTimeout(200); await S.reload(p); assert.equal(await p.locator('[data-fix]').nth(1).inputValue(), 'genre-pop'); assert.equal((await S.dump(p)).raw.bands.filter(b => b.genreId).length, 1);
  assert.equal(svc.asked.length, 11); await go(p, '#/suggest'); await button(p, 'Continue').click(); const q = await open('#/suggest'); await button(q, 'Continue').click(); await q.getByText(/Running in another window/).waitFor(); await p.getByText('Finished. 24 of 24 bands done.').waitFor({ timeout: 30000 }); assert.equal(svc.asked.length, 25); assert.equal(new Set(svc.asked.map(a => a.name)).size, 24); assert.ok(!svc.asked.some(a => a.name === 'Made Up AAA0'));
  svc.asked.slice(1).forEach((a, i) => assert.ok(a.at - svc.asked[i].at >= 1000, 'a second apart'));
  await p.getByRole('link', { name: 'Review 24 suggestions' }).click(); await p.getByText('24 bands to review, 20 at a time.').waitFor(); assert.equal(await p.locator('[data-fix]').count(), 20); await button(p, 'Accept these 20').click(); await p.getByText('4 bands to review.').waitFor(); const bands = (await S.dump(p)).raw.bands; assert.equal(bands.filter(b => b.genreId === 'genre-thrash').length, 19); assert.equal(bands.filter(b => b.genreId === 'genre-pop').length, 2);
  await button(p, 'Accept these 4').click(); await p.getByText('Nothing to review.').waitFor(); assert.deepEqual(svc.other, []); assert.deepEqual(errors, []);
});
test('suggesting genres: busy pauses, a blank is skipped for good, and other addresses are blocked', async t => {
  const { open, context } = await S.start(t, { now: null }); let mode = 'busy'; const svc = await fakeService(context, name => mode === 'busy' ? 'busy' : name === 'Tin Comets' ? [artist('Tin Comets Two', ['rock', 9])] : [artist(name, ['doom metal', 2]), artist(name)]);
  const p = await open(); await S.importFile(p, SAMPLE); await p.evaluate(() => { const real = setTimeout; window.setTimeout = (f, ms, ...a) => real(f, ms > 1500 && ms < 20000 ? 1100 : ms, ...a); });
  await go(p, '#/suggest'); await button(p, 'Look up 4 bands').click(); await p.getByText(/too busy right now.*0 of 4 bands done/).waitFor({ timeout: 20000 }); assert.equal(svc.asked.length, 5); mode = ''; await button(p, 'Continue').click(); await p.getByText('Finished. 4 of 4 bands done.').waitFor({ timeout: 20000 });
  await S.rename(p, '#/bands', 'Night Ferry', 'Nightly Ferry'); await answer(p, '2 gigs will change', 'Rename everywhere'); await p.getByRole('heading', { name: 'Nightly Ferry' }).waitFor(); await go(p, '#/review'); assert.equal(await p.locator('[data-fix]').count(), 3); assert.match(await p.locator('main').innerText(), /Check this one/); assert.equal(await p.getByLabel('Tin Comets').inputValue(), ''); await button(p, 'Accept these 3').click(); await p.getByText('Nothing to review.').waitFor();
  await go(p, '#/suggest'); await button(p, 'Look up 1 band').waitFor(); assert.equal(await p.evaluate(() => fetch('https://example.com/').then(() => 'sent', e => e.name)), 'TypeError'); assert.deepEqual(svc.other, []);
});

// The database exactly as the REQ-001 version left it.
async function oldDatabase(p) {
  await p.evaluate(async d => {
    const db = await new Promise((ok, no) => { const r = indexedDB.open('gig-diary', d.version); r.onupgradeneeded = () => { for (const s of Object.keys(d.stores)) r.result.createObjectStore(s, s === 'meta' ? undefined : { keyPath: s === 'drafts' ? 'key' : 'id' }); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
    const tx = db.transaction(Object.keys(d.stores), 'readwrite'); for (const [s, l] of Object.entries(d.stores)) for (const [k, v] of l) if (s === 'meta') tx.objectStore(s).put(v, k); else tx.objectStore(s).put(v); await new Promise(ok => { tx.oncomplete = ok; }); db.close();
  }, JSON.parse(fs.readFileSync(here('./fixtures/req-001/database.json'), 'utf8')));
}
test('updating from the REQ-001 version keeps everything, and a failed update changes nothing', async t => {
  const { site, context, open, errors } = await S.start(t), p = await context.newPage(); await p.goto(`${site.origin}/gigzilla/manifest.webmanifest`); await oldDatabase(p); const before = await S.dump(p);
  const q = await context.newPage(); await q.addInitScript(() => { const put = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (...a) { if (this.name === 'genres') throw new DOMException('full', 'QuotaExceededError'); return put.apply(this, a); }; });
  await q.goto(`${site.origin}/gigzilla/`); await q.getByText(/storage is full. Nothing was changed: everything you saved is still here/).waitFor(); await q.close(); assert.deepEqual(await S.dump(p), before); assert.equal(await p.evaluate(async () => (await indexedDB.databases()).find(d => d.name === 'gig-diary').version), 1);
  const r = await open(); assert.deepEqual((await S.dump(r)).raw, before.raw); assert.match(await viewText(r, '#/deleted'), /Unknown venue, 2 Jul 2022/); await button(r, 'Continue').click(); assert.equal(await r.getByLabel('Notes').nth(1).inputValue(), 'Half typed'); await S.saveGig(r); assert.match(await r.locator('#view').innerText(), /Half typed/); assert.match(await viewText(r, '#/genres'), /Other metal/); assert.deepEqual(errors, []);
});
test('storage full: friends and genres are not half saved, and the choices stay', async t => {
  const { open } = await S.start(t), p = await open(); await S.importFile(p, SAMPLE); await addFriend(p, 'Alex'); const before = (await S.dump(p)).raw; await p.getByRole('link', { name: 'Add to gigs' }).click(); for (const g of ['14 Mar 2019', '18 Jan 2020', '19 Jan 2020']) await p.locator('label.change', { hasText: g }).getByRole('checkbox').check();
  await p.evaluate(() => { IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError'); }; }); await button(p, 'Add to 3 gigs').click(); assert.match(await answer(p, 'Adding Alex to gigs was not saved', 'OK'), /storage is full/); assert.equal(await p.locator('[data-pick-gig]:checked').count(), 3); assert.deepEqual((await S.dump(p)).raw, before);
});
