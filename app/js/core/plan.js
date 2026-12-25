// Works out what an import would do, before anything is saved, and then does it.
//
// planImport() compares the file with the app and returns a plan: what is new, already here, changed, removed,
// skipped and merged. The preview screen shows the plan and flips item.apply. applyPlan() turns it into a Tx.
import { keyOf, text, fmt, UNKNOWN_VENUE, hash, isSimilar } from './names.js';
import {
  Tx, rowsOf, toRow, originKey, shirtKey, renameRecord, usedNames, setCityAndType, deleteSets, deleteShirt, nextShirtSeq, gigsUsing, canonicalType,
  deletedFriend, friendFor, friendsOf, setGigFriends, setGenre, setValue
} from './model.js';
import { FIELDS, SHIRT_FIELDS, EXTRA_FIELDS, GIG_VALUES, SET_VALUES, FIELD_LABEL, splitFriends, shorten } from './importfile.js';
import { priceText } from './values.js';

const STORE = { band: 'bands', venue: 'venues', festival: 'festivals', city: 'cities', genre: 'genres', friends: 'friends' };
const NAMES = ['band', 'venue', 'festival', 'city'];
const YN = b => b ? 'Y' : '';
// A set in the app, written the same way as a spreadsheet row, so the two can be compared.
export const rowValues = r => ({ date: r.date, city: r.city, band: r.band, venue: r.venue, type: r.type, headliner: YN(r.headliner), intl: YN(r.intl), shirt: r.shirt, notes: r.notes, festival: r.festival, genre: r.genre, friends: r.friends.join(', '),
  gigRating: r.gigRating ? String(r.gigRating) : '', rating: r.rating ? String(r.rating) : '', gigNotes: r.gigNotes, price: priceText(r.price), setlist: r.setlist, link: r.link });
const shirtValues = (state, s) => ({ festival: state.festivals.get(s.festivalId)?.name || '', year: s.year, type: s.type, description: s.description });
const placeOf = v => v.festival || v.venue;

