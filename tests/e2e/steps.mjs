// Steps shared by the acceptance tests (ac-*.test.mjs). They drive the built app the way Andy would, on a phone-sized
// screen, in Melbourne time, and look at what is on screen. dump() also reads the saved records with its own code,
// so "nothing changed" means nothing in the database changed.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { serve } from '../../tools/serve.mjs';
import { chromium, PHONE, DIST, GIG_LOG, SAMPLE, button, fillGig, saved } from './browser.mjs';
import { sheetsOf, data } from '../helpers.mjs';
import { writeXlsx, dateCell } from '../../app/js/core/xlsx.js';

export { SAMPLE, DIST, GIG_LOG, button, fillGig, saved };
export const MELBOURNE = { ...PHONE, timezoneId: 'Australia/Melbourne' };
export const NOON = '2026-12-23T12:00:00+11:00';

export async function start(t, { now = NOON, mounts = {} } = {}) {
  const site = await serve({ '/gigzilla/': DIST, '/gig-log/': GIG_LOG, ...mounts }), browser = await chromium.launch();
  t.after(async () => { await browser.close(); await site.close(); });
  const errors = [];
  // Each phone is separate: its own storage, like a second device.
  const phone = async ({ at = now } = {}) => {
    const context = await browser.newContext(MELBOURNE);
    if (at) await context.clock.install({ time: new Date(at) });
    context.setDefaultTimeout(8000); context.on('weberror', e => errors.push(String(e.error())));
    const open = async (hash = '') => { const p = await context.newPage(); await p.goto(`${site.origin}/gigzilla/${hash}`); await ready(p); return p; };
    return { context, open };
  };
  return { site, browser, phone, errors, ...await phone() };
}
export const ready = p => p.waitForFunction(() => { const v = document.querySelector('#view'); return v && !v.textContent.includes('Opening'); });
export const reload = async p => { await p.reload(); await ready(p); };

// Goes to a page and waits until it has been drawn, so a test never reads the page before it.
export const go = (p, hash) => p.evaluate(h => new Promise(done => {
  if (location.hash === h) return done();
  addEventListener('hashchange', () => setTimeout(done, 0), { once: true }); location.hash = h;
}), hash);
export const viewText = async (p, hash) => { if (hash) await go(p, hash); return p.locator('#view').innerText(); };
export const dialog = p => p.getByRole('dialog');
export const answer = async (p, title, choice) => { const d = p.getByRole('dialog', { name: title }); await d.waitFor(); const text = await d.innerText(); await d.getByRole('button', { name: choice, exact: true }).click(); return text; };

export const tiles = (p, sel = '#view .tile') => p.locator(sel).evaluateAll(l => Object.fromEntries(l.map(x => [x.querySelector('span').textContent.trim(), x.querySelector('b').textContent.trim()])));
// The numbers on Home, under one set of names whether there is one or several. No tiles means nothing past.
export async function totals(p) {
  await go(p, '#/home'); const t = await tiles(p), n = (...names) => +(names.map(k => t[k]).find(v => v != null) ?? 0);
  return { gigs: n('gig', 'gigs'), headlineSets: n('headline set', 'headline sets'), bands: n('different bands'), sets: n('set', 'sets'), venues: n('venues & stages'), festivals: n('festival', 'festivals'), places: n('place', 'places') };
}
export const SAMPLE_TOTALS = { gigs: 5, headlineSets: 4, bands: 4, sets: 8, venues: 5, festivals: 1, places: 3 };

export async function preview(p, file, input = '[data-import]') {
  await go(p, '#/settings'); await p.locator(`main ${input}`).setInputFiles(file); await p.getByRole('heading', { name: 'Import preview' }).waitFor();
  return tiles(p);
}
export async function confirm(p, { backup = 'Carry on without a backup' } = {}) {
  await p.locator('[data-confirm-import]').click();
  await p.waitForFunction(() => document.querySelector('dialog[open]') || location.hash !== '#/import');
  if (await dialog(p).count()) await button(dialog(p), backup).click();
  await p.waitForFunction(() => location.hash !== '#/import'); await p.waitForTimeout(30);
}
export async function importFile(p, file) { const t = await preview(p, file); await confirm(p); return t; }
// The text of one list in the preview or report, such as "Skipped", opened first if it is folded.
export async function fold(p, title) {
  const d = p.locator('#view details', { has: p.locator('summary', { hasText: new RegExp(`^${title}`) }) }); if (!await d.count()) return null;
  await d.first().evaluate(x => { x.open = true; }); return d.first().innerText();
}
export const section = (p, title) => p.locator('#view section', { has: p.getByRole('heading', { name: title }) });

