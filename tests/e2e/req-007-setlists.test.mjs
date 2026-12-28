// REQ-007: exact setlist lookup, the Paste button, song search and Get songs. Bands and songs are made up. setlist.fm is a
// blank page, and Get songs is tried in a separate build that talks to the real setlist server code with made-up answers.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import * as S from './steps.mjs';
import * as B from './req-002-steps.mjs';
import * as C from './req-003-steps.mjs';
import { here } from '../helpers.mjs';
import { handle } from '../../setlist-server/worker.js';
const { go, button, viewText, dialog } = S, { until } = B;

const NOW = '2026-12-28T12:00:00+11:00', BY = { jan: /18 Jan 2020/, mar: /4 Mar 2023/, feb: /1 Feb 2027/ };
const SETLISTS = [['2020-01-18', 'Night Ferry', 'Paper Moon\nHarbour Lights\nEncore:\n1979'], ['2023-03-04', 'Night Ferry', '1. paper moon\n2. Slow Tide\n3. Paper Moon'], ['2023-03-04', 'Velvet Harbour', 'Paper Moon (Night Ferry cover)'], ['2027-02-01', 'Night Ferry', 'Paper Moon']];
const li = (p, band) => p.locator('.bands li', { hasText: band }), songs = p => p.locator('#setlist-songs'), linkBox = p => p.locator('#setlist-link');
const sets = async p => { const r = await B.records(p); return r.sets.filter(s => !s.deletedAt).map(s => ({ date: r.gigs.find(g => g.id === s.gigId).date, band: r.bands.find(b => b.id === s.bandId).name, setlist: s.setlist, link: s.link })); };
const one = async (p, date, band) => (await sets(p)).find(s => s.date === date && s.band === band);
const openBox = async (p, band) => { const b = p.getByRole('button', { name: new RegExp(`^(Add a|Change the) setlist for ${band}$`) }); if (!await b.isVisible()) await li(p, band).locator('summary').click(); await b.click(); await songs(p).waitFor(); };
// The box closes just before the records are written, so wait for the message that says they were.
const save = async p => { await p.evaluate(() => { document.querySelector('#toast').hidden = true; }); await button(p, 'Save setlist').click(); await p.locator('#toast', { hasText: /^Setlist (saved|removed)$/ }).waitFor(); };
async function type(p, pick, band, text, from) { await S.openGig(p, pick, from); await openBox(p, band); await songs(p).fill(text); await save(p); }
// Gigs first, then setlists typed on the edit screen for the upcoming one, which has no Add setlist button.
async function sampleD(p) {
  await S.addGig(p, { date: '2020-01-18', venue: 'Tin Shed', bands: ['Night Ferry'] }); await S.addGig(p, { date: '2023-03-04', venue: 'Tin Shed', bands: ['Night Ferry', 'Velvet Harbour'] });
  await S.addGig(p, { date: '2024-05-09', venue: 'Old Mill', bands: ['Velvet Harbour'] }); await S.addGig(p, { date: '2027-02-01', venue: 'Old Mill', bands: ['Night Ferry'] });
  await S.editGig(p, BY.feb, '#/upcoming'); await p.locator('details.setlist summary').click(); await p.locator('#f-bands-0-setlist').fill('Paper Moon'); await S.saveGig(p);
  for (const [date, band, text] of SETLISTS.slice(0, 3)) await type(p, date < '2021' ? BY.jan : BY.mar, band, text);
}
// clipboard: what has been copied. null means the phone says no.
const copied = (context, t) => context.addInitScript(v => { window.reads = 0; window.clip = v; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { readText: async () => { window.reads++; if (window.clip === null) throw new DOMException('no', 'NotAllowedError'); return window.clip; }, writeText: async () => {} } }); }, t);
const setClip = (p, v) => p.evaluate(x => { window.clip = x; }, v);
async function begin(t, { sample = true, clip = '', ...o } = {}) { const s = await S.start(t, { now: NOW, ...o }), asked = []; await copied(s.context, clip); s.context.on('request', r => { if (/^http/.test(r.url()) && !r.url().startsWith(s.site.origin)) asked.push(r.url()); }); const p = await s.open(); if (sample) await sampleD(p); return { ...s, p, asked }; }
const search = async (p, q) => { await go(p, '#/search'); await p.locator('#q').fill(q); return (await S.section(p, 'Songs').locator('li').allInnerTexts()).map(x => x.replace(/\s+/g, ' ').trim()); };