// ---------- planning ----------
export function planImport(state, file, { fresh = false } = {}) {
  const tx = new Tx(state, { fresh });       // only used to look names up; never saved
  const st = tx.state;
  const plan = {
    fresh, rev: state.meta.records, isExport: file.isExport, hasCopy: !!file.copy,
    news: [], here: [], different: [], deleted: [], skipped: [...file.skipped], merged: [], unread: file.unread,
    duplicates: findDuplicates(file.rows), items: [], similar: [], newShirts: [], shirtsHere: 0, deletedShirts: [], warnings: [], fills: [], newNames: [], earlyRows: new Set()
  };
  let nextItem = 0;
  const addItem = item => { const it = { id: `i${++nextItem}`, clash: false, ...item }; it.apply = it.removed ? false : !it.clash; plan.items.push(it); return it; };

  // Every set the app knows, including deleted ones and markers.
  const live = new Map(), gone = new Map(), purged = [];
  for (const s of st.sets.values()) {
    const g = st.gigs.get(s.gigId);
    if (s.purged || !g || g.purged) purged.push(s);
    else (s.deletedAt || g.deletedAt ? gone : live).set(s.id, { set: s, row: toRow(st, g, s), gig: g });
  }

  // 1. Rows the app exported come back with their id. If an id appears twice, the row closest to the exported one keeps it.
  const byId = new Map(), loose = [];
  for (const r of [...file.rows, ...file.broken]) {
    if (r.setId && st.sets.has(r.setId)) byId.set(r.setId, [...(byId.get(r.setId) || []), r]); else loose.push(r);
  }
  const matched = [], matchedIds = new Set();
  const pushLoose = r => loose.push({ ...r, setId: '', gigId: '' });
  for (const [id, list] of byId) {
    const base = file.copy?.sets.get(id)?.v || (live.get(id) || gone.get(id) ? rowValues((live.get(id) || gone.get(id)).row) : null);
    const score = r => base ? FIELDS.filter(f => r.v[f] === base[f]).length : 0;
    const best = list.reduce((a, b) => score(b) > score(a) ? b : a);
    for (const r of list) if (r !== best) pushLoose(r);
    matchedIds.add(id);
    if (live.has(id)) matched.push({ r: best, ...live.get(id), base: file.copy?.sets.get(id)?.v || null });
    else plan.deleted.push({ row: best.n, v: gone.has(id) ? rowValues(gone.get(id).row) : best.v });
  }
  // The same id can come twice in a file this app has never seen: only the first row keeps it.
  const seenIds = new Set();
  for (let i = 0; i < loose.length; i++) if (loose[i].setId) {
    if (seenIds.has(loose[i].setId)) loose[i] = { ...loose[i], setId: '', gigId: '' }; else seenIds.add(loose[i].setId);
  }

  // 2. Other rows are recognised by their original date, band, venue and festival, or by what the app says now.
  const usable = loose.filter(r => { if (r.bad.length) plan.skipped.push(r.skip); return !r.bad.length; });
  const found = new Map();
  const passes = [
    [live, x => x.set.origins || []], [live, x => [nowKey(x.row)]],
    [gone, x => x.set.origins || []], [gone, x => [nowKey(x.row)]]
  ];
  for (const [pool, keys] of passes) {
    const ix = new Map();
    for (const [id, x] of pool) if (!matchedIds.has(id)) for (const k of keys(x)) ix.set(k, [...(ix.get(k) || []), x]);
    for (const r of usable) {
      if (found.has(r)) continue;
      const x = [originKey(r.m || r.v), fileKey(tx, r.m || r.v)].flatMap(k => ix.get(k) || []).find(c => !matchedIds.has(c.set.id));
      if (x) { found.set(r, x); matchedIds.add(x.set.id); }
    }
  }
  const markers = new Map();
  for (const s of purged) if (!matchedIds.has(s.id)) for (const o of s.origins || []) markers.set(o, [...(markers.get(o) || []), s]);
  for (const r of usable) {
    if (found.has(r)) continue;
    const s = (markers.get(hash(originKey(r.m || r.v))) || []).find(m => !matchedIds.has(m.id));
    if (s) { matchedIds.add(s.id); found.set(r, { marker: true }); }
  }
  const news = [];
  for (const r of usable) {
    const x = found.get(r), v = r.m || r.v;
    if (!x) news.push(r);
    else if (x.marker || gone.has(x.set.id)) plan.deleted.push({ row: r.n, v });
    else {
      plan.here.push({ row: r.n, v });
      const diffs = [...differences(tx, v, x.row), ...extraDifferences(tx, v, x.row)];
      if (diffs.length) plan.different.push({ row: r.n, where: whereOf(rowValues(x.row)), changes: diffs });
    }
  }

  // Cells that can't be used, such as a rating of 6.
  for (const r of [...matched.map(m => m.r), ...usable]) for (const [f, x] of Object.entries(r.unusable))
    plan.skipped.push({ row: r.n, reason: `the ${wordFor(f)} can't be used (${x.why}), so ${they(f)} ${news.includes(r) ? 'left blank' : 'left as before'}`, contents: x.cell, kept: true });

  // 3. Three-way comparison for the app's own rows: when exported, in the file now, and in the app now.
  if (file.isExport) { compareExported(tx, plan, file, matched, news, addItem); compareExtras(tx, plan, file, matched, addItem); }
  for (const m of matched) if (!m.changed && !m.extra) plan.here.push({ row: m.r.n, v: m.r.v });

  // 4. Rows that were in the export but are not in the file. Never ticked to start with.
  if (file.isExport && !fresh) {
    const inFile = new Set([...file.rows, ...file.broken].map(r => r.setId));
    for (const [id, x] of live) {
      if (inFile.has(id) || matchedIds.has(id)) continue;
      if (file.copy ? file.copy.sets.has(id) : true) addItem({ kind: 'remove', removed: true, setIds: [id], where: whereOf(rowValues(x.row)), unsure: !file.copy, changes: [] });
    }
  }

  // 5. New rows, and look-alike names among them.
  const targets = gigTargets(tx, news, found, live);
  for (const r of news) plan.news.push({ row: r.n, v: r.m || r.v, joins: targets.get(r)?.existing || null });
  plan.newRows = news;
  plan.newTargets = targets;
  planFills(tx, plan);
  planShirts(tx, plan, file, addItem);
  findNewNames(tx, plan);
  findLookalikes(tx, plan, fresh);

  for (const m of file.merged) plan.merged.push(m);
  // Spellings in the file that the app already files under another spelling.
  for (const f of ['band', 'venue', 'city', 'festival']) for (const used of new Set(news.map(r => (r.m || r.v)[f]).filter(Boolean))) {
    const hit = tx.find(STORE[f], used);
    if (hit && hit.rec.name !== used && !plan.merged.some(m => m.field === f && m.used === hit.rec.name && m.others.includes(used)))
      plan.merged.push({ field: f, used: hit.rec.name, others: [used] });
  }

  const changedRows = matched.filter(m => m.changed && !m.onlyRenamed).length;
  if (changedRows > matched.length / 4 && matched.length) plan.warnings.push(`${changedRows} of the ${matched.length} rows have changed. If you didn't change that many, part of the sheet may have been sorted without the rest. Check before you go on, or cancel and export again.`);
  if (file.isExport && !fresh && matched.length && !file.copy) plan.warnings.push('The hidden copy of the exported values is missing from this file, so the app can\'t tell which side changed. It asks about every difference.');
  plan.skipped.sort((a, b) => a.row - b.row);
  return plan;
}

const nowKey = r => originKey(rowValues(r));
// The file's row, with any old names swapped for today's names.
function fileKey(tx, v) {
  const now = (f) => v[f] ? tx.find(STORE[f], v[f])?.rec.name || v[f] : '';
  return originKey({ date: v.date, band: now('band'), venue: now('venue'), festival: now('festival') });
}
export const whereOf = v => ({ date: v.date, place: placeOf(v), band: v.band });

function sameValue(tx, f, a, b) {
  if (a === b) return true;
  if (f === 'type') return keyOf(a || ' ') === keyOf(b || ' ');
  if (!STORE[f] || !a || !b) return false;
  if (keyOf(a) === keyOf(b)) return true;
  const x = tx.find(STORE[f], a), y = tx.find(STORE[f], b);
  return !!x && !!y && x.rec.id === y.rec.id;
}
const differences = (tx, v, row) => { const a = rowValues(row); return FIELDS.filter(f => !sameValue(tx, f, v[f], a[f])).map(f => ({ field: f, from: a[f], to: v[f] })); };

function findDuplicates(rows) {
  const seen = new Map();
  for (const r of rows) { const v = r.m || r.v, k = JSON.stringify(FIELDS.map(f => v[f])); seen.set(k, [...(seen.get(k) || []), r]); }
  return [...seen.values()].filter(l => l.length > 1).map(l => ({ rows: l.map(r => r.n), v: l[0].m || l[0].v }));
}

