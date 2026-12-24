// Importing the way a phone does it: through the file picker, with things happening while it is open.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from './steps.mjs';

const pick = async (p, label) => (await Promise.all([p.waitForEvent('filechooser'), p.getByText(label, { exact: true }).click()]))[0];
const redrawn = p => p.evaluate(() => dispatchEvent(new Event('gigs:redraw')));

test('aFileChosenAfterTheScreenWasRedrawnIsStillRead', async t => {
  const { open } = await S.start(t), p = await open('#/settings');
  const sheet = await pick(p, 'Import a spreadsheet'); await redrawn(p); await sheet.setFiles(S.SAMPLE);
  await p.getByRole('heading', { name: 'Import preview' }).waitFor(); assert.equal((await S.tiles(p)).new, '9');
  await S.confirm(p); assert.deepEqual(await S.totals(p), S.SAMPLE_TOTALS);
  const saved = await S.backup(p), other = await (await S.start(t)).open('#/settings');
  const file = await pick(other, 'Restore a backup'); await redrawn(other); await file.setFiles(saved);
  await S.answer(other, 'Restore this backup?', 'Restore'); await other.waitForFunction(() => location.hash === '#/home');
  assert.deepEqual(await S.totals(other), S.SAMPLE_TOTALS);
});

test('aFileChosenNormallyIsReadOnce', async t => {
  const { open } = await S.start(t), p = await open('#/settings');
  await p.evaluate(() => { window.reads = 0; const read = window.readXlsxFile; window.readXlsxFile = f => { window.reads++; return read(f); }; });
  await (await pick(p, 'Import a spreadsheet')).setFiles(S.SAMPLE);
  await p.getByRole('heading', { name: 'Import preview' }).waitFor(); assert.equal(await p.evaluate(() => window.reads), 1);
});

test('theImportButtonIsOnScreenHoweverLongThePreviewIs', async t => {
  const { open } = await S.start(t), p = await open();
  const file = await S.edited(S.SAMPLE, s => { const rows = s.find(x => x.sheet === 'Festival t-shirts').data; for (let i = 0; i < 30; i++) rows.push(['Saltbush Festival', 2020, 'T-shirt', `Design ${i}`]); });
  await S.preview(p, file);
  const { bottom, nav, hit } = await p.locator('[data-confirm-import]').evaluate(b => { const r = b.getBoundingClientRect(); return { bottom: r.bottom, nav: document.querySelector('#tabs').getBoundingClientRect().top, hit: document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === b }; });
  assert.ok(bottom <= nav, `the button ends at ${bottom}, the page links start at ${nav}`); assert.ok(hit);
});

test('aFileThePhoneCannotOpenSaysSo', async t => {
  const { open } = await S.start(t), p = await open('#/settings');
  await p.evaluate(() => { File.prototype.arrayBuffer = () => Promise.reject(new DOMException('no', 'NotReadableError')); });
  await p.locator('main [data-import]').setInputFiles(S.SAMPLE);
  assert.match(await S.answer(p, 'That file can\'t be imported', 'OK'), /couldn't open this file[\s\S]*Your records are unchanged/);
});