test('ac1_findSearchesForTheExactDate', async t => {
  const { p, context, asked } = await begin(t, { sample: false }); await context.route(u => u.hostname !== 'localhost', r => r.fulfill({ body: 'stand-in' }));
  for (const band of ['Salt & Sand', 'Ünder/Over + 1']) await S.addGig(p, { date: '2020-01-18', venue: 'Tin Shed', bands: [band] }); assert.deepEqual(asked, []);
  for (const band of ['Salt & Sand', 'Ünder/Over + 1']) { await S.openGig(p, band); const [tab] = await Promise.all([context.waitForEvent('page'), p.getByRole('link', { name: `Find a setlist for ${band} on setlist.fm` }).click()]); await tab.waitForLoadState(); const u = new URL(tab.url()); assert.equal(u.origin + u.pathname, 'https://www.setlist.fm/search'); assert.deepEqual([...u.searchParams], [['query', `${band} 2020-01-18`]]); await tab.close(); }
});
const COPIED = 'Setlist\n\nSong played from tape\nOld Overture\n(Some Orchestra song)\n1. Paper Moon\nPlay Video\n\nSlow Tide\n(Velvet Harbour cover)\nPlay Video\nEncore:\n1979\nSet Times\nDoors 7:00', CLEAN = 'Paper Moon\nSlow Tide (Velvet Harbour cover)\nEncore:\n1979';
test('ac2_ac3_ac4_pasteTidiesAndSavesUnderOneBand', async t => {
  const { p, errors, context } = await begin(t, { clip: COPIED }); await S.addGig(p, { date: '2021-06-01', venue: 'Hall', bands: ['Paper Lanterns', 'Tin Comets'] }); await openBox(p, 'Paper Lanterns'); assert.equal(await p.evaluate(() => window.reads), 0, 'nothing is read before the tap');
  await button(p, 'Paste').click(); await dialog(p).getByText('Pasted and tidied').waitFor(); assert.equal(await songs(p).inputValue(), CLEAN); assert.equal((await one(p, '2021-06-01', 'Paper Lanterns')).setlist, undefined); await button(p, 'Cancel').click(); assert.equal((await one(p, '2021-06-01', 'Paper Lanterns')).setlist, undefined);
  // By hand gives the same.
  await openBox(p, 'Paper Lanterns'); await songs(p).fill(COPIED); await button(p, 'Tidy up').click(); assert.equal(await songs(p).inputValue(), CLEAN); await linkBox(p).fill('www.setlist.fm/made-up'); await save(p);
  await S.reload(p); assert.deepEqual(await one(p, '2021-06-01', 'Paper Lanterns'), { date: '2021-06-01', band: 'Paper Lanterns', setlist: CLEAN, link: 'https://www.setlist.fm/made-up' }); assert.equal((await one(p, '2021-06-01', 'Tin Comets')).setlist, undefined);
  await li(p, 'Paper Lanterns').locator('summary', { hasText: 'Setlist (3 songs)' }).click(); assert.match(await li(p, 'Paper Lanterns').innerText(), /Paper Moon\s+Slow Tide \(Velvet Harbour cover\)\s+Encore:\s+1979/);
  await p.getByRole('link', { name: 'Edit', exact: true }).click(); await button(p, 'Save gig').waitFor(); assert.ok((await p.locator('textarea').evaluateAll(l => l.map(x => x.value))).includes(CLEAN));
  // With no signal too.
  await p.evaluate(() => navigator.serviceWorker.ready); await context.setOffline(true); await go(p, '#/home'); await type(p, /1 Jun 2021/, 'Tin Comets', 'Slow Tide'); assert.deepEqual((await search(p, 'slow'))[0].match(/^Slow Tide .* (\d)$/)[1], '3'); assert.deepEqual(errors, []);
});
test('ac5_ac6_typedStaysAndProblemsKeepTheTyping', async t => {
  const { p } = await begin(t, { sample: false }); await S.addGig(p, { date: '2021-06-01', venue: 'Hall', bands: ['Tin Comets'] }); const typed = '1. Paper Moon\n\n(a note)\n<b>Loud</b>'; await openBox(p, 'Tin Comets'); await songs(p).fill(typed); await save(p); assert.equal((await one(p, '2021-06-01', 'Tin Comets')).setlist, typed);
  await openBox(p, 'Tin Comets'); await linkBox(p).fill('javascript:alert(1)'); await songs(p).fill('New'); await button(p, 'Save setlist').click(); await dialog(p).getByText('Not saved: use a web link').waitFor(); assert.deepEqual([await songs(p).inputValue(), await linkBox(p).inputValue()], ['New', 'javascript:alert(1)']);
  await linkBox(p).fill(''); await songs(p).fill('x'.repeat(10001)); await button(p, 'Save setlist').click(); await dialog(p).getByText('up to 10,000 characters').waitFor(); assert.equal((await songs(p).inputValue()).length, 10001); await button(p, 'Tidy up').click(); await button(p, 'Cancel').click(); assert.equal((await one(p, '2021-06-01', 'Tin Comets')).setlist, typed);
  await openBox(p, 'Tin Comets'); await songs(p).fill('Play Video'); await button(p, 'Tidy up').click(); await dialog(p).getByText('No songs were found').waitFor(); assert.equal(await songs(p).inputValue(), 'Play Video'); await songs(p).fill(''); await save(p); assert.ok(!('setlist' in (await B.records(p)).sets[0]));
});
test('ac15_ac16_linksUndoAndRefusals', async t => {
  const { p } = await begin(t, { sample: false, clip: 'https://www.setlist.fm/made-up' }); await S.addGig(p, { date: '2021-06-01', venue: 'Hall', bands: ['Tin Comets'] }); await openBox(p, 'Tin Comets'); await songs(p).fill('Mine'); await button(p, 'Paste').click(); await dialog(p).getByText('went into Link').waitFor(); assert.deepEqual([await songs(p).inputValue(), await linkBox(p).inputValue()], ['Mine', 'https://www.setlist.fm/made-up']);
  await setClip(p, 'Paper Moon\nPlay Video'); await button(p, 'Paste').click(); await button(p, 'Undo').waitFor(); assert.equal(await songs(p).inputValue(), 'Paper Moon'); await button(p, 'Undo').click(); assert.equal(await songs(p).inputValue(), 'Mine');
  for (const [v, says] of [[null, 'Press and hold in Songs'], ['  ', 'Nothing has been copied'], ['Play Video', 'No songs were found']]) { await setClip(p, v); await button(p, 'Paste').click(); await dialog(p).getByText(says).waitFor(); assert.equal(await songs(p).inputValue(), 'Mine'); }
});
test('ac7_ac8_ac9_ac10_searchAndSongPages', async t => {
  const { p, errors } = await begin(t); assert.deepEqual(await search(p, 'paper'), ['Paper Moon Night Ferry, Velvet Harbour · Last heard 4 Mar 2023 3']); assert.equal(await S.section(p, 'Dates and notes').count(), 0);
  await S.section(p, 'Songs').locator('.list a').click(); await p.getByRole('heading', { name: 'Paper Moon', exact: true }).waitFor(); const lines = await p.locator('.bands li').allInnerTexts(); assert.deepEqual(lines.map(x => x.replace(/\s+/g, ' ').trim().replace(/ · $/, '')), ['Velvet Harbour 4 Mar 2023 · Tin Shed', 'Night Ferry 4 Mar 2023 · Tin Shed', 'Night Ferry 18 Jan 2020 · Tin Shed']);
  await p.locator('.bands a').nth(2).click(); await button(p, 'Delete').waitFor(); assert.match(await viewText(p), /18 Jan 2020/); await li(p, 'Night Ferry').locator('summary').click(); await p.getByRole('link', { name: '1979' }).click(); await p.getByRole('heading', { name: '1979', exact: true }).waitFor(); assert.match(await viewText(p), /Heard 1 time ·/);
  assert.equal((await search(p, '1979')).length, 1); assert.equal((await search(p, 'encore')).length, 0); assert.equal((await search(p, 'moon'))[0].slice(-1), '3');
  await go(p, '#/home'); await p.locator('[data-filter=year]').selectOption('2020'); assert.match((await search(p, 'paper'))[0], / 1$/); await button(p, 'Clear').click();
  await type(p, /9 May 2024/, 'Velvet Harbour', '<b>Loud</b>'); assert.match((await search(p, 'loud'))[0], /^<b>Loud<\/b> /); await S.section(p, 'Songs').locator('.list a').click(); await p.getByRole('heading', { name: '<b>Loud</b>' }).waitFor(); assert.match(await viewText(p, '#/song/nothing'), /Not found/); assert.match(await viewText(p, '#/song/%E0%A4%A'), /Not found/);
  // An upcoming gig's songs show, but don't lead anywhere yet.
  await S.openGig(p, BY.feb, '#/upcoming'); await li(p, 'Night Ferry').locator('summary').click(); assert.equal(await p.locator('.songs a').count(), 0); assert.match(await li(p, 'Night Ferry').innerText(), /Paper Moon/); assert.deepEqual(errors, []);
});
test('ac12_backupsKeepWorking', async t => {
  const { p, phone } = await begin(t), f = await C.saveBackup(p), b = await phone(), q = await b.open(); await C.restore(q, f); await button(q, 'Restore').click(); await until(async () => (await sets(q)).length === 5, 'restored'); assert.deepEqual(await sets(q), await sets(p)); assert.match((await search(q, 'paper'))[0], / 3$/);
});

