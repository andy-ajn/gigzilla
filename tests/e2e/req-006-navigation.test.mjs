// REQ-006: the top bar, the menu, five tabs, and Settings instead of More. Sample B is in req-002-steps.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as S from './steps.mjs';
import * as B from './req-002-steps.mjs';
import { here } from '../helpers.mjs';
const { go, button, viewText } = S;

const PAGES = [['Home', '#/home', null], ['Gigs', '#/gigs', 'Gigs'], ['Upcoming', '#/upcoming', 'Upcoming'], ['Calendar', '#/calendar', null], ['Bands', '#/bands', 'Bands'], ['Venues', '#/venues', 'Venues'], ['Friends', '#/friends', 'Friends'], ['Genres', '#/genres', 'Genres'], ['T-shirts', '#/tshirts', /T-shirts/], ['Stats', '#/stats', 'Stats'], ['Sharing', '#/sharing', 'Sharing']];
const NAMES = PAGES.map(x => x[0]), TABS = ['Home', 'Gigs', 'Bands', 'Friends', 'Stats'];
const top = p => p.locator('header'), menuButton = p => top(p).getByRole('button', { name: 'Menu', exact: true }), back = p => top(p).getByRole('button', { name: 'Back', exact: true });
const menu = p => p.getByRole('navigation', { name: 'All pages' }), tabs = p => p.getByRole('navigation', { name: 'Main pages' });
const hash = p => p.evaluate(() => location.hash || '#/home'), marked = nav => nav.locator('[aria-current=page]').allInnerTexts();
const open = async p => { await menuButton(p).click(); await menu(p).waitFor(); }, closed = p => menu(p).waitFor({ state: 'hidden' });
// The address changes a moment before the page is redrawn.
const at = async (p, h) => { await p.waitForFunction(x => (location.hash || '#/home') === x, h); await p.waitForTimeout(50); };
// The page itself has been drawn, not only its address: each has its own heading, and Home and Calendar have their own parts.
const drawn = async (p, [name, h, heading]) => { await at(p, h); await (heading ? p.locator('#view h1, #view h2').filter({ hasText: heading }).first() : p.locator(name === 'Home' ? '#view .tiles.home' : '#view .cal')).waitFor(); };
async function sample(t) { const app = await S.start(t), p = await app.open(); await B.sampleB(p); await go(p, '#/home'); return { ...app, p }; }
const link = async (p, list, name) => { await go(p, list); const a = p.locator('#view .list a').filter({ has: p.locator(`b:text-is("${name}")`) }); return a.getAttribute('href'); };
const inView = async (p, l) => { const b = await l.boundingBox(), v = p.viewportSize(); return !!b && b.x >= 0 && b.y >= 0 && b.x + b.width <= v.width && b.y + b.height <= v.height; };
// A finger dragged up the screen, one step at a time.
async function swipeUp(p, x, from, to) {
  const cdp = await p.context().newCDPSession(p), send = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y == null ? [] : [{ x, y }] });
  await send('touchStart', from); for (let y = from - 15; y >= to; y -= 15) { await send('touchMove', y); await new Promise(r => setTimeout(r, 16)); } await send('touchEnd'); await p.waitForTimeout(300); await cdp.detach();
}
// Pages of every kind, forms included. Sample B must be loaded.
async function everyScreen(p) {
  const gig = await p.evaluate(() => { location.hash = '#/gigs'; return new Promise(r => setTimeout(() => r(document.querySelector('#view .list a').getAttribute('href')), 100)); });
  return [...PAGES.map(x => x[1]), '#/settings', '#/search', gig, await link(p, '#/bands', 'Velvet Harbour'), await link(p, '#/venues', 'Town Hall'), await link(p, '#/friends', 'Alex'), await link(p, '#/genres', 'Rock'), '#/check', '#/deleted', '#/imports', '#/together', '#/add', '#/newfriend', '#/newgenre', '#/shirt', gig.replace('#/gig/', '#/edit/')];
}

