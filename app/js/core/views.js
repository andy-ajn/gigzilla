// What the pages show: filters, lists, stats and search. No screen code, so it can be checked against Gig Log.
import { keyOf, fmt, daysBetween, MONTHS, UNKNOWN_VENUE } from './names.js';
import { rowsOf, shirtsOf, liveFriends, genreList } from './model.js';
import { holds } from './values.js';
import { onNow } from './photos.js';
import { songList, songsOf, songMatches } from './songs.js';

export function group(rows, fn) {
  const m = new Map();
  for (const r of rows) { const k = fn(r); if (k === '' || k == null) continue; if (!m.has(k)) m.set(k, []); m.get(k).push(r); }
  return m;
}
export const uniq = (rows, f) => new Set(rows.map(r => r[f]).filter(Boolean)).size;
export const gigCount = rows => uniq(rows, 'gigId');
export const headCount = rows => rows.filter(r => r.headliner).length;
export const pastRows = (state, today) => rowsOf(state).filter(r => r.date < today);
export const futureRows = (state, today) => rowsOf(state).filter(r => r.date >= today);
export const placeOf = r => r.festival || r.venue;

const NAME = { bandId: 'band', venueId: 'venue', cityId: 'city', festivalId: 'festival', type: 'type' };
// Most common first, counted in gigs unless told otherwise.
export const top = (rows, field, counter = gigCount) => [...group(rows, r => r[field])]
  .map(([id, rs]) => ({ id, name: rs[0][NAME[field]], n: counter(rs), rows: rs })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));

// "Y" is a band T-shirt. "F" is a festival T-shirt, which belongs to that year's festival, as do those on the T-shirts list.
const editionKey = (name, year) => `${keyOf(name)}|${year}`;
export const edition = r => editionKey(placeOf(r), r.date.slice(0, 4));
export const festivalShirts = state => new Set([...rowsOf(state).filter(r => r.shirt === 'F').map(edition), ...shirtsOf(state).map(s => editionKey(s.festival, s.year))]);
// Every festival T-shirt: the list you keep (with ids), plus editions known only from an "F" on a band.
export function allFestivalShirts(state) {
  const items = shirtsOf(state).map(s => ({ ...s, text: [s.description, s.type && `(${s.type})`].filter(Boolean).join(' ') }));
  for (const r of rowsOf(state)) if (r.shirt === 'F') {
    const festival = placeOf(r), year = r.date.slice(0, 4);
    if (!items.some(i => keyOf(i.festival) === keyOf(festival) && i.year === year)) items.push({ id: null, festival, year, text: '' });
  }
  return items.sort((a, b) => b.year - a.year || a.festival.localeCompare(b.festival));
}

export const ROLES = [['head', 'Headliners'], ['intl', 'International'], ['local', 'Not international'], ['shirt', 'Band T-shirt'], ['festshirt', 'Festival T-shirt']];
// which: a genre's id, "metal" for all of them together, or "none".
export const inGenre = (r, which) => which === 'metal' ? r.metal : which === 'none' ? !r.genreId : r.genreId === which;
export const noFilters = () => ({ year: '', type: '', city: '', role: '', genre: '' });
export function filterRows(state, rows, f) {
  const shirts = f.role === 'festshirt' && festivalShirts(state);
  const role = shirts ? r => shirts.has(edition(r)) : { head: r => r.headliner, intl: r => r.intl, local: r => !r.intl, shirt: r => r.shirt === 'Y' }[f.role] || (() => true);
  return rows.filter(r => (!f.year || r.date.startsWith(f.year)) && (!f.type || r.type === f.type) && (!f.city || r.cityId === f.city) && (!f.genre || inGenre(r, f.genre)) && role(r));
}

export function totals(rows) {
  return { gigs: gigCount(rows), headlineSets: headCount(rows), bands: uniq(rows, 'bandId'), sets: rows.length, venues: uniq(rows, 'venueId'), festivals: uniq(rows, 'festivalId'), places: uniq(rows, 'cityId') };
}

