import test from 'node:test';
import assert from 'node:assert/strict';
import { start, go, button, importFile, fillGig, tile, saved, SAMPLE } from './browser.mjs';

const openGig = async (p, name) => { await go(p, '#/gigs'); await p.getByRole('link', { name }).first().click(); await p.getByRole('link', { name: 'Edit', exact: true }).waitFor(); };

test('names: suggestions, same names, look-alikes, and International from last time', async t => {
  const { open } = await start(t); const p = await open(); await importFile(p, SAMPLE); await go(p, '#/add');
  const band = p.getByLabel('Band name'); await band.fill('velv'); await button(p, 'Velvet Harbour').click(); assert.equal(await band.inputValue(), 'Velvet Harbour');
  await band.fill('the velvet harbour'); assert.equal(await p.getByLabel('International').isChecked(), true); assert.equal(await p.getByLabel('Headliner').isChecked(), true);
  await band.fill('Someone New'); assert.equal(await p.getByLabel('International').isChecked(), false);
  await button(p, 'Save gig').click(); assert.match(await p.locator('#form-error').textContent(), /Add a date.*Add a venue or a festival/); assert.equal(await band.inputValue(), 'Someone New');
  await p.getByLabel('Date').fill('2029-01-05'); await p.getByLabel('Venue').fill('Town Hall'); await band.fill('Velvet Harbor'); await button(p, 'Save gig').click();
  await p.getByRole('heading', { name: 'Check the date' }).waitFor(); await button(p, 'Change it').click(); await p.getByLabel('Date').fill('2026-12-05'); await button(p, 'Save gig').click();
  await p.getByRole('heading', { name: 'Did you mean Velvet Harbour?' }).waitFor(); await button(p, 'No, it\'s a new band').click(); await p.getByRole('heading', { name: 'Town Hall' }).waitFor();
  await go(p, '#/home'); assert.equal(await tile(p, 'different bands'), '5');
});
test('at a festival each band has a stage, and the first band is not a headliner by default', async t => {
  const { open } = await start(t); const p = await open('#/add'); await button(p, 'At a festival').click(); assert.equal(await p.getByLabel('Headliner').isChecked(), false);
  await p.getByLabel('Date').fill('2026-12-05'); await p.getByLabel('Festival', { exact: true }).fill('Driftwood'); await p.getByLabel('Band name').fill('Copper Finch'); await p.getByLabel('Stage').fill('Tent'); await button(p, 'Save gig').click();
  await p.getByRole('heading', { name: 'Driftwood' }).waitFor(); await go(p, '#/home'); assert.deepEqual([await tile(p, 'festival'), await tile(p, 'headline sets'), await tile(p, 'venues & stages')], ['1', '0', '1']);
});
test('rename everywhere, then join two bands', async t => {
  const { open } = await start(t); const p = await open(); await importFile(p, SAMPLE);
  const rename = async (from, to) => { await go(p, '#/bands'); await p.getByRole('link', { name: from }).click(); await p.getByRole('link', { name: 'Rename everywhere' }).click(); await p.getByLabel('New name').fill(to); await button(p, 'Next').click(); };
  await rename('Paper Lanterns', 'Paper Lantern Club'); await p.getByRole('heading', { name: '2 gigs will change' }).waitFor(); await button(p, 'Rename everywhere').click(); await p.getByRole('heading', { name: 'Paper Lantern Club' }).waitFor();
  await rename('Night Ferry', 'Tin Comets'); await p.getByRole('heading', { name: 'Join these two bands?' }).waitFor(); await button(p, 'No, change nothing').click(); await button(p, 'Cancel').click(); await button(p, 'Throw it away').click(); await p.getByRole('heading', { name: 'Night Ferry' }).waitFor();
  await go(p, '#/home'); assert.equal(await tile(p, 'different bands'), '4');
  await rename('Night Ferry', 'Tin Comets'); await button(p, 'Yes, join them').click(); await p.getByRole('heading', { name: 'Tin Comets' }).waitFor(); await go(p, '#/home'); assert.equal(await tile(p, 'different bands'), '3');
});
test('removing the only band offers to delete the gig; delete shows what will go', async t => {
  const { open } = await start(t); const p = await open(); await importFile(p, SAMPLE);
  await openGig(p, /Tin Comets.*2 Jul 2022/); await p.getByRole('link', { name: 'Edit', exact: true }).click(); await button(p, 'Remove band 1').click(); await button(p, 'Delete the gig').click(); await p.waitForFunction(() => location.hash === '#/gigs');
  await openGig(p, /Velvet Harbour.*14 Mar 2019/); await button(p, 'Delete').click(); const text = await p.locator('dialog').innerText(); assert.match(text, /Corner Arcade.*14 Mar 2019[\s\S]*2 bands: Velvet Harbour, Paper Lanterns/); await button(p, 'Delete gig').click(); await p.waitForFunction(() => location.hash === '#/gigs');
  await go(p, '#/home'); assert.deepEqual([await tile(p, 'gigs'), await tile(p, 'sets')], ['3', '5']);
});
test('backup reminder: tenth gig, Not now, and a new backup', async t => {
  const { open, context } = await start(t); const p = await open('#/settings'); await saved(p, () => button(p, 'Save a backup').click()); await button(p, 'OK').click();
  const add = async i => { await go(p, '#/add'); await fillGig(p, { date: `2026-11-${10 + i}`, venue: `Room Number ${'ABCDEFGHIJKL'[i].repeat(3)}`, bands: ['Glass Orchard'] }); await button(p, 'Save gig').click(); await p.getByRole('link', { name: 'Edit', exact: true }).waitFor(); };
  for (let i = 0; i < 9; i++) await add(i); const banner = p.getByRole('region', { name: 'Backup reminder' }); assert.equal(await banner.count(), 0); await add(9); assert.match(await banner.innerText(), /10 gigs.*OneDrive or Google Drive/s);
  await button(p, 'Not now').click(); await banner.waitFor({ state: 'detached' }); await context.clock.setFixedTime(new Date('2026-12-30T12:00:00')); await p.reload(); await banner.waitFor();
  await saved(p, () => banner.getByRole('button', { name: 'Save a backup' }).click()); await button(p, 'OK').click(); await banner.waitFor({ state: 'detached' });
});
test('replace everything warns first, and cancelling changes nothing', async t => {
  const { open } = await start(t); const p = await open(); await importFile(p, SAMPLE); await importFile(p, SAMPLE, false); assert.deepEqual([await tile(p, 'new'), await tile(p, 'already here')], ['0', '9']);
  await button(p, 'Replace everything').click(); await p.locator('[data-confirm-import]').click(); assert.match(await p.locator('dialog').innerText(), /6 gigs \(5 past and 1 upcoming\)/); await button(p, 'Cancel').last().click();
  await p.locator('[data-confirm-import]').click(); await button(p, 'Replace without a backup').click(); await p.waitForFunction(() => location.hash.startsWith('#/report')); await go(p, '#/home'); assert.equal(await tile(p, 'gigs'), '5');
});
test('festival T-shirts can be added, edited and deleted', async t => {
  const { open } = await start(t); const p = await open(); await importFile(p, SAMPLE); await go(p, '#/tshirts'); await p.getByRole('link', { name: 'Add a festival T-shirt' }).click();
  await p.getByLabel('Festival', { exact: true }).fill('Saltbush Festival'); await p.getByLabel('Year').fill('2021'); await p.getByLabel('Description').fill('Grey'); await button(p, 'Save T-shirt').click(); await p.getByRole('heading', { name: 'Festival T-shirts (2)' }).waitFor();
  await p.getByRole('link', { name: /Edit.*2021/ }).click(); await p.getByLabel('Description').fill('Blue'); await button(p, 'Save T-shirt').click(); await p.getByText('Blue').waitFor(); await p.getByRole('link', { name: /Edit.*2021/ }).click(); await button(p, 'Delete this T-shirt').click(); await button(p, 'Delete').click();
  await p.getByRole('heading', { name: 'Festival T-shirts (1)' }).waitFor(); await go(p, '#/deleted'); await p.getByText('Saltbush Festival 2021 T-shirt').waitFor();
});