test('ac1_topBarOnEveryScreen', async t => {
  const { p, phone, errors } = await sample(t), screens = await everyScreen(p), q = await (await phone()).open();
  const check = async (x, where) => {
    const parts = [top(x).getByRole('img', { includeHidden: true }).or(top(x).locator('img')).first(), top(x).getByText('Gigzilla', { exact: true }), top(x).getByRole('link', { name: 'Search', exact: true }), top(x).getByRole('link', { name: 'Settings', exact: true }), menuButton(x)], left = [];
    for (const l of parts) { assert.ok(await inView(x, l), `${where}: ${l} is out of view`); left.push((await l.boundingBox()).x); }
    assert.deepEqual(left, [...left].sort((a, b) => a - b), `${where}: wrong order`); assert.ok(await top(x).locator('img').evaluate(i => i.complete && i.naturalWidth > 0), `${where}: the icon didn't load`);
  };
  await check(q, 'empty app');
  await p.setViewportSize({ width: 384, height: 500 }); let scrolled = 0;
  for (const h of screens) {
    await go(p, h); await check(p, h);
    const y = await p.evaluate(() => { scrollTo(0, 1e6); return new Promise(r => requestAnimationFrame(() => r(scrollY))); }); if (y > 0) scrolled++; await check(p, `${h} scrolled`);
    if (await p.locator('#q').count()) assert.ok(await inView(p, p.locator('#q')), `${h}: the search box stays`);
  }
  assert.ok(scrolled > 8, `only ${scrolled} screens were long enough to scroll`);
  for (const part of ['img', 'span']) { await go(p, '#/check'); await top(p).locator(`.brand ${part}`).click(); await drawn(p, PAGES[0]); }
  await top(p).getByRole('link', { name: 'Search', exact: true }).click(); await at(p, '#/search'); await p.locator('#q').waitFor(); await top(p).getByRole('link', { name: 'Settings', exact: true }).click(); await p.getByRole('heading', { name: 'Settings', exact: true }).waitFor(); assert.deepEqual(errors, []);
});

test('ac2_backArrowOnlyOffTheMainPages', async t => {
  const { p, errors } = await sample(t);
  for (const h of [...PAGES.map(x => x[1]), '#/settings']) { await go(p, h); assert.equal(await back(p).count(), 0, `${h} has a back arrow`); }
  for (const [list, name] of [['#/bands', 'Velvet Harbour'], ['#/friends', 'Alex'], ['#/genres', 'Rock'], ['#/venues', 'Town Hall'], ['#/settings', 'Data check'], ['#/settings', 'Recently deleted'], ['#/gigs', null]]) {
    await go(p, list); const a = p.locator('#view .list a'); await (name ? a.filter({ has: p.locator(`b:text-is("${name}")`) }) : a.first()).click(); await p.waitForFunction(h => location.hash !== h, list);
    const b = await back(p).boundingBox(), icon = await top(p).locator('img').boundingBox(); assert.ok(b.x + b.width <= icon.x, 'left of the icon'); const before = await hash(p);
    await back(p).click(); await at(p, list); assert.equal(await back(p).count(), 0, `${before} back to ${list}`);
  }
  await go(p, '#/gigs'); await go(p, '#/search'); await back(p).click(); await at(p, '#/gigs'); assert.deepEqual(errors, []);
});

test('ac3_menuListsTenPagesAndOpensEach', async t => {
  const { p, errors } = await sample(t); let now = 'Home';
  assert.equal(await menu(p).count(), 0, 'closed to begin with');
  for (const page of [...PAGES.slice(1), PAGES[0]]) {
    await open(p); assert.deepEqual(await menu(p).getByRole('link').allInnerTexts(), NAMES); assert.deepEqual(await marked(menu(p)), [now]);
    assert.deepEqual(await menu(p).evaluate(n => { const g = [[]]; for (const x of n.children) if (x.tagName === 'HR') g.push([]); else g.at(-1).push(x.textContent.trim()); return g; }), [NAMES.slice(0, 4), NAMES.slice(4, 8), NAMES.slice(8)]);
    for (const a of await menu(p).getByRole('link').all()) assert.ok((await a.locator('svg use').evaluate(u => { const r = u.getBBox(); return r.width * r.height; })) > 0, 'has an icon');
    await menu(p).getByRole('link', { name: page[0], exact: true }).click(); await drawn(p, page); await closed(p); now = page[0];
  }
  // Going Back from a page chosen in the menu goes to the page the menu was opened on, in one step.
  await go(p, '#/bands'); await open(p); await menu(p).getByRole('link', { name: 'Venues' }).click(); await at(p, '#/venues'); await p.goBack(); await at(p, '#/bands'); await closed(p);
  // The page you are already on, and a page without an entry in the menu.
  await open(p); await menu(p).getByRole('link', { name: 'Bands' }).click(); await closed(p); assert.equal(await hash(p), '#/bands');
  await go(p, '#/check'); await open(p); assert.deepEqual(await marked(menu(p)), []); assert.deepEqual(errors, []);
});

