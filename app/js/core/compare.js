// A file of past gigs for a friend, and working out which gigs two people were both at. Nothing here changes any records.
import { keyOf, text, UNKNOWN_VENUE } from './names.js';
import { rowsOf } from './model.js';
import { group } from './views.js';
import { checkCode } from './backup.js';

const FORMAT = 'gig-diary-friend-file', VERSION = 1, MAX_FILE = 2e7;
export class CompareProblem extends Error {}
const NOT_ONE = 'This isn\'t a file made with Make a file for a friend. A spreadsheet or a backup can\'t be used here.';
const DAMAGED = 'This file is damaged or incomplete. Ask your friend to make it again.';
const NEWER = 'This file was made by a newer version of the app. Close and reopen this app to update it, then try again.';

const pastGigs = (state, today) => [...group(rowsOf(state).filter(r => r.date < today), r => r.gigId).values()];
// Past gigs only, and only the date, place, city and bands of each.
export async function friendFile(state, { from = '', today, about = 'Open this file in the app, on the Sharing page.' }) {
  const data = { from: text(from), gigs: pastGigs(state, today).map(rs => ({ date: rs[0].date, place: rs[0].festival || rs[0].venue, city: rs[0].city, bands: [...new Set(rs.map(r => r.band))] })) };
  return JSON.stringify({ about, format: FORMAT, version: VERSION, check: await checkCode(JSON.stringify(data)), data });
}
export async function readFriendFile(file) {
  if (file.size > MAX_FILE) throw new CompareProblem(NOT_ONE);
  const s = (await file.text()).replace(/^\uFEFF/, '');
  if (!s.slice(0, 1000).includes(FORMAT)) throw new CompareProblem(NOT_ONE);
  let f; try { f = JSON.parse(s); } catch { throw new CompareProblem(DAMAGED); }
  if (f?.format !== FORMAT) throw new CompareProblem(NOT_ONE);
  if (Number.isInteger(f.version) && f.version > VERSION) throw new CompareProblem(NEWER);
  const d = f.data, str = v => typeof v === 'string';
  if (!d || !str(d.from) || !Array.isArray(d.gigs) || await checkCode(JSON.stringify(d)) !== f.check) throw new CompareProblem(DAMAGED);
  if (!d.gigs.every(g => g && /^\d{4}-\d\d-\d\d$/.test(g.date) && str(g.place) && str(g.city) && Array.isArray(g.bands) && g.bands.every(str))) throw new CompareProblem(DAMAGED);
  return d;
}

// The two match if they were on the same day at the same place, or on the same day with a band in common.
// Names I used to have for something count too. Each gig is only matched once.
export function compare(state, file, today) {
  const names = (store, id) => { const r = state[store].get(id); return r ? [r.name, ...(r.oldNames || [])].map(keyOf) : []; };
  const mine = pastGigs(state, today).map(rs => ({
    id: rs[0].gigId, date: rs[0].date, place: rs[0].festival || rs[0].venue, bands: [...new Set(rs.map(r => r.band))], taken: false,
    places: rs[0].festival ? names('festivals', rs[0].festivalId) : rs[0].venue === UNKNOWN_VENUE ? [] : names('venues', rs[0].venueId), keys: new Set(rs.flatMap(r => names('bands', r.bandId)))
  }));
  const byDay = group(mine, g => g.date), theirs = file.gigs.map(g => ({ ...g, mine: null }));
  const match = test => { for (const g of theirs) if (!g.mine) { const m = (byDay.get(g.date) || []).find(x => !x.taken && test(x, g)); if (m) { m.taken = true; g.mine = m; } } };
  match((m, g) => m.places.includes(keyOf(g.place)));
  match((m, g) => g.bands.some(b => m.keys.has(keyOf(b))));

  const latest = (a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0;
  const both = theirs.filter(g => g.mine).map(g => ({ id: g.mine.id, date: g.date, place: g.mine.place, bands: g.mine.bands })).sort(latest);
  // Bands both have seen, whether or not it was on the same night.
  const seen = new Map();
  for (const g of file.gigs) for (const k of new Set(g.bands.map(keyOf))) seen.set(k, (seen.get(k) || 0) + 1);
  const bands = [...group(rowsOf(state).filter(r => r.date < today), r => r.bandId)].map(([id, rs]) => ({ id, name: rs[0].band, n: new Set(rs.map(r => r.gigId)).size, theirs: [...new Set(names('bands', id))].reduce((n, k) => n + (seen.get(k) || 0), 0) }))
    .filter(b => b.theirs).sort((a, b) => a.name.localeCompare(b.name));
  return { from: file.from, both, bands, onlyThem: theirs.filter(g => !g.mine).map(({ date, place, city, bands: b }) => ({ date, place, city, bands: b })).sort(latest), onlyMe: mine.filter(g => !g.taken).length };
}
