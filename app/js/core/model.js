// The records and the rules for changing them. No screen or storage code here.
//
// A Tx is a set of changes worked out in memory. Nothing in the app's state changes until the
// storage layer has saved the whole Tx, so every change either happens completely or not at all.
import { keyOf, text, UNKNOWN_VENUE, newId, isSimilar, daysBetween, hash, todayIso } from './names.js';
import { startingGenres, sortGenres, MAX_METAL } from './genres.js';
import { prose, tooLong, MAX_TEXT, isRating, tapStar, parsePrice, priceText, parseLink } from './values.js';
import { isKind, photosOf } from './photos.js';

export const RECORDS = ['gigs', 'sets', 'bands', 'venues', 'festivals', 'cities', 'shirts', 'friends', 'genres', 'photos'];
export const NAMED = ['bands', 'venues', 'festivals', 'cities'];
export const KEEP_DELETED_DAYS = 30;

// What has changed since the last backup. Photos are counted apart, because a backup can be made without them.
export const noChanges = () => ({ gigs: [], bands: [], other: false, since: null, photos: [], photosOther: false, photosSince: null });
export const newMeta = () => ({ rev: 0, records: 0, changes: noChanges(), lastBackup: null, snoozeUntil: null });

export function emptyState() {
  const s = { meta: newMeta(), reports: [] };
  for (const r of RECORDS) s[r] = new Map();
  return s;
}
// What a new app holds: nothing, except the starting genre list.
export function newState(now = new Date().toISOString()) {
  const s = emptyState();
  for (const g of startingGenres(now)) s.genres.set(g.id, g);
  return s;
}

const rowCache = new WeakMap(); // see rowsOf

export class Tx {
  constructor(state, { now = new Date().toISOString(), today = todayIso(), makeId = newId, fresh = false } = {}) {
    this.base = state;
    this.fresh = !!fresh;               // true: start as a new app, and wipe what was there. 'bare': not even the starting genres
    this.now = now; this.today = today; this.makeId = makeId;
    const from = fresh === 'bare' ? emptyState() : fresh ? newState(now) : state;
    this.state = { meta: structuredClone(state.meta), reports: state.reports };
    for (const r of RECORDS) this.state[r] = new Map(from[r]);
    this.dirty = {};                    // store -> Set of ids
    for (const r of RECORDS) this.dirty[r] = new Set(fresh ? from[r].keys() : []);
    this.touched = new Set();           // gig ids changed, for the backup reminder
    this.regenred = new Set();          // band ids whose genre changed, also for the reminder
    this.otherChange = false;
    this.pictures = new Map();          // photo id -> the picture itself, to be saved with its details
    this.newPhotos = new Set(); this.photoChange = false;     // also for the reminder
    this.draftsToDelete = [];
    this.index = null;
    let seq = 0;
    for (const s of this.state.sets.values()) if (s.seq > seq) seq = s.seq;
    this.seq = seq;
  }
  get(store, id) { return id == null ? undefined : this.state[store].get(id); }
  put(store, rec) {
    const old = this.state[store].get(rec.id);
    if (old && JSON.stringify(old) === JSON.stringify(rec)) return rec;
    this.state[store].set(rec.id, rec);
    this.dirty[store].add(rec.id);
    if (store === 'gigs') this.touched.add(rec.id);
    if (store === 'sets') { this.touched.add(rec.gigId); if (this.bySet) this.bySet = null; }
    if (store === 'bands' && (old?.genreId || null) !== (rec.genreId || null)) this.regenred.add(rec.id);
    if (store === 'shirts' || store === 'friends' || store === 'genres') this.otherChange = true;
    if (store === 'photos') { if (old) this.photoChange = true; else this.newPhotos.add(rec.id); }
    if (this.index) this.index[store] = null;
    rowCache.delete(this.state);
    return rec;
  }
  remove(store, id) {
    if (!this.state[store].delete(id)) return;
    if (store === 'friends' || store === 'genres') this.otherChange = true;
    if (store === 'photos') { this.photoChange = true; this.pictures.delete(id); }
    this.dirty[store].add(id);
    if (store === 'sets') this.bySet = null;
    if (this.index) this.index[store] = null;
    rowCache.delete(this.state);
  }
  setsOf(gigId) {
    if (!this.bySet) {
      this.bySet = new Map();
      for (const s of this.state.sets.values()) {
        if (!this.bySet.has(s.gigId)) this.bySet.set(s.gigId, []);
        this.bySet.get(s.gigId).push(s);
      }
    }
    return this.bySet.get(gigId) || [];
  }
  liveSetsOf(gigId) { return this.setsOf(gigId).filter(s => !s.deletedAt); }

  // Finds a record by name: today's names first, then names it used to have.
  find(store, name) {
    const key = keyOf(text(name));
    if (!this.index) this.index = {};
    if (!this.index[store]) this.index[store] = buildNameIndex(this.state[store]);
    const { current, old } = this.index[store];
    return current.get(key) ? { rec: current.get(key), via: 'name' } : old.get(key) ? { rec: old.get(key), via: 'old' } : null;
  }
  create(store, name) {
    const rec = { id: this.makeId(), name: text(name), oldNames: [], ...(store === 'genres' ? { metal: false, starters: [] } : {}), createdAt: this.now };
    const ix = this.index?.[store];
    this.put(store, rec);
    if (ix) { ix.current.set(keyOf(rec.name), rec); this.index[store] = ix; }
    return rec;
  }
  resolve(store, name) { return text(name) ? (this.find(store, name)?.rec || this.create(store, name)).id : null; }
  addSeq() { return ++this.seq; }

