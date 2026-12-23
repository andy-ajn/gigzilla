// When to remind about a backup: there are changes since the last one, and 10 gigs changed, 10 bands got
// a different genre, or 30 days have passed.
import { addDays, daysBetween, isoDay } from './names.js';

export const REMIND_GIGS = 10, REMIND_BANDS = 10, REMIND_DAYS = 30, SNOOZE_DAYS = 7;

export function backupStatus(meta, today) {
  const { changes: c, lastBackup, snoozeUntil } = meta;
  const bands = c.bands?.length || 0, changed = c.gigs.length > 0 || bands > 0 || c.other;
  const from = lastBackup ? isoDay(new Date(lastBackup.at)) : c.since;
  const days = changed && from ? daysBetween(from, today) : 0;
  const due = changed && (c.gigs.length >= REMIND_GIGS || bands >= REMIND_BANDS || days >= REMIND_DAYS);
  return { changed, gigs: c.gigs.length, bands, days, due: due && !(snoozeUntil && today < snoozeUntil), never: !lastBackup };
}
export const snoozed = (meta, today) => ({ ...meta, snoozeUntil: addDays(today, SNOOZE_DAYS) });
// What had changed when the backup was made is cleared; anything changed since then stays on the list.
export function backedUp(meta, at) {
  return { ...meta, lastBackup: { at }, changes: { gigs: [], bands: [], other: false, since: null }, snoozeUntil: null };
}
