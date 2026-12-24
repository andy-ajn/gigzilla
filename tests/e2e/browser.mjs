// Runs the built app in a phone-sized Chromium. Needs Playwright (any recent version) installed on the machine.
import { createRequire } from 'node:module';
import { serve } from '../../tools/serve.mjs';
import { here } from '../helpers.mjs';

export const { chromium } = createRequire(import.meta.url)('playwright');
export const DIST = here('../dist/'), GIG_LOG = here('./fixtures/gig-log/'), SAMPLE = here('./fixtures/sample-a.xlsx');
export const PHONE = { viewport: { width: 384, height: 832 }, hasTouch: true, isMobile: true, locale: 'en-AU', acceptDownloads: true };

export async function start(t, { mounts = {}, now = '2026-12-23T12:00:00' } = {}) {
  const site = await serve({ '/gigzilla/': DIST, '/gig-log/': GIG_LOG, ...mounts }), browser = await chromium.launch(), context = await browser.newContext(PHONE);
  if (now) await context.clock.install({ time: new Date(now) });
  t.after(async () => { await browser.close(); await site.close(); });
  context.setDefaultTimeout(8000);
  const errors = [];
  context.on('weberror', e => errors.push(e.error()));
  const url = `${site.origin}/gigzilla/`;
  const open = async (hash = '') => { const p = await context.newPage(); await p.goto(url + hash); await p.waitForFunction(() => !document.querySelector('#view')?.textContent.includes('Opening')); return p; };
  return { site, browser, context, url, open, errors };
}
export const go = (p, hash) => p.evaluate(h => { location.hash = h; }, hash);
export const button = (p, name) => p.getByRole('button', { name, exact: true });
export async function importFile(p, file, confirm = true) {
  await go(p, '#/settings'); await p.locator('main [data-import]').setInputFiles(file); await p.getByRole('heading', { name: 'Import preview' }).waitFor();
  if (confirm) { await p.locator('[data-confirm-import]').click(); await p.waitForFunction(() => location.hash !== '#/import'); }
}
export async function fillGig(p, { date, venue, city, bands }) {
  await p.getByLabel('Date').fill(date); await p.getByLabel('Venue').fill(venue); if (city) await p.getByLabel('City').fill(city);
  for (let i = 0; i < bands.length; i++) { if (i) await button(p, 'Add another band').click(); await p.getByLabel('Band name').nth(i).fill(bands[i]); }
}
export const tile = async (p, label) => (await p.locator('.tile', { has: p.locator('span', { hasText: new RegExp(`^${label}$`) }) }).locator('b').textContent()).trim();
export async function saved(p, click) { const [d] = await Promise.all([p.waitForEvent('download'), click()]); return d.path(); }
