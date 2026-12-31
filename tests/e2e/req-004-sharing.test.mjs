// REQ-004: sharing with friends, and quicker setlist links. Sample C is in req-003-steps.mjs. The phone's own share list is
// replaced by a stand-in that notes what it was given, and nothing outside the app is ever reached.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as S from './steps.mjs';
import * as B from './req-002-steps.mjs';
import * as C from './req-003-steps.mjs';
import { readCode, gigCode } from '../../app/js/core/share.js';
const { go, button, viewText, answer, dialog } = S, { PICK, until } = B;

const standIn = context => context.addInitScript(() => {
  window.given = []; navigator.canShare = d => (d.files || []).every(f => /\.(txt|png|xlsx)$/.test(f.name));
  navigator.share = async d => { if (!navigator.userActivation.isActive) throw new DOMException('no tap', 'NotAllowedError'); window.given.push({ title: d.title, url: d.url, files: await Promise.all((d.files || []).map(async f => ({ name: f.name, type: f.type, size: f.size, text: f.type === 'text/plain' ? await f.text() : '' }))) }); };
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.copied = t; } }, configurable: true });
});
const outside = context => { const asked = []; context.on('request', r => { if (/^http/.test(r.url())) asked.push(r.url()); }); return asked; };
async function begin(t, { sample = true, withPhotos = false } = {}) {
  const s = await S.start(t), second = async () => { const x = await s.phone(); await standIn(x.context); return x; };
  await standIn(s.context); const p = await s.open(); if (sample) await C.sampleC(p, { withPhotos }); return { ...s, p, second };
}
const ready = p => p.locator('[data-share-link]:not([disabled])').waitFor();
const openShare = async (p, pick) => { await S.openGig(p, pick); await p.getByRole('link', { name: 'Share this gig' }).click(); await ready(p); };
const sent = async p => { await ready(p); await button(p, 'Share link').click(); await p.waitForFunction(() => window.given.length); return p.evaluate(() => window.given.pop().url); };
const hashOf = url => new URL(url).hash;
const shared = p => p.getByRole('heading', { name: /^(A gig from|Shared gig)/ });
const openLink = async (phone, url) => { const q = await phone.open(hashOf(url)); await shared(q).waitFor(); return q; };
const addIt = async q => { await button(q, 'Add to my gigs').click(); await button(q, 'Delete').waitFor(); };
const live = async p => (await B.records(p)).gigs.filter(g => !g.deletedAt);
// The same link with something changed, packed again so its check code is right.
async function forge(hash, edit) {
  const g = await readCode(hash.split('/shared/')[1]), raw = { d: g.date, v: g.venue || undefined, f: g.festival || undefined, b: g.bands.map(b => ({ n: b.name, h: b.headliner ? 1 : undefined })) };
  edit(raw); return `#/shared/${await gigCode(raw)}`;
}

