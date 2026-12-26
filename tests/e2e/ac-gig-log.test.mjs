// REQ-001 acceptance tests: the same answers as Gig Log (AC19), and living beside it at one web address (AC20).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as S from './steps.mjs';
import { HEADINGS } from '../helpers.mjs';
import { writeXlsx, dateCell } from '../../app/js/core/xlsx.js';
const { go, button, SAMPLE, SAMPLE_TOTALS, totals } = S;

// A made-up history with the awkward cases: several gigs on one day, clashing cities, a festival name left out, a band
// twice at one gig, exact duplicates, unknown venues, spelling variants, F shirts, several headliners or none, and today.
async function awkwardHistory() {
  let x = 7; const rnd = n => (x = Math.imul(x, 1103515245) + 12345 & 0x7fffffff, (x >> 12) % n), pick = l => l[rnd(l.length)];
  const bands = ['Velvet', 'Copper', 'Paper', 'Tin', 'Night'].flatMap(a => ['Harbour', 'Finch', 'Lanterns', 'Comets', 'Engines', 'Orchard'].map(b => `${a} ${b}`)), rooms = ['Corner Arcade', 'Town Hall', 'River Rooms', '?', 'Hill Stage'], rows = [];
  const row = (date, city, band, venue, type, head, intl, shirt, notes, festival) => rows.push([dateCell(date), city, band, venue, type, head, intl, shirt, notes, festival]);
  for (let g = 0; g < 90; g++) {
    const date = new Date(Date.UTC(2010 + rnd(16), rnd(12), 1 + rnd(28))).toISOString().slice(0, 10), fest = g % 8 === 0 ? pick(['Saltbush', 'Driftwood']) + ' Festival' : '', city = pick(['Melbourne', 'Sydney', 'Hobart', '']);
    for (let d = 0; d < (g % 16 === 0 ? 2 : 1); d++) { const day = new Date(Date.parse(date) + d * 864e5).toISOString().slice(0, 10), room = pick(rooms), type = fest ? 'Festival' : pick(['Tour', 'Sideshow', '']); for (let i = 0, n = fest ? 6 : 1 + rnd(4); i < n; i++) row(day, city, pick(bands), fest ? pick(['Main Stage', 'Tent']) : room, type, i < (fest ? 2 : 1) && rnd(9) ? 'Y' : '', rnd(3) ? '' : 'Y', pick(['', '', '', 'Y', fest ? 'F' : '']), rnd(6) ? '' : pick(['Rain all night', 'Great opener', 'Encore in 2015']), fest); }
  }
  for (const y of [2012, 2016, 2019]) row(`${y}-01-18`, 'Hobart', 'Velvet Harbour', 'Town Hall', 'Tour', 'Y', 'Y', 'Y', '', '');            // on this day
  row('2016-01-18', 'Hobart', 'Tin Finch', 'Corner Arcade', 'Tour', '', '', '', '', '');                                                 // two gigs in one day
  row('2015-05-05', 'Melbourne', 'Velvet Harbour', 'Town Hall', 'Tour', 'Y', '', '', '', ''); row('2015-05-05', 'Sydney', 'Paper Finch', 'Town Hall', 'Sideshow', '', '', '', '', '');
  row('2018-03-03', 'Geelong', 'Tin Finch', 'Tent', 'Festival', 'Y', '', 'F', '', 'Driftwood Festival'); row('2018-03-03', 'Geelong', 'Night Finch', 'Tent', 'Festival', '', '', '', '', '');
  for (let i = 0; i < 2; i++) row('2017-07-07', 'Perth', 'The Copper Finch', 'river rooms', 'tour', 'Y', '', '', 'Twice', '');             // exact duplicates, other spellings
  row('2026-01-18', 'Perth', 'Tin Finch', 'Town Hall', 'Tour', 'Y', '', '', 'Tonight', ''); row('2026-03-01', 'Perth', 'Paper Finch', 'Tent', 'Festival', 'Y', '', '', '', 'Saltbush Festival'); row('2026-03-01', 'Perth', 'Night Finch', 'Main Stage', 'Festival', '', '', '', '', 'Saltbush Festival');
  rows.push(['30/02/2014', 'Perth', 'Tin Finch', 'Tent'], [dateCell('2014-02-02'), 'Perth', '', 'Tent']);
  return S.temp('awkward.xlsx', Buffer.from(await (await writeXlsx([{ name: 'Data', rows: [HEADINGS, ...rows] }, { name: 'Festival t-shirts', rows: [['Festival', 'Year', 'Type', 'Description'], ['Saltbush Festival', 2020, 'T-shirt', 'Black with dates'], ['Driftwood Festival', 2011, 'Hoodie', 'Grey']] }])).arrayBuffer()));
}