  // Adds this Tx's changes to the "since last backup" tally. Called once, just before saving.
  finish() {
    const gigs = [...this.touched].filter(Boolean), bands = [...this.regenred];
    if (gigs.length || bands.length || this.otherChange) {
      const c = this.state.meta.changes;
      c.gigs = [...new Set([...c.gigs, ...gigs])];
      c.bands = [...new Set([...(c.bands || []), ...bands])];
      c.other = c.other || this.otherChange;
      c.since = c.since || this.today;
    }
    if (this.newPhotos.size || this.photoChange) {
      const c = this.state.meta.changes;
      c.photos = [...new Set([...(c.photos || []), ...this.newPhotos])].filter(id => this.state.photos.has(id));
      c.photosOther = c.photosOther || this.photoChange;
      c.photosSince = c.photosSince || this.today;
    }
    return this;
  }
  // For tidying up, and for a restore: neither is a change to back up.
  nothingToBackUp() { this.touched.clear(); this.regenred.clear(); this.newPhotos.clear(); this.otherChange = this.photoChange = false; }
}

function buildNameIndex(map) {
  const current = new Map(), old = new Map();
  for (const r of map.values()) {
    if (r.deletedAt) continue;           // a deleted friend is found by deletedFriend() instead
    const k = keyOf(r.name);
    if (!current.has(k)) current.set(k, r);
    for (const o of r.oldNames || []) if (!old.has(keyOf(o))) old.set(keyOf(o), r);
  }
  return { current, old };
}

// ---------- reading ----------
export const cityIdOf = (gig, set) => 'cityId' in set ? set.cityId : gig.cityId ?? null;
export const typeOf = (gig, set) => 'type' in set ? set.type : gig.type || '';
export const venueIdOf = (gig, set) => gig.festivalId ? set.venueId : gig.venueId;
const isGone = r => !r || r.deletedAt;

// The friends at a gig, A to Z. Links to friends in Recently deleted stay on the gig but aren't shown.
export const friendsOf = (state, gig) => (gig.friendIds || []).map(id => state.friends.get(id)).filter(f => !isGone(f)).sort((a, b) => a.name.localeCompare(b.name));

export function toRow(state, gig, set, friends = friendsOf(state, gig)) {
  const name = (store, id) => state[store].get(id)?.name || '';
  const venueId = venueIdOf(gig, set), cityId = cityIdOf(gig, set), genre = state.genres.get(state.bands.get(set.bandId)?.genreId);
  return {
    setId: set.id, gigId: gig.id, seq: set.seq, date: gig.date,
    bandId: set.bandId, band: name('bands', set.bandId),
    venueId, venue: name('venues', venueId),
    festivalId: gig.festivalId || null, festival: name('festivals', gig.festivalId),
    cityId, city: name('cities', cityId), type: typeOf(gig, set),
    headliner: !!set.headliner, intl: !!set.intl, shirt: set.shirt || '', notes: set.notes || '',
    genreId: genre?.id || null, genre: genre?.name || '', metal: !!genre?.metal, friendIds: friends.map(f => f.id), friends: friends.map(f => f.name),
    gigRating: gig.rating || 0, rating: set.rating || 0, gigNotes: gig.notes || '', price: gig.price ?? null, setlist: set.setlist || '', link: set.link || ''
  };
}

// One flat row per set, like the spreadsheet, in date order. Cached per state, because states never change in place.
export function rowsOf(state) {
  if (rowCache.has(state)) return rowCache.get(state);
  const rows = [], who = new Map();
  for (const set of state.sets.values()) {
    const gig = state.gigs.get(set.gigId);
    if (isGone(set) || isGone(gig)) continue;
    if (!who.has(gig.id)) who.set(gig.id, friendsOf(state, gig));
    rows.push(toRow(state, gig, set, who.get(gig.id)));
  }
  rows.sort((a, b) => a.date.localeCompare(b.date) || a.seq - b.seq);
  rowCache.set(state, rows);
  return rows;
}

export const shirtsOf = state => [...state.shirts.values()].filter(s => !s.deletedAt)
  .map(s => ({ id: s.id, festivalId: s.festivalId, festival: state.festivals.get(s.festivalId)?.name || '', year: s.year, type: s.type, description: s.description, seq: s.seq }))
  .sort((a, b) => a.seq - b.seq);

const FIELD_OF = { bands: 'bandId', venues: 'venueId', festivals: 'festivalId', cities: 'cityId' };
export const liveGigCount = state => new Set(rowsOf(state).map(r => r.gigId)).size;
const uses = (store, id) => store === 'friends' ? r => r.friendIds.includes(id) : store === 'genres' ? r => r.genreId === id : r => r[FIELD_OF[store]] === id;
export const gigsUsing = (state, store, id) => new Set(rowsOf(state).filter(uses(store, id)).map(r => r.gigId));
export const bandsWithGenre = (state, id) => [...state.bands.values()].filter(b => b.genreId === id);

export const liveFriends = state => [...state.friends.values()].filter(f => !f.deletedAt);
export const deletedFriend = (state, name) => [...state.friends.values()].find(f => f.deletedAt && keyOf(f.name) === keyOf(text(name)));
export const genreList = state => sortGenres(state.genres.values());

