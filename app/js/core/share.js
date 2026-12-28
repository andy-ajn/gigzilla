// Sending one gig as a link, and reading one that arrives. The whole gig is inside the link, so no server is needed.
// See docs/decisions/0007-sharing-links.md.
import { text, keyOf, UNKNOWN_VENUE } from './names.js';
import { prose, tooLong, isRating, parseLink } from './values.js';
import { friendsOf, venueIdOf, cityIdOf, typeOf, newGigForm, newBand } from './model.js';
import { checkCode } from './backup.js';

export const LINK_VERSION = 1, MAX_LINK = 8000;
const MAX_IN = 200000, MAX_UNPACKED = 2e6, MAX_BANDS = 500, MAX_NAME = 500;
export class ShareProblem extends Error {}
export const LINK_DAMAGED = 'This link is damaged or cut short. Ask for it to be sent again.';
export const LINK_NEWER = 'This link was made by a newer version of the app. Close and reopen this app to update it, then try again.';
export const NOT_A_LINK = 'That isn\'t a gig link from this app. Copy the whole link and try again.';

// The extras that are left out unless ticked, as they are named on screen.
export const EXTRAS = [['ratings', 'My ratings'], ['notes', 'My notes'], ['price', 'Ticket price'], ['friends', 'Who came'], ['setlists', 'Typed setlists']];

// ---------- packing ----------
// What will be sent, and nothing else: the preview is drawn from this. Short names keep the link short.
// i: a hidden code for this gig. d: date. f or v: festival or venue. c: city. t: type. x: who it is from. b: bands.
// On a band, n: name. s: stage. h: headliner. o: from overseas. l: setlist link. c and t: only if different from the gig's.
// Extras: r: rating, m: notes, p: price in cents, w: who came. On a band, r: rating, m: notes, q: typed setlist.
// sets: this gig's own, if they have already been found.
export function packGig(state, gigId, { extras = [], from = '', sets = state.sets.values() } = {}) {
  const gig = state.gigs.get(gigId);
  if (!gig || gig.deletedAt) return null;
  const has = x => extras.includes(x), name = (store, id) => state[store].get(id)?.name || '', add = (o, k, v) => { if (v != null && v !== '' && v !== false) o[k] = v === true ? 1 : v; };
  const g = { i: gig.sharedId || gig.id, d: gig.date }, city = name('cities', gig.cityId);
  add(g, 'f', name('festivals', gig.festivalId)); if (!gig.festivalId) add(g, 'v', name('venues', gig.venueId));
  add(g, 'c', city); add(g, 't', gig.type); add(g, 'x', text(from));
  if (has('ratings')) add(g, 'r', gig.rating);
  if (has('notes')) add(g, 'm', gig.notes);
  if (has('price')) add(g, 'p', gig.price);
  if (has('friends')) { const w = friendsOf(state, gig).map(f => f.name); if (w.length) g.w = w; }
  g.b = [...sets].filter(s => s.gigId === gigId && !s.deletedAt).sort((a, b) => a.seq - b.seq).map(s => {
    const b = { n: name('bands', s.bandId) }, stage = gig.festivalId ? name('venues', venueIdOf(gig, s)) : '', bandCity = name('cities', cityIdOf(gig, s)), type = typeOf(gig, s);
    if (stage !== UNKNOWN_VENUE) add(b, 's', stage);
    add(b, 'h', !!s.headliner); add(b, 'o', !!s.intl); add(b, 'l', s.link);
    if (bandCity !== city) b.c = bandCity;
    if (type !== (gig.type || '')) b.t = type;
    if (has('ratings')) add(b, 'r', s.rating);
    if (has('notes')) add(b, 'm', s.notes);
    if (has('setlists')) add(b, 'q', s.setlist);
    return b;
  });
  return g;
}
// Which extras this gig has anything for.
export function extrasFor(state, gigId) {
  const g = packGig(state, gigId, { extras: EXTRAS.map(([k]) => k) }), any = k => g.b.some(b => b[k]);
  return EXTRAS.filter(([k]) => ({ ratings: g.r || any('r'), notes: g.m || any('m'), price: g.p != null, friends: g.w, setlists: any('q') })[k]);
}