// ---------- friends and genres ----------
// Rows for gigs that all of these friends (how: "and"), or any of them ("or"), were at. Others may have been there too.
export const withFriends = (rows, ids, how = 'and') => ids.length ? rows.filter(r => how === 'or' ? ids.some(id => r.friendIds.includes(id)) : ids.every(id => r.friendIds.includes(id))) : [];
// The two orders for the Bands and Friends lists. Lists arrive with the most gigs first, so only A to Z needs work.
export const SORTS = [['gigs', 'Most gigs'], ['name', 'A to Z']];
export const inOrder = (items, sort) => sort === 'name' ? [...items].sort((a, b) => a.name.localeCompare(b.name)) : items;
// Every friend on the list, with their number of gigs in these rows. Most gigs first.
export const friendCounts = (state, rows) => liveFriends(state).map(f => ({ id: f.id, name: f.name, n: gigCount(withFriends(rows, [f.id])) })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
// Gigs, bands and sets for all metal together, then each genre in use, then bands with no genre yet.
export function genreStats(state, rows) {
  const line = (id, name, metal = false) => { const rs = rows.filter(r => inGenre(r, id)); return { id, name, metal, gigs: gigCount(rs), bands: uniq(rs, 'bandId'), sets: rs.length }; };
  return [line('metal', 'Metal (all)'), ...genreList(state).map(g => line(g.id, g.name, g.metal)), line('none', 'No genre yet')].filter(x => x.sets);
}

// ---------- ratings and prices ----------
// Average and count for one band's rows. Bands that weren't rated don't count as zero.
export function averageRating(rows) {
  const rated = rows.filter(r => r.rating);
  return { n: rated.length, average: rated.length ? rated.reduce((sum, r) => sum + r.rating, 0) / rated.length : 0 };
}
// Best first. Equal averages go to the band rated more often, then A to Z.
export const topRatedBands = rows => [...group(rows, r => r.bandId)].map(([id, rs]) => ({ id, name: rs[0].band, ...averageRating(rs) })).filter(b => b.n)
  .sort((a, b) => b.average - a.average || b.n - a.n || a.name.localeCompare(b.name)).slice(0, 10);
// What tickets cost, in cents: the total, and each year newest first. Free gigs have a price; blank ones don't.
// bands: how many bands played at those gigs. A band counts every time it plays. They are counted in all, not rows, because a filter
// such as Headliners hides some of the bands but the price is for the whole gig. Each day of a festival is a gig with its own price.
export function spending(rows, all = rows) {
  const priced = [...group(rows, r => r.gigId).values()].map(rs => rs[0]).filter(r => r.price != null), sum = l => l.reduce((n, r) => n + r.price, 0);
  const lineUps = group(all, r => r.gigId);
  const years = [...group(priced, r => r.date.slice(0, 4))].map(([year, l]) => {
    const total = sum(l), bands = l.reduce((n, g) => n + lineUps.get(g.gigId).length, 0);
    return { year, total, gigs: l.length, bands, perBand: total / bands };
  });
  return { total: sum(priced), gigs: priced.length, years: years.sort((a, b) => b.year - a.year) };
}
// The gigs and bands that stand out on price. Each is null, or the winner with its amount in cents and how many others tie with it.
// A ticket is shared evenly between every band on the bill, as in the price per band. A free gig can't be the cheapest or the best
// value, but it does count in a band's average, as nothing. Ties go to the latest gig, or the first band A to Z.
export function priceRecords(rows, all = rows) {
  const lineUps = group(all, r => r.gigId);
  const gigs = [...group(rows, r => r.gigId)].filter(([, rs]) => rs[0].price != null).map(([id, rs]) => {
    const bill = lineUps.get(id), intl = bill.filter(r => r.intl).length;
    return { id, rows: bill, date: rs[0].date, price: rs[0].price, share: rs[0].price / bill.length, intl, perIntl: intl ? rs[0].price / intl : 0 };
  }).sort((a, b) => b.date.localeCompare(a.date));
  const shares = new Map(gigs.map(g => [g.id, g.share]));
  const bands = [...group(rows.filter(r => shares.has(r.gigId)), r => r.bandId)].map(([id, rs]) => {
    const spent = rs.reduce((n, r) => n + shares.get(r.gigId), 0);
    return { id, name: rs[0].band, gigs: gigCount(rs), spent, average: spent / rs.length };
  }).sort((a, b) => a.name.localeCompare(b.name));
  const pick = (items, field, best) => {
    const found = items.map(i => ({ ...i, amount: Math.round(i[field]) })).filter(i => i.amount > 0);
    if (!found.length) return null;
    const amount = found.reduce((m, i) => best(m, i.amount), found[0].amount), tied = found.filter(i => i.amount === amount);
    return { ...tied[0], ties: tied.length - 1 };
  };
  return { dearest: pick(gigs, 'price', Math.max), cheapest: pick(gigs, 'price', Math.min), dearestBand: pick(bands, 'average', Math.max), mostSpent: pick(bands, 'spent', Math.max), bestIntl: pick(gigs, 'perIntl', Math.min) };
}
// The gigs that get buttons at the top of Home. now is the phone's date and time.
export const gigsNow = (state, now) => [...group(rowsOf(state).filter(r => onNow(r.date, now)), r => r.gigId)].map(([id, rs]) => ({ id, rows: rs })).reverse();

// Newest first, with quiet years in between shown as 0.
export function perYear(rows, counter) {
  const years = group(rows, r => r.date.slice(0, 4)), out = [];
  for (let y = +rows.at(-1).date.slice(0, 4); y >= +rows[0].date.slice(0, 4); y--) { const rs = years.get(String(y)); out.push({ id: rs ? String(y) : null, name: String(y), n: rs ? counter(rs) : 0 }); }
  return out;
}

export function search(rows, future, typed, state) {
  const q = typed.replace(/\s+/g, ' ').toLowerCase().trim();
  if (!q) return null;
  const names = f => top(rows, f).filter(i => i.name.toLowerCase().includes(q));
  const inUse = new Set([...rows, ...future].map(r => r.genreId)), has = i => i.name.toLowerCase().includes(q);
  return {
    friends: friendCounts(state, rows).filter(has),
    genres: genreList(state).filter(g => inUse.has(g.id)).filter(has).map(g => ({ id: g.id, name: g.name, n: gigCount(rows.filter(r => r.genreId === g.id)) })),
    bands: names('bandId'), venues: names('venueId'), festivals: names('festivalId'), cities: names('cityId'),
    songs: songList(rows).filter(s => songMatches(s, q)),
    // A setlist counts here only for words that aren't in one of its songs, because those are listed under Songs.
    other: rows.filter(r => holds(r.notes, q) || holds(r.gigNotes, q) || holds(fmt(r.date), q) || (holds(r.setlist, q) && !songsOf(r).some(s => songMatches(s, q)))),
    upcoming: future.filter(r => [r.band, r.venue, r.city, r.festival, r.notes, r.gigNotes, r.setlist, fmt(r.date)].some(v => holds(v, q)))
  };
}

// Bands often on the same non-festival bill as this one.
export function sameBill(rows, bandId) {
  const gigs = new Set(rows.filter(r => r.bandId === bandId).map(r => r.gigId));
  return top(rows.filter(r => gigs.has(r.gigId) && r.bandId !== bandId && !r.festivalId), 'bandId').filter(m => m.n > 1).slice(0, 8);
}

export function stats(rows) {
  const bands = [...group(rows, r => r.bandId)], name = rs => rs[0].band;
  const dates = [...new Set(rows.map(r => r.date))];
  let run = 1, streak = { n: 1, end: dates[0] };
  dates.slice(1).forEach((d, i) => { run = daysBetween(dates[i], d) === 1 ? run + 1 : 1; if (run > streak.n) streak = { n: run, end: d }; });
  const seen = new Set(), fresh = new Map(), milestones = [];
  for (const r of rows) {
    const y = r.date.slice(0, 4); if (!fresh.has(y)) fresh.set(y, 0);
    if (!seen.has(r.bandId)) {
      seen.add(r.bandId); fresh.set(y, fresh.get(y) + 1);
      if (seen.size === 1 || seen.size % 100 === 0) milestones.push({ id: r.bandId, name: r.band, date: r.date, n: seen.size });
    }
  }
  const by = (names, fn) => names.map((n, i) => ({ name: n, n: dates.filter(d => fn(d) === i).length }));
  return {
    once: Math.round(100 * bands.filter(([, rs]) => gigCount(rs) === 1).length / bands.length),
    international: Math.round(100 * rows.filter(r => r.intl).length / rows.length),
    bandsPerShow: (rows.length / gigCount(rows)).toFixed(1),
    venues: top(rows.filter(r => !r.festivalId), 'venueId').filter(v => v.name !== UNKNOWN_VENUE).slice(0, 10),
    festivals: top(rows, 'festivalId', rs => uniq(rs, 'date')).slice(0, 10),
    types: top(rows, 'type'),
    biggest: [...group(rows, r => r.gigId)].map(([id, rs]) => ({ id, name: `${placeOf(rs[0])}, ${fmt(rs[0].date)}`, n: rs.length })).sort((a, b) => b.n - a.n).slice(0, 5),
    risers: bands.map(([id, rs]) => {
      const support = rs.find(r => !r.headliner && !r.festivalId), head = support && rs.find(r => r.headliner && r.date > support.date);
      return head && { id, name: name(rs), from: support.date, to: head.date };
    }).filter(Boolean),
    spans: bands.map(([id, rs]) => ({ id, name: name(rs), n: daysBetween(rs[0].date, rs.at(-1).date), from: rs[0].date, to: rs.at(-1).date })).filter(x => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 8),
    newBands: [...fresh].reverse().map(([year, n]) => ({ id: year, name: year, n })),
    milestones: milestones.reverse(),
    months: by(MONTHS, d => d.slice(5, 7) - 1),
    weekdays: by(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], d => new Date(d + 'T00:00:00Z').getUTCDay()),
    streak, gaps: dates.slice(1).map((d, i) => ({ from: dates[i], to: d, n: daysBetween(dates[i], d) })).sort((a, b) => b.n - a.n).slice(0, 3)
  };
}

// Things worth a look. None of them are errors for certain.
export function dataCheck(state, today) {
  const all = rowsOf(state), rows = pastRows(state, today), gigs = [...group(rows, r => r.gigId)];
  return {
    headliners: all.some(r => r.headliner) ? gigs.map(([id, rs]) => ({ id, rows: rs, n: headCount(rs) })).filter(x => x.n !== 1).reverse() : [],
    twoCities: [...group(all, r => r.venueId)].map(([id, rs]) => ({ id, name: rs[0].venue, cities: [...new Set(rs.map(r => r.city).filter(Boolean))] }))
      .filter(x => x.cities.length > 1 && x.name !== UNKNOWN_VENUE).sort((a, b) => a.name.localeCompare(b.name)),
    mixedDays: [...group(all, r => r.date)].map(([date, rs]) => ({ date, gigs: [...group(rs, r => r.gigId)].map(([id, x]) => ({ id, name: placeOf(x[0]), festival: !!x[0].festivalId })) }))
      .filter(d => d.gigs.length > 1 && d.gigs.some(g => g.festival) && d.gigs.some(g => !g.festival)).reverse()
  };
}