// Names in use, for suggestions and look-alike checks, most used first.
// Friends and genres are kept lists, so all of them are offered, used or not.
export function usedNames(state, store) {
  if (store === 'genres') return genreList(state);
  if (store === 'friends') {
    const n = new Map(liveFriends(state).map(f => [f.id, 0]));
    for (const g of state.gigs.values()) if (!isGone(g)) for (const id of g.friendIds || []) if (n.has(id)) n.set(id, n.get(id) + 1);
    return liveFriends(state).sort((a, b) => n.get(b.id) - n.get(a.id) || a.name.localeCompare(b.name));
  }
  const f = FIELD_OF[store], count = new Map();
  for (const r of rowsOf(state)) if (r[f]) count.set(r[f], (count.get(r[f]) || 0) + 1);
  if (store === 'festivals') for (const s of shirtsOf(state)) if (!count.has(s.festivalId)) count.set(s.festivalId, 0);
  return [...count].sort((a, b) => b[1] - a[1]).map(([id]) => state[store].get(id)).filter(Boolean);
}
export function usedTypes(state) {
  const count = new Map();
  for (const r of rowsOf(state)) if (r.type) count.set(r.type, (count.get(r.type) || 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1]).map(([t]) => t);
}
export function suggest(names, typed, limit = 6) {
  const t = text(typed); if (!t) return [];
  const k = keyOf(t), low = t.toLowerCase();
  const starts = [], has = [];
  for (const n of names) {
    const nk = keyOf(n);
    if (nk.startsWith(k)) starts.push(n);
    else if (nk.includes(k) || n.toLowerCase().includes(low)) has.push(n);
  }
  return [...starts, ...has].slice(0, limit);
}

// What a typed name means: blank, existing, deleted (a friend in Recently deleted), old (a name something used to have), similar, or new.
export function checkName(state, store, name, exceptId) {
  const t = text(name);
  if (!t) return { status: 'blank' };
  const tx = state instanceof Tx ? state : new Tx(state);
  const hit = tx.find(store, t), gone = store === 'friends' && hit?.via !== 'name' && deletedFriend(tx.state, t);
  if (gone && gone.id !== exceptId) return { status: 'deleted', matches: [gone] };
  if (hit && hit.rec.id !== exceptId) {
    if (hit.via === 'name') return { status: 'existing', matches: [hit.rec] };
    return { status: 'old', matches: [hit.rec] };
  }
  if (hit) return { status: 'same', matches: [hit.rec] };
  const matches = usedNames(tx.state, store).filter(r => r.id !== exceptId && r.name !== UNKNOWN_VENUE && isSimilar(r.name, t)).slice(0, 3);
  return matches.length ? { status: 'similar', matches } : { status: 'new' };
}

export function canonicalType(state, type) {
  const t = text(type); if (!t) return '';
  return usedTypes(state).find(x => keyOf(x) === keyOf(t)) || t;
}
export const venueName = v => /^\?*$/.test(text(v)) ? UNKNOWN_VENUE : text(v);

// "International" starts as it was for that band last time.
export function lastIntl(state, bandId) {
  return rowsOf(state).filter(r => r.bandId === bandId).at(-1)?.intl || false;
}

// ---------- adding and editing a gig ----------
// A name field on a form is { t: what is typed, o: the name it started with, id: the record it started with }.
export const nameField = (state, store, id) => { const n = state[store].get(id)?.name || ''; return { t: n, o: n, id: id || null }; };
const blankName = () => ({ t: '', o: '', id: null });
export const newBand = (first = false) => ({ setId: null, name: blankName(), stage: blankName(), headliner: first, intl: false, shirt: '', notes: '', setlist: '', link: '' });
export const newGigForm = () => ({ gigId: null, date: '', where: 'venue', venue: blankName(), festival: blankName(), city: blankName(), type: '', price: '', bands: [newBand(true)], removed: [], friends: [], friendTyped: '' });
// A friend on the form: { id: their record, or null if new, t: name, restore: true to bring them back from Recently deleted }.
const friendChips = (state, gig) => friendsOf(state, gig).map(f => ({ id: f.id, t: f.name }));
// Unfinished entries from an earlier version have no friends, price or setlists on the form. They start with the gig's own.
export function upToDate(state, form) {
  const gig = form.gigId && state.gigs.get(form.gigId);
  const f = form.friends ? { ...form } : { ...form, friends: isGone(gig) ? [] : friendChips(state, gig), friendTyped: '' };
  if (f.price == null) f.price = isGone(gig) ? '' : priceText(gig.price);
  f.bands = f.bands.map(b => b.setlist == null ? { ...b, ...setlistOf(b.setId && state.sets.get(b.setId)) } : b);
  return f;
}
const setlistOf = set => ({ setlist: set?.setlist || '', link: set?.link || '' });

export function gigForm(state, gigId) {
  const gig = state.gigs.get(gigId);
  if (isGone(gig)) return null;
  const unknownAsBlank = id => gig.festivalId && state.venues.get(id)?.name === UNKNOWN_VENUE ? { t: '', o: '', id } : nameField(state, 'venues', id);
  return {
    gigId, date: gig.date, where: gig.festivalId ? 'festival' : 'venue',
    venue: nameField(state, 'venues', gig.venueId), festival: nameField(state, 'festivals', gig.festivalId),
    city: nameField(state, 'cities', gig.cityId), type: gig.type || '', price: priceText(gig.price),
    bands: [...state.sets.values()].filter(s => s.gigId === gigId && !s.deletedAt).sort((a, b) => a.seq - b.seq).map(s => ({
      setId: s.id, name: nameField(state, 'bands', s.bandId), stage: gig.festivalId ? unknownAsBlank(s.venueId) : blankName(),
      headliner: !!s.headliner, intl: !!s.intl, shirt: s.shirt || '', notes: s.notes || '', ...setlistOf(s),
      ...('cityId' in s ? { ownCity: nameField(state, 'cities', s.cityId) } : {}), ...('type' in s ? { ownType: s.type } : {})
    })),
    removed: [], friends: friendChips(state, gig), friendTyped: ''
  };
}