const CLOSE = { button: p => menuButton(p).click(), outside: p => p.touchscreen.tap(30, 500), outsideOnATab: p => p.touchscreen.tap(38, 800), escape: p => p.keyboard.press('Escape'), back: p => p.goBack() };
test('ac4_everyWayOfClosingTheMenuStaysOnThePage', async t => {
  const { p, errors } = await sample(t); await go(p, '#/venues'); await go(p, '#/bands'); await p.setViewportSize({ width: 384, height: 832 });
  for (const [how, close] of Object.entries(CLOSE)) { await open(p); await close(p); await closed(p); await p.waitForTimeout(100); assert.equal(await hash(p), '#/bands', how); assert.equal(await menu(p).count(), 0, how); assert.equal(await p.locator('#view h1').innerText(), 'Bands', how); }
  await menuButton(p).dblclick(); await p.waitForTimeout(150); assert.equal(await hash(p), '#/bands'); assert.equal(await menu(p).count(), 0);
  // None of that added a step: Back now leaves Bands for the page before it.
  await p.goBack(); await at(p, '#/venues');
  // The page works again afterwards.
  await p.locator('#view .list a').first().click(); await p.waitForFunction(() => location.hash.startsWith('#/venue/')); assert.deepEqual(errors, []);
});

test('ac4_thePageBehindCannotBeTappedOrScrolled', async t => {
  const { p, errors } = await sample(t); await p.setViewportSize({ width: 384, height: 500 }); await go(p, '#/stats'); await p.evaluate(() => scrollTo(0, 120));
  const y = () => p.evaluate(() => scrollY), swipe = x => swipeUp(p, x, 400, 200); assert.equal(await y(), 120);
  await swipe(40); const moved = await y(); assert.ok(moved > 200, 'the swipe scrolls the page when the menu is closed'); await p.evaluate(() => scrollTo(0, 120));
  await open(p); assert.equal(await y(), 120, 'opening the menu keeps the place');
  await swipe(40); await swipe(300); await p.mouse.move(40, 300); await p.mouse.wheel(0, 300); for (const k of ['PageDown', 'End', 'ArrowDown']) await p.keyboard.press(k); await p.waitForTimeout(300);
  assert.equal(await y(), 120, 'the page behind scrolled'); if (await menu(p).count()) await menuButton(p).click(); await closed(p); assert.equal(await y(), 120);
  // Tapping where a link is only closes the menu, and nothing behind can be reached from the keyboard.
  await go(p, '#/gigs'); const a = await p.locator('#view .list a').first().boundingBox(); await open(p);
  for (let i = 0; i < 25; i++) { await p.keyboard.press('Tab'); assert.ok(await p.evaluate(() => document.activeElement === document.body || !!document.activeElement.closest('header, #menu')), 'focus went behind the menu'); }
  await p.touchscreen.tap(a.x + 20, a.y + a.height / 2); await closed(p); await p.waitForTimeout(100); assert.equal(await hash(p), '#/gigs'); assert.deepEqual(errors, []);
});

