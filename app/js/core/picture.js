// What goes on a picture of a gig or a year, and where. No drawing here: layout() says what text goes where, and picture.js draws it.
import { fmt } from './names.js';
import { rowsOf } from './model.js';
import { fmtRating } from './values.js';
import { totals, top, genreStats, placeOf } from './views.js';

export const WIDTH = 1080, HEIGHT = 1920, EDGE = 90;
const INNER = WIDTH - 2 * EDGE, FOOT = HEIGHT - 110;

// Only these values reach the drawing, so nothing private can end up on a picture. The rating is there only if asked for.
export function gigPicture(state, gigId, today, { rating = false } = {}) {
  const rows = rowsOf(state).filter(r => r.gigId === gigId); if (!rows.length) return null;
  const r = rows[0], bands = [...rows].sort((a, b) => b.headliner - a.headliner || a.seq - b.seq).map(x => x.band);
  return { kind: 'gig', intro: r.date > today ? 'I\'m going to' : 'I was at', title: placeOf(r), sub: [`${new Date(`${r.date}T00:00:00`).toLocaleDateString('en-AU', { weekday: 'long' })} ${fmt(r.date)}`, r.city].filter(Boolean), bands: [...new Set(bands)], ...(rating && r.gigRating ? { rating: `★ ${fmtRating(r.gigRating)} out of 5` } : {}) };
}
export function yearPicture(state, year, today) {
  const rows = rowsOf(state).filter(r => r.date < today && r.date.startsWith(`${year}-`)); if (!rows.length) return null;
  const t = totals(rows), one = (n, a, b) => [n.toLocaleString('en-AU'), n === 1 ? a : b];
  return { kind: 'year', intro: 'My year in gigs', title: String(year), numbers: [one(t.gigs, 'gig', 'gigs'), one(t.bands, 'band', 'bands'), one(t.venues, 'venue or stage', 'venues & stages')],
    most: top(rows, 'bandId').slice(0, 5).map(b => ({ name: b.name, n: b.n })), genres: genreStats(state, rows).filter(g => g.id !== 'metal' && g.id !== 'none').sort((a, b) => b.gigs - a.gigs || a.name.localeCompare(b.name)).slice(0, 3).map(g => g.name) };
}

// d: one of the two above, plus foot: the line at the bottom. measure(text, size, bold) gives a width. Returns lines: { text, x, y, size, bold, tone }, where y is the bottom of the letters.
export function layout(d, measure) {
  const out = [], fits = (t, size, bold, w = INNER) => measure(t, size, bold) <= w;
  const cut = (t, size, bold, w = INNER) => { if (fits(t, size, bold, w)) return t; const c = [...t]; while (c.length && !fits(`${c.join('').trimEnd()}…`, size, bold, w)) c.pop(); return `${c.join('').trimEnd()}…`; };
  const wrap = (t, size, most) => {
    const words = t.split(' '), lines = [''];
    for (const w of words) { const next = lines.at(-1) ? `${lines.at(-1)} ${w}` : w; if (!lines.at(-1) || fits(next, size, true)) lines[lines.length - 1] = next; else lines.push(w); }
    if (lines.length > most) lines.splice(most - 1, Infinity, words.join(' ').slice(lines.slice(0, most - 1).join(' ').length).trim());
    return { lines: lines.map(l => cut(l, size, true)), whole: lines.length <= most && lines.every(l => fits(l, size, true)) };
  };
  let y = 330;
  const put = (t, size, { bold = false, tone = 'text', x = EDGE, gap = 1.25, w = INNER } = {}) => { y += size * gap; out.push({ text: cut(t, size, bold, w), x, y, size, bold, tone }); };
  // Shares one line height between names, and says how many didn't fit.
  const names = (list, sizes, bottom) => {
    const room = bottom - y, size = sizes.find(s => list.length * s * 1.35 <= room) || sizes.at(-1), n = Math.floor(room / (size * 1.35));
    const shown = list.length <= n ? list : list.slice(0, n - 1);
    for (const t of shown) put(t, size, { bold: true, gap: 1.35 });
    if (shown.length < list.length) put(`and ${list.length - shown.length} more`, size, { tone: 'dim', gap: 1.35 });
  };
  put(d.intro, 46, { tone: 'dim' });
  if (d.kind === 'year') {
    put(d.title, 250, { bold: true, gap: 0.95 }); y += 60;
    const w = INNER / 3, base = y;
    d.numbers.forEach(([n, what], i) => { y = base; put(n, 110, { bold: true, tone: 'accent', x: EDGE + i * w, gap: 1, w: w - 20 }); put(what, 34, { x: EDGE + i * w, gap: 1.5, w: w - 20 }); });
    y += 70; put('Seen most', 38, { tone: 'dim' }); names(d.most.map(b => b.n > 1 ? `${b.name} × ${b.n}` : b.name), [56], y + 5 * 56 * 1.35 + 1);
    if (d.genres.length) { y += 60; put('Top genres', 38, { tone: 'dim' }); names(d.genres, [50], y + 3 * 50 * 1.35 + 1); }
  } else {
    const size = [120, 100, 84, 70].find(s => wrap(d.title, s, 2).whole) || 70;
    for (const l of wrap(d.title, size, 3).lines) put(l, size, { bold: true, gap: 1.1 });
    y += 20; for (const s of d.sub) put(s, 46);
    if (d.rating) { y += 20; put(d.rating, 56, { bold: true, tone: 'accent' }); }
    y += 50; names(d.bands, [72, 60, 50, 42], FOOT - 90);
  }
  out.push({ text: d.foot || '', x: EDGE, y: FOOT, size: 34, bold: false, tone: 'dim' });
  return out;
}