// ---------- Get songs ----------
const song = (name, o = {}) => ({ name, ...o }), found = (artist, venue, list, url = 'https://www.setlist.fm/setlist/made-up.html') => ({ artist: { name: artist }, venue: { name: venue, city: { name: 'Hobart' } }, eventDate: '09-05-2024', url, sets: { set: list ? [{ song: list }, { encore: 1, song: [song('1979')] }] : [] } });
let port = 0, reply = () => Response.json({ setlist: [] }), asked = [];
const server = http.createServer(async (req, res) => {
  asked.push(req.url); const r = await handle(new Request(`http://x${req.url}`, { method: req.method, headers: req.headers }), { SETLISTFM_KEY: 'made-up', ALLOWED_ORIGINS: req.headers.origin }, async () => reply());
  res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(await r.text());
});
const ON = fs.mkdtempSync(path.join(os.tmpdir(), 'gig-on-'));
test.before(async () => { await new Promise(r => server.listen(0, '127.0.0.1', r)); port = server.address().port; execFileSync(process.execPath, [here('../tools/build.mjs')], { env: { ...process.env, BUILD_TO: ON, SETLIST_SERVER: `http://localhost:${port}` } }); });
test.after(() => { server.closeAllConnections(); server.close(); fs.rmSync(ON, { recursive: true, force: true }); });
const withServer = async (t, o) => { asked = []; const s = await begin(t, { sample: false, mounts: { '/gigzilla/': ON }, ...o }); await S.addGig(s.p, { date: '2024-05-09', venue: 'Old Mill', bands: ['Velvet Harbour'] }); return s; };
const get = p => p.getByRole('button', { name: 'Get songs for Velvet Harbour from setlist.fm' });
const rule = p => p.locator('meta[http-equiv=Content-Security-Policy]').getAttribute('content');