export async function openGig(p, name, from = '#/gigs') { await go(p, from); await p.locator('.list a').filter({ hasText: name }).first().click(); await button(p, 'Delete').waitFor(); return p.locator('#view').innerText(); }
export async function editGig(p, name, from) { await openGig(p, name, from); await p.getByRole('link', { name: 'Edit', exact: true }).click(); await button(p, 'Save gig').waitFor(); }
export async function saveGig(p) { await button(p, 'Save gig').click(); await button(p, 'Delete').waitFor(); }
export async function addGig(p, gig) { await go(p, '#/add'); await fillGig(p, gig); if (gig.type) await p.getByLabel('Type').fill(gig.type); await saveGig(p); }
export async function rename(p, list, from, to) {
  await go(p, list); await p.locator('.list a').filter({ has: p.locator(`b:text-is("${from}")`) }).click(); await p.getByRole('link', { name: 'Rename everywhere' }).click();
  await p.getByLabel('New name').fill(to); await button(p, 'Next').click();
}
export const export_ = async p => { await go(p, '#/settings'); return saved(p, () => button(p, 'Export to a spreadsheet').click()); };
export async function backup(p) { await go(p, '#/settings'); const f = await saved(p, () => button(p, 'Save a backup').last().click()); await answer(p, 'Backup saved', 'OK'); return f; }

// Everything saved, straight from the database: raw (record for record) and gigs (names filled in, for comparing two apps).
export const dump = p => p.evaluate(async () => {
  const db = await new Promise((ok, no) => { const r = indexedDB.open('gig-diary'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const raw = {}; for (const s of ['gigs', 'sets', 'bands', 'venues', 'festivals', 'cities', 'shirts']) raw[s] = await new Promise(ok => { const r = db.transaction(s).objectStore(s).getAll(); r.onsuccess = () => ok(r.result); });
  db.close();
  const name = (s, id) => raw[s].find(x => x.id === id)?.name ?? '', sort = l => l.map(x => JSON.stringify(x)).sort().map(x => JSON.parse(x));
  const gigs = sort(raw.gigs.filter(g => !g.deletedAt).map(g => ({ date: g.date, venue: name('venues', g.venueId), festival: name('festivals', g.festivalId), sets: sort(raw.sets.filter(s => s.gigId === g.id && !s.deletedAt).map(s => ({
    band: name('bands', s.bandId), stage: name('venues', s.venueId), city: name('cities', 'cityId' in s ? s.cityId : g.cityId), type: 'type' in s ? s.type : g.type || '', headliner: !!s.headliner, intl: !!s.intl, shirt: s.shirt || '', notes: s.notes || '' }))) })));
  const shirts = sort(raw.shirts.filter(s => !s.deletedAt).map(s => ({ festival: name('festivals', s.festivalId), year: s.year, type: s.type, description: s.description })));
  return { raw, gigs, shirts };
});

// Spreadsheets, edited as Andy would edit them in Excel. edit(sheets) changes rows in place.
export const temp = (name, content) => { const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gig-ac-')), name); fs.writeFileSync(f, content); return f; };
export async function edited(file, edit, name = 'edited.xlsx') {
  let sheets = await sheetsOf(fs.readFileSync(file)); sheets = edit(sheets) || sheets;
  return temp(name, Buffer.from(await (await writeXlsx(sheets.map((s, i) => ({ name: s.sheet, hidden: i > 1, rows: s.data.map(r => r.map(c => c instanceof Date ? dateCell(c.toISOString().slice(0, 10)) : c)) })))).arrayBuffer()));
}
export const dropRow = (sheets, row) => { const d = data(sheets); d.splice(d.indexOf(row), 1); };
export { data, at, col } from '../helpers.mjs';
export { sheetsOf };