function compareExported(tx, plan, file, matched, news, addItem) {
  // Status of each cell: undefined (leave alone), "file" (changed only in the file) or "clash" (differs, and the app changed too or nobody can tell).
  for (const m of matched) {
    m.now = rowValues(m.row); m.status = {};
    for (const f of FIELDS) {
      const to = m.r.v[f];
      if (m.r.bad.includes(f)) {
        const was = m.base?.[f] ?? m.now[f];
        if (was) plan.skipped.push({ row: m.r.n, reason: f === 'date' ? 'the date can\'t be read, so it stays as it was' : 'the band is blank, so it stays as it was', contents: m.r.skip.contents, kept: true });
        continue;
      }
      if (to === m.now[f] || (m.base && to === m.base[f])) continue;
      m.status[f] = m.base && m.now[f] === m.base[f] ? 'file' : 'clash';
    }
  }

  // Did every row for a name change to the same new name? Then it is a rename everywhere.
  const renamed = new Set();
  for (const f of ['band', 'venue', 'festival', 'city']) {
    const groups = new Map();
    for (const m of matched) {
      const ref = m.base?.[f] ?? m.now[f]; if (!ref) continue;
      const k = keyOf(ref); if (!groups.has(k)) groups.set(k, { rows: [], stays: false });
      groups.get(k).rows.push(m);
    }
    for (const r of news) { const v = r.m || r.v; if (v[f] && groups.has(keyOf(v[f]))) groups.get(keyOf(v[f])).stays = true; }
    const idField = { band: 'bandId', venue: 'venueId', festival: 'festivalId', city: 'cityId' }[f];
    const candidates = [];
    for (const { rows, stays } of groups.values()) {
      const to = rows[0].r.v[f], id = rows[0].row[idField], from = rows[0].now[f];
      if (stays || !to || !id || !rows.every(m => m.status[f] && keyOf(m.r.v[f] || ' ') === keyOf(to) && m.row[idField] === id)) continue;
      if (from === UNKNOWN_VENUE || to === UNKNOWN_VENUE) continue;
      const name = commonest(rows.map(m => m.r.v[f]));
      const target = tx.find(STORE[f], name);
      candidates.push({ rows, id, from, name, target: target && target.rec.id !== id && target.via === 'name' ? target.rec : null });
    }
    // If A becomes B while B becomes C, B has to go first. If they swap, it can't be a rename: change each gig instead.
    const ordered = [], waiting = [...candidates];
    for (let i; (i = waiting.findIndex(c => !waiting.some(o => o !== c && o.id === c.target?.id))) >= 0;) ordered.push(...waiting.splice(i, 1));
    for (const { rows, id, from, name, target } of ordered) {
      const join = target && !ordered.some(o => o.id === target.id) ? target.name : null;
      const clash = rows.some(m => m.status[f] === 'clash');
      addItem({ kind: 'rename', store: STORE[f], field: f, recordId: id, clash, join, gigs: gigsUsing(tx.state, STORE[f], id).size, changes: [{ field: f, from, to: join || name }] });
      renamed.add(`${f}:${id}`);
      for (const m of rows) { delete m.status[f]; if (f === 'band') m.bandRenamed = true; m.changed = true; m.onlyRenamed ??= true; }
    }
    // What is left changes one gig at a time. A different spelling of the same name is not a change.
    for (const m of matched) if (m.status[f] && sameValue(tx, f, m.r.v[f], m.now[f])) delete m.status[f];
  }
  for (const m of matched) if (m.status.type && sameValue(tx, 'type', m.r.v.type, m.now.type)) delete m.status.type;
  plan.renamed = renamed;
  for (const m of matched) if (Object.keys(m.status).length) { m.changed = true; m.onlyRenamed = false; }

  const byGig = new Map();
  for (const m of matched) byGig.set(m.gig.id, [...(byGig.get(m.gig.id) || []), m]);
  for (const [gigId, rows] of byGig) {
    // Date, venue or festival: the gig moves, or some of its bands become a separate gig.
    const moves = new Map();
    for (const m of rows) {
      const s = m.status, fest = s.festival ? m.r.v.festival : m.now.festival;
      m.fields = ['date', 'festival'].filter(f => s[f]);
      if (s.venue && (!fest || !m.now.festival)) m.fields.push('venue');
      if (!m.fields.length) continue;
      const to = { date: s.date ? m.r.v.date : m.now.date, festival: fest, venue: s.venue ? m.r.v.venue : m.now.venue };
      const k = JSON.stringify([to.date, keyOf(fest || ' '), fest ? '' : keyOf(to.venue)]);
      if (!moves.has(k)) moves.set(k, { to, rows: [] });
      moves.get(k).rows.push(m);
    }
    for (const { to, rows: ms } of moves.values()) {
      const fields = [...new Set(ms.flatMap(m => m.fields))], whole = ms.length === rows.length;
      addItem({
        kind: 'move', gigId, group: whole ? null : (ms.forEach(m => { m.split = ms[0].set.id; }), ms[0].set.id), setIds: ms.map(m => m.set.id), to, whole, stages: Object.fromEntries(ms.map(m => [m.set.id, m.status.venue ? m.r.v.venue : ''])), clash: ms.some(m => m.fields.some(f => m.status[f] === 'clash')),
        where: { ...whereOf(ms[0].now), band: whole ? '' : ms.map(m => m.now.band).join(', ') }, bands: ms.map(m => m.now.band),
        changes: fields.map(f => ({ field: f, from: ms[0].now[f], to: f === 'venue' ? [...new Set(ms.map(m => m.r.v.venue))].join(', ') : to[f] }))
      });
    }
    // City and type: one change if the whole gig changed the same way.
    for (const f of ['city', 'type']) {
      const groups = new Map();
      for (const m of rows) if (m.status[f]) { const k = JSON.stringify([m.now[f], keyOf(m.r.v[f] || ' ')]); groups.set(k, [...(groups.get(k) || []), m]); }
      for (const ms of groups.values()) {
        const whole = ms.length === rows.length;
        for (const part of whole ? [ms] : ms.map(m => [m])) addItem({
          kind: 'cityType', gigId, setIds: part.map(m => m.set.id), field: f, clash: part.some(m => m.status[f] === 'clash'),
          where: { ...whereOf(part[0].now), band: whole ? '' : part[0].now.band }, changes: [{ field: f, from: part[0].now[f], to: part[0].r.v[f] }]
        });
      }
    }
    // Everything else belongs to one band at one gig.
    for (const m of rows) for (const f of ['band', 'venue', 'headliner', 'intl', 'shirt', 'notes'])
      if (m.status[f] && !(f === 'venue' && m.fields.includes('venue')))
        addItem({ kind: 'set', gigId, setIds: [m.set.id], field: f, clash: m.status[f] === 'clash', where: whereOf(m.now), changes: [{ field: f, from: m.now[f], to: m.r.v[f] }] });
  }
}

