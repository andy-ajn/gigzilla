// Shared helpers for tests. All data here is made up.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { parseSheets, FIELDS, HEADINGS } from '../app/js/core/importfile.js';
import { emptyState, rowsOf, RECORDS } from '../app/js/core/model.js';
import { planImport, applyPlan } from '../app/js/core/plan.js';
import { exportFile } from '../app/js/core/export.js';
import { writeXlsx } from '../app/js/core/xlsx.js';

export const here = p => fileURLToPath(new URL(p, import.meta.url));
export const NOW = '2026-12-23T02:00:00.000Z', TODAY = '2026-12-23';
export const gigLog = createRequire(import.meta.url)('./fixtures/gig-log/data.js');

const mod = { exports: {} };
new Function('module', 'exports', fs.readFileSync(here('../app/vendor/read-excel-file.min.js'), 'utf8'))(mod, mod.exports);
export const readXlsx = mod.exports;

export const sampleA = () => fs.readFileSync(here('./fixtures/sample-a.xlsx'));
export const sheetsOf = async file => readXlsx(file instanceof Blob ? file : new Blob([file]));
export const sampleSheets = () => sheetsOf(sampleA());

export const done = tx => { tx.finish().state.meta.rev++; return tx.state; };
export const plan = (state, sheets, o) => planImport(state, parseSheets(sheets), o);
export const importInto = (state, sheets, { edit, ...o } = {}) => { const p = plan(state, sheets, o); edit?.(p); return done(applyPlan(state, p, { now: NOW, today: TODAY })); };
export const appWithSampleA = async () => importInto(emptyState(), await sampleSheets());
export const exported = async state => sheetsOf(await exportFile(state, NOW));

export const past = state => rowsOf(state).filter(r => r.date < TODAY);
export const uniq = (rows, f) => new Set(rows.map(r => r[f]).filter(Boolean)).size;
export const totals = state => { const r = past(state); return { gigs: uniq(r, 'gigId'), head: r.filter(x => x.headliner).length, bands: uniq(r, 'bandId'), sets: r.length, venues: uniq(r, 'venueId'), festivals: uniq(r, 'festivalId'), places: uniq(r, 'cityId') }; };
export const find = (state, date, band) => rowsOf(state).find(r => r.date === date && r.band === band);
export const named = (state, store, name) => [...state[store].values()].find(r => r.name === name);

// Editing an exported file: data(sheets) is the Data sheet's rows; at() finds a row by date and band.
export const data = sheets => sheets.find(s => s.sheet === 'Data').data;
export const col = f => FIELDS.indexOf(f);
export const at = (sheets, date, band) => data(sheets).find(r => r[0] instanceof Date && r[0].toISOString().startsWith(date) && r[2] === band);
export const makeXlsx = rows => writeXlsx([{ name: 'Data', rows: [HEADINGS, ...rows] }]);
export { FIELDS, HEADINGS, RECORDS };