test('ac5_fiveTabsInOneRow', async t => {
  const { p, errors } = await sample(t);
  for (const [name, h] of [...PAGES, ['Settings', '#/settings']]) {
    await go(p, h); const l = tabs(p).getByRole('link'); assert.deepEqual(await l.allInnerTexts(), TABS, h); assert.deepEqual(await marked(tabs(p)), TABS.includes(name) ? [name] : [], h);
    const boxes = await l.evaluateAll(x => x.map(a => { const r = a.getBoundingClientRect(), i = a.querySelector('svg').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, icon: i.width > 10 && i.height > 10 && a.querySelector('use').getBBox().width > 0 }; }));
    assert.equal(new Set(boxes.map(b => b.top)).size, 1, 'one row'); assert.ok(boxes.every(b => b.icon)); assert.ok(boxes.every(b => b.bottom <= 832 && b.bottom >= 828), 'at the bottom');
  }
  for (const n of [...TABS.slice(1), 'Home']) { await tabs(p).getByRole('link', { name: n, exact: true }).click(); await drawn(p, PAGES.find(x => x[0] === n)); assert.deepEqual(await marked(tabs(p)), [n]); }
  // + Add gig sits just above the bar, and so do the buttons that stay at the bottom of a list.
  const bar = (await tabs(p).boundingBox()).y, add = await p.locator('#add').boundingBox(), gap = bar - add.y - add.height; assert.ok(gap >= 8 && gap <= 32, `gap ${gap}`);
  await p.locator('#add').click(); await button(p, 'Save gig').waitFor(); await p.setViewportSize({ width: 384, height: 500 }); await B.openFriend(p, 'Alex'); await p.getByRole('link', { name: 'Add to gigs' }).click(); const save = await p.locator('[data-save-pick]').boundingBox(); assert.ok(save.y + save.height <= (await tabs(p).boundingBox()).y + 1, 'covered by the tabs'); assert.deepEqual(errors, []);
});

// Everything to tap in one area: its box, whether its words or icon fit in it, and whether it is what a finger there would hit.
const targets = (p, sel) => p.locator(sel).evaluateAll(l => l.filter(a => a.checkVisibility()).map(a => {
  const r = a.getBoundingClientRect(), w = document.createRange(); w.selectNodeContents(a); const inside = [...a.querySelectorAll('svg, img, span')].filter(x => x.checkVisibility()).map(x => x.getBoundingClientRect()).concat(w.getBoundingClientRect()).filter(x => x.width);
  const hit = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2), span = a.querySelector('span'), one = span && getComputedStyle(span).fontSize;
  return { name: a.id === 'back' ? 'Back' : a.getAttribute('aria-label') || a.textContent.trim(), l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height, fits: inside.every(x => x.left >= r.left - .5 && x.right <= r.right + .5 && x.top >= r.top - 1 && x.bottom <= r.bottom + 1), wraps: !!span && span.getBoundingClientRect().height > parseFloat(one) * 2, hit: a.contains(hit) };
}));
function tidy(list, where, width, height) {
  for (const [i, a] of list.entries()) {
    const what = `${where}: ${JSON.stringify(a)}`; assert.ok(a.w >= (a.name === 'Back' ? 32 : 44) && a.h >= 44, `too small, ${what}`); assert.ok(a.l >= 0 && a.r <= width && a.t >= 0 && a.b <= height, `off the screen, ${what}`); assert.ok(a.fits && !a.wraps, `cut off, ${what}`); assert.ok(a.hit, `covered, ${what}`);
    for (const b of list.slice(i + 1)) assert.ok(a.r <= b.l + .5 || b.r <= a.l + .5 || a.b <= b.t + .5 || b.b <= a.t + .5, `${where}: ${a.name} overlaps ${b.name}`);
  }
}
test('ac6_nothingIsCutOffOnNarrowScreensInEitherMode', async t => {
  const { p, errors } = await sample(t), screens = await everyScreen(p), wide = [];
  for (const mode of ['Dark mode', 'Light mode']) {
    await go(p, '#/settings'); await button(p, mode).click(); assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), mode.split(' ')[0].toLowerCase());
    for (const width of [320, 384]) {
      await p.setViewportSize({ width, height: 832 });
      for (const h of screens) {
        const where = `${mode} ${width} ${h}`; await go(p, h);
        const bar = await targets(p, 'header .bar a, header .bar button'); assert.equal(bar.length, await back(p).count() ? 5 : 4, where); tidy(bar, where, width, 832);
        const five = await targets(p, '#tabs a'); assert.equal(five.length, 5); tidy(five, where, width, 832);
        if (await p.evaluate(() => { scrollTo(99, 0); return scrollX > 0 || document.documentElement.scrollWidth > innerWidth; })) wide.push(where);
      }
      await open(p); const ten = await targets(p, '#menu a'); assert.equal(ten.length, PAGES.length); tidy(ten, `${mode} ${width} menu`, width, 832); tidy(await targets(p, 'header .bar a, header .bar button'), 'bar with the menu open', width, 832);
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await menuButton(p).click(); await closed(p);
    }
  }
  assert.deepEqual(wide, [], 'these scroll sideways');
  await p.setViewportSize({ width: 384, height: 500 }); await go(p, '#/home'); await open(p); const last = menu(p).getByRole('link', { name: 'Sharing' }), b = await menu(p).boundingBox(); assert.ok(b.y + b.height <= 500); assert.equal(await inView(p, last), false, 'the screen is short enough to need scrolling');
  await swipeUp(p, 250, 420, 100); assert.ok(await inView(p, last), 'a swipe reaches the last page');
  const s = await last.boundingBox(); await p.touchscreen.tap(s.x + 40, s.y + s.height / 2); await drawn(p, PAGES.at(-1)); await closed(p); assert.deepEqual(errors, []);
});