// ---------- genre, friends, ratings, gig notes, prices and setlists ----------
const VALUES = [...GIG_VALUES, ...SET_VALUES];
const wordFor = f => FIELD_LABEL[f].toLowerCase(), many = f => f === 'friends' || f === 'gigNotes';
const they = f => many(f) ? 'they are' : 'it is';
// The value for the records: a number for a rating, cents for a price.
const forRecord = (f, v) => !v ? null : f === 'gigRating' || f === 'rating' ? +v : f === 'price' ? Math.round(v * 100) : v;
const FIELD = { gigRating: 'rating', gigNotes: 'notes' };        // what a gig's own record calls it
const setGigValue = (tx, gigId, f, v) => setValue(tx, 'gigs', gigId, FIELD[f] || f, forRecord(f, v));
const tooEarly = (tx, f, v, date) => (f === 'gigRating' || f === 'rating') && v && date > tx.today;
const TOO_EARLY = 'a gig can only be rated from its date onwards';
// Two cells are the same if they name the same records, whatever the spelling, the order, or a rename since.
const friendKey = (tx, n) => tx.find('friends', n)?.rec.id || deletedFriend(tx.state, n)?.id || `new:${keyOf(n)}`;
const cellKey = (tx, f, v) => VALUES.includes(f) ? v || '' : f === 'friends' ? splitFriends(v).map(n => friendKey(tx, n)).sort().join('|') : v ? tx.find('genres', v)?.rec.id || `new:${keyOf(v)}` : '';
// For a file the app didn't export: what it says that the app doesn't. A blank cell says nothing.
const extraDifferences = (tx, v, row) => { const a = rowValues(row); return EXTRA_FIELDS.filter(f => v[f] && cellKey(tx, f, v[f]) !== cellKey(tx, f, a[f])).map(f => ({ field: f, from: a[f], to: v[f] })); };
const quoted = v => v ? `“${shorten(v)}”` : 'blank';

// One changed Genre cell changes the band, and one changed cell about the gig, such as Friends, changes the gig.
function compareExtras(tx, plan, file, matched, addItem) {
  const settle = (f, rows, title, make) => {
    const edits = rows.filter(m => !m.r.unusable[f] && cellKey(tx, f, m.r.v[f]) !== cellKey(tx, f, m.base ? m.base[f] : m.now[f]));
    if (!edits.length) return;
    if (new Set(edits.map(m => cellKey(tx, f, m.r.v[f]))).size > 1) {
      plan.skipped.push({ row: edits[0].r.n, reason: `the ${wordFor(f)} for ${title} ${many(f) ? 'are' : 'is'} different from row to row, so ${many(f) ? 'they stay' : 'it stays'} as before`, contents: edits.map(m => `Row ${m.r.n}: ${quoted(m.r.v[f])}`).join(' · '), kept: true });
      return;
    }
    const m = edits[0], now = cellKey(tx, f, m.nowValue ?? m.now[f]);
    if (cellKey(tx, f, m.r.v[f]) === now) return;
    if (tooEarly(tx, f, m.r.v[f], m.status.date ? m.r.v.date : m.now.date)) { plan.skipped.push({ row: m.r.n, reason: `${TOO_EARLY}, so the ${wordFor(f)} is left as before`, contents: m.r.v[f], kept: true }); return; }
    for (const e of edits) e.extra = true;
    addItem({ ...make(m), clash: !(m.base && cellKey(tx, f, m.base[f]) === now), changes: [{ field: f, from: m.nowValue ?? m.now[f], to: m.r.v[f] }] });
  };
  if (file.has.genre) {
    const bands = new Map();
    for (const m of matched) {
      if (m.r.bad.includes('band')) continue;
      // A row now naming a different band (in this import or an earlier one): its genre cell, if edited too, only fills in a blank.
      const hit = tx.find('bands', m.r.v.band)?.rec;
      if (m.status.band || (m.base && !m.bandRenamed && tx.find('bands', m.base.band)?.rec.id !== hit?.id)) {
        const to = m.r.v.genre, edited = to && cellKey(tx, 'genre', to) !== cellKey(tx, 'genre', m.base ? m.base.genre : m.now.genre);
        if (!edited) continue;
        if (hit?.genreId) {
          if (cellKey(tx, 'genre', to) !== hit.genreId) plan.skipped.push({ row: m.r.n, reason: `${hit.name} already has a genre, so it stays as it was`, contents: to, kept: true });
          continue;
        }
        if (m.status.band) {
          const item = plan.items.find(i => i.kind === 'set' && i.field === 'band' && i.setIds[0] === m.set.id);
          if (item) item.genre = to;
          continue;
        }
      }
      // The cell is about the band the row names. That may not be the set's band now, if it was changed in the app.
      const id = m.bandRenamed ? m.row.bandId : hit?.id;
      if (id) bands.set(id, [...(bands.get(id) || []), m]);
    }
    for (const [id, rows] of bands) {
      const band = tx.get('bands', id), nowValue = tx.get('genres', band.genreId)?.name || '';
      settle('genre', rows.map(m => Object.assign(m, { nowValue })), band.name, () => ({ kind: 'genre', bandId: id, where: { band: band.name }, gigs: gigsUsing(tx.state, 'bands', id).size }));
    }
    for (const m of matched) delete m.nowValue;
  }
  if (file.has.friends || GIG_VALUES.some(f => file.has[f])) {
    // Bands that split off into a gig of their own answer for that gig.
    const gigs = new Map();
    for (const m of matched) { const k = `${m.gig.id}|${m.split || ''}`; gigs.set(k, [...(gigs.get(k) || []), m]); }
    for (const rows of gigs.values()) {
      const w = whereOf(rows[0].now);
      for (const f of ['friends', ...GIG_VALUES]) if (file.has[f]) settle(f, rows, `${fmt(w.date)}, ${w.place}`, () => ({ kind: f === 'friends' ? f : 'gigValue', field: f, gigId: rows[0].gig.id, setIds: rows.map(m => m.set.id), where: { ...w, band: rows[0].split ? rows.map(m => m.now.band).join(', ') : '' } }));
    }
  }
  for (const f of SET_VALUES) if (file.has[f]) for (const m of matched) settle(f, [m], '', () => ({ kind: 'set', field: f, gigId: m.gig.id, setIds: [m.set.id], where: whereOf(m.now) }));
}