// A code that changes when a gig is changed, by this window or another. Renames elsewhere don't count.
export function gigFingerprint(state, gigId) {
  const gig = state.gigs.get(gigId);
  if (isGone(gig)) return 'gone';
  const sets = [...state.sets.values()].filter(s => s.gigId === gigId && !s.deletedAt).sort((a, b) => a.seq - b.seq)
    .map(s => [s.id, s.bandId, s.venueId || 0, !!s.headliner, !!s.intl, s.shirt || '', s.notes || '', 'cityId' in s ? s.cityId : 0, 'type' in s ? s.type : 0, ...(s.setlist || s.link ? [setlistOf(s)] : [])]);
  // Friends, price and setlists are only added when there are some, so the code for a gig without any is the same as in earlier versions.
  // Ratings, gig notes and photos aren't on the form, so they are left out: changing one isn't a clash with an unfinished edit.
  // Links to deleted friends count, so deleting a friend elsewhere isn't mistaken for a change to the gig.
  return JSON.stringify([gig.date, gig.venueId || 0, gig.festivalId || 0, gig.cityId || 0, gig.type || '', sets, ...(gig.friendIds?.length ? [[...gig.friendIds].sort()] : []), ...(gig.price != null ? [{ price: gig.price }] : [])]);
}

const typedBands = form => form.bands.filter(b => b.setId || text(b.name.t) || text(b.notes) || text(b.stage.t) || text(b.setlist) || text(b.link));

const PRICE_PROBLEM = 'Type the ticket price as a number, such as 89.90. Use 0 if it was free.';
const LIMIT = `It can hold up to ${MAX_TEXT.toLocaleString('en-AU')} characters.`;
export function gigProblems(form) {
  const out = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date)) out.push({ field: 'date', message: 'Add a date.' });
  else if (form.date < '1900') out.push({ field: 'date', message: 'Check the date: the year looks wrong.' });
  if (form.where === 'venue' && !text(form.venue.t)) out.push({ field: 'venue', message: 'Add a venue or a festival.' });
  if (form.where === 'festival' && !text(form.festival.t)) out.push({ field: 'festival', message: 'Add a festival or a venue.' });
  const bands = typedBands(form);
  if (!bands.length) out.push({ field: 'band-0', message: 'Add at least one band.' });
  else form.bands.forEach((b, i) => { if (bands.includes(b) && !text(b.name.t)) out.push({ field: `band-${i}`, message: `Band ${i + 1} needs a name.` }); });
  if (text(form.price) && parsePrice(form.price) == null) out.push({ field: 'price', message: PRICE_PROBLEM });
  form.bands.forEach((b, i) => {
    if (tooLong(b.setlist)) out.push({ field: `bands-${i}-setlist`, message: `The setlist for band ${i + 1} is too long. ${LIMIT}` });
    if (text(b.link) && !parseLink(b.link)) out.push({ field: `bands-${i}-link`, message: 'Use a web link that starts with https:// or http://.' });
  });
  return out;
}

const unchangedName = f => f.id && text(f.t) === f.o;

// Every name on the form that needs a question first. choices: { "bands:key": recordId | "new" }.
export function nameQuestions(state, form, choices = {}) {
  const out = [], seen = new Set(), tx = new Tx(state);
  const ask = (store, f) => {
    if (!f || unchangedName(f) || !text(f.t)) return;
    const key = `${store}:${keyOf(text(f.t))}`;
    if (seen.has(key) || choices[key]) return;
    seen.add(key);
    const c = checkName(tx, store, f.t);
    if (c.status === 'old' || c.status === 'similar') out.push({ key, store, typed: text(f.t), ...c });
  };
  if (form.where === 'venue') ask('venues', form.venue); else ask('festivals', form.festival);
  ask('cities', form.city);
  for (const b of typedBands(form)) { ask('bands', b.name); if (form.where === 'festival') ask('venues', b.stage); ask('cities', b.ownCity); }
  return out;
}

export function repeatedBands(form) {
  const seen = new Set(), out = new Set();
  for (const b of typedBands(form)) { const k = keyOf(text(b.name.t)); if (seen.has(k)) out.add(text(b.name.t)); seen.add(k); }
  return [...out];
}

export function saveGig(tx, form, choices = {}) {
  const pick = (store, f) => {
    const t = text(f?.t);
    if (f && unchangedName(f) && tx.get(store, f.id)) return f.id;
    if (!t) return null;
    const c = choices[`${store}:${keyOf(t)}`];
    if (c && c !== 'new' && tx.get(store, c)) return c;
    const hit = tx.find(store, t);
    return hit && (hit.via === 'name' || c !== 'new') ? hit.rec.id : tx.create(store, t).id;
  };
  const old = form.gigId && tx.get('gigs', form.gigId), isNew = isGone(old);
  const gig = isNew ? { id: tx.makeId(), createdAt: tx.now } : { ...old };
  const fest = form.where === 'festival';
  gig.date = form.date;
  gig.festivalId = fest ? pick('festivals', form.festival) : null;
  gig.venueId = fest ? null : pick('venues', { ...form.venue, t: venueName(form.venue.t) });
  gig.cityId = pick('cities', form.city);
  gig.type = canonicalType(tx.base, form.type);
  if (form.friends) {
    const hidden = (gig.friendIds || []).filter(id => tx.get('friends', id)?.deletedAt);     // a deleted friend may be restored later
    setFriends(gig, [...form.friends.map(f => friendFor(tx, f)), ...hidden]);
  }
  if (form.price != null) setOrClear(gig, 'price', text(form.price) ? parsePrice(form.price) : null);
  gig.updatedAt = tx.now;
  tx.put('gigs', gig);
  for (const b of typedBands(form)) {
    const was = !isNew && b.setId && tx.get('sets', b.setId);
    const set = was ? { ...was } : { id: tx.makeId(), seq: tx.addSeq(), origins: [], createdAt: tx.now };
    delete set.deletedAt;
    Object.assign(set, { gigId: gig.id, bandId: pick('bands', b.name), headliner: !!b.headliner, intl: !!b.intl, shirt: text(b.shirt).toUpperCase(), notes: text(b.notes) });
    if (fest) set.venueId = b.stage.id && unchangedName(b.stage) ? pick('venues', b.stage) : text(b.stage.t) ? pick('venues', b.stage) : tx.resolve('venues', UNKNOWN_VENUE);
    else delete set.venueId;
    if (b.setlist != null) { setOrClear(set, 'setlist', prose(b.setlist)); setOrClear(set, 'link', parseLink(b.link)); }
    delete set.cityId; delete set.type;
    if (b.ownCity) { const c = pick('cities', b.ownCity); if (c !== gig.cityId) set.cityId = c; }
    if (b.ownType != null) { const t = canonicalType(tx.base, b.ownType); if (t !== gig.type) set.type = t; }
    const same = was && JSON.stringify({ ...set, updatedAt: 0 }) === JSON.stringify({ ...was, updatedAt: 0 });
    if (!same) tx.put('sets', { ...set, updatedAt: tx.now });
  }
  if (!isNew) for (const id of form.removed || []) if (tx.get('sets', id)) deleteSet(tx, id);
  return gig.id;
}

