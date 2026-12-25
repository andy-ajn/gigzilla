// The backup file: everything in the app, in one file, with check codes to spot damage.
//
// Version 3 is a line that describes the file, then the records as text, then the pictures one after another.
// See docs/decisions/0006-photos-and-backup-file.md. Versions 1 and 2 were plain JSON, and still open.
import { RECORDS, emptyState, liveGigCount, newMeta } from './model.js';
import { startingGenres } from './genres.js';
import { isKind } from './photos.js';

export const BACKUP_FORMAT = 'gig-diary-backup';
export const BACKUP_VERSION = 3;
const ADDED = { friends: 2, genres: 2, photos: 3 };     // record lists that older backups don't have
const HEAD = 65536;                                      // the first line is far shorter than this
export class BackupProblem extends Error {}

const DAMAGED = 'This backup file is damaged or incomplete, so it can\'t be restored. Try another copy.';
const NOT_ONE = 'This isn\'t a backup made by this app. If it is a spreadsheet, use Import instead.';
const NEWER = 'This backup was made by a newer version of the app. Update this app first, then restore it.';

// The SHA-256 of some text or bytes, as text.
export async function checkCode(x) {
  const d = await crypto.subtle.digest('SHA-256', typeof x === 'string' ? new TextEncoder().encode(x) : x);
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}

const recordsText = (state, theme, photos) => {
  const data = { settings: { theme }, reports: state.reports };
  for (const r of RECORDS) data[r] = r === 'photos' ? photos : [...state[r].values()];
  return JSON.stringify(data);
};
const sizes = new WeakMap();
// Roughly how big each kind of backup will be, in bytes.
export function backupSize(state) {
  if (!sizes.has(state)) sizes.set(state, new Blob([recordsText(state, 'dark', [...state.photos.values()])]).size);
  const small = sizes.get(state);
  return { small, full: [...state.photos.values()].reduce((n, p) => n + p.size, small) };
}

// pictures: a Map of photo id -> picture, or null for a backup without photos.
// Returns { file, missing }, where missing is how many photos had no usable picture on this phone, and so were left out.
export async function makeBackup(state, { theme, now = new Date().toISOString(), pictures = null } = {}) {
  const all = [...state.photos.values()], photos = pictures ? all.filter(p => pictures.get(p.id)?.size === p.size) : [];
  const records = new TextEncoder().encode(recordsText(state, theme, photos));
  const about = { format: BACKUP_FORMAT, version: BACKUP_VERSION, created: now, gigCount: liveGigCount(state), photos: pictures ? 'all' : 'none', leftOut: pictures ? 0 : all.length, records: records.length };
  const head = { ...about, check: await checkCode(JSON.stringify([about, await checkCode(records)])) };
  return { file: new Blob([`${JSON.stringify(head)}\n`, records, ...photos.map(p => pictures.get(p.id))]), missing: pictures ? all.length - photos.length : 0 };
}

const isObject = x => !!x && typeof x === 'object' && !Array.isArray(x);

