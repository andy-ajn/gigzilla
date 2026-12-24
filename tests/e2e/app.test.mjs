import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { start, go, button, importFile, fillGig, tile, saved, SAMPLE, DIST, PHONE, chromium } from './browser.mjs';
import { serve } from '../../tools/serve.mjs';
import { sheetsOf, data, at, col, HEADINGS } from '../helpers.mjs';
import { writeXlsx, dateCell } from '../../app/js/core/xlsx.js';

const temp = async (name, content) => { const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gig-')), name); fs.writeFileSync(f, content); return f; };
const rewrite = async sheets => temp('edited.xlsx', Buffer.from(await (await writeXlsx(sheets.map(s => ({ name: s.sheet, rows: s.data.map(r => r.map(c => c instanceof Date ? dateCell(c.toISOString().slice(0, 10)) : c)) })))).arrayBuffer()));

test('add a gig, reload, and it is still there', async t => {
  const { open, errors } = await start(t); const p = await open('#/add');
  await fillGig(p, { date: '2026-12-05', venue: 'Corner Arcade', city: 'Melbourne', bands: ['Glass Orchard', 'Paper Lanterns'] });
  await button(p, 'Save gig').click(); await p.getByRole('heading', { name: 'Corner Arcade' }).waitFor();
  await go(p, '#/home'); assert.deepEqual([await tile(p, 'gig'), await tile(p, 'headline set'), await tile(p, 'different bands'), await tile(p, 'sets')], ['1', '1', '2', '2']);
  await p.reload(); await p.locator('.tiles').first().waitFor(); assert.equal(await tile(p, 'gig'), '1'); assert.deepEqual(errors, []);
});

test('typing survives going back and closing the app; Continue brings it back, Discard does not', async t => {
  const { open } = await start(t); let p = await open('#/home'); await p.getByRole('link', { name: 'Add your first gig' }).click();
  await fillGig(p, { date: '2026-12-05', venue: 'Corner Arcade', bands: ['Glass Orchard', 'Paper Lanterns'] });
  await p.goBack(); await button(p, 'Continue').waitFor(); await p.close({ runBeforeUnload: false });
  p = await open(); await button(p, 'Continue').click();
  assert.deepEqual([await p.getByLabel('Date').inputValue(), await p.getByLabel('Venue').inputValue(), await p.getByLabel('Band name').nth(0).inputValue(), await p.getByLabel('Band name').nth(1).inputValue()], ['2026-12-05', 'Corner Arcade', 'Glass Orchard', 'Paper Lanterns']);
  await p.reload(); await button(p, 'Discard').click(); await p.getByLabel('Venue').waitFor(); assert.equal(await p.getByLabel('Venue').inputValue(), '');
  await go(p, '#/home'); assert.equal(await button(p, 'Continue').count(), 0);
});

test('typing survives the browser being killed', async t => {
  const site = await serve({ '/gigzilla/': DIST }), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gig-profile-')); t.after(() => { fs.rmSync(dir, { recursive: true, force: true }); return site.close(); });
  let server = await chromium.launchPersistentContext(dir, PHONE); let p = await server.newPage(); await p.goto(`${site.origin}/gigzilla/#/add`);
  await p.getByLabel('Venue').fill('Corner Arcade'); await p.waitForTimeout(300);
  const gone = new Promise(r => server.on('close', r)); spawnSync('pkill', ['-9', '-f', dir]); await gone;   // like Android's Force stop
  server = await chromium.launchPersistentContext(dir, PHONE); p = await server.newPage(); await p.goto(`${site.origin}/gigzilla/`);
  await button(p, 'Continue').click(); assert.equal(await p.getByLabel('Venue').inputValue(), 'Corner Arcade'); await server.close();
});

test('an older window never overwrites a newer change', async t => {
  const { open } = await start(t); const a = await open(); await importFile(a, SAMPLE); await go(a, '#/gigs'); await a.getByRole('link', { name: /Velvet Harbour.*14 Mar 2019/ }).click(); await a.getByRole('link', { name: 'Edit', exact: true }).click(); await a.getByLabel('Notes').nth(1).fill('From window A');
  const b = await open(new URL(a.url()).hash); await button(b, 'Discard').click(); await b.getByLabel('Notes').nth(1).fill('From window B'); await button(b, 'Save gig').click(); await b.getByText('From window B').waitFor();
  await button(a, 'Save gig').click(); await a.getByRole('heading', { name: 'This was changed in another window' }).waitFor(); await button(a, 'Go back to my typing').click();
  assert.equal(await a.getByLabel('Notes').nth(1).inputValue(), 'From window A'); await b.reload(); await b.getByText('From window B').waitFor();
  await button(a, 'Save gig').click(); await button(a, 'Open the newer version').click(); await a.waitForFunction(() => [...document.querySelectorAll('input')].some(i => i.value === 'From window B'));
  // A different gig changed elsewhere doesn't get in the way.
  await a.getByLabel('Notes').nth(1).fill('Later'); await go(b, '#/add'); await fillGig(b, { date: '2026-12-05', venue: 'Elsewhere', bands: ['Solo Act'] }); await button(b, 'Save gig').click(); await b.getByRole('heading', { name: 'Elsewhere' }).waitFor();
  await button(a, 'Save gig').click(); await a.getByText('Later').waitFor(); await go(a, '#/gigs'); await a.getByText('Elsewhere').waitFor();
});

test('storage full: nothing is saved, typing stays, and export and backup still work', async t => {
  const { open } = await start(t); const p = await open(); await importFile(p, SAMPLE); await go(p, '#/add');
  await p.evaluate(() => { IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  await fillGig(p, { date: '2026-12-05', venue: 'Corner Arcade', bands: ['Glass Orchard'] }); await button(p, 'Save gig').click();
  await p.getByText('This phone\'s storage is full').waitFor(); await button(p, 'OK').click(); assert.equal(await p.getByLabel('Band name').inputValue(), 'Glass Orchard');
  await go(p, '#/settings'); assert.ok(fs.statSync(await saved(p, () => button(p, 'Export to a spreadsheet').click())).size > 1000); assert.ok(fs.statSync(await saved(p, () => button(p, 'Save a backup').last().click())).size > 1000);
  await button(p, 'OK').click(); await go(p, '#/home'); assert.equal(await tile(p, 'gigs'), '5'); await p.reload(); await p.locator('.tiles').first().waitFor(); assert.equal(await tile(p, 'gigs'), '5');
});

test('export, edit, import, and see each change', async t => {
  const { open } = await start(t); const p = await open(); await importFile(p, SAMPLE); await go(p, '#/settings');
  const sheets = await sheetsOf(fs.readFileSync(await saved(p, () => button(p, 'Export to a spreadsheet').click())));
  at(sheets, '2019-03-14', 'Paper Lanterns')[col('notes')] = 'Best opener ever'; at(sheets, '2022-07-02', 'Night Ferry')[col('venue')] = 'Harbour Hall'; const all = data(sheets); all.splice(all.indexOf(at(sheets, '2022-07-02', 'Tin Comets')), 1);
  const file = await rewrite(sheets); await importFile(p, file, false);
  assert.deepEqual([await tile(p, 'new'), await tile(p, 'changed'), await tile(p, 'removed')], ['0', '2', '1']);
  const removed = p.locator('section', { has: p.getByRole('heading', { name: /^Removed from/ }) }).getByRole('checkbox'); assert.equal(await removed.isChecked(), false); await removed.check();
  await button(p, 'Update from the spreadsheet').click(); await button(p, 'Carry on without a backup').click(); await p.waitForFunction(() => location.hash.startsWith('#/report'));
  await go(p, '#/home'); assert.equal(await tile(p, 'gigs'), '4'); await go(p, '#/deleted'); await button(p, 'Restore Unknown venue, 2 Jul 2022').click(); await p.getByText('Nothing here.').waitFor();
});

test('backup and restore bring everything back, theme included', async t => {
  const { open, browser, url } = await start(t); const p = await open(); await importFile(p, SAMPLE); await go(p, '#/settings'); await button(p, 'Light mode').click();
  const file = await temp('b.json', fs.readFileSync(await saved(p, () => button(p, 'Save a backup').click())));
  const other = await browser.newContext(PHONE), q = await other.newPage(); await q.goto(url); await q.locator('[data-restore]').setInputFiles(file); await button(q, 'Restore').click(); await q.locator('.tiles.home').waitFor();
  assert.equal(await tile(q, 'gigs'), '5'); assert.equal(await q.evaluate(() => document.documentElement.dataset.theme), 'light');
  await go(q, '#/settings'); await q.locator('[data-restore]').setInputFiles(await temp('bad.json', fs.readFileSync(file, 'utf8').slice(0, 2000))); await q.getByText(/damaged/).waitFor(); await button(q, 'OK').click();
  await q.locator('main [data-import]').setInputFiles(await temp('photo.xlsx', Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3]))); await q.getByText(/isn't a spreadsheet I can read/).waitFor(); await button(q, 'OK').click();
  await q.locator('main [data-import]').setInputFiles(await temp('zip.xlsx', Buffer.from('PK\x03\x04 not really'))); await q.getByText(/isn't a spreadsheet I can read/).waitFor();
});

test('the Edit link on T-shirts stays on one line beside a long description', async t => {
  const { open } = await start(t); const p = await open(); await go(p, '#/shirt'); await p.getByLabel('Festival').fill('Saltbush Festival'); await p.getByLabel('Year').fill('2020');
  await p.getByLabel('Description').fill('Black with the dates on the back and a very long line-up on the front'); await button(p, 'Save T-shirt').click();
  const edit = p.locator('.shirts a'); await edit.waitFor();
  for (const width of [320, 384]) {
    await p.setViewportSize({ width, height: 832 });
    const { lines, wide } = await edit.evaluate(a => { const r = document.createRange(); r.selectNodeContents(a); return { lines: r.getClientRects().length, wide: document.documentElement.scrollWidth }; });
    assert.equal(lines, 1, `split at ${width}`); assert.ok(wide <= width);
  }
});

test('left open overnight, today\'s gig moves into the totals', async t => {
  const { open, context } = await start(t); const p = await open('#/add'); await fillGig(p, { date: '2026-12-23', venue: 'Corner Arcade', bands: ['Glass Orchard'] }); await button(p, 'Save gig').click(); await p.getByText('Today', { exact: true }).waitFor();
  await go(p, '#/home'); await p.getByRole('heading', { name: 'Next up' }).waitFor(); await context.clock.runFor('12:30:00'); await p.locator('.tiles.home').waitFor(); assert.equal(await tile(p, 'gig'), '1');
});

test('lives beside Gig Log: neither touches the other, both work offline, updates wait', async t => {
  const dist2 = fs.mkdtempSync(path.join(os.tmpdir(), 'gig-dist-')); fs.cpSync(DIST, dist2, { recursive: true }); t.after(() => fs.rmSync(dist2, { recursive: true, force: true }));
  const mounts = {}, { site, context, open } = await start(t, { now: null, mounts: { '/gigzilla/': dist2, ...mounts } });
  const g = await context.newPage(); await g.goto(`${site.origin}/gig-log/`); await g.locator('#file').setInputFiles(SAMPLE); await g.getByText('sets seen').waitFor(); await g.evaluate(() => { Theme.set('light'); return navigator.serviceWorker.ready; });
  const p = await open(); await importFile(p, SAMPLE); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.locator('.tiles').first().waitFor();
  // Publish a new version while an entry is half typed.
  await go(p, '#/add'); await p.getByLabel('Venue').fill('Half typed'); fs.appendFileSync(path.join(dist2, 'sw.js'), '\n'); fs.writeFileSync(path.join(dist2, 'sw.js'), fs.readFileSync(path.join(dist2, 'sw.js'), 'utf8').replace(/PREFIX \+ '[^']+'/, "PREFIX + 'next'"));
  await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); while (!r.waiting) await new Promise(f => setTimeout(f, 50)); });
  assert.equal(await p.getByLabel('Venue').inputValue(), 'Half typed'); await go(p, '#/home'); await button(p, 'Discard').click(); await button(p, 'Update now').click(); await p.waitForFunction(async () => (await caches.keys()).filter(k => k.startsWith('gig-diary')).join() === 'gig-diary-files-next');
  assert.ok((await p.evaluate(() => caches.keys())).some(k => k.startsWith('gig-log-')));
  await p.locator('.tiles').first().waitFor(); await go(p, '#/settings'); await button(p, 'Erase everything in Gigzilla').click(); await button(p, 'Erase without a backup').click(); await p.getByText('Add your first gig').waitFor();
  await context.setOffline(true); await g.reload(); await g.getByText('sets seen').waitFor(); assert.equal(await g.evaluate(() => document.documentElement.dataset.theme), 'light');
  await p.reload(); await p.getByText('Add your first gig').waitFor(); assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), 'dark');
});