// ---------- ratings, gig notes, price and setlists ----------
// A record holds nothing at all for a value that isn't set, as before these existed.
const setOrClear = (rec, field, v) => { if (v == null || v === '') delete rec[field]; else rec[field] = v; return rec; };
// Changes one value on a gig or a set. store: "gigs" (rating, notes or price) or "sets" (rating, setlist or link).
export function setValue(tx, store, id, field, v) {
  const r = tx.get(store, id);
  if (!isGone(r)) tx.put(store, { ...setOrClear({ ...r }, field, v), ...((r[field] ?? '') === (v ?? '') ? {} : { updatedAt: tx.now }) });
}
export const canRate = (gig, today) => gig.date <= today;
function setToRate(tx, store, id) {
  const r = tx.get(store, id), gig = store === 'sets' ? tx.get('gigs', r?.gigId) : r;
  if (isGone(r) || isGone(gig)) throw new Refused('This gig was deleted.');
  if (!canRate(gig, tx.today)) throw new Refused('A gig can be rated from its date onwards.');
  return r;
}
export function tapRating(tx, store, id, star) {
  const n = tapStar(setToRate(tx, store, id).rating, star);
  if (isRating(n)) setValue(tx, store, id, 'rating', n);
  return n;
}
export function clearRating(tx, store, id) { setToRate(tx, store, id); setValue(tx, store, id, 'rating', null); return 0; }

export const NOTES_FULL = `The notes for a gig can hold up to ${MAX_TEXT.toLocaleString('en-AU')} characters. Make them shorter first.`;
const saveNotes = (tx, gigId, v) => { if (tooLong(v)) throw new Refused(NOTES_FULL); setValue(tx, 'gigs', gigId, 'notes', prose(v)); return gigId; };
// A quick note goes on a new line at the end. It never replaces what is there.
export const addNote = (tx, gigId, v) => saveNotes(tx, gigId, [tx.get('gigs', gigId).notes, prose(v)].filter(Boolean).join('\n'));
export const notesNow = (state, gigId) => { const g = state.gigs.get(gigId); return isGone(g) ? null : g.notes || ''; };
// Lines added at the end since the edit began, such as by a quick note. null if the notes changed in some other way.
export const addedSince = (base, now) => now === base ? '' : !base ? now : now.startsWith(`${base}\n`) ? now.slice(base.length + 1) : null;
export const editNotes = (tx, gigId, v, base) => saveNotes(tx, gigId, [prose(v), addedSince(base, notesNow(tx.state, gigId))].filter(Boolean).join('\n'));

// ---------- photos ----------
// info: { type, size, check, width, height }, worked out from the picture. Both are saved together or not at all.
export function addPhoto(tx, gigId, info, picture) {
  if (isGone(tx.get('gigs', gigId))) throw new Refused('This gig was deleted.');
  let seq = 0;
  for (const p of tx.state.photos.values()) if (p.gigId === gigId && p.seq > seq) seq = p.seq;
  const id = tx.makeId();
  tx.pictures.set(id, picture);
  tx.put('photos', { id, gigId, kind: 'concert', seq: seq + 1, ...info, createdAt: tx.now });
  return id;
}
export function setKind(tx, id, kind) {
  const p = tx.get('photos', id);
  if (!isGone(p) && isKind(kind) && p.kind !== kind) tx.put('photos', { ...p, kind, updatedAt: tx.now });
}
export function deletePhoto(tx, id) {
  const p = tx.get('photos', id);
  if (!isGone(p)) tx.put('photos', { ...p, deletedAt: tx.now, updatedAt: tx.now });
}
export const photoCount = (state, gigId) => photosOf(state, gigId).length;
export const forgetPhoto = (tx, id) => tx.remove('photos', id);