test('ac17_offInThePublishedApp', async t => {
  const { p } = await begin(t); assert.match(await rule(p), /connect-src 'self' https:\/\/musicbrainz\.org;/); await S.openGig(p, /9 May 2024/); assert.equal(await get(p).count(), 0); assert.doesNotMatch(await p.evaluate(async () => { location.hash = '#/settings'; await new Promise(r => setTimeout(r, 100)); return document.querySelector('#view').textContent; }), /Get songs/);
  const q = await (await withServer(t)).p; assert.ok((await rule(q)).includes(`connect-src 'self' https://musicbrainz.org http://localhost:${port};`));
});
test('ac18_ac22_songsAreFetchedCheckedAndSaved', async t => {
  const { p, errors } = await withServer(t); assert.deepEqual(asked, []); reply = () => Response.json({ setlist: [found('Velvet Harbour', 'The Old Mill Hall', [song('Overture', { tape: true }), song('Paper Moon', { cover: { name: 'Night Ferry' } }), song('Slow Tide')])] });
  await get(p).click(); await songs(p).waitFor(); assert.deepEqual(asked, ['/setlists?artist=Velvet+Harbour&date=2024-05-09']); assert.equal(await songs(p).inputValue(), 'Paper Moon (Night Ferry cover)\nSlow Tide\nEncore:\n1979'); assert.equal(await linkBox(p).inputValue(), 'https://www.setlist.fm/setlist/made-up.html'); assert.match(await dialog(p).innerText(), /From setlist\.fm: Velvet Harbour at The Old Mill Hall, Hobart, 9 May 2024/);
  await button(p, 'Cancel').click(); assert.equal((await one(p, '2024-05-09', 'Velvet Harbour')).setlist, undefined); await get(p).click(); await songs(p).waitFor(); await save(p); assert.equal(await get(p).count(), 0);
  await search(p, 'paper'); await S.section(p, 'Songs').locator('.list a').click(); const a = p.getByRole('link', { name: 'Setlist for Velvet Harbour, 9 May 2024, on setlist.fm' }); assert.equal(await a.getAttribute('href'), 'https://www.setlist.fm/setlist/made-up.html'); assert.deepEqual(errors, []);
});
test('ac19_theVenuePicksOrIChoose', async t => {
  const { p } = await withServer(t); reply = () => Response.json({ setlist: [found('Velvet Harbour', 'Elsewhere', [song('Wrong')]), found('Velvet Harbour', 'Old Mill', [song('Right')])] }); await get(p).click(); await songs(p).waitFor(); assert.match(await songs(p).inputValue(), /^Right/); await button(p, 'Cancel').click();
  reply = () => Response.json({ setlist: [found('Velvet Harbour', 'East Hall', [song('East')]), found('Velvet Harbour', 'West Hall', [song('West')])] }); await get(p).click(); await button(p, 'Velvet Harbour: West Hall, Hobart').click(); await songs(p).waitFor(); assert.match(await songs(p).inputValue(), /^West/); await button(p, 'Cancel').click();
  reply = () => Response.json({ setlist: [found('Velvet Harbour Tribute', 'Old Mill', [song('Copy')])] }); await get(p).click(); await button(p, 'Velvet Harbour Tribute: Old Mill, Hobart').waitFor(); await button(p, 'None of these').click(); assert.equal(await dialog(p).count(), 0);
});
test('ac20_problemsAreSaidPlainly', async t => {
  const { p, context } = await withServer(t), says = async text => { await get(p).click(); await dialog(p).getByText(text).waitFor(); await button(p, 'OK').click(); assert.equal((await one(p, '2024-05-09', 'Velvet Harbour')).setlist, undefined); };
  for (const [r, text] of [[() => new Response('', { status: 404 }), 'has no setlist'], [() => Response.json({ setlist: [found('Velvet Harbour', 'Old Mill')] }), 'nobody has added the songs'], [() => new Response('', { status: 429 }), 'too busy'], [() => new Response('<html>'), "isn't working"], [() => new Response('', { status: 403 }), "isn't working"]]) { reply = r; await says(text); }
  await context.setOffline(true); await says('no signal');
});