const flat = s => s.replace(/\s+/g, ' ').trim();
// What More showed in the version before this one, apart from the Genres and T-shirts links, and with REQ-003's changes for photos. The storage note's first word became its fold's title.
const NOTES = ['Things worth a second look', "You can edit an exported file in Excel and import it again. You see every change before it is made. Sort whole rows only, so the hidden codes stay with their rows.", 'Last backup: 23 Dec 2026. Nothing has changed since.', "Copy your backup off this phone, such as to OneDrive or Google Drive. The app can't tell whether you have.",
  "he browser hasn't promised to keep your records if space runs low. Installing the app and using it often helps. Clearing this site's data in the browser deletes everything here either way, photos included, and also deletes Gig Log's data if you use it, so keep a backup.", 'Android: open in Chrome, tap the ⋮ menu, then Install app or Add to Home screen.', 'iPhone: open in Safari, tap Share, then Add to Home Screen. Add your gigs in the Home Screen app.',
  'What you enter stays on this device unless you save or share it. Two buttons use the internet. While a Suggest genres lookup you started is running, band names are sent to musicbrainz.org. Find setlist opens a setlist.fm search with one band\'s name and the year.', 'Genre suggestions use data from MusicBrainz, under the CC BY-NC-SA 3.0 licence.'];
test('ac7_settingsHasEverythingMoreHadInOrder', async t => {
  const { p, errors } = await sample(t); await S.backup(p); await go(p, '#/home'); await go(p, '#/settings');
  assert.deepEqual(await p.locator('#view h2').allInnerTexts(), ['Appearance', 'Backup', 'Spreadsheet', 'Your records', 'Photos', 'This phone', 'Erase']);
  const actions = p.locator('#view').locator('a, button, label.button'), seen = async () => (await actions.evaluateAll(l => l.filter(x => x.checkVisibility()).map(x => (x.querySelector('b') || x).textContent.trim())));
  assert.deepEqual(await seen(), ['Dark mode', 'Light mode', 'Save a backup', 'Save without photos', 'Restore a backup', 'Import a spreadsheet', 'Export to a spreadsheet', 'Data check', 'Recently deleted', 'Past imports', 'Erase everything in Gigzilla']);
  // The three notes are folded away until tapped.
  const folds = p.locator('#view details'), titles = await folds.locator('summary').allInnerTexts(); assert.equal(titles.length, 3); assert.match(titles[0], /^Storage: not protected/); assert.match(titles[1], /^Install/); assert.match(titles[2], /^About Gigzilla/);
  assert.doesNotMatch(await viewText(p), /open in Chrome|musicbrainz|promised/i); for (const s of await folds.locator('summary').all()) await s.click();
  const text = flat(await viewText(p)); for (const n of NOTES) assert.ok(text.includes(n), `missing: ${n}`); assert.match(text, /Gigzilla \d+\.\d+\.\d+/); assert.deepEqual((await seen()).filter(x => /MusicBrainz|CC BY|protected/.test(x)), ['Ask for protected storage', 'MusicBrainz', 'CC BY-NC-SA 3.0']);
  for (const [name, h, heading] of [['Data check', '#/check', 'Data check'], ['Recently deleted', '#/deleted', 'Recently deleted'], ['Past imports', '#/imports', /imports/i]]) { await go(p, '#/settings'); await p.locator('#view .list a', { hasText: name }).click(); await at(p, h); await p.locator('#view h1', { hasText: heading }).waitFor(); }
  assert.deepEqual(errors, []);
});

