// Builds the spreadsheet export: Gig Log's ten columns, genre and friends, hidden id columns, festival T-shirts, and a hidden copy of the values.
import { rowsOf, shirtsOf } from './model.js';
import { rowValues } from './plan.js';
import { FIELDS, HEADINGS, EXTRA_FIELDS, EXTRA_HEADINGS, SHIRT_FIELDS, SHIRT_HEADINGS, COPY_SHEET, COPY_MARK, COPY_VERSION } from './importfile.js';
import { writeXlsx, dateCell } from './xlsx.js';

export function exportSheets(state, now = new Date().toISOString()) {
  const rows = rowsOf(state).map(r => ({ r, v: rowValues(r) })), shirts = shirtsOf(state);
  const year = y => /^\d{4}$/.test(y) ? +y : y;
  return [
    { name: 'Data', header: true, widths: [12, 16, 28, 24, 12, 12, 14, 9, 36, 28, 28, 28, 38, 38], hiddenColumns: [12, 13],
      rows: [[...HEADINGS, ...EXTRA_HEADINGS, 'Set id', 'Gig id'], ...rows.map(({ r, v }) => [...FIELDS.map(f => f === 'date' ? dateCell(v.date) : v[f]), ...EXTRA_FIELDS.map(f => v[f]), r.setId, r.gigId])] },
    { name: 'Festival t-shirts', header: true, widths: [28, 8, 14, 36, 38], hiddenColumns: [4],
      rows: [[...SHIRT_HEADINGS, 'Shirt id'], ...shirts.map(s => [s.festival, year(s.year), s.type, s.description, s.id])] },
    { name: COPY_SHEET, hidden: true,
      rows: [[COPY_MARK, COPY_VERSION, now], ...rows.map(({ r, v }) => ['set', r.setId, r.gigId, ...FIELDS.map(f => v[f]), ...EXTRA_FIELDS.map(f => v[f])]), ...shirts.map(s => ['shirt', s.id, '', ...SHIRT_FIELDS.map(f => s[f])])] }
  ];
}
export const exportFile = (state, now) => writeXlsx(exportSheets(state, now));
