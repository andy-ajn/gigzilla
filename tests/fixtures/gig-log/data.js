// Turns spreadsheet rows into clean records. No DOM access, so it is easy to test.
(function (root) {
  const COLUMNS = {
    date: ['date'], band: ['band', 'artist'], venue: ['venue'], city: ['city'], type: ['type'],
    headliner: ['headliner', 'headline'], intl: ['international'], shirt: ['tshirt'],
    notes: ['notes'], festival: ['festivalname', 'festival']
  };
  const simple = s => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const text = v => String(v ?? '').replace(/\s+/g, ' ').trim();

  // Spelling-insensitive key: ignores case, accents, punctuation, "&"/"and" and a leading "The".
  function keyOf(name) {
    const k = name.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
      .replace(/&/g, 'and').replace(/^the\s+/, '').replace(/[^\p{L}\p{N}]/gu, '');
    return k || name.toLowerCase();
  }

  function toDate(v) {
    let y, m, d;
    if (v instanceof Date && !isNaN(v)) [y, m, d] = [v.getUTCFullYear(), v.getUTCMonth() + 1, v.getUTCDate()];
    else if (typeof v === 'number' && v > 20000 && v < 80000) return toDate(new Date(Math.round((v - 25569) * 864e5)));
    else {
      const s = text(v); let r;
      if ((r = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) [y, m, d] = [+r[1], +r[2], +r[3]];
      else if ((r = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/))) [d, m, y] = [+r[1], +r[2], +r[3]]; // day first
      else return null;
    }
    const check = new Date(Date.UTC(y, m - 1, d));
    if (check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) return null;
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  // sheets: [{sheet: name, data: rows[][]}]
  function parseWorkbook(sheets) {
    let found;
    for (const s of [...sheets].sort((a, b) => (b.sheet === 'Data') - (a.sheet === 'Data'))) {
      for (let h = 0; h < Math.min(10, s.data.length) && !found; h++) {
        const heads = s.data[h].map(simple), col = {};
        for (const [f, names] of Object.entries(COLUMNS)) col[f] = heads.findIndex(x => names.includes(x));
        if (col.date >= 0 && col.band >= 0 && col.venue >= 0) found = { s, h, col };
      }
      if (found) break;
    }
    if (!found) throw new Error('I couldn\'t find a sheet with "Date", "Band" and "Venue" column headings.');

    const { s, h, col } = found, rows = [], skipped = [];
    s.data.slice(h + 1).forEach((r, i) => {
      const get = f => col[f] < 0 ? '' : text(r[col[f]]);
      const date = col.date < 0 ? null : toDate(r[col.date]), band = get('band');
      if (!band && !text(r[col.date])) return; // blank row
      if (!date || !band) { skipped.push(`Row ${h + i + 2}: ${!date ? 'missing or unreadable date' : 'no band'}`); return; }
      const venue = /^\?*$/.test(get('venue')) ? 'Unknown venue' : get('venue');
      rows.push({
        date, band, venue, city: get('city'), type: get('type'), festival: get('festival'), notes: get('notes'),
        headliner: /^y/i.test(get('headliner')), intl: /^y/i.test(get('intl')), shirt: get('shirt').toUpperCase()
      });
    });
    if (!rows.length) throw new Error('The sheet has headings but no rows I could read.');

    // Merge spelling variants, keeping the most common spelling of each name.
    const merged = [];
    for (const f of ['band', 'venue', 'city', 'festival', 'type']) {
      const seen = new Map();
      for (const r of rows) if (r[f]) {
        const k = keyOf(r[f]), m = seen.get(k) || new Map();
        m.set(r[f], (m.get(r[f]) || 0) + 1); seen.set(k, m);
      }
      const best = new Map();
      for (const [k, m] of seen) {
        const names = [...m].sort((a, b) => b[1] - a[1]);
        best.set(k, names[0][0]);
        if (names.length > 1) merged.push({ field: f, used: names[0][0], others: names.slice(1).map(n => n[0]) });
      }
      for (const r of rows) if (r[f]) r[f] = best.get(keyOf(r[f]));
    }
    rows.sort((a, b) => a.date.localeCompare(b.date));

    const shirtSheet = sheets.find(x => simple(x.sheet) === 'festivaltshirts');
    const shirts = shirtSheet ? shirtSheet.data.slice(1).filter(r => text(r[0]))
      .map(r => ({ festival: text(r[0]), year: text(r[1]), type: text(r[2]), description: text(r[3]) })) : [];

    return { rows, shirts, skipped, merged, hasHeadliners: rows.some(r => r.headliner) };
  }

  // A "show" is one day at one festival, or one day at one venue.
  const showKey = r => `${r.date}|${r.festival || r.venue}`;

  function group(rows, fn) {
    const m = new Map();
    for (const r of rows) {
      const k = fn(r); if (k === '' || k == null) continue;
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(r);
    }
    return m;
  }

  const api = { parseWorkbook, showKey, group, keyOf, toDate };
  if (typeof module !== 'undefined') module.exports = api; else root.Gigs = api;
})(this);