// New rows can fill in a genre for a band with none, or friends for a gig with none. Ratings, gig notes, prices and setlists
// go only on a new gig, or a new band at a gig. None of them ever changes what is already there.
function planFills(tx, plan) {
  const genres = new Map(), friends = new Map(), values = GIG_VALUES.map(() => new Map());
  const early = (r, f) => { const v = r.m || r.v; if (!tooEarly(tx, f, v[f], v.date)) return false; plan.skipped.push({ row: r.n, reason: `${TOO_EARLY}, so the ${wordFor(f)} is left blank`, contents: v[f], kept: true }); return true; };
  for (const r of plan.newRows) {
    const v = r.m || r.v, t = plan.newTargets.get(r), band = tx.find('bands', v.band)?.rec;
    if (v.genre && !band?.genreId) { const k = band?.id || keyOf(v.band); genres.set(k, [...(genres.get(k) || []), { r, v, name: band?.name || v.band, here: !!band }]); }
    if (v.friends && !(t.existing && rowsOf(tx.state).find(x => x.gigId === t.existing.gigId)?.friendIds.length)) { const k = t.existing?.gigId || t.group; friends.set(k, [...(friends.get(k) || []), { r, v, name: `${fmt(v.date)}, ${placeOf(v)}`, here: !!t.existing }]); }
    for (const [i, f] of GIG_VALUES.entries()) if (v[f] && !early(r, f)) {
      if (!t.existing) values[i].set(t.group, [...(values[i].get(t.group) || []), { r, v, name: `${fmt(v.date)}, ${placeOf(v)}` }]);
      else if (rowValues(rowsOf(tx.state).find(x => x.gigId === t.existing.gigId))[f] !== v[f]) plan.skipped.push({ row: r.n, reason: `this gig is already here, so its ${wordFor(f)} ${many(f) ? 'stay' : 'stays'} as before`, contents: shorten(v[f]), kept: true });
    }
    if (early(r, 'rating')) plan.earlyRows.add(r);
  }
  plan.fillRows = Object.fromEntries(['genre', 'friends', ...GIG_VALUES].map(f => [f, new Map()]));        // row -> what it fills in
  for (const [f, groups] of [['genre', genres], ['friends', friends], ...GIG_VALUES.map((f, i) => [f, values[i]])]) for (const list of groups.values()) {
    if (new Set(list.map(x => cellKey(tx, f, x.v[f]))).size > 1) {
      plan.skipped.push({ row: list[0].r.n, reason: `the ${wordFor(f)} for ${list[0].name} ${many(f) ? 'are' : 'is'} different from row to row, so ${they(f)} left blank`, contents: list.map(x => `Row ${x.r.n}: ${quoted(x.v[f])}`).join(' · '), kept: true });
      continue;
    }
    for (const x of list) plan.fillRows[f].set(x.r, x.v[f]);
    if (list[0].here) plan.fills.push({ row: list[0].r.n, name: list[0].name, field: f, to: list[0].v[f] });
  }
}
// Friends and genres that aren't on the lists yet, and deleted friends that would come back.
function findNewNames(tx, plan) {
  const seen = new Set();
  const add = (f, name) => {
    const store = STORE[f], k = `${store}:${keyOf(name)}`;
    if (!name || seen.has(k) || tx.find(store, name)) return;
    seen.add(k);
    plan.newNames.push({ field: f, name, back: f === 'friends' && !!deletedFriend(tx.state, name) });
  };
  for (const i of plan.items) { if (i.kind === 'genre') add('genre', i.changes[0].to); if (i.genre) add('genre', i.genre); if (i.kind === 'friends') splitFriends(i.changes[0].to).forEach(n => add('friends', n)); }
  for (const v of plan.fillRows.genre.values()) add('genre', v);
  for (const v of plan.fillRows.friends.values()) splitFriends(v).forEach(n => add('friends', n));
}