// ---------- friends ----------
// The gig keeps no list at all when nobody is on it, as before friends existed.
function setFriends(gig, ids) {
  const list = [...new Set(ids.filter(Boolean))];
  if (list.length) gig.friendIds = list; else delete gig.friendIds;
  return gig;
}
export const friendProblem = name => !text(name) ? 'Type a name.' : String(name).includes(',') ? 'Add one friend at a time. Names can\'t contain commas.' : '';
// The record for a friend that was typed or picked, made or restored if need be. There are never two friends with the same name.
export function friendFor(tx, { id = null, t, restore: bringBack = false, isNew = false }) {
  const rec = tx.get('friends', id);
  if (rec) { if (rec.deletedAt && bringBack) restore(tx, 'friends', id); return id; }
  const hit = tx.find('friends', t);
  if (hit && (hit.via === 'name' || !isNew)) return hit.rec.id;
  const gone = deletedFriend(tx.state, t);
  if (gone) { restore(tx, 'friends', gone.id); return gone.id; }
  return tx.create('friends', t).id;
}
export function setGigFriends(tx, gigId, ids) {
  const g = tx.get('gigs', gigId);
  if (isGone(g)) return;
  const hidden = (g.friendIds || []).filter(id => tx.get('friends', id)?.deletedAt), n = setFriends({ ...g }, [...ids, ...hidden]);
  if (JSON.stringify([...(n.friendIds || [])].sort()) !== JSON.stringify([...(g.friendIds || [])].sort())) tx.put('gigs', { ...n, updatedAt: tx.now });
}
export function addFriendToGigs(tx, friendId, gigIds) {
  if (isGone(tx.get('friends', friendId))) return 0;
  let n = 0;
  for (const id of gigIds) { const g = tx.get('gigs', id); if (!isGone(g) && !(g.friendIds || []).includes(friendId)) { setGigFriends(tx, id, [...(g.friendIds || []), friendId]); n++; } }
  return n;
}
export function deleteFriend(tx, id) {
  const f = tx.get('friends', id);
  if (!isGone(f)) tx.put('friends', { ...f, deletedAt: tx.now, updatedAt: tx.now });
}

// ---------- genres ----------
export class Refused extends Error {}   // a rule says no; the message says why
export const metalCount = state => [...state.genres.values()].filter(g => g.metal).length;
export const TOO_MANY_METAL = `The list can hold up to ${MAX_METAL} metal genres. Join or delete one first.`;
export function addGenre(tx, name, metal = false) {
  if (tx.find('genres', name)?.via === 'name') throw new Refused('That genre is already on the list.');
  if (metal && metalCount(tx.state) >= MAX_METAL) throw new Refused(TOO_MANY_METAL);
  const g = tx.create('genres', name);
  return tx.put('genres', { ...g, metal: !!metal }).id;
}
export function setGenre(tx, bandId, genreId) {
  const b = tx.get('bands', bandId);
  if (!b || (b.genreId || null) === (genreId || null)) return;
  const n = { ...b, updatedAt: tx.now };
  if (genreId && tx.get('genres', genreId)) n.genreId = genreId; else delete n.genreId;
  tx.put('bands', n);
}
export function deleteGenre(tx, id, moveTo = null) {
  for (const b of bandsWithGenre(tx.state, id)) setGenre(tx, b.id, moveTo === id ? null : moveTo);
  tx.remove('genres', id);
}
// Saves reviewed suggestions. picks: [{ bandId, name, genreId or null to skip }]. A band that was renamed or given a genre since is left alone.
export function acceptGenres(tx, picks) {
  let n = 0;
  for (const p of picks) {
    const b = tx.get('bands', p.bandId);
    if (!b || b.genreId || b.genreReviewed || b.name !== p.name || (p.genreId && !tx.get('genres', p.genreId))) continue;
    setGenre(tx, b.id, p.genreId);
    tx.put('bands', { ...tx.get('bands', b.id), genreReviewed: true, updatedAt: tx.now });
    tx.otherChange = true; n++;
  }
  return n;
}
// Bands to look up: seen or upcoming, with no genre, and not already reviewed.
export function bandsToLookUp(state) {
  const ids = new Set(rowsOf(state).map(r => r.bandId));
  return [...ids].map(id => state.bands.get(id)).filter(b => !b.genreId && !b.genreReviewed).sort((a, b) => a.name.localeCompare(b.name));
}

// ---------- names: rename everywhere, and joining ----------
export function renameRecord(tx, store, id, newName) {
  const rec = tx.get(store, id), name = text(newName);
  const target = tx.find(store, name);
  if (target && target.via === 'name' && target.rec.id !== id) return joinRecords(tx, store, id, target.rec.id);
  if (rec.name === name) return id;
  const oldNames = [...(rec.oldNames || []), rec.name].filter((n, i, a) => keyOf(n) !== keyOf(name) && a.findIndex(x => keyOf(x) === keyOf(n)) === i);
  if (NAMED.includes(store)) for (const g of gigsUsing(tx.state, store, id)) tx.touched.add(g);
  tx.otherChange = true;
  tx.put(store, { ...rec, name, oldNames, updatedAt: tx.now });
  return id;
}