test('ac7_everythingStillWorksFromSettings', async t => {
  const { p, phone, errors } = await sample(t), settings = async () => { await go(p, '#/home'); await top(p).getByRole('link', { name: 'Settings', exact: true }).click(); await p.getByRole('heading', { name: 'Settings', exact: true }).waitFor(); };
  const pick = async (x, name, file) => { const [c] = await Promise.all([x.waitForEvent('filechooser'), x.locator('#view label.button', { hasText: name }).click()]); await c.setFiles(file); };
  // Colour mode, and it lasts.
  await settings(); await button(p, 'Light mode').click(); assert.equal(await button(p, 'Light mode').getAttribute('aria-pressed'), 'true'); await S.reload(p); const colours = () => p.evaluate(() => [document.documentElement.dataset.theme, document.querySelector('meta[name=theme-color]').content, getComputedStyle(document.querySelector('header')).backgroundColor]);
  assert.deepEqual(await colours(), ['light', '#ffffff', 'rgb(255, 255, 255)']); await button(p, 'Dark mode').click(); assert.deepEqual(await colours(), ['dark', '#221a35', 'rgb(34, 26, 53)']);
  // Export and import into another phone; back up and restore there too.
  const before = await B.saved(p), raw = await B.records(p); await settings(); const sheet = S.temp('export.xlsx', fs.readFileSync(await S.saved(p, () => button(p, 'Export to a spreadsheet').click())));
  await settings(); const file = S.temp('backup.json', fs.readFileSync(await S.saved(p, () => button(p, 'Save a backup').click()))); await S.answer(p, 'Backup saved', 'OK');
  const q = await (await phone()).open('#/settings'); await pick(q, 'Import a spreadsheet', sheet); await q.getByRole('heading', { name: 'Import preview' }).waitFor(); await S.confirm(q); assert.deepEqual((await B.saved(q)).who, before.who);
  const r = await (await phone()).open('#/settings'); await pick(r, 'Restore a backup', file); await S.answer(r, 'Restore this backup?', 'Restore'); await r.locator('.tiles.home').waitFor(); assert.deepEqual(await B.records(r), raw);
  // A deleted gig comes back.
  await S.openGig(p, /14 Mar 2019/); await button(p, 'Delete').click(); await S.answer(p, 'Delete this gig?', 'Delete gig'); await at(p, '#/gigs'); assert.equal(B.GIG.mar in (await B.saved(p)).who, false);
  await settings(); const row = p.locator('#view .list a', { hasText: 'Recently deleted' }); assert.match(await row.innerText(), /1 item/); await row.click(); await button(p, 'Restore Corner Arcade, 14 Mar 2019').click(); await p.getByText('Nothing here.').waitFor(); assert.deepEqual((await B.saved(p)).who, before.who);
  // Erase everything.
  await settings(); await button(p, 'Erase everything in Gigzilla').click(); await button(S.dialog(p), 'Erase without a backup').click(); await p.getByText('Add your first gig').waitFor(); const left = await B.records(p); for (const s of ['gigs', 'sets', 'bands', 'friends', 'shirts']) assert.equal(left[s].length, 0, s); assert.deepEqual(errors, []);
});

test('ac7_sharingAndAskingForProtectedStorage', async t => {
  const { context, open: page, errors } = await S.start(t); await context.addInitScript(() => { window.shared = []; if (!navigator.storage) return; navigator.canShare = () => true; navigator.share = async d => { window.shared.push(d.files[0].name); }; navigator.storage.persist = async () => { window.askedToKeep = (window.askedToKeep || 0) + 1; return window.askedToKeep > 1; }; });
  const p = await page(); await S.importFile(p, S.SAMPLE); await go(p, '#/settings'); await p.waitForFunction(() => window.askedToKeep >= 1);
  await button(p, 'Share the spreadsheet').click(); await p.waitForFunction(() => shared.length === 1); await button(p, 'Share a backup').click(); await p.waitForFunction(() => shared.length === 2); assert.match((await p.evaluate(() => shared)).join(' '), /\.xlsx .*\.backup/);
  await p.keyboard.press('Escape'); await go(p, '#/home'); await go(p, '#/settings'); await p.locator('summary', { hasText: 'Storage: not protected' }).click(); await button(p, 'Ask for protected storage').click(); await p.locator('summary', { hasText: 'Storage: protected' }).waitFor(); assert.deepEqual(errors, []);
});

