// The lists in an import preview, and in the report kept afterwards.
import { fmt } from './core/names.js';
import { FIELD_LABEL, shorten } from './core/importfile.js';
import { fmtPrice, stars } from './core/values.js';
import { planCounts } from './core/plan.js';
import { esc, fold, num } from './ui.js';

export const rowLine = v => esc([fmt(v.date), v.band, v.festival ? [v.festival, v.venue].join(', ') : v.venue, v.city].filter(Boolean).join(' · '));
export const whereLine = w => esc([fmt(w.date), w.place, w.band].filter(Boolean).join(' · '));
export const shirtLine = v => esc([`${v.festival} ${v.year}`.trim(), v.type, v.description].filter(Boolean).join(' · '));
export const shownValue = (f, v) => f === 'date' ? fmt(v) || 'blank' : f === 'headliner' || f === 'intl' ? (v ? 'Yes' : 'No') : f === 'friends' ? v || 'nobody' : f === 'genre' ? v || 'no genre' : f === 'gigRating' || f === 'rating' ? stars(+v) : f === 'price' ? (v ? fmtPrice(v * 100) : 'not recorded') : f === 'gigNotes' || f === 'setlist' ? shorten(v.replace(/\n+/g, ' / ')) || 'blank' : f === 'shirt' ? ({ '': 'None', Y: 'Band T-shirt', F: 'Festival T-shirt' }[v] ?? v) : v || 'blank';
export const changeLine = c => `${esc(FIELD_LABEL[c.field])}: <s>${esc(shownValue(c.field, c.from))}</s> → <b>${esc(shownValue(c.field, c.to))}</b>`;
const row = n => n ? `<small>Row ${n}</small>` : '';

const SECTIONS = {
  news: ['New', l => l.map(x => `${rowLine(x.v)}${x.joins ? `<small>Joins ${esc(x.joins.place)}, ${fmt(x.joins.date)}</small>` : ''}${row(x.row)}`)],
  newShirts: ['New festival T-shirts', l => l.map(x => shirtLine(x.v))],
  applied: ['Changes made', l => l.map(i => `${itemTitle(i)}<small>${i.removed ? 'Removed: moved to Recently deleted' : i.changes.map(changeLine).join('<br>')}</small>`)],
  notApplied: ['Listed but not applied', l => l.map(i => `${itemTitle(i)}<small>${i.removed ? 'Not in the file. Kept in the app.' : i.changes.map(changeLine).join('<br>')}</small>`)],
  different: ['Different in the file (the app\'s version is kept)', l => l.map(x => `${whereLine(x.where)}<small>${x.changes.map(c => `${esc(FIELD_LABEL[c.field])}: app has <b>${esc(shownValue(c.field, c.from))}</b>, file has <b>${esc(shownValue(c.field, c.to))}</b>`).join('<br>')}</small>${row(x.row)}`)],
  newNames: ['New friends and genres', l => l.map(x => `<b>${esc(x.name)}</b><small>${x.back ? 'In Recently deleted, so this brings them back' : x.field === 'friends' ? 'New friend' : 'New genre, not marked as metal'}</small>`)],
  fills: ['Blanks filled in', l => l.map(x => `${esc(x.name)}<small>${esc(FIELD_LABEL[x.field])}: <b>${esc(x.to)}</b></small>${row(x.row)}`)],
  here: ['Already here', l => l.map(x => `${rowLine(x.v)}${row(x.row)}`)],
  deleted: ['Deleted here (they stay deleted)', l => l.map(x => `${rowLine(x.v)}${row(x.row)}`)],
  deletedShirts: ['Festival T-shirts deleted here (they stay deleted)', l => l.map(x => shirtLine(x.v))],
  skipped: ['Skipped', l => l.map(x => `<b>${x.sheet ? `${esc(x.sheet)}, row` : 'Row'} ${x.row}: ${esc(x.reason)}</b><small>${esc(x.contents)}</small>`)],
  merged: ['Spellings merged', l => l.map(m => `${esc(m.others.map(o => `“${o}”`).join(', '))} → <b>${esc(m.used)}</b><small>${esc(FIELD_LABEL[m.field])}</small>`)],
  duplicates: ['Rows that look the same (all kept)', l => l.map(d => `Rows ${d.rows.join(', ')}<small>${rowLine(d.v)}</small>`)],
  unread: ['Columns not read', l => l.map(esc)]
};
const ALWAYS = ['skipped', 'merged'];
export function reportView(r, only = Object.keys(SECTIONS)) {
  return only.filter(k => SECTIONS[k] && ((r[k] || []).length || ALWAYS.includes(k))).map(k => {
    const l = r[k] || [], [title, lines] = SECTIONS[k];
    return fold(`${title} (${num(l.length)})`, l.length ? `<ul class="plain">${lines(l).map(x => `<li>${x}</li>`).join('')}</ul>` : '<p class="note">None</p>', l.length > 0 && l.length <= 20 && k !== 'here');
  }).join('');
}

export function itemTitle(i) {
  if (i.kind === 'rename') return `Rename everywhere${i.join ? ' and join' : ''}`;
  if (i.kind === 'shirt' || i.kind === 'removeShirt') return `T-shirt: ${shirtLine(i.shirt)}`;
  return i.kind === 'genre' ? esc(i.where.band) : whereLine(i.where);
}
// What is worth keeping about an import once it is done.
export function makeReport(plan, { id, fileName, at }) {
  // Long notes and setlists are cut short: the report only shows the start of them.
  const cut = x => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, typeof v === 'string' ? shorten(v.replace(/\n+/g, ' / '), 300) : v])), row = x => x.v ? { ...x, v: cut(x.v) } : x;
  const keep = ({ kind, join, where, shirt, changes, removed }) => ({ kind, join: join || null, where, shirt, changes: changes.map(cut), removed: !!removed });
  const r = { id, fileName, at, fresh: plan.fresh, counts: planCounts(plan) };
  // Lists of new rows can be long, so only their number is kept after a big import.
  r.news = plan.news.length <= 50 ? plan.news.map(row) : [];
  for (const k of ['newShirts', 'different', 'deleted', 'deletedShirts', 'skipped', 'merged', 'duplicates', 'unread', 'newNames', 'fills']) r[k] = plan[k].map(x => typeof x === 'object' ? row(x.changes ? { ...x, changes: x.changes.map(cut) } : x) : x);
  r.applied = plan.items.filter(i => i.apply).map(keep);
  r.notApplied = plan.items.filter(i => !i.apply).map(keep);
  return r;
}