export function joinRecords(tx, store, fromId, intoId) {
  const from = tx.get(store, fromId), into = tx.get(store, intoId);
  for (const g of [...tx.state.gigs.values()]) {
    if (store === 'venues' && g.venueId === fromId) tx.put('gigs', { ...g, venueId: intoId, updatedAt: tx.now });
    if (store === 'festivals' && g.festivalId === fromId) tx.put('gigs', { ...g, festivalId: intoId, updatedAt: tx.now });
    if (store === 'cities' && g.cityId === fromId) tx.put('gigs', { ...g, cityId: intoId, updatedAt: tx.now });
    if (store === 'friends' && g.friendIds?.includes(fromId)) tx.put('gigs', { ...setFriends({ ...g }, g.friendIds.map(f => f === fromId ? intoId : f)), updatedAt: tx.now });
  }
  if (store === 'genres') for (const b of bandsWithGenre(tx.state, fromId)) setGenre(tx, b.id, intoId);
  for (const s of [...tx.state.sets.values()]) {
    let n = s;
    if (store === 'bands' && s.bandId === fromId) n = { ...s, bandId: intoId, updatedAt: tx.now };
    if (store === 'venues' && s.venueId === fromId) n = { ...s, venueId: intoId, updatedAt: tx.now };
    if (store === 'cities' && s.cityId === fromId) n = { ...s, cityId: intoId, updatedAt: tx.now };
    if (store === 'cities' && 'cityId' in n && n.cityId === tx.get('gigs', n.gigId)?.cityId) { n = { ...n }; delete n.cityId; }
    if (n !== s) tx.put('sets', n);
  }
  if (store === 'festivals') for (const s of [...tx.state.shirts.values()]) if (s.festivalId === fromId) tx.put('shirts', { ...s, festivalId: intoId, updatedAt: tx.now });
  const names = [...(into.oldNames || []), from.name, ...(from.oldNames || [])]
    .filter((n, i, a) => keyOf(n) !== keyOf(into.name) && a.findIndex(x => keyOf(x) === keyOf(n)) === i);
  tx.remove(store, fromId);
  const joined = { ...into, oldNames: names, updatedAt: tx.now };
  if (store === 'bands' && !into.genreId && from.genreId) joined.genreId = from.genreId;
  if (store === 'genres') joined.starters = [...new Set([...(into.starters || []), ...(from.starters || [])])];
  tx.put(store, joined);
  return intoId;
}

// ---------- city and type, which belong to the gig but can differ for one band ----------
// wanted: Map of set id -> { cityId?, type? }. The gig takes the commonest value; other bands keep their own.
export function setCityAndType(tx, gigId, wanted) {
  const gig = tx.get('gigs', gigId), sets = tx.setsOf(gigId).filter(s => !s.purged);
  const now = new Map(sets.map(s => [s.id, { cityId: cityIdOf(gig, s), type: typeOf(gig, s), ...wanted.get(s.id) }]));
  const common = f => {
    const n = new Map(), live = sets.filter(s => !s.deletedAt).sort((a, b) => a.seq - b.seq);
    for (const s of live.length ? live : sets) { const v = now.get(s.id)[f]; n.set(v, (n.get(v) || 0) + 1); }
    return [...n].sort((a, b) => b[1] - a[1])[0]?.[0];
  };
  const cityId = common('cityId') ?? null, type = common('type') ?? '';
  if (cityId !== (gig.cityId ?? null) || type !== (gig.type || '')) tx.put('gigs', { ...gig, cityId, type, updatedAt: tx.now });
  for (const s of sets) {
    const n = { ...s }, w = now.get(s.id);
    delete n.cityId; delete n.type;
    if (w.cityId !== cityId) n.cityId = w.cityId;
    if (w.type !== type) n.type = w.type;
    if (n.cityId !== s.cityId || n.type !== s.type || 'cityId' in n !== 'cityId' in s || 'type' in n !== 'type' in s) tx.put('sets', { ...n, updatedAt: tx.now });
  }
}

// ---------- deleting, restoring and forgetting ----------
export function deleteGig(tx, id) {
  const g = tx.get('gigs', id);
  if (!isGone(g)) tx.put('gigs', { ...g, deletedAt: tx.now, updatedAt: tx.now });
}
export function deleteSet(tx, id) {
  const s = tx.get('sets', id);
  if (isGone(s)) return;
  if (tx.liveSetsOf(s.gigId).length === 1) return deleteGig(tx, s.gigId); // the only band: the gig goes too
  tx.put('sets', { ...s, deletedAt: tx.now, updatedAt: tx.now });
}
// Removes several sets. If a gig loses all of its bands, the whole gig is deleted, so restoring brings it all back.
export function deleteSets(tx, ids) {
  const byGig = new Map();
  for (const id of ids) { const s = tx.get('sets', id); if (!isGone(s)) byGig.set(s.gigId, [...(byGig.get(s.gigId) || []), id]); }
  for (const [gigId, list] of byGig) {
    if (tx.liveSetsOf(gigId).every(s => list.includes(s.id))) deleteGig(tx, gigId);
    else for (const id of list) deleteSet(tx, id);
  }
}
export function deleteShirt(tx, id) {
  const s = tx.get('shirts', id);
  if (!isGone(s)) tx.put('shirts', { ...s, deletedAt: tx.now, updatedAt: tx.now });
}
export function restore(tx, store, id) {
  const r = tx.get(store, id);
  if (!r || !r.deletedAt || r.purged) return false;
  if ((store === 'sets' || store === 'photos') && isGone(tx.get('gigs', r.gigId))) return false;
  const n = { ...r, updatedAt: tx.now }; delete n.deletedAt;
  tx.put(store, n);
  return true;
}