const squeeze = async (bytes, how) => {
  const reader = new Blob([bytes]).stream().pipeThrough(how).getReader(), out = [];
  for (let size = 0; ;) {
    const { done, value } = await reader.read(); if (done) break;
    size += value.length; if (size > MAX_UNPACKED) { reader.cancel().catch(() => {}); throw new ShareProblem(LINK_DAMAGED); }
    out.push(value);
  }
  return new Uint8Array(await new Blob(out).arrayBuffer());
};
const toText = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 9000) s += String.fromCharCode(...bytes.subarray(i, i + 9000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const toBytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

// The part of the link that holds the gig: version, a check code, then the gig.
export async function gigCode(g) {
  const data = toText(await squeeze(new TextEncoder().encode(JSON.stringify(g)), new CompressionStream('deflate-raw')));
  return `${LINK_VERSION}.${(await checkCode(data)).slice(0, 8)}.${data}`;
}
export const linkFor = (base, code) => `${base}#/shared/${code}`;
// The ticked extras to leave out when a link is too long: just one if that is enough, or else every one that adds to it.
export async function tooLongBecause(state, gigId, { extras, from, base }) {
  const size = async list => linkFor(base, await gigCode(packGig(state, gigId, { extras: list, from }))).length;
  if (await size(extras) <= MAX_LINK) return null;
  const less = [];
  for (const x of extras) less.push([x, await size(extras.filter(y => y !== x))]);
  less.sort((a, b) => a[1] - b[1]);
  if (!less.length || less[0][1] <= MAX_LINK) return less.slice(0, 1).map(([x]) => x);
  const out = [];
  for (const [x] of less) { out.push(x); if (await size(extras.filter(y => !out.includes(y))) <= MAX_LINK) return out; }
  return [];                              // too long even with no extras
}

// ---------- reading ----------
// Finds the gig in anything pasted, such as a whole message with the link in it.
export function codeIn(pasted) {
  const m = String(pasted ?? '').match(/#\/shared\/([\w.-]+)/);
  if (!m) throw new ShareProblem(NOT_A_LINK);
  return m[1].replace(/\.+$/, '');          // a full stop after the link isn't part of it
}
const isDay = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && d >= '1900' && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);

// Reads the code from a link. It came from outside, so every value is checked, and only the ones above are kept.
export async function readCode(code) {
  const m = String(code).match(/^(\d{1,4})\.(.*)$/s);
  if (m && +m[1] > LINK_VERSION) throw new ShareProblem(LINK_NEWER);
  if (typeof DecompressionStream === 'undefined') throw new ShareProblem('This browser is too old to open gig links. Update the phone\'s software, then try again.');
  const [, check, data] = (m && +m[1] === LINK_VERSION && m[2].match(/^([0-9a-f]{8})\.([\w-]+)$/)) || [];
  if (!data || data.length > MAX_IN || (await checkCode(data)).slice(0, 8) !== check) throw new ShareProblem(LINK_DAMAGED);
  try {
    return tidy(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await squeeze(toBytes(data), new DecompressionStream('deflate-raw')))));
  } catch { throw new ShareProblem(LINK_DAMAGED); }
}
// Checks one gig from a link or a friend's file. Throws if anything about it is wrong.
export function tidy(g) {
  const bad = () => { throw new ShareProblem(LINK_DAMAGED); };
  const name = v => { if (v == null) return ''; if (typeof v !== 'string' || v.length > MAX_NAME) bad(); return text(prose(v)); };
  const long = v => { if (v == null) return ''; if (typeof v !== 'string' || tooLong(v)) bad(); return prose(v); };
  const rating = v => { if (v == null) return 0; if (!isRating(v)) bad(); return v; };
  if (!g || typeof g !== 'object' || !isDay(g.d) || !Array.isArray(g.b) || !g.b.length || g.b.length > MAX_BANDS) bad();
  const out = { id: name(g.i), date: g.d, festival: name(g.f), venue: name(g.v), city: name(g.c), type: name(g.t), from: name(g.x).replace(/,/g, ''), rating: rating(g.r), notes: long(g.m), price: null, friends: [], badLinks: 0 };
  if (!!out.festival === !!out.venue) bad();
  if (g.p != null) { if (!Number.isInteger(g.p) || g.p < 0 || g.p > 1e9) bad(); out.price = g.p; }
  if (g.w != null) { if (!Array.isArray(g.w) || g.w.length > MAX_BANDS) bad(); out.friends = g.w.map(n => name(n).replace(/,/g, '')).filter(Boolean); }
  out.bands = g.b.map(b => {
    if (!b || typeof b !== 'object' || !name(b.n)) bad();
    const link = b.l == null ? '' : parseLink(b.l) || '';
    if (b.l && !link) out.badLinks++;
    return { name: name(b.n), stage: name(b.s), headliner: !!b.h, intl: !!b.o, link, setlist: long(b.q), rating: rating(b.r), notes: long(b.m), ...(b.c != null ? { city: name(b.c) } : {}), ...(b.t != null ? { type: name(b.t) } : {}) };
  });
  return out;
}