test('ac1_ac2_onlyTickedExtrasAreSent', async t => {
  const { p, second, errors } = await begin(t); await S.editGig(p, PICK.jan18); const i = await p.getByLabel('Band name').evaluateAll(l => l.findIndex(x => x.value === 'Night Ferry')); await p.locator('details.setlist summary').nth(i).click(); await p.locator(`#f-bands-${i}-setlist`).fill('Paper Moon\nLow Tide'); await p.locator(`#f-bands-${i}-link`).fill('https://www.setlist.fm/made-up'); await S.saveGig(p);
  await openShare(p, PICK.jan18); const plain = await sent(p), a = await second(), q = await openLink(a, plain), text = await viewText(q);
  for (const x of ['Saltbush Festival', 'Saturday 18 Jan 2020', 'Geelong', 'Night Ferry', 'Velvet Harbour', 'Tin Comets', 'Hill Stage', 'https://www.setlist.fm/made-up']) assert.ok(text.includes(x), x);
  for (const x of ['Rained', '150', 'Alex', 'Sam', 'stars', 'Paper Moon']) assert.ok(!text.includes(x), x);
  assert.equal(await live(q).then(l => l.length), 0, 'nothing is saved by looking'); assert.equal(await q.evaluate(() => location.hash), '#/shared', 'the gig is taken out of the address'); await addIt(q);
  const strip = l => l.filter(g => g.date === '2020-01-18').map(g => ({ ...g, sets: g.sets.map(x => ({ ...x, shirt: '', notes: '' })) })); assert.deepEqual(strip((await S.dump(q)).gigs), strip((await S.dump(p)).gigs));
  // Each extra alone, as the preview and the friend's page show it.
  const signs = { 'My ratings': /4 stars/, 'My notes': /Rained all day/, 'Ticket price': /\$150\.00/, 'Who came': /Who came: Alex, Sam/, 'Typed setlists': /Paper Moon/ }, code = l => l.locator('.gigcard').evaluate(x => x.textContent);
  for (const [name, sign] of Object.entries(signs)) {
    await p.getByLabel(name).check(); await until(async () => sign.test(await code(p)), name); const c = await second(), r = await openLink(c, await sent(p)), got = await code(r);
    for (const [n, x] of Object.entries(signs)) assert.equal(x.test(got), n === name, `${n} when only ${name} is ticked`);
    await addIt(r); const [g] = await live(r), sets = (await B.records(r)).sets; for (const k of ['rating', 'price', 'notes', 'friendIds']) assert.ok(!(k in g), `${k} with ${name}`); assert.ok(sets.every(x => !x.rating)); assert.equal(sets.some(x => /Paper Moon/.test(x.setlist)), name === 'Typed setlists');
    await c.context.close(); await p.getByLabel(name).uncheck();
  }
  await p.getByLabel('My notes').check(); await go(p, '#/home'); await openShare(p, PICK.jan18); assert.equal(await p.locator('[data-extra]:checked').count(), 0); assert.deepEqual(errors, []);
});
test('ac3_addedOnlyOnce', async t => {
  const { p, second } = await begin(t); await openShare(p, PICK.jan18); const url = await sent(p), a = await second(); let q = await openLink(a, url);
  await button(q, 'Not now').click(); await q.waitForFunction(() => location.hash === '#/home'); assert.equal((await live(q)).length, 0); await go(q, hashOf(url)); await button(q, 'Add to my gigs').waitFor(); await S.reload(q); await addIt(q);
  await go(q, hashOf(url)); await q.getByText('You already have this gig').waitFor(); assert.equal(await button(q, 'Add to my gigs').count(), 0); assert.equal((await live(q)).length, 1);
  // Typed in by hand earlier, and added by another window while the preview is open.
  const b = await second(), r = await b.open(); await S.addGig(r, { date: '2020-01-18', venue: 'saltbush festival', bands: ['Someone'] }); await go(r, hashOf(url)); await r.getByText('You already have this gig').waitFor();
  const c = await second(), one = await openLink(c, url), two = await openLink(c, url); await addIt(one); await button(two, 'Add to my gigs').or(two.getByText('You already have this gig')).first().waitFor(); if (await button(two, 'Add to my gigs').count()) await button(two, 'Add to my gigs').click(); await until(async () => (await live(two)).length === 1, 'still one');
});
test('ac4_namesMatchMine', async t => {
  const { p, second } = await begin(t), a = await second(), q = await a.open(); await S.addGig(q, { date: '2018-01-01', venue: 'Elsewhere', bands: ['Velvet Harbour'] }); await openShare(p, PICK.mar); const url = await sent(p);
  await go(q, await forge(hashOf(url), g => { g.b[0].n = "velvet harbour"; g.b[1] = { n: "Paper Lanterns" }; })); await addIt(q); assert.equal((await B.records(q)).bands.filter(b => /velvet/i.test(b.name)).length, 1); assert.match(await viewText(q), /Velvet Harbour/);
  await go(q, await forge(hashOf(url), g => { g.d = "2019-03-15"; g.b = [{ n: "Velvet Harbor" }]; })); await button(q, 'Add to my gigs').click(); await answer(q, 'Did you mean Velvet Harbour?', 'Yes, use Velvet Harbour'); await button(q, 'Delete').waitFor(); assert.equal((await B.records(q)).bands.filter(b => /velvet/i.test(b.name)).length, 1);
  // Who it's from can be put on the gig, but only if ticked.
  await go(q, await forge(hashOf(url), g => { g.d = "2019-03-16"; g.x = "Robin"; })); await shared(q).waitFor(); assert.equal(await q.locator('#was-there').isChecked(), false); await q.locator('#was-there').check(); await addIt(q); assert.match(await viewText(q), /Who came\s+Robin/);
});
test('ac5_ac6_badLinksAndPasting', async t => {
  const { p, second, errors } = await begin(t); await openShare(p, PICK.jan18); const url = await sent(p), h = hashOf(url), a = await second(), q = await a.open(); await q.evaluate(() => { window.hacked = 0; });
  for (const [bad, why] of [[h.slice(0, -6), /damaged or cut short/], [h.slice(0, 40) + 'zz' + h.slice(42), /damaged or cut short/], ['#/shared/9.anything', /newer version/]]) { await go(q, bad); await q.locator('.warn', { hasText: why }).waitFor(); await go(q, '#/home'); }
  await go(q, await forge(h, g => { g.f = "<img src=x onerror=hacked=1>"; g.b[0].n = "<b>Bold</b>"; g.b[0].l = "javascript:hacked=1"; })); await q.getByText('left out').waitFor(); assert.match(await viewText(q), /<img src=x onerror=hacked=1>[\s\S]*<b>Bold<\/b>/); assert.equal(await q.locator('.gigcard img, .gigcard a').count(), 0); assert.equal(await q.evaluate(() => window.hacked), 0); assert.equal((await live(q)).length, 0);
  await go(q, '#/sharing'); const paste = async x => { await q.locator('#pasted').fill(x); await button(q, 'Open the gig').click(); };
  await paste('https://example.com/'); await q.locator('#pasted-error', { hasText: 'isn\'t a gig link' }).waitFor(); await paste(url.slice(0, -4)); await q.locator('#pasted-error', { hasText: 'cut short' }).waitFor(); await paste(`Were you at this one? ${url}`); await button(q, 'Add to my gigs').waitFor(); assert.match(await viewText(q), /Saltbush Festival[\s\S]*Night Ferry/); assert.deepEqual(errors, []);
});
test('ac7_longLinksAreRefused', async t => {
  const { p } = await begin(t, { sample: false }); await S.addGig(p, { date: '2020-01-18', venue: 'Town Hall', bands: Array.from({ length: 40 }, (_, i) => `Invented Band ${(i * 7919).toString(36)}`) });
  await p.getByRole('link', { name: 'Add notes' }).click(); await p.locator('#f-text').fill(Array.from({ length: 1000 }, (_, i) => Math.abs(Math.sin(i + 1)).toString(36).slice(2, 11)).join(' ')); await button(p, 'Save').click(); await p.locator('.prose').waitFor();
  await p.getByRole('link', { name: 'Share this gig' }).click(); assert.ok((await sent(p)).length < 8000); await p.getByLabel('My notes').check(); await p.locator('#too-long', { hasText: 'Untick My notes' }).waitFor(); assert.ok(await button(p, 'Share link').isDisabled()); assert.ok(await button(p, 'Copy link').isDisabled()); await p.getByLabel('My notes').uncheck(); await ready(p); assert.equal(await p.locator('#too-long').isVisible(), false);
});
test('ac8_worksOfflineAndSendsNothing', async t => {
  const { p, context, second } = await begin(t), a = await second(); let q = await a.open(); for (const x of [p, q]) { await x.evaluate(() => navigator.serviceWorker.ready); await S.reload(x); } const asked = [outside(context), outside(a.context)];
  await context.setOffline(true); await a.context.setOffline(true); await openShare(p, PICK.jan18); const url = await sent(p); await q.close(); q = await openLink(a, url); await addIt(q); assert.equal((await live(q)).length, 1);
  for (const u of asked.flat()) assert.ok(!u.includes('1.') || new URL(u).hostname === 'localhost', u); assert.ok(asked.flat().every(u => new URL(u).hostname === 'localhost' && !/Saltbush/i.test(u)));
});
test('ac8_safariOffersACopyForTheApp', async t => {
  const { p, browser, site } = await begin(t); await openShare(p, PICK.jan18); const url = await sent(p), context = await browser.newContext({ ...S.MELBOURNE, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1' }); await standIn(context);
  const q = await context.newPage(); await q.goto(`${site.origin}/gigzilla/${hashOf(url)}`); await button(q, 'Copy for the app').click(); await until(async () => await q.evaluate(() => window.copied) === url, 'copied'); await context.close();
});
test('ac9_ac10_ac11_compare', async t => {
  const { p, second, errors } = await begin(t); await go(p, '#/sharing'); await p.locator('#my-name').fill('Andy'); await p.locator('[data-friend-share]:not([disabled])').click(); await p.waitForFunction(() => window.given.length); const [f] = await p.evaluate(() => window.given.pop().files);
  assert.match(f.name, /^gigzilla-gigs-andy-2026-12-23\.txt$/); assert.doesNotMatch(JSON.stringify(JSON.parse(f.text).data), /Rained|2027-02-20|setlist/i); assert.ok(JSON.parse(f.text).data.gigs.every(g => g.w.includes('Andy'))); assert.equal(JSON.parse(f.text).data.gigs.length, 5);
  const a = await second(), q = await a.open(); for (const g of [{ date: '2019-03-14', venue: 'corner arcade', bands: ['Nobody'] }, { date: '2020-01-18', venue: 'Saltbush Festival', bands: ['Nobody'] }, { date: '2022-07-02', venue: 'City Hall', bands: ['Night Ferry'] }, { date: '2020-01-19', venue: 'Elsewhere', bands: ['Other'] }, { date: '2018-01-01', venue: 'Town Hall', bands: ['Other'] }]) await S.addGig(q, g);
  await go(q, '#/sharing'); await q.locator('#my-name').fill('Sam'); await q.locator('[data-friend-save]:not([disabled])').waitFor(); const file = S.temp('sam.txt', fs.readFileSync(await S.saved(q, () => button(q, 'Save file').click())));
  const all = () => p.evaluate(async () => { const db = await new Promise(ok => { const r = indexedDB.open('gig-diary'); r.onsuccess = () => ok(r.result); }), out = {}; for (const s of db.objectStoreNames) out[s] = await new Promise(ok => { const r = db.transaction(s).objectStore(s).getAll(); r.onsuccess = () => ok(r.result); }); db.close(); return JSON.stringify(out); }), before = await all();
  const load = x => p.locator('[data-friend-file]').setInputFiles(x); await go(p, '#/sharing'); await load(file); await p.getByRole('heading', { name: 'You and Sam' }).waitFor(); assert.deepEqual(await S.tiles(p), { 'gigs together': '3', 'band you both saw': '1', 'only Sam': '2' }); const text = await viewText(p); assert.match(text, /Both there \(3\)[\s\S]*Town Hall[\s\S]*2 Jul 2022[\s\S]*Saltbush Festival[\s\S]*Corner Arcade/); await p.locator('summary', { hasText: 'Only Sam (2)' }).click(); assert.match(await viewText(p), /Elsewhere[\s\S]*1 Jan 2018/); assert.equal(await all(), before);
  await go(p, '#/sharing'); const other = await C.saveBackup(q); for (const x of [S.SAMPLE, other, S.temp('cut.txt', fs.readFileSync(file, 'utf8').slice(0, -20))]) { await load(x); await answer(p, 'That file can\'t be used', 'OK'); } assert.equal(await all(), before); assert.deepEqual(errors, []);
});
test('ac12_ac13_pictures', async t => {
  const { p, context, errors } = await begin(t, { withPhotos: true }); await p.evaluate(() => navigator.serviceWorker.ready); await S.reload(p); await context.setOffline(true);
  const drawn = () => p.locator('[data-picture-share]:not([disabled])').waitFor(), save = async () => { await drawn(); return fs.readFileSync(await S.saved(p, () => button(p, 'Save picture').click())); }, size = b => [b.toString('latin1', 1, 4), b.readUInt32BE(16), b.readUInt32BE(20)];
  await S.openGig(p, PICK.jan18); await p.getByRole('link', { name: 'Share a picture' }).click(); await drawn(); assert.equal(await p.locator('[data-background]').count(), 2, 'None, and the one Concert photo'); assert.equal(await p.locator('[data-background][aria-pressed=true]').innerText(), 'None');
  const plain = await save(); assert.deepEqual(size(plain), ['PNG', 1080, 1920]); await button(p, 'Concert photo 1').click(); await p.waitForTimeout(100); const photo = await save(); assert.ok(!photo.equals(plain)); await p.getByLabel('Show my rating').check(); await p.waitForTimeout(100); assert.ok(!(await save()).equals(photo));
  await button(p, 'Share picture').click(); await p.waitForFunction(() => window.given.length); assert.deepEqual(await p.evaluate(() => window.given.pop().files.map(f => [f.name, f.type])), [['saltbush-festival-2020-01-18-picture.png', 'image/png']]);
  await go(p, '#/year/2020'); const tiles = await S.tiles(p); await p.getByRole('link', { name: 'Share a picture' }).click(); assert.deepEqual(size(await save()), ['PNG', 1080, 1920]);
  const numbers = await p.evaluate(async () => { const [{ yearPicture }, { load }] = await Promise.all([import('./js/core/picture.js'), import('./js/store.js')]); return yearPicture(await load(), '2020', '2026-12-23').numbers; }); assert.equal(numbers[0][0], tiles.gigs); assert.equal(numbers[1][0], tiles.bands); await go(p, '#/picture/year/1999'); assert.match(await viewText(p), /nothing to make a picture/); assert.deepEqual(errors, []);
});
test('ac14_ac15_setlists', async t => {
  const { p, context, errors } = await begin(t), asked = outside(context); await context.route(u => u.hostname !== 'localhost', r => r.fulfill({ body: 'stand-in' })); await S.openGig(p, PICK.feb, '#/upcoming'); assert.equal(await p.getByRole('link', { name: /^Find a setlist/ }).count(), 0);
  await S.openGig(p, PICK.jan18); assert.ok(asked.every(u => new URL(u).hostname === 'localhost')); const [tab] = await Promise.all([context.waitForEvent('page'), p.getByRole('link', { name: 'Find a setlist for Night Ferry on setlist.fm' }).click()]); await tab.waitForLoadState(); assert.equal(tab.url(), 'https://www.setlist.fm/search?query=Night+Ferry+2020-01-18'); await tab.close();
  const add = p.getByRole('button', { name: 'Add a setlist for Night Ferry' }); await add.click(); await p.locator('#setlist-link').fill('javascript:alert(1)'); await button(p, 'Save setlist').click(); await dialog(p).getByText('use a web link').waitFor(); assert.equal(await p.locator('#setlist-link').inputValue(), 'javascript:alert(1)'); await p.locator('#setlist-link').fill('www.setlist.fm/made-up'); await p.keyboard.press('Enter'); await add.waitFor({ state: 'detached' });
  await S.reload(p); const li = p.locator('.bands li', { hasText: 'Night Ferry' }); await li.locator('summary').click(); assert.equal(await li.locator('a.out').getAttribute('href'), 'https://www.setlist.fm/made-up'); await p.getByRole('link', { name: 'Edit', exact: true }).click(); await button(p, 'Save gig').waitFor(); assert.ok((await p.locator('input[type=url]').evaluateAll(l => l.map(x => x.value))).includes('https://www.setlist.fm/made-up')); await go(p, '#/home');
  await S.openGig(p, PICK.jan18); await li.locator('summary').click(); await p.getByRole('button', { name: 'Change the setlist for Night Ferry' }).click(); await p.locator('#setlist-link').fill(''); await button(p, 'Save setlist').click(); await add.waitFor(); assert.ok((await B.records(p)).sets.every(s => !('link' in s))); assert.deepEqual(errors, []);
});
test('ac16_ac17_emptyStartAndBackups', async t => {
  const { p, second } = await begin(t); await go(p, '#/sharing'); await button(p, 'Share the app').click(); await p.waitForFunction(() => window.given.length); const url = await p.evaluate(() => window.given.pop().url); assert.ok(url.endsWith('/gigzilla/')); await openShare(p, PICK.jan18); const link = await sent(p), a = await second(), q = await a.open(); assert.equal((await live(q)).length, 0);
  await go(q, hashOf(link)); await addIt(q); const f = await C.saveBackup(q), b = await second(), r = await b.open(); await C.restore(r, f); await button(r, 'Restore').click(); await until(async () => (await live(r)).length === 1, 'restored'); assert.deepEqual(await live(r), await live(q)); await go(r, hashOf(link)); await r.getByText('You already have this gig').waitFor();
  // The sender's name is forgotten with everything else.
  await go(p, '#/sharing'); await p.locator('#my-name').fill('Andy'); await go(p, '#/settings'); await button(p, 'Erase everything in Gigzilla').click(); await answer(p, 'Erase everything?', 'Erase without a backup'); await until(async () => (await live(p)).length === 0, 'erased'); await until(async () => await p.evaluate(() => localStorage.getItem('gig-diary-my-name')) === null, 'name forgotten');
});
test('the new pages fit a narrow phone', async t => {
  const { p } = await begin(t); await p.setViewportSize({ width: 320, height: 700 }); await S.openGig(p, PICK.jan18); const id = await p.evaluate(() => location.hash.split('/')[2]);
  for (const h of [`#/gig/${id}`, `#/share/${id}`, '#/sharing', '#/compare', '#/shared', `#/picture/gig/${id}`, '#/picture/year/2020', '#/addfrom']) { await go(p, h); await p.waitForTimeout(150); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= 320), h); }
});
const makeFile = async (p, name) => { await go(p, '#/sharing'); await p.locator('#my-name').fill(name); await p.locator('[data-friend-save]:not([disabled])').waitFor(); return S.temp(`${name}.txt`, fs.readFileSync(await S.saved(p, () => button(p, 'Save file').click()))); };
const loadFile = async (q, file, who) => { await go(q, '#/sharing'); await q.locator('[data-friend-file]').setInputFiles(file); await q.getByRole('heading', { name: `You and ${who}` }).waitFor(); };
const gigsOf = async q => { const r = await B.records(q), names = new Map(r.friends.map(x => [x.id, x.name])); return r.gigs.filter(g => !g.deletedAt).sort((a, b) => a.date.localeCompare(b.date)).map(g => [g.date, g.price ?? null, (g.friendIds || []).map(i => names.get(i)).sort().join()]); };
test('ac21_to_ac26_addGigsFromAFriendsFile', async t => {
  const { p, second, errors } = await begin(t); await go(p, '#/sharing'); await p.locator('#name-needed', { hasText: 'Type your name' }).waitFor(); assert.ok(await button(p, 'Save file').isDisabled()); await p.locator('#my-name').fill('An, dy'); await p.locator('#name-needed', { hasText: 'commas' }).waitFor(); assert.ok(await button(p, 'Save file').isDisabled());
  const file = await makeFile(p, 'Andy'), sent = (await gigsOf(p)).filter(g => g[0] < '2026-12-23'); assert.equal(sent.length, 5);
  const a = await second(), q = await a.open(); await S.addGig(q, { date: '2020-01-18', venue: 'Saltbush Festival', bands: ['Night Ferry'] });
  await loadFile(q, file, 'Andy'); await q.getByRole('link', { name: 'Add gigs from this file' }).click(); const tickedNow = () => q.locator('[data-from-friend]:checked').count(), me = q.locator('#which-me');
  await me.waitFor(); assert.equal(await tickedNow(), 1, 'only the gig I already have'); await button(q, 'Update 1 gig').click(); await q.locator('#which-me-error').waitFor(); assert.ok((await live(q))[0].price == null, 'nothing yet');
  // Only the gigs with that person start ticked. Not being listed ticks no new gig.
  const alex = sent.filter(g => g[2].split(',').includes('Alex') && g[0] !== '2020-01-18').length; assert.ok(alex > 0 && alex < 4); await me.selectOption('Alex'); assert.equal(await tickedNow(), alex + 1); assert.equal(await S.section(q, /^You're listed on/).locator('[data-from-friend]:checked').count(), alex); assert.equal(await S.section(q, /^Other gigs/).locator('[data-from-friend]:checked').count(), 0);
  const order = await q.locator('[data-from-friend]').evaluateAll(l => l.map(x => x.checked)); assert.deepEqual(order, [...order].sort((a, b) => b - a), 'ticked gigs come first');
  await me.selectOption(''); assert.equal(await tickedNow(), 1); await me.selectOption('Sam'); assert.doesNotMatch(await q.locator('section').allInnerTexts().then(l => l.join()), /Sam/);
  const news = q.locator('section', { has: q.getByRole('heading', { name: /^(You're listed on|Other gigs)/ }) }).locator('[data-from-friend]'); assert.equal(await news.count(), 4); for (let i = 0; i < 4; i++) await news.nth(i).setChecked(i > 0); await button(q, 'Add 3 gigs and update 1').click(); await q.getByText('Added 3 gigs and updated 1 gig').waitFor();
  const want = sent.map(([d, price, who]) => [d, price, [...who.split(',').filter(n => n && n !== 'Sam'), 'Andy'].sort().join()]), got = await gigsOf(q); assert.equal(got.length, 4); for (const g of got) assert.deepEqual(g, want.find(w => w[0] === g[0] && w[1] === g[1] && w[2] === g[2]), g[0]);
  // Loaded again, only the one left out is offered. My name is known now, so it is already chosen.
  await go(q, '#/sharing'); await q.locator('#my-name').fill('Sam'); await loadFile(q, file, 'Andy'); await q.getByRole('link', { name: 'Add gigs from this file' }).click(); assert.equal(await q.locator('#which-me').inputValue(), 'Sam'); await q.locator('[data-from-friend]').check(); await button(q, 'Add 1 gig').click(); await q.getByText('You already have everything in this file.').waitFor(); assert.equal((await live(q)).length, 5); assert.deepEqual(errors, []);
});
test('ac27_olderFriendFilesStillCompare', async t => {
  const { p } = await begin(t), data = { from: 'Robin', gigs: [{ date: '2020-01-18', place: 'Saltbush Festival', city: 'Geelong', bands: ['Night Ferry'] }] }, { checkCode } = await import('../../app/js/core/backup.js');
  await loadFile(p, S.temp('old.txt', JSON.stringify({ about: '', format: 'gig-diary-friend-file', version: 1, check: await checkCode(JSON.stringify(data)), data })), 'Robin'); assert.match(await viewText(p), /Both there \(1\)/); await p.getByText('made by an earlier version').waitFor(); assert.equal(await p.getByRole('link', { name: 'Add gigs from this file' }).count(), 0);
});
