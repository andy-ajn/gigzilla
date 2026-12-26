// Loads the same made-up history into Gig Log and this app, and compares what the pages say.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { start, go, importFile, SAMPLE } from './browser.mjs';
import { HEADINGS } from '../helpers.mjs';
import { writeXlsx, dateCell } from '../../app/js/core/xlsx.js';

async function bigFile() {
  let x = 42; const rnd = n => (x = Math.imul(x, 1103515245) + 12345 & 0x7fffffff, (x >> 12) % n), pick = l => l[rnd(l.length)];
  const word = ['Velvet', 'Copper', 'Paper', 'Tin', 'Night', 'Salt', 'Glass', 'Amber'], thing = ['Harbour', 'Finch', 'Lanterns', 'Comets', 'Ferry', 'Orchard', 'Engines'];
  const rows = [], used = new Set();
  for (let g = 0; g < 160; g++) {
    const d = new Date(Date.UTC(2012, 0, 1) + rnd(5600) * 864e5).toISOString().slice(0, 10), fest = g % 9 === 0, place = fest ? pick(['Saltbush', 'Driftwood', 'Long Weekend']) + ' Festival' : pick(['Corner', 'Town', 'River', 'Hill', 'Old']) + ' ' + pick(['Arcade', 'Hall', 'Rooms']);
    if (used.has(d)) continue; used.add(d);
    const city = pick(['Melbourne', 'Sydney', 'Geelong', 'Hobart']);
    for (let i = 0, n = fest ? 5 + rnd(5) : 1 + rnd(3); i < n; i++) rows.push([dateCell(d), city, `${pick(word)} ${pick(thing)}`, fest ? pick(['Main Stage', 'Tent']) : place, fest ? 'Festival' : pick(['Tour', 'Sideshow']), i === 0 || (fest && i === 1) ? 'Y' : '', rnd(3) ? '' : 'Y', pick(['', '', '', 'Y', fest ? 'F' : '']), rnd(9) ? '' : 'Rain', fest ? place : '']);
  }
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gig-')), 'big.xlsx');
  fs.writeFileSync(f, Buffer.from(await (await writeXlsx([{ name: 'Data', rows: [HEADINGS, ...rows] }])).arrayBuffer())); return f;
}
// Gig Log says "shows" where this app says "gigs", and "gigs" where this app says "headline sets".
const same = s => s.replace(/\bheadline sets?\b/gi, '#').replace(/\bshows?\b/gi, 'gig').replace(/\bgigs?\b/gi, 'gig').replace(/live music/g, 'live gig').replace(/\b1 days\b/g, '1 day').replace(/\s+/g, ' ').trim();
// Stats has its own order here (see req-003.test.mjs), so its sections are compared in any order.
const lines = async (p, sel) => (await p.locator(sel).allInnerTexts()).map(same).filter(Boolean);

for (const [name, file] of [['Sample A', async () => SAMPLE], ['a longer history', bigFile]]) test(`the same lists and stats as Gig Log: ${name}`, async t => {
  const { site, context, open } = await start(t, { now: '2026-12-23T12:00:00' }), f = await file();
  const g = await context.newPage(); await g.goto(`${site.origin}/gig-log/`); await g.locator('#file').setInputFiles(f); await g.getByText('sets seen').waitFor(); const p = await open(); await importFile(p, f);
  const compare = async (theirs, ours, sel, anyOrder = false) => { await go(g, theirs); await go(p, ours); await p.waitForTimeout(60); const a = await lines(g, sel), b = await lines(p, sel); if (anyOrder) { a.sort(); b.sort(); } assert.ok(a.length, theirs); assert.deepEqual(b, a, `${ours} ${sel}`); };
  const filter = async (key, pickLabel) => { for (const x of [g, p]) await x.locator(`[data-filter=${key}]`).selectOption(pickLabel); };
  const everything = async () => {
    await compare('#/stats', '#/stats', 'main .tile'); await compare('#/stats', '#/stats', 'main section', true); await compare('#/bands', '#/bands', '.list li'); await compare('#/venues', '#/venues', '.list li');
    await compare('#/festivals', '#/festivals', 'main .list, main .empty'); await compare('#/cities', '#/cities', '.list li'); await compare('#/shows', '#/gigs', '.list li');
  };
  await everything(); await compare('#/upcoming', '#/upcoming', 'main'); await compare('#/calendar/2020-01', '#/calendar/2020-01', 'main');
  await go(g, '#/home'); await go(p, '#/home');
  for (const [key, label] of [['role', { label: 'International' }], ['role', { label: 'Festival T-shirt' }], ['role', { label: 'Headliners' }]]) { await go(g, '#/stats'); await go(p, '#/stats'); await filter(key, label); await everything(); }
  await go(g, '#/stats'); await go(p, '#/stats'); await filter('role', ''); await filter('city', { label: 'Geelong' }); await everything(); await filter('city', '').catch(() => {});
  for (const x of [g, p]) { await go(x, '#/stats'); await x.locator('[data-filter=city]').selectOption(''); await go(x, '#/search'); }
  for (const q of ['velvet', 'opener', 'rain', 'jan 2020', 'hall', '2027', 'salt']) { for (const x of [g, p]) await x.locator('#q').fill(q); assert.deepEqual(await lines(p, 'main section'), await lines(g, 'main section'), q); }
});
