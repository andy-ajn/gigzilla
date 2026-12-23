// Saves an exported file with LibreOffice and checks the hidden ids and hidden copy survive. Skipped if it isn't installed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import * as M from '../../app/js/core/model.js';
import { exportFile } from '../../app/js/core/export.js';
import { planCounts } from '../../app/js/core/plan.js';
import { appWithSampleA, plan, sheetsOf, done, NOW, TODAY } from '../helpers.mjs';

const installed = spawnSync('soffice', ['--version']).status === 0;
test('an export saved again by LibreOffice still matches row for row', { skip: !installed && 'LibreOffice is not installed' }, async () => {
  let s = await appWithSampleA();
  const t = new M.Tx(s, { now: NOW, today: TODAY }), f = x => ({ t: x, o: '', id: null });
  M.saveGig(t, { ...M.newGigForm(), date: '2021-06-01', venue: f('=1+1'), bands: [{ ...M.newBand(true), name: f("'Til <Sunday> & \"Co\""), notes: '007 +5' }] }); s = done(t);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lo-'));
  fs.writeFileSync(path.join(dir, 'in.xlsx'), Buffer.from(await (await exportFile(s, NOW)).arrayBuffer()));
  execFileSync('soffice', ['--headless', `-env:UserInstallation=file://${dir}/profile`, '--convert-to', 'xlsx:Calc MS Excel 2007 XML', '--outdir', path.join(dir, 'out'), path.join(dir, 'in.xlsx')], { stdio: 'pipe', timeout: 90000 });
  const p = plan(s, await sheetsOf(fs.readFileSync(path.join(dir, 'out', 'in.xlsx')))), c = planCounts(p);
  assert.ok(p.hasCopy); assert.deepEqual([c.new, c.changed, c.removed, c.clashes, c.here], [0, 0, 0, 0, 10]);
  fs.rmSync(dir, { recursive: true, force: true });
});