const MORE = /\bMore\b(?! stats)/;
test('ac8_messagesSaySettingsAndNothingMentionsMore', async t => {
  const { p, errors } = await sample(t), screens = await everyScreen(p), RESTORE = /from Settings, then Recently deleted/, toast = p.getByRole('status');
  for (const h of [...screens, '#/more', '#/import']) { await go(p, h); await p.locator('#view details').evaluateAll(l => l.forEach(d => { d.open = true; })); const all = await p.evaluate(() => document.body.innerText + [...document.querySelectorAll('[aria-label],[title],[placeholder]')].map(x => ['aria-label', 'title', 'placeholder'].map(k => x.getAttribute(k)).join(' ')).join('\n')); assert.doesNotMatch(all, MORE, h); }
  await S.openGig(p, /14 Mar 2019/); const gone = await hash(p); await button(p, 'Delete').click(); assert.match(await S.answer(p, 'Delete this gig?', 'Delete gig'), RESTORE); await toast.filter({ hasText: 'Gig deleted' }).waitFor(); assert.match(await toast.innerText(), /Restore it from Settings, then Recently deleted/);
  await at(p, '#/gigs'); assert.match(await viewText(p, gone), /may have been deleted: see Settings, then Recently deleted/);
  await B.openFriend(p, 'Sam'); await button(p, 'Delete').click(); assert.match(await S.answer(p, 'Delete Sam?', 'Delete friend'), RESTORE); await toast.filter({ hasText: 'Sam deleted' }).waitFor(); assert.match(await toast.innerText(), /Restore from Settings, then Recently deleted/);
  await at(p, '#/friends'); await go(p, '#/settings'); await p.locator('#view .list a', { hasText: 'Recently deleted' }).click(); await button(p, 'Restore Sam').waitFor();
  // Messages this test doesn't reach: no words in the app send you to More.
  const src = fs.readdirSync(S.DIST + 'js', { recursive: true }).filter(f => f.endsWith('.js')).map(f => fs.readFileSync(`${S.DIST}js/${f}`, 'utf8').replace(/^\s*\/\/.*$/gm, '')).join('\n'); assert.ok(src.includes('Recently deleted')); assert.doesNotMatch(src, /\b(from|see|under|in|open|to|tap) More\b|More, then|>More</); assert.deepEqual(errors, []);
});
test('ac8_theOldAddressOpensSettings', async t => {
  const { open: page, errors } = await S.start(t), p = await page('#/more'), check = async () => { assert.equal(await p.locator('#view h1').innerText(), 'Settings'); await button(p, 'Save a backup').waitFor(); assert.equal(await back(p).count(), 0); assert.equal(await top(p).getByRole('link', { name: 'Settings', exact: true }).getAttribute('aria-current'), 'page'); };
  await check(); await go(p, '#/bands'); await go(p, '#/more'); await check(); await open(p); await p.keyboard.press('Escape'); await closed(p); await check(); assert.deepEqual(errors, []);
});

test('ac9_openingTheMenuKeepsAHalfFilledGig', async t => {
  const { p, errors } = await sample(t); await go(p, '#/add'); await S.fillGig(p, { date: '2026-12-05', venue: 'Rosella Rooms', city: 'Hobart', bands: ['Glass Orchard', 'Copper Finch'] });
  await p.getByLabel('Type').fill('Matinee'); await p.getByLabel('Notes').nth(1).fill('Half a thou'); await p.getByLabel('International').nth(1).check(); await p.getByLabel('T-shirt').nth(0).selectOption('Y');
  const typed = () => p.locator('#view').evaluate(v => [...v.querySelectorAll('input, select, textarea')].map(x => x.type === 'checkbox' ? x.checked : x.value)), mine = await typed(); for (const w of ['2026-12-05', 'Rosella Rooms', 'Hobart', 'Glass Orchard', 'Copper Finch', 'Matinee', 'Half a thou']) assert.ok(mine.includes(w), w);
  await open(p); await p.goBack(); await closed(p); assert.equal(await hash(p), '#/add'); assert.deepEqual(await typed(), mine, 'closing the menu changes nothing');
  // Straight from the keyboard to the menu, with no pause for saving.
  await p.getByLabel('Notes').nth(1).fill('Half a thought'); mine[mine.indexOf('Half a thou')] = 'Half a thought';
  await open(p); await menu(p).getByRole('link', { name: 'Stats' }).click(); await drawn(p, PAGES[9]); assert.match(await p.locator('#banners').innerText(), /Rosella Rooms|unfinished|not saved/i);
  await button(p, 'Continue').click(); await button(p, 'Save gig').waitFor(); assert.deepEqual(await typed(), mine); await S.saveGig(p); assert.match(await viewText(p), /Rosella Rooms[\s\S]*Half a thought/); assert.deepEqual(errors, []);
});