// One vocabulary: "#" is a row marked as headliner, "gig" is an outing. Calendar and "Upcoming" say gig in both apps.
const tidy = s => s.replace(/\b1 days\b/g, '1 day').replace(/\s+/g, ' ').trim();
const theirs = s => tidy(s.replace(/\bgigs?\b/gi, '#').replace(/\bshows?\b/gi, 'gig')), ours = s => tidy(s.replace(/\bheadline sets?\b/gi, '#').replace(/\bgigs?\b/gi, 'gig').replace(/live music/, 'live gig')), loose = s => tidy(s.replace(/\bshows?\b|\bgigs?\b/gi, 'gig'));
const texts = async (p, sel, fn) => (await p.locator(sel).allInnerTexts()).map(fn).filter(Boolean);

for (const [name, file] of [['SampleA', async () => SAMPLE], ['AnAwkwardHistory', awkwardHistory]]) test(`ac19_everyPageAgreesWithGigLog_${name}`, async t => {
  const { site, context, open, errors } = await S.start(t, { now: '2026-01-18T12:00:00+11:00' }), f = await file();
  const g = await context.newPage(); await g.goto(`${site.origin}/gig-log/`); await g.locator('#file').setInputFiles(f); await g.getByText('sets seen').waitFor(); const p = await open(); await S.importFile(p, f);
  const visit = async (a, b = a) => { await go(g, a); await go(p, b); };
  const same = async (sel, what, fns = [theirs, ours], anyOrder = false) => { const a = await texts(g, sel, fns[0]), b = await texts(p, sel, fns[1]); if (anyOrder) { a.sort(); b.sort(); } assert.ok(a.length, `${what}: nothing to compare`); assert.deepEqual(b, a, what); };
  const bars = (x, title) => S.section(x, title).locator('li').allInnerTexts().then(l => l.map(tidy));

  const everyPage = async what => {
    await visit('#/home'); const a = await S.tiles(g), b = await totals(p), shows = 'shows' in a; assert.deepEqual([shows ? b.gigs : b.headlineSets, b.bands, b.sets, b.venues, b.festivals, b.places].map(String), Object.values(a), `${what} totals`);
    assert.deepEqual(await bars(p, shows ? /^Gigs per year/ : /^Headline sets per year/), await bars(g, shows ? /^Shows per year/ : /^Gigs per year/), `${what} per year`);
    assert.deepEqual(await bars(p, 'Most seen bands'), await bars(g, 'Most seen bands'), what); assert.deepEqual((await bars(p, 'On this day')), (await bars(g, 'On this day')), `${what} on this day`); assert.deepEqual(await bars(p, 'Next up'), await bars(g, 'Next up'), what);
    await visit('#/stats'); await same('main .tile', `${what} stats tiles`, [loose, loose]); await same('main section', `${what} stats`, [loose, loose], true); // Stats has its own section order here
    for (const d of ['bands', 'venues', 'cities']) { await visit(`#/${d}`); await same('.list li', `${what} ${d}`); } await visit('#/festivals'); await same('main .list, main .empty', `${what} festivals`); await visit('#/shows', '#/gigs'); await same('.list li', `${what} gigs`);
  };
  const pick = async (key, value) => { await visit('#/stats'); for (const x of [g, p]) await x.locator(`[data-filter=${key}]`).selectOption(value); };
  await everyPage('no filter'); assert.ok((await go(p, '#/home'), await bars(p, 'On this day')).length > 0);
  const options = async key => { await visit('#/stats'); const a = await g.locator(`[data-filter=${key}] option`).allInnerTexts(); assert.deepEqual(await p.locator(`[data-filter=${key}] option`).allInnerTexts(), a, `${key} choices`); return a.slice(1); };
  for (const key of ['year', 'type', 'city', 'role']) for (const label of (await options(key)).slice(0, key === 'year' ? 3 : 9)) { await pick(key, { label }); if (await g.locator('main .tile').count()) await everyPage(`${key} ${label}`); else assert.equal(await p.locator('main .tile').count(), 0); await pick(key, ''); }
  await pick('city', { index: 1 }); await pick('role', { label: 'Headliners' }); if (await g.locator('main .tile').count()) await everyPage('two filters'); await pick('city', ''); await pick('role', '');

  // Every band, venue, festival, place and year page.
  for (const [dir, kind] of [['bands', 'band'], ['venues', 'venue'], ['festivals', 'festival'], ['cities', 'city']]) {
    await visit(`#/${dir}`); const links = x => x.locator('.list a').evaluateAll(l => l.map(a => [a.querySelector('b').textContent, a.getAttribute('href')])), a = await links(g), b = new Map(await links(p)); assert.ok(a.length);
    for (const [n, href] of a) await detail(n, href, b.get(n), kind);
  }
  for (const y of await options('year')) await detail(y, `#/year/${y}`, `#/year/${y}`, 'year');
  async function detail(n, a, b, kind) {
    await visit(a, b); assert.equal(await p.locator('h1').innerText(), n); const x = await S.tiles(g), y = await S.tiles(p), get = (o, ...k) => k.map(i => o[i]).find(v => v != null);
    if (kind === 'band') assert.deepEqual([get(y, 'gig', 'gigs'), y.headlining, y['venues & stages']], Object.values(x), n); else { assert.deepEqual([get(y, 'headline set', 'headline sets'), y.bands, y.days], Object.values(x), n); assert.equal(+get(y, 'gig', 'gigs'), await S.section(p, /^Gigs$/).locator('li').count(), n); }
    await same('main section', `${kind} ${n}`); await same('main > .note:first-of-type', `${kind} ${n} note`);
  }

  // Every gig's own page.
  await visit('#/shows', '#/gigs'); const hrefs = x => x.locator('.list a').evaluateAll(l => l.map(a => a.getAttribute('href'))), a = await hrefs(g), b = await hrefs(p);
  for (let i = 0; i < a.length; i++) { await visit(a[i], b[i]); assert.equal(await p.locator('h1').innerText(), await g.locator('h1').innerText()); const odd = a[i].includes('2015-05-05'); await same(odd ? '.list li > a b' : '.list li > a', a[i]); }      // the stars under each band are Gigzilla's own

  await visit('#/upcoming'); await same('main', 'upcoming', [loose, loose]);
  for (const m of ['', '/2020-01', '/2020-01-18', '/2016-01', '/2016-01-18', '/2018-03', '/2027-02', '/1999-01']) { await visit(`#/calendar${m}`); await same('main', `calendar ${m}`, [loose, loose]); assert.deepEqual(await p.locator('.cal a').evaluateAll(l => l.map(x => x.className + x.textContent)), await g.locator('.cal a').evaluateAll(l => l.map(x => x.className + x.textContent))); }
  await visit('#/search'); for (const q of ['velvet', 'OPENER', 'rain', 'saltbush', 'hall', 'melb', '18 jan', 'mar 2019', '2027', 'festival', 'nothing at all']) { for (const x of [g, p]) await x.locator('#q').fill(q); await same('main', `search ${q}`); }

  await visit('#/more', '#/tshirts'); const open_ = x => x.locator('details').evaluateAll(l => l.forEach(d => { d.open = true; })); await open_(g);
  const gigLogFold = title => g.locator('details', { has: g.locator('summary', { hasText: title }) }).locator('li').allInnerTexts().then(l => l.map(tidy));
  assert.deepEqual((await S.section(p, /^Festival T-shirts/).locator('li').allInnerTexts()).map(x => tidy(x).replace(/ Edit$/, '')), await gigLogFold('Festival T-shirts')); assert.deepEqual((await S.section(p, /^Band T-shirts/).locator('li').allInnerTexts()).map(tidy), await gigLogFold('Band T-shirts'));
  await go(p, '#/check'); const mine = title => p.locator('details', { has: p.locator('summary', { hasText: title }) }).evaluate(d => { d.open = true; }).then(() => p.locator('details', { has: p.locator('summary', { hasText: title }) }).locator('li').allInnerTexts()).then(l => l.map(tidy));
  const none = l => l.filter(x => x !== 'None'); assert.deepEqual(await mine(/headliner/), await gigLogFold(/headliner/)); assert.deepEqual((await mine(/merged/)).map(x => x.replace(/ (Band|Venue|City|Festival|Type)$/, '')), none(await gigLogFold('Spellings merged')));
  const skipped = none(await gigLogFold('Rows skipped')), ourSkipped = await mine(/^Skipped/); assert.equal(ourSkipped.length, skipped.length); skipped.forEach((s, i) => assert.ok(ourSkipped[i].startsWith(s), s));
  assert.deepEqual(errors, []);
});
test('ac19_searchingOpenerFindsTheMarchGig', async t => {
  const { open } = await S.start(t), p = await open(); await S.importFile(p, SAMPLE); await p.getByRole('link', { name: 'Search', exact: true }).click(); await p.getByRole('searchbox').pressSequentially('opener');
  const hit = p.locator('.list a'); await hit.waitFor(); assert.equal(await hit.count(), 1); assert.match(await hit.innerText(), /14 Mar 2019/); await hit.click(); await p.getByText('Great opener').waitFor();
});

