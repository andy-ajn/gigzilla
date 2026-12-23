// The backup file: everything in the app, as text, with a version number and a check code to spot damage.
import { RECORDS, emptyState, liveGigCount, newMeta } from './model.js';
import { startingGenres } from './genres.js';

export const BACKUP_FORMAT = 'gig-diary-backup';
export const BACKUP_VERSION = 2;
const ADDED = { friends: 2, genres: 2 };     // record lists that older backups don't have
export class BackupProblem extends Error {}

const DAMAGED = 'This backup file is damaged or incomplete, so it can\'t be restored. Try another copy.';

async function checkCode(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function makeBackup(state, { theme, now = new Date().toISOString() } = {}) {
  const data = { settings: { theme }, reports: state.reports };
  for (const r of RECORDS) data[r] = [...state[r].values()];
  return JSON.stringify({ format: BACKUP_FORMAT, version: BACKUP_VERSION, created: now, gigCount: liveGigCount(state), check: await checkCode(JSON.stringify(data)), data });
}

// Returns { created, gigCount, theme, state } or throws a BackupProblem in plain words.
export async function readBackup(fileText) {
  let b;
  try { b = JSON.parse(fileText.replace(/^\uFEFF/, '')); } catch {
    throw new BackupProblem(fileText.includes(BACKUP_FORMAT) ? DAMAGED : 'This isn\'t a backup made by this app. If it is a spreadsheet, use Import instead.');
  }
  if (b?.format !== BACKUP_FORMAT) throw new BackupProblem('This isn\'t a backup made by this app. If it is a spreadsheet, use Import instead.');
  if (!Number.isInteger(b.version) || b.version < 1) throw new BackupProblem(DAMAGED);
  if (b.version > BACKUP_VERSION) throw new BackupProblem('This backup was made by a newer version of the app. Update this app first, then restore it.');
  if (!b.data || typeof b.data !== 'object' || await checkCode(JSON.stringify(b.data)) !== b.check) throw new BackupProblem(DAMAGED);
  const state = emptyState(), d = b.data;
  for (const r of RECORDS) {
    if (b.version < ADDED[r]) continue;
    if (!Array.isArray(d[r])) throw new BackupProblem(DAMAGED);
    for (const x of d[r]) { if (!x || typeof x.id !== 'string' || !x.id) throw new BackupProblem(DAMAGED); state[r].set(x.id, x); }
  }
  if (b.version < ADDED.genres) for (const g of startingGenres(b.created)) state.genres.set(g.id, g);
  // Every gig needs a readable date, and every link has to lead somewhere.
  const has = (store, id) => id == null || state[store].has(id);
  for (const g of state.gigs.values()) if (!g.purged && (!/^\d{4}-\d\d-\d\d$/.test(g.date) || !(g.venueId || g.festivalId) || !has('venues', g.venueId) || !has('festivals', g.festivalId) || !has('cities', g.cityId))) throw new BackupProblem(DAMAGED);
  for (const s of state.sets.values()) if (!state.gigs.has(s.gigId) || (!s.purged && (!state.bands.has(s.bandId) || !has('venues', s.venueId) || !has('cities', s.cityId)))) throw new BackupProblem(DAMAGED);
  for (const g of state.gigs.values()) if (g.friendIds && !(Array.isArray(g.friendIds) && g.friendIds.every(id => state.friends.has(id)))) throw new BackupProblem(DAMAGED);
  for (const x of state.bands.values()) if (!has('genres', x.genreId)) throw new BackupProblem(DAMAGED);
  for (const s of state.shirts.values()) if (!s.purged && !state.festivals.has(s.festivalId)) throw new BackupProblem(DAMAGED);
  state.meta = { ...newMeta(), lastBackup: { at: b.created } };
  state.reports = Array.isArray(d.reports) ? d.reports : [];
  return { created: b.created, gigCount: liveGigCount(state), theme: d.settings?.theme === 'light' ? 'light' : 'dark', state };
}