test('ac10_keyboardAndScreenReader', async t => {
  const { p, errors } = await sample(t); await B.openBand(p, 'Velvet Harbour'); await go(p, '#/bands');
  const m = menuButton(p), focused = () => p.evaluate(() => (document.activeElement.getAttribute('aria-label') || document.activeElement.textContent).trim()), expanded = () => m.getAttribute('aria-expanded'), inMenu = () => p.evaluate(() => !!document.activeElement.closest('#menu'));
  const tree = await top(p).ariaSnapshot(); for (const x of ['link "Gigzilla"', 'link "Search"', 'link "Settings"', 'button "Menu"']) assert.ok(tree.includes(x), `${x} in ${tree}`);
  assert.equal(await expanded(), 'false');
  for (const [how, close] of Object.entries(CLOSE)) {
    await m.focus(); await p.keyboard.press('Enter'); await menu(p).waitFor(); assert.equal(await expanded(), 'true'); assert.ok(await inMenu(), 'focus moves into the menu'); assert.equal(await focused(), 'Bands');
    await close(p); await closed(p); assert.equal(await expanded(), 'false', how); assert.equal(await focused(), 'Menu', how);
  }
  // Every page can be reached with Tab and opened with Enter.
  await p.keyboard.press('Space'); await menu(p).waitFor(); for (const n of ['Venues', 'Friends', 'Genres', 'T-shirts', 'Stats']) { await p.keyboard.press('Tab'); assert.equal(await focused(), n); }
  await p.keyboard.press('Enter'); await drawn(p, PAGES[9]); await closed(p); assert.equal(await expanded(), 'false'); assert.equal(await focused(), 'Menu');
  await go(p, '#/check'); assert.ok((await top(p).ariaSnapshot()).includes('button "Back"')); await open(p); assert.equal(await focused(), 'Home', 'the first page when none is marked'); assert.deepEqual(errors, []);
});

test('ac11_worksWithNoSignal', async t => {
  const { p, context, errors } = await sample(t); await p.evaluate(() => navigator.serviceWorker.ready); await S.reload(p); await context.setOffline(true); await S.reload(p);
  assert.ok(await top(p).locator('img').evaluate(i => i.decode().then(() => i.naturalWidth > 0)));
  for (const page of [...PAGES.slice(1), PAGES[0]]) { await open(p); await menu(p).getByRole('link', { name: page[0], exact: true }).click(); await drawn(p, page); await closed(p); }
  for (const n of [...TABS.slice(1), 'Home']) { await tabs(p).getByRole('link', { name: n, exact: true }).click(); await drawn(p, PAGES.find(x => x[0] === n)); }
  await top(p).getByRole('link', { name: 'Settings', exact: true }).click(); await button(p, 'Light mode').click(); assert.ok(fs.statSync(await S.backup(p)).size > 1000); await S.reload(p); assert.equal(await p.locator('#view h1').innerText(), 'Settings'); assert.deepEqual(errors, []);
});
test('ac11_aBackupFromBeforeThisChangeRestoresTheSame', async t => {
  const { open: page, errors } = await S.start(t), p = await page('#/settings'), old = here('./fixtures/req-005/'), want = JSON.parse(fs.readFileSync(`${old}records.json`, 'utf8')), sort = r => Object.fromEntries(Object.entries(r).map(([k, l]) => [k, [...l].sort((a, b) => a.id < b.id ? -1 : 1)]));
  await p.locator('#view [data-restore]').setInputFiles(`${old}backup.json`); await S.answer(p, 'Restore this backup?', 'Restore'); await p.locator('.tiles.home').waitFor();
  assert.ok(want.gigs.length === 6 && want.friends.length === 3); assert.deepEqual(sort(await B.records(p)), sort(want)); assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), 'light');
  await go(p, '#/deleted'); assert.match(await viewText(p), /Unknown venue, 2 Jul 2022[\s\S]*Jordan|Jordan[\s\S]*Unknown venue, 2 Jul 2022/); assert.deepEqual(errors, []);
});