const commonest = list => { const n = new Map(); for (const x of list) n.set(x, (n.get(x) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1])[0][0]; };

// Which gig each new row belongs to: an existing gig with the same date and place, or a new one.
function gigTargets(tx, news, found, live) {
  const out = new Map(), byPlace = new Map(), byOrigin = new Map();
  const place = v => { const n = f => v[f] ? tx.find(STORE[f], v[f])?.rec.name || v[f] : ''; return `${v.date}|${v.festival ? 'f:' + keyOf(n('festival')) : 'v:' + keyOf(n('venue'))}`; };
  for (const r of rowsOf(tx.state)) { const k = place(rowValues(r)); if (!byPlace.has(k)) byPlace.set(k, r); }
  for (const [r, x] of found) if (x.set && live.has(x.set.id)) { const k = place(r.m || r.v); if (!byOrigin.has(k)) byOrigin.set(k, x.row); }
  const groups = new Map(), claimed = new Set(), joined = new Map();
  for (const pass of [true, false]) for (const r of news) {
    if (!!r.gigId !== pass) continue;
    const v = r.m || r.v, k = place(v), g = r.gigId && tx.get('gigs', r.gigId);
    // A row with a gig id the app knows goes to that gig, if it is still in the same place.
    if (g && !g.deletedAt) {
      const own = rowsOf(tx.state).find(x => x.gigId === g.id);
      if (own && place(rowValues(own)) === k) { out.set(r, { existing: { gigId: g.id, date: own.date, place: placeOf(own) } }); continue; }
    }
    const idKey = r.gigId && !g ? `${r.gigId}|${k}` : null;
    const hit = byPlace.get(k) || byOrigin.get(k);
    // Two gigs at one place on one day keep apart: only the first of the file's gigs joins the one already here.
    if (hit && (!idKey || !joined.has(hit.gigId) || joined.get(hit.gigId) === idKey)) {
      if (idKey) joined.set(hit.gigId, idKey);
      out.set(r, { existing: { gigId: hit.gigId, date: hit.date, place: placeOf(hit) } });
      continue;
    }
    let group = groups.get(idKey || k);
    if (!group) {
      group = { key: idKey || k, id: idKey && !claimed.has(r.gigId) ? r.gigId : null };
      if (group.id) claimed.add(group.id);
      groups.set(group.key, group);
      if (idKey && !groups.has(k)) groups.set(k, group);
    }
    out.set(r, { group });
  }
  return out;
}

function planShirts(tx, plan, file, addItem) {
  const st = tx.state, all = [...st.shirts.values()], matched = new Set();
  const live = all.filter(s => !s.deletedAt), goneNow = all.filter(s => s.deletedAt && !s.purged), purged = all.filter(s => s.purged);
  const loose = [], pairs = [], seen = new Set();
  for (const r of [...file.shirts, ...file.brokenShirts]) {
    const s = r.id && st.shirts.get(r.id);
    if (!s || seen.has(r.id)) { loose.push(seen.has(r.id) ? { ...r, id: '' } : r); if (r.id) seen.add(r.id); continue; }
    seen.add(r.id); matched.add(s.id);
    if (s.deletedAt) plan.deletedShirts.push({ row: r.n, v: s.purged ? r.v : shirtValues(st, s) }); else pairs.push({ r, s });
  }
  for (const { r, s } of pairs) {
    const now = shirtValues(st, s), base = file.copy?.shirts.get(s.id) || null;
    let changed = false;
    for (const f of SHIRT_FIELDS) {
      const to = r.v[f];
      if (r.bad.includes(f)) { if ((base || now)[f] !== to) plan.skipped.push({ row: r.n, sheet: 'Festival t-shirts', reason: `the ${f} can't be used, so it stays as it was`, contents: Object.values(r.v).filter(Boolean).join(' · '), kept: true }); continue; }
      if (to === now[f] || (base && to === base[f])) continue;
      if (f === 'festival') {
        const rename = plan.items.find(i => i.kind === 'rename' && i.store === 'festivals' && i.recordId === s.festivalId);
        if ((rename && keyOf(rename.changes[0].to) === keyOf(to)) || sameValue(tx, 'festival', to, now[f])) continue;
      }
      changed = true;
      addItem({ kind: 'shirt', shirtId: s.id, field: f, clash: !(base && now[f] === base[f]), shirt: now, changes: [{ field: f, from: now[f], to }] });
    }
    if (!changed) plan.shirtsHere++;
  }
  for (const r of loose) {
    if (r.bad.includes('festival')) { plan.skipped.push({ row: r.n, sheet: 'Festival t-shirts', reason: 'no festival', contents: Object.values(r.v).filter(Boolean).join(' · ') }); continue; }
    const old = tx.find('festivals', r.v.festival)?.rec.name;
    const keys = [shirtKey(r.v), old ? shirtKey({ ...r.v, festival: old }) : ''];
    const is = s => !matched.has(s.id) && ((s.origins || []).some(o => o === keys[0] || o === hash(keys[0])) || (!s.purged && keys.includes(shirtKey(shirtValues(st, s)))));
    const hit = live.find(is) || goneNow.find(is) || purged.find(is);
    if (!hit) { plan.newShirts.push({ row: r.n, id: r.id && !st.shirts.has(r.id) ? r.id : '', v: r.v }); continue; }
    matched.add(hit.id);
    if (hit.deletedAt) plan.deletedShirts.push({ row: r.n, v: r.v }); else plan.shirtsHere++;
  }
  if (file.isExport && file.hasShirtSheet && !plan.fresh) for (const s of live) {
    if (matched.has(s.id) || (file.copy && !file.copy.shirts.has(s.id))) continue;
    addItem({ kind: 'removeShirt', removed: true, shirtId: s.id, shirt: shirtValues(st, s), unsure: !file.copy, changes: [] });
  }
}