// Both apps at one address, as they will be published.
async function together(t) {
  const folder = src => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'gig-ac-site-')); fs.cpSync(src, d, { recursive: true }); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; }, app = folder(S.DIST), log = folder(S.GIG_LOG);
  const { site, context, open } = await S.start(t, { now: null, mounts: { '/gigzilla/': app, '/gig-log/': log } }), g = await context.newPage(); g.on('dialog', d => d.accept());
  await g.goto(`${site.origin}/gig-log/`); await g.locator('#file').setInputFiles(SAMPLE); await g.getByText('sets seen').waitFor(); await g.evaluate(() => { Theme.set('light'); return navigator.serviceWorker.ready; });
  // Everything Gig Log keeps: its records, its setting, and its offline files.
  const kept = prefix => g.evaluate(async prefix => { const db = await new Promise(ok => { const r = indexedDB.open('gig-log'); r.onsuccess = () => ok(r.result); }), data = await new Promise(ok => { const r = db.transaction('kv').objectStore('kv').get('data'); r.onsuccess = () => ok(r.result); }); const version = db.version; db.close();
    const files = {}; for (const k of (await caches.keys()).filter(k => k.startsWith(prefix))) files[k] = (await (await caches.open(k)).keys()).map(r => r.url); return { data, version, theme: localStorage.getItem('gig-log-theme'), files }; }, prefix);
  return { site, context, open, g, app, log, gigLogKeeps: () => kept('gig-log-') };
}
const newWorker = (file, from, to) => { const s = fs.readFileSync(file, 'utf8'), n = s.replace(from, to); assert.notEqual(n, s); fs.writeFileSync(file, n); };

