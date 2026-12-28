// A file of past gigs for a friend, and working out which gigs two people were both at. Nothing here changes any records.
import { keyOf, text, UNKNOWN_VENUE } from './names.js';
import { rowsOf } from './model.js';
import { group } from './views.js';
import { checkCode } from './backup.js';
import { packGig, tidy } from './share.js';

// Version 1 had only the date, place, city and band names, so it can be compared but its gigs can't be added.
const FORMAT = 'gig-diary-friend-file', VERSION = 2, MAX_FILE = 2e7;
export class CompareProblem extends Error {}
const NOT_ONE = 'This isn\'t a file made with Make a file for a friend. A spreadsheet or a backup can\'t be used here.';
const DAMAGED = 'This file is damaged or incomplete. Ask your friend to make it again.';
const NEWER = 'This file was made by a newer version of the app. Close and reopen this app to update it, then try again.';

const pastGigs = (state, today) => [...group(rowsOf(state).filter(r => r.date < today), r => r.gigId).values()];
// Past gigs only. Each is packed as it is for a link, with the ticket price and who came. The person making the file
// was at all of them, so their name goes on every gig.
export async function friendFile(state, { from, today, about = 'Open this file in the app, on the Sharing page.' }) {
  const me = text(from); if (!me) throw new Error('A friend\'s file needs a name');
  const sets = group([...state.sets.values()], s => s.gigId);
  const gigs = pastGigs(state, today).map(([{ gigId }]) => {
    const g = packGig(state, gigId, { extras: ['price', 'friends'], sets: sets.get(gigId) }), who = g.w || [];
    return { ...g, w: who.some(n => keyOf(n) === keyOf(me)) ? who : [...who, me] };
  });
  const data = { from: me, gigs };
  return JSON.stringify({ about, format: FORMAT, version: VERSION, check: await checkCode(JSON.stringify(data)), data });
}
// Gives { from, gigs: [{ date, place, city, bands, full }] }. full is the whole gig, checked, or null in a version 1 file.
export async function readFriendFile(file) {
  if (file.size > MAX_FILE) throw new CompareProblem(NOT_ONE);
  const s = (await file.text()).replace(/^\uFEFF/, '');
  if (!s.slice(0, 1000).includes(FORMAT)) throw new CompareProblem(NOT_ONE);
  let f; try { f = JSON.parse(s); } catch { throw new CompareProblem(DAMAGED); }
  if (f?.format !== FORMAT) throw new CompareProblem(NOT_ONE);
  if (Number.isInteger(f.version) && f.version > VERSION) throw new CompareProblem(NEWER);
  const d = f.data, str = v => typeof v === 'string';
  if (!d || !str(d.from) || !Array.isArray(d.gigs) || await checkCode(JSON.stringify(d)) !== f.check) throw new CompareProblem(DAMAGED);
  if (f.version === 1) {
    if (!d.gigs.every(g => g && /^\d{4}-\d\d-\d\d$/.test(g.date) && str(g.place) && str(g.city) && Array.isArray(g.bands) && g.bands.every(str))) throw new CompareProblem(DAMAGED);
    return { from: d.from, gigs: d.gigs.map(({ date, place, city, bands }) => ({ date, place, city, bands, full: null })) };
  }
  const from = text(d.from).replace(/,/g, ''); if (!from || from.length > 500) throw new CompareProblem(DAMAGED);
  try {
    return { from, gigs: d.gigs.map(x => { const g = tidy(x); return { date: g.date, place: g.festival || g.venue, city: g.city, bands: [...new Set(g.bands.map(b => b.name))], full: g }; }) };
  } catch { throw new CompareProblem(DAMAGED); }
}

const namesOf = (state, store, id) => { const r = state[store].get(id); return r ? [r.name, ...(r.oldNames || [])].map(keyOf) : []; };
// Pairs their gigs with mine. The two match if one came from the other, or they were on the same day at the same place, or
// on the same day with a band in common. Names I used to have for something count too. Each gig is only matched once.
export function matchUp(state, file, today) {
  const names = (store, id) => namesOf(state, store, id);
  const mine = pastGigs(state, today).map(rs => ({
    id: rs[0].gigId, date: rs[0].date, place: rs[0].festival || rs[0].venue, bands: [...new Set(rs.map(r => r.band))], taken: false,
    places: rs[0].festival ? names('festivals', rs[0].festivalId) : rs[0].venue === UNKNOWN_VENUE ? [] : names('venues', rs[0].venueId), keys: new Set(rs.flatMap(r => names('bands', r.bandId)))
  }));
  const byDay = group(mine, g => g.date), theirs = file.gigs.map((g, i) => ({ ...g, i, mine: null }));
  const take = (g, m) => { if (m) { m.taken = true; g.mine = m; } };
  const match = test => { for (const g of theirs) if (!g.mine) take(g, (byDay.get(g.date) || []).find(x => !x.taken && test(x, g))); };
  const codes = new Map(mine.flatMap(m => [m.id, state.gigs.get(m.id).sharedId].filter(Boolean).map(c => [c, m])));
  for (const g of theirs) { const m = g.full?.id && codes.get(g.full.id); if (m && !m.taken) take(g, m); }
  match((m, g) => m.places.includes(keyOf(g.place)));
  match((m, g) => g.bands.some(b => m.keys.has(keyOf(b))));
  return { mine, theirs };
}

export function compare(state, file, today) {
  const { mine, theirs } = matchUp(state, file, today);
  const latest = (a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0;
  const both = theirs.filter(g => g.mine).map(g => ({ id: g.mine.id, date: g.mine.date, place: g.mine.place, bands: g.mine.bands })).sort(latest);
  // Bands both have seen, whether or not it was on the same night.
  const seen = new Map();
  for (const g of file.gigs) for (const k of new Set(g.bands.map(keyOf))) seen.set(k, (seen.get(k) || 0) + 1);
  const bands = [...group(rowsOf(state).filter(r => r.date < today), r => r.bandId)].map(([id, rs]) => ({ id, name: rs[0].band, n: new Set(rs.map(r => r.gigId)).size, theirs: [...new Set(namesOf(state, 'bands', id))].reduce((n, k) => n + (seen.get(k) || 0), 0) }))
    .filter(b => b.theirs).sort((a, b) => a.name.localeCompare(b.name));
  return { from: file.from, both, bands, onlyThem: theirs.filter(g => !g.mine).map(({ date, place, city, bands: b }) => ({ date, place, city, bands: b })).sort(latest), onlyMe: mine.filter(g => !g.taken).length };
}