// New names that are one letter away from a name already in the app. The preview asks about each.
function findLookalikes(tx, plan, fresh) {
  if (fresh) return;
  const names = [];
  for (const n of plan.newNames) if (!n.back) names.push([n.field, n.name]);
  for (const n of plan.news) for (const f of NAMES) if (n.v[f]) names.push([f, n.v[f]]);
  for (const i of plan.items) for (const c of i.changes) if (NAMES.includes(c.field) && c.to) names.push([c.field, c.to, i.recordId]);
  for (const s of plan.newShirts) names.push(['festival', s.v.festival]);
  const seen = new Set(), used = {};
  for (const [f, name, own] of names) {
    const k = `${STORE[f]}:${keyOf(name)}`;
    if (seen.has(k)) continue; seen.add(k);
    if (tx.find(STORE[f], name) || name === UNKNOWN_VENUE) continue;
    used[f] ||= usedNames(tx.state, STORE[f]);
    const like = used[f].filter(r => r.id !== own && r.name !== UNKNOWN_VENUE && isSimilar(r.name, name) && !plan.renamed?.has(`${f}:${r.id}`));
    if (like.length) plan.similar.push({ key: k, field: f, name, match: like[0].name, matchId: like[0].id, use: false });
  }
}

export function planCounts(plan) {
  const plain = plan.items.filter(i => !i.removed);
  return {
    new: plan.news.length, here: plan.here.length, changed: plain.filter(i => !i.clash).length, clashes: plain.filter(i => i.clash).length,
    removed: plan.items.filter(i => i.removed).length, deleted: plan.deleted.length, skipped: plan.skipped.length, merged: plan.merged.length,
    different: plan.different.length, newShirts: plan.newShirts.length
  };
}
export const hasWork = plan => plan.fresh || plan.news.length > 0 || plan.newShirts.length > 0 || plan.items.some(i => i.apply);
export const makesChanges = plan => plan.items.some(i => i.apply);

// ---------- doing it ----------
export function applyPlan(state, plan, opts = {}) {
  const tx = new Tx(state, { ...opts, fresh: plan.fresh });
  const like = new Map(plan.similar.filter(s => s.use).map(s => [s.key, s.matchId]));
  const id = (f, name) => {
    if (!name) return null;
    const chosen = like.get(`${STORE[f]}:${keyOf(name)}`);
    return chosen && tx.get(STORE[f], chosen) ? chosen : tx.resolve(STORE[f], name);
  };
  const items = plan.items.filter(i => i.apply);
  const of = kind => items.filter(i => i.kind === kind);
  const friendIds = cell => splitFriends(cell).map(t => friendFor(tx, { id: like.get(`friends:${keyOf(t)}`), t }));

  for (const i of of('genre')) setGenre(tx, i.bandId, id('genre', i.changes[0].to));      // before any joins, so a join sees it
  for (const i of of('rename')) {
    if (!tx.get(i.store, i.recordId)) continue;
    const to = i.changes[0].to, chosen = like.get(`${i.store}:${keyOf(to)}`);
    renameRecord(tx, i.store, i.recordId, chosen ? tx.get(i.store, chosen)?.name || to : to);
  }
  for (const i of of('set')) {
    const s = tx.get('sets', i.setIds[0]), to = i.changes[0].to;
    if (!s) continue;
    const n = { ...s, updatedAt: tx.now };
    if (i.field === 'band') { n.bandId = id('band', to); if (i.genre && !tx.get('bands', n.bandId).genreId) setGenre(tx, n.bandId, id('genre', i.genre)); }
    if (i.field === 'venue') { if (tx.get('gigs', s.gigId).festivalId) n.venueId = id('venue', to); }
    if (i.field === 'headliner') n.headliner = to === 'Y';
    if (i.field === 'intl') n.intl = to === 'Y';
    if (i.field === 'shirt') n.shirt = to;
    if (i.field === 'notes') n.notes = to;
    tx.put('sets', n);
    if (SET_VALUES.includes(i.field)) setValue(tx, 'sets', s.id, i.field, forRecord(i.field, to));
  }
  for (const i of of('cityType')) {
    const to = i.changes[0].to, v = i.field === 'city' ? { cityId: id('city', to) } : { type: canonicalType(tx.base, to) };
    setCityAndType(tx, i.gigId, new Map(i.setIds.map(s => [s, v])));
  }
  for (const i of of('move')) moveSets(tx, i, id);
  for (const i of of('friends')) setGigFriends(tx, tx.get('sets', i.setIds[0])?.gigId || i.gigId, friendIds(i.changes[0].to));
  for (const i of of('gigValue')) setGigValue(tx, tx.get('sets', i.setIds[0])?.gigId || i.gigId, i.field, i.changes[0].to);
  deleteSets(tx, of('remove').flatMap(i => i.setIds));
  addRows(tx, plan, id, friendIds);

  for (const i of of('shirt')) {
    const s = tx.get('shirts', i.shirtId), to = i.changes[0].to;
    if (s) tx.put('shirts', { ...s, ...(i.field === 'festival' ? { festivalId: id('festival', to) } : { [i.field]: to }), updatedAt: tx.now });
  }
  for (const i of of('removeShirt')) deleteShirt(tx, i.shirtId);
  let seq = nextShirtSeq(tx);
  for (const s of plan.newShirts) tx.put('shirts', {
    id: s.id || tx.makeId(), seq: seq++, festivalId: id('festival', s.v.festival), year: s.v.year, type: s.v.type, description: s.v.description, origins: [shirtKey(s.v)], createdAt: tx.now, updatedAt: tx.now
  });
  return tx;
}