// Reads a backup file and checks all of it, one picture at a time. Returns { created, gigCount, theme, state, pictures, noPhotos, leftOut, damaged }
// or throws a BackupProblem in plain words. pictures: a Map of photo id -> its part of the file. damaged: how many photos can't be read; they are not in state.
export async function readBackup(file, { progress } = {}) {
  if (typeof file === 'string') file = new Blob([file]);
  const start = await file.slice(0, HEAD).text(), line = start.split('\n', 1)[0];
  if (!/^\s*\{/.test(start.replace(/^\uFEFF/, ''))) throw new BackupProblem(NOT_ONE);
  if (line.length === start.length || !line.includes(BACKUP_FORMAT)) return readOld(await file.text());

  let head;
  try { head = JSON.parse(line); } catch { throw new BackupProblem(DAMAGED); }
  if (head.format !== BACKUP_FORMAT) throw new BackupProblem(DAMAGED);
  if (Number.isInteger(head.version) && head.version > BACKUP_VERSION) throw new BackupProblem(NEWER);
  if (head.version < 3) return readOld(await file.text());                     // an old one with a line break after it
  const { check, ...about } = head, from = new TextEncoder().encode(line).length + 1;
  if (head.version !== BACKUP_VERSION || !Number.isInteger(head.records) || head.records < 0) throw new BackupProblem(DAMAGED);
  const records = await file.slice(from, from + head.records).arrayBuffer();
  if (await checkCode(JSON.stringify([about, await checkCode(records)])) !== check) throw new BackupProblem(DAMAGED);
  let data;
  try { data = JSON.parse(new TextDecoder().decode(records)); } catch { throw new BackupProblem(DAMAGED); }
  const out = { ...unpack(data, head), pictures: new Map(), noPhotos: head.photos === 'none', leftOut: head.leftOut || 0, damaged: 0 };
  let at = from + head.records, n = 0;
  const photos = [...out.state.photos.values()];
  if (file.size !== photos.reduce((sum, p) => sum + p.size, at)) throw new BackupProblem(DAMAGED);      // cut short, or something added
  for (const p of photos) {
    progress?.(++n, photos.length);
    const part = file.slice(at, at += p.size, p.type);
    if (await checkCode(await part.arrayBuffer()) === p.check) out.pictures.set(p.id, part);
    else { out.state.photos.delete(p.id); out.damaged++; }
  }
  if (out.noPhotos) out.state.meta.lastBackup.noPhotos = true;
  return out;
}

async function readOld(fileText) {
  let b;
  try { b = JSON.parse(fileText.replace(/^\uFEFF/, '')); } catch { throw new BackupProblem(fileText.includes(BACKUP_FORMAT) ? DAMAGED : NOT_ONE); }
  if (b?.format !== BACKUP_FORMAT) throw new BackupProblem(NOT_ONE);
  if (!Number.isInteger(b.version) || b.version < 1) throw new BackupProblem(DAMAGED);
  if (b.version > BACKUP_VERSION) throw new BackupProblem(NEWER);
  if (b.version > 2 || !isObject(b.data) || await checkCode(JSON.stringify(b.data)) !== b.check) throw new BackupProblem(DAMAGED);
  return { ...unpack(b.data, b), pictures: new Map(), noPhotos: true, leftOut: 0, damaged: 0 };
}

// Turns the lists of records back into the app's state, and checks that they fit together.
function unpack(d, { version, created }) {
  const bad = () => { throw new BackupProblem(DAMAGED); };
  if (!isObject(d)) bad();
  const state = emptyState();
  for (const r of RECORDS) {
    if (version < ADDED[r]) continue;
    if (!Array.isArray(d[r])) bad();
    for (const x of d[r]) { if (!x || typeof x.id !== 'string' || !x.id) bad(); state[r].set(x.id, x); }
  }
  if (version < ADDED.genres) for (const g of startingGenres(created)) state.genres.set(g.id, g);
  // Every gig needs a readable date, and every link has to lead somewhere.
  const has = (store, id) => id == null || state[store].has(id);
  for (const g of state.gigs.values()) if (!g.purged && (!/^\d{4}-\d\d-\d\d$/.test(g.date) || !(g.venueId || g.festivalId) || !has('venues', g.venueId) || !has('festivals', g.festivalId) || !has('cities', g.cityId))) bad();
  for (const s of state.sets.values()) if (!state.gigs.has(s.gigId) || (!s.purged && (!state.bands.has(s.bandId) || !has('venues', s.venueId) || !has('cities', s.cityId)))) bad();
  for (const g of state.gigs.values()) if (g.friendIds && !(Array.isArray(g.friendIds) && g.friendIds.every(id => state.friends.has(id)))) bad();
  for (const x of state.bands.values()) if (!has('genres', x.genreId)) bad();
  for (const s of state.shirts.values()) if (!s.purged && !state.festivals.has(s.festivalId)) bad();
  for (const p of state.photos.values()) if (!state.gigs.has(p.gigId) || !isKind(p.kind) || !Number.isInteger(p.size) || p.size < 1 || !/^image\/(jpeg|png|webp)$/.test(p.type) || typeof p.check !== 'string') bad();
  state.meta = { ...newMeta(), lastBackup: { at: created } };
  state.reports = Array.isArray(d.reports) ? d.reports : [];
  return { created, gigCount: liveGigCount(state), theme: d.settings?.theme === 'light' ? 'light' : 'dark', state };
}