// ---------- adding ----------
const field = t => ({ t, o: '', id: null });
// The Add a gig form, filled in. The sender's ratings, notes, price and friends stay out: those are for the reader's own.
export function formFrom(g) {
  const form = newGigForm();
  return { ...form, date: g.date, where: g.festival ? 'festival' : 'venue', festival: field(g.festival), venue: field(g.venue), city: field(g.city), type: g.type,
    bands: g.bands.map(b => ({ ...newBand(), name: field(b.name), stage: field(b.stage), headliner: b.headliner, intl: b.intl, setlist: b.setlist, link: b.link, ...('city' in b ? { ownCity: field(b.city) } : {}), ...('type' in b ? { ownType: b.type } : {}) })) };
}
const keysOf = r => r ? [r.name, ...(r.oldNames || [])].map(keyOf) : [];
const liveOn = (state, date) => [...state.gigs.values()].filter(g => g.date === date && !g.deletedAt);
// The gig already here, if there is one: this same gig from an earlier link, or one at the same place that day.
// choices: the answers to "Did you mean...?", as in saveGig.
export function alreadyHere(state, g, choices = {}) {
  const store = g.festival ? 'festivals' : 'venues', key = keyOf(g.festival || g.venue), chosen = choices[`${store}:${key}`];
  const same = x => (g.id && (x.sharedId === g.id || x.id === g.id)) || (chosen && chosen !== 'new' && [x.festivalId, x.venueId].includes(chosen)) ||
    [state.festivals.get(x.festivalId), state.venues.get(x.venueId)].some(r => r && r.name !== UNKNOWN_VENUE && (chosen === 'new' ? [keyOf(r.name)] : keysOf(r)).includes(key));
  // The hidden code counts even if the date has since been corrected here.
  return [...state.gigs.values()].find(x => !x.deletedAt && g.id && (x.sharedId === g.id || x.id === g.id)) || liveOn(state, g.date).find(same) || null;
}
// Another gig that day with one of the same bands: perhaps the same one, with its place written differently.
export function maybeHere(state, g) {
  const keys = new Set(g.bands.map(b => keyOf(b.name))), ids = new Set(liveOn(state, g.date).map(x => x.id));
  const set = [...state.sets.values()].find(s => ids.has(s.gigId) && !s.deletedAt && keysOf(state.bands.get(s.bandId)).some(k => keys.has(k)));
  return set ? state.gigs.get(set.gigId) : null;
}