function moveSets(tx, item, id) {
  const gig = tx.get('gigs', item.gigId), { to } = item;
  const festivalId = to.festival ? id('festival', to.festival) : null;
  const venueId = festivalId ? null : id('venue', to.venue);
  const sets = item.setIds.map(s => tx.get('sets', s)).filter(s => s && !s.deletedAt);
  if (!sets.length) return;
  // Bands that split off take the friends with them. The gig they leave keeps its rating, notes, photos and price, so no money is counted twice.
  // The gig itself moves if all of its bands are moving. Bands the file doesn't know about go with it when every row in the file moved.
  const staying = tx.liveSetsOf(gig.id).filter(s => !item.setIds.includes(s.id));
  const whole = item.whole || !staying.length;
  const target = whole ? { ...gig } : { id: tx.makeId(), createdAt: tx.now, cityId: gig.cityId ?? null, type: gig.type || '', ...(gig.friendIds ? { friendIds: gig.friendIds } : {}) };
  const stage = s => (item.stages[s.id] && id('venue', item.stages[s.id])) || s.venueId || gig.venueId || tx.resolve('venues', UNKNOWN_VENUE);
  const moved = (whole ? tx.setsOf(gig.id).filter(s => !s.purged) : sets).map(s => {
    const n = { ...s, gigId: target.id, updatedAt: tx.now };
    if (festivalId) n.venueId = stage(s); else delete n.venueId;
    return n;
  });
  Object.assign(target, { date: to.date, festivalId, venueId, updatedAt: tx.now });
  tx.put('gigs', target);
  moved.forEach(s => tx.put('sets', s));
  if (!whole) { tx.touched.add(gig.id); setCityAndType(tx, gig.id, new Map()); setCityAndType(tx, target.id, new Map()); }
}

function addRows(tx, plan, id, friendIds) {
  const gigs = new Map(), wanted = new Map();
  for (const r of plan.newRows) {
    const v = r.m || r.v, t = plan.newTargets.get(r);
    // The preview's gig may have just moved or gone. Then the row starts a gig of its own.
    let gig = t.existing && tx.get('gigs', t.existing.gigId);
    if (gig && (gig.deletedAt || (moved(plan, gig.id) && !samePlace(tx, gig, v, id)))) gig = null;
    const key = t.existing ? `x${t.existing.gigId}` : t.group;
    if (!gig && gigs.has(key)) gig = tx.get('gigs', gigs.get(key));
    const festivalId = v.festival ? id('festival', v.festival) : null, venueId = id('venue', v.venue);
    if (!gig) {
      const own = t.group?.id && !tx.get('gigs', t.group.id) ? t.group.id : tx.makeId();
      gig = tx.put('gigs', { id: own, date: v.date, festivalId, venueId: festivalId ? null : venueId, cityId: null, type: '', createdAt: tx.now, updatedAt: tx.now });
    }
    gigs.set(key, gig.id);
    const set = {
      id: r.setId && !tx.get('sets', r.setId) ? r.setId : tx.makeId(), gigId: gig.id, seq: tx.addSeq(), bandId: id('band', v.band),
      headliner: v.headliner === 'Y', intl: v.intl === 'Y', shirt: v.shirt, notes: v.notes, origins: [originKey(v)], createdAt: tx.now, updatedAt: tx.now
    };
    if (gig.festivalId) set.venueId = venueId;
    tx.put('sets', set);
    for (const f of SET_VALUES) if (v[f] && !(f === 'rating' && plan.earlyRows.has(r))) setValue(tx, 'sets', set.id, f, forRecord(f, v[f]));
    for (const f of GIG_VALUES) if (plan.fillRows[f].has(r)) setGigValue(tx, gig.id, f, plan.fillRows[f].get(r));
    const genre = plan.fillRows.genre.get(r), who = plan.fillRows.friends.get(r), band = tx.get('bands', set.bandId);
    if (genre && !band.genreId) setGenre(tx, band.id, id('genre', genre));
    if (who && !friendsOf(tx.state, tx.get('gigs', gig.id)).length) setGigFriends(tx, gig.id, friendIds(who));
    if (!wanted.has(gig.id)) wanted.set(gig.id, new Map());
    wanted.get(gig.id).set(set.id, { cityId: v.city ? id('city', v.city) : null, type: plan.fresh ? v.type : canonicalType(tx.base, v.type) });
  }
  for (const [gigId, w] of wanted) setCityAndType(tx, gigId, w);
}
const moved = (plan, gigId) => plan.items.some(i => i.apply && i.kind === 'move' && i.gigId === gigId);
const samePlace = (tx, gig, v, id) => gig.date === v.date && (gig.festivalId ? gig.festivalId === (v.festival && id('festival', v.festival)) : !v.festival && gig.venueId === id('venue', v.venue));
