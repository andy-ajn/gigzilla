// When to remind about a backup: there are changes since the last one, and 10 gigs changed, 10 bands got
// a different genre, 20 photos were added, or 30 days have passed. A backup made without photos doesn't count for the photos.
import { addDays, daysBetween, isoDay } from './names.js';
import { noChanges } from './model.js';

export const REMIND_GIGS = 10, REMIND_BANDS = 10, REMIND_PHOTOS = 20, REMIND_DAYS = 30, SNOOZE_DAYS = 7;

// The last backup that had the photos in it.
const lastFull = meta => meta.lastBackup?.noPhotos ? meta.lastFull || null : meta.lastBackup;

export function backupStatus(meta, today) {
  const { changes: c, lastBackup, snoozeUntil } = meta;
  const bands = c.bands?.length || 0, photos = c.photos?.length || 0;
  const records = c.gigs.length > 0 || bands > 0 || c.other, pictures = photos > 0 || !!c.photosOther, changed = records || pictures;
  const since = (any, backup, first) => { const from = backup ? isoDay(new Date(backup.at)) : first; return any && from ? daysBetween(from, today) : 0; };
  const days = Math.max(since(records, lastBackup, c.since), since(pictures, lastFull(meta), c.photosSince));
  const due = changed && (c.gigs.length >= REMIND_GIGS || bands >= REMIND_BANDS || photos >= REMIND_PHOTOS || days >= REMIND_DAYS);
  return { changed, gigs: c.gigs.length, bands, photos, onlyPhotos: pictures && !records, days, due: due && !(snoozeUntil && today < snoozeUntil), never: !lastBackup };
}
export const snoozed = (meta, today) => ({ ...meta, snoozeUntil: addDays(today, SNOOZE_DAYS) });
// What had changed when the backup was made is cleared; anything changed since then stays on the list.
export function backedUp(meta, at, { photos = true } = {}) {
  const { lastFull: before, ...rest } = meta, c = meta.changes;
  if (photos) return { ...rest, lastBackup: { at }, changes: noChanges(), snoozeUntil: null };
  const waiting = !!(c.photos?.length || c.photosOther), full = lastFull(meta);
  return { ...rest, ...(full ? { lastFull: full } : {}), lastBackup: { at, noPhotos: true }, changes: { ...noChanges(), photos: c.photos || [], photosOther: !!c.photosOther, photosSince: c.photosSince || null }, snoozeUntil: waiting ? meta.snoozeUntil : null };
}
