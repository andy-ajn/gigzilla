// The rules for photos: kinds, order, sizes and which files are refused. The picture itself is kept apart from these records.
import { isoDay } from './names.js';

export const KINDS = [['concert', 'Concert', 'Concert'], ['poster', 'Poster', 'Posters'], ['ticket', 'Ticket stub', 'Ticket stubs']];
export const isKind = k => KINDS.some(([id]) => id === k);
export const kindName = k => KINDS.find(([id]) => id === k)?.[1] || 'Photo';
export const MAX_SIDE = 2048;
// The size of the app's copy. Small pictures are never made bigger.
export function fitWithin(width, height, max = MAX_SIDE) {
  const by = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * by)), height: Math.max(1, Math.round(height * by)) };
}

const order = p => KINDS.findIndex(([id]) => id === p.kind);
const byOrder = (a, b) => order(a) - order(b) || a.seq - b.seq;
// A gig's photos as its page shows them: by kind, then in the order they were added.
export const photosOf = (state, gigId) => [...state.photos.values()].filter(p => p.gigId === gigId && !p.deletedAt).sort(byOrder);

// How many photos there are, and their size. Those in Recently deleted, or on a deleted gig, are counted apart.
export function photoTotals(state) {
  const t = { count: 0, bytes: 0, deleted: 0, deletedBytes: 0 };
  for (const p of state.photos.values()) {
    const g = state.gigs.get(p.gigId);
    if (p.deletedAt || !g || g.deletedAt) { t.deleted++; t.deletedBytes += p.size; } else { t.count++; t.bytes += p.size; }
  }
  return t;
}

// A backup without photos keeps the ones already here, for gigs that are in the backup.
export function photosToKeep(now, backup) {
  const out = { photos: [], kept: 0, removed: 0, deleted: false };
  for (const p of now.photos.values()) {
    const g = backup.gigs.get(p.gigId), here = now.gigs.get(p.gigId), keep = !!g && !g.purged;
    if (keep) out.photos.push(p);
    if (p.deletedAt || !here || here.deletedAt) out.deleted = true; else if (keep) out.kept++; else out.removed++;
  }
  return out;
}

// Why a file couldn't be added, in words that follow its name.
export function whyRefused({ name = '', type = '' }) {
  const ends = x => new RegExp(`\\.(${x})$`, 'i').test(name);
  if (type.startsWith('video/') || (!type && ends('mp4|mov|3gp|mkv|webm|m4v'))) return 'is a video. Videos stay in the gallery';
  if (/hei[cf]/.test(type) || ends('hei[cf]')) return 'is in a photo format this browser can\'t read (HEIF). Change the camera\'s setting to JPEG, or save a JPEG copy first';
  if (type.startsWith('image/')) return 'is damaged, or in a format this browser can\'t read';
  return 'isn\'t a picture';
}

// The name for a copy saved to the phone, such as "saltbush-festival-2020-01-18-ticket-stub-2.jpg".
export function copyName(place, date, kind, n) {
  const plain = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `${[plain(place), date, plain(kindName(kind)), n].filter(Boolean).join('-')}.jpg`;
}

// Home shows a gig's buttons on its day, and until noon the next day.
export function onNow(date, now) {
  const today = isoDay(now), yesterday = isoDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  return date === today || (date === yesterday && now.getHours() < 12);
}