test('a history the size of Andy\'s imports and searches quickly', async t => {
  const rows = []; for (let i = 0; i < 1241; i++) { const g = Math.floor(i / 3.45), d = new Date(Date.UTC(1993, 1, 1) + g * 33 * 864e5).toISOString().slice(0, 10); rows.push([dateCell(d), `City ${g % 20}`, `Made Up Band ${i * 7919 % 828}`, `Room ${g % 90}`, 'Tour', i % 3 ? '' : 'Y', '', '', i % 50 ? '' : 'Rain all night', '']); }
  const file = await temp('big.xlsx', Buffer.from(await (await writeXlsx([{ name: 'Data', rows: [HEADINGS, ...rows] }])).arrayBuffer())), { open } = await start(t, { now: null }); const p = await open();
  let from = Date.now(); await importFile(p, file); await p.locator('.tiles.home').waitFor(); const took = Date.now() - from; assert.equal(await tile(p, 'sets'), '1,241'); assert.ok(took < 5000, `${took} ms`);
  await go(p, '#/search'); from = Date.now(); await p.locator('#q').fill('rain'); await p.getByRole('heading', { name: 'Dates and notes' }).waitFor(); assert.ok(Date.now() - from < 1000);
  from = Date.now(); await importFile(p, file, false); assert.equal(await tile(p, 'new'), '0'); assert.ok(Date.now() - from < 5000);
});