test('ac20_installingUpdatingUsingAndErasingTheAppLeavesGigLogAlone', async t => {
  const { context, open, g, app, gigLogKeeps } = await together(t), before = await gigLogKeeps(); assert.equal(before.data.rows.length, 9); assert.ok(Object.values(before.files)[0].length > 5);
  const p = await open(); await p.evaluate(() => navigator.serviceWorker.ready); await S.reload(p);
  const { errors } = await (await context.newCDPSession(p)).send('Page.getAppManifest'); assert.deepEqual(errors, []); const problems = (await (await context.newCDPSession(p)).send('Page.getInstallabilityErrors')).installabilityErrors.map(e => e.errorId).filter(e => e !== 'in-incognito'); assert.deepEqual(problems, []);
  await S.importFile(p, SAMPLE); await S.addGig(p, { date: '2020-12-05', venue: 'Corner Arcade', bands: ['Glass Orchard'] }); await go(p, '#/settings'); await button(p, 'Light mode').click(); await button(p, 'Dark mode').click(); assert.deepEqual(await gigLogKeeps(), before);
  const old = await p.evaluate(async () => (await caches.keys()).filter(k => k.startsWith('gig-diary')).join()); newWorker(path.join(app, 'sw.js'), /PREFIX \+ '[^']+'/, "PREFIX + 'next'");
  await p.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); }); await button(p, 'Update now').click(); await p.waitForFunction(async old => { const k = (await caches.keys()).filter(k => k.startsWith('gig-diary')).join(); return k && k !== old; }, old); await S.ready(p); assert.deepEqual(await gigLogKeeps(), before);
  await go(p, '#/settings'); await button(p, 'Erase everything in Gigzilla').click(); await button(p, 'Erase without a backup').click(); await p.getByText('Add your first gig').waitFor(); assert.deepEqual(await gigLogKeeps(), before);
  await context.setOffline(true); await g.reload(); await g.getByText('sets seen').waitFor(); assert.equal((await S.tiles(g))['sets seen'], '8'); assert.equal(await g.evaluate(() => document.documentElement.dataset.theme), 'light');
});
test('ac20_gigLogUpdatingAndErasingLeavesTheAppAlone', async t => {
  const { context, open, g, log } = await together(t), p = await open(); await S.importFile(p, SAMPLE); await p.evaluate(() => navigator.serviceWorker.ready); assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), 'dark');
  await S.addGig(p, { date: '2020-12-05', venue: 'Corner Arcade', bands: ['Glass Orchard'] }); const files = () => p.evaluate(async () => { const out = {}; for (const k of (await caches.keys()).filter(k => !k.startsWith('gig-log-'))) out[k] = (await (await caches.open(k)).keys()).length; return out; }), before = await S.dump(p), had = await files(); assert.equal(Object.keys(had).length, 1);
  newWorker(path.join(log, 'sw.js'), 'gig-log-v6', 'gig-log-v7'); await g.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); }); await g.waitForFunction(async () => (await caches.keys()).filter(k => k.startsWith('gig-log-')).join() === 'gig-log-v7');
  assert.deepEqual(await files(), had); await go(g, '#/more'); await g.locator('[data-erase]').click(); await g.getByText('searchable and offline').waitFor();
  await context.setOffline(true); await S.reload(p); assert.deepEqual(await S.dump(p), before); assert.deepEqual(await files(), had); const n = await totals(p); assert.deepEqual([n.gigs, n.sets], [SAMPLE_TOTALS.gigs + 1, SAMPLE_TOTALS.sets + 1]); assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), 'dark');
  await S.addGig(p, { date: '2020-12-06', venue: 'Corner Arcade', bands: ['Glass Orchard'] }); assert.equal((await totals(p)).gigs, 7);        // still works with no signal
});