export function recentlyDeleted(state, today) {
  const out = [];
  const left = r => Math.max(0, KEEP_DELETED_DAYS - daysBetween(localDay(r.deletedAt), today));
  for (const g of state.gigs.values()) if (g.deletedAt && !g.purged) {
    const sets = [...state.sets.values()].filter(s => s.gigId === g.id && !s.deletedAt);
    out.push({ store: 'gigs', id: g.id, deletedAt: g.deletedAt, left: left(g), date: g.date, rows: sets.map(s => toRow(state, g, s)), photos: photosOf(state, g.id).length });
  }
  for (const s of state.sets.values()) if (s.deletedAt && !s.purged) {
    const g = state.gigs.get(s.gigId);
    if (!isGone(g)) out.push({ store: 'sets', id: s.id, deletedAt: s.deletedAt, left: left(s), date: g.date, rows: [toRow(state, g, s)] });
  }
  for (const p of state.photos.values()) if (p.deletedAt) {
    const g = state.gigs.get(p.gigId);
    if (!isGone(g)) out.push({ store: 'photos', id: p.id, deletedAt: p.deletedAt, left: left(p), date: g.date, kind: p.kind, size: p.size, place: state.festivals.get(g.festivalId)?.name || state.venues.get(g.venueId)?.name || '' });
  }
  for (const s of state.shirts.values()) if (s.deletedAt && !s.purged)
    out.push({ store: 'shirts', id: s.id, deletedAt: s.deletedAt, left: left(s), shirt: { ...s, festival: state.festivals.get(s.festivalId)?.name || '' } });
  for (const f of state.friends.values()) if (f.deletedAt)
    out.push({ store: 'friends', id: f.id, deletedAt: f.deletedAt, left: left(f), friend: f.name, gigs: [...state.gigs.values()].filter(g => !isGone(g) && g.friendIds?.includes(f.id)).length });
  return out.sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
}
const localDay = iso => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// How a spreadsheet row is recognised later, even after the set has been edited or deleted here.
export const originKey = v => [v.date, keyOf(v.band), keyOf(v.venue), v.festival ? keyOf(v.festival) : ''].join('|');
export const shirtKey = v => ['shirt', keyOf(v.festival), v.year, keyOf(v.type || ' '), keyOf(v.description || ' ')].join('|');

// After 30 days the details of deleted items go. A marker with no names in it stays, so an import doesn't bring them back.
export function purge(tx) {
  const old = r => r.deletedAt && !r.purged && daysBetween(localDay(r.deletedAt), tx.today) >= KEEP_DELETED_DAYS;
  const mark = (list, key) => [...new Set([...(list || []), ...(key ? [key] : [])].map(o => o.startsWith('#') ? o : hash(o)))];
  let n = 0;
  const strip = (g, s) => {
    tx.put('sets', { id: s.id, gigId: s.gigId, purged: true, deletedAt: s.deletedAt || g.deletedAt, origins: mark(s.origins, originKey(toRow(tx.state, g, s))) });
    n++;
  };
  for (const s of [...tx.state.sets.values()]) { const g = tx.get('gigs', s.gigId); if (g && !g.purged && !s.purged && (old(s) || old(g))) strip(g, s); }
  for (const g of [...tx.state.gigs.values()]) if (old(g)) { tx.put('gigs', { id: g.id, purged: true, deletedAt: g.deletedAt }); n++; }
  for (const s of [...tx.state.shirts.values()]) if (old(s)) {
    tx.put('shirts', { id: s.id, purged: true, deletedAt: s.deletedAt, origins: mark(s.origins, shirtKey({ ...s, festival: tx.get('festivals', s.festivalId)?.name || '' })) });
    n++;
  }
  // Photos go completely, with their pictures.
  for (const p of [...tx.state.photos.values()]) { const g = tx.get('gigs', p.gigId); if (old(p) || !g || g.purged) { tx.remove('photos', p.id); n++; } }
  // A forgotten friend goes completely, and comes off every gig.
  for (const f of [...tx.state.friends.values()]) if (old(f)) {
    for (const g of [...tx.state.gigs.values()]) if (g.friendIds?.includes(f.id)) tx.put('gigs', setFriends({ ...g }, g.friendIds.filter(x => x !== f.id)));
    tx.remove('friends', f.id); n++;
  }
  if (n) {
    // Friends and genres are kept lists: they stay even when nothing uses them. Names that only the forgotten items used go as well.
    const used = new Set();
    for (const g of tx.state.gigs.values()) { used.add(g.venueId); used.add(g.festivalId); used.add(g.cityId); }
    for (const s of tx.state.sets.values()) { used.add(s.bandId); used.add(s.venueId); used.add(s.cityId); }
    for (const s of tx.state.shirts.values()) used.add(s.festivalId);
    for (const store of NAMED) for (const id of [...tx.state[store].keys()]) if (!used.has(id)) tx.remove(store, id);
  }
  tx.nothingToBackUp();
  return n;
}

// ---------- festival T-shirts ----------
export const shirtForm = (state, id) => {
  const s = id && state.shirts.get(id);
  if (id && isGone(s)) return null;
  return { shirtId: id || null, festival: nameField(state, 'festivals', s?.festivalId), year: s?.year || '', type: s?.type || '', description: s?.description || '' };
};
export function shirtProblems(form) {
  const out = [];
  if (!text(form.festival.t)) out.push({ field: 'festival', message: 'Add a festival.' });
  if (!/^(19|20)\d\d$/.test(text(form.year))) out.push({ field: 'year', message: 'Add a year, such as 2020.' });
  return out;
}
export function saveShirt(tx, form, choices = {}) {
  const old = form.shirtId && tx.get('shirts', form.shirtId);
  const s = isGone(old) ? { id: tx.makeId(), seq: nextShirtSeq(tx), origins: [], createdAt: tx.now } : { ...old };
  const t = text(form.festival.t), c = choices[`festivals:${keyOf(t)}`], hit = tx.find('festivals', t);
  s.festivalId = unchangedName(form.festival) && tx.get('festivals', form.festival.id) ? form.festival.id
    : c && c !== 'new' && tx.get('festivals', c) ? c
    : hit && (hit.via === 'name' || c !== 'new') ? hit.rec.id : tx.create('festivals', t).id;
  Object.assign(s, { year: text(form.year), type: text(form.type), description: text(form.description), updatedAt: tx.now });
  tx.put('shirts', s);
  return s.id;
}
export const nextShirtSeq = tx => Math.max(0, ...[...tx.state.shirts.values()].map(s => s.seq || 0)) + 1;
export const shirtFingerprint = (state, id) => { const s = state.shirts.get(id); return isGone(s) ? 'gone' : JSON.stringify([s.festivalId, s.year, s.type, s.description]); };
