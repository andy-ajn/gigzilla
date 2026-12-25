// Saving and loading. Everything lives in one browser database on this phone.
import { RECORDS, emptyState, newMeta } from './core/model.js';
import { startingGenres } from './core/genres.js';
import { PREFIX } from './config.js';

export const DB_NAME = PREFIX, DB_VERSION = 3;
const V1 = ['gigs', 'sets', 'bands', 'venues', 'festivals', 'cities', 'shirts', 'meta', 'drafts'];
// "pictures" holds the photos themselves, by the id of the photo's record. They are only read when shown, checked or backed up.
// "lookup" holds genre suggestions that haven't been accepted. Like drafts, saving one doesn't count as a change to the records.
const ALL = [...RECORDS, 'meta', 'drafts', 'lookup', 'pictures'];
const addStartingGenres = tx => { for (const g of startingGenres(new Date().toISOString())) tx.objectStore('genres').put(g); };

export class StorageFull extends Error { constructor() { super('Not saved: this phone\'s storage is full.'); } }
export class UpdateFailed extends Error { constructor(e) { super(`Updating your records to the new version didn't finish${friendly(e) instanceof StorageFull ? ', because this phone\'s storage is full' : ''}. Nothing was changed: everything you saved is still here, as it was before the update.`); } }
export class Stale extends Error {}    // another window saved something first

let dbPromise = null;
let onOutdated = () => {};
export const whenOutdated = fn => { onOutdated = fn; };

function open() {
  dbPromise ||= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    let updating = false, failed = null;
    // Later versions add steps here. They must keep opening data made by every earlier version.
    // All the steps are one transaction: if any part fails, the browser puts everything back as it was.
    req.onupgradeneeded = e => {
      updating = e.oldVersion > 0;
      try {
        if (e.oldVersion < 1) for (const s of V1) req.result.createObjectStore(s, s === 'meta' ? undefined : { keyPath: s === 'drafts' ? 'key' : 'id' });
        if (e.oldVersion < 2) { for (const s of ['friends', 'genres', 'lookup']) req.result.createObjectStore(s, { keyPath: 'id' }); addStartingGenres(req.transaction); }
        if (e.oldVersion < 3) { req.result.createObjectStore('photos', { keyPath: 'id' }); req.result.createObjectStore('pictures'); }
      } catch (x) { failed = x; req.transaction.abort(); }
    };
    req.onerror = () => { dbPromise = null; const e = failed || req.error; if (updating) console.error(e); reject(updating ? new UpdateFailed(e) : friendly(e)); };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); dbPromise = null; onOutdated(); };
      db.onclose = () => { dbPromise = null; };
      resolve(db);
    };
  });
  return dbPromise;
}

const friendly = e => e?.name === 'QuotaExceededError' || /quota|disk.*full|full.*disk/i.test(e?.message || '') ? new StorageFull() : e || new Error('The phone\'s storage didn\'t respond.');

// Runs fn inside one transaction. Either all of it is saved, or none of it.
async function run(stores, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    let out, failed;
    const tx = db.transaction(stores, mode, mode === 'readwrite' ? { durability: 'strict' } : undefined);
    const fail = e => { failed ||= e; try { tx.abort(); } catch { reject(friendly(failed)); } };
    tx.oncomplete = () => resolve(typeof out === 'function' ? out() : out);
    tx.onabort = () => reject(friendly(failed || tx.error));
    tx.onerror = e => { failed ||= e.target.error; };
    try { out = fn(tx, fail); } catch (e) { fail(e); }
  });
}

export function load() {
  return run([...RECORDS, 'meta'], 'readonly', tx => {
    const reqs = RECORDS.map(r => tx.objectStore(r).getAll()), app = tx.objectStore('meta').get('app'), reports = tx.objectStore('meta').get('reports');
    return () => {
      const s = emptyState();
      RECORDS.forEach((r, i) => { for (const x of reqs[i].result) s[r].set(x.id, x); });
      s.meta = { ...newMeta(), ...app.result };
      s.reports = reports.result || [];
      return s;
    };
  });
}

// Saves a Tx. Refuses with Stale if anything was saved since the Tx's starting point.
export function commit(t, { dropDrafts = [] } = {}) {
  return run(ALL, 'readwrite', (tx, fail) => {
    const meta = tx.objectStore('meta'), check = meta.get('app');
    check.onsuccess = () => {
      try {
        if ((check.result?.rev || 0) !== t.base.meta.rev) return fail(new Stale());
        if (t.fresh) tx.objectStore('lookup').clear();
        for (const r of RECORDS) {
          const s = tx.objectStore(r);
          if (t.fresh) s.clear();
          for (const id of t.dirty[r]) { const rec = t.state[r].get(id); if (rec) s.put(rec); else if (!t.fresh) s.delete(id); }
        }
        // A photo's details and its picture are saved, or removed, together.
        const pictures = tx.objectStore('pictures');
        if (t.fresh) { const keys = pictures.getAllKeys(); keys.onsuccess = () => { for (const id of keys.result) if (!t.state.photos.has(id)) pictures.delete(id); }; }
        else for (const id of t.dirty.photos) if (!t.state.photos.has(id)) pictures.delete(id);
        for (const [id, blob] of t.pictures) pictures.put(blob, id);
        // rev counts every save. records is the rev at which a record last changed.
        const rev = t.base.meta.rev + 1, records = t.fresh || RECORDS.some(r => t.dirty[r].size) ? rev : t.base.meta.records;
        t.state.meta = { ...t.state.meta, rev, records };
        meta.put(t.state.meta, 'app');
        if (t.state.reports !== t.base.reports) meta.put(t.state.reports, 'reports');
        for (const k of dropDrafts) tx.objectStore('drafts').delete(k);
      } catch (e) { fail(e); }
    };
  });
}

export const currentRev = () => run(['meta'], 'readonly', tx => { const r = tx.objectStore('meta').get('app'); return () => r.result?.rev || 0; });
export const saveDraft = d => run(['drafts'], 'readwrite', tx => { tx.objectStore('drafts').put(d); });
export const dropDraft = key => run(['drafts'], 'readwrite', tx => { tx.objectStore('drafts').delete(key); });
export const loadDrafts = () => run(['drafts'], 'readonly', tx => { const r = tx.objectStore('drafts').getAll(); return () => r.result; });
// The pictures for these photos, as a Map. One that can't be found is left out.
export const loadPictures = ids => run(['pictures'], 'readonly', tx => { const s = tx.objectStore('pictures'), reqs = ids.map(id => s.get(id)); return () => new Map(ids.map((id, i) => [id, reqs[i].result]).filter(([, b]) => b instanceof Blob)); });
// Genre suggestions waiting to be reviewed, one record for each band.
export const loadLookup = () => run(['lookup'], 'readonly', tx => { const r = tx.objectStore('lookup').getAll(); return () => r.result; });
export const saveLookup = (put, remove = []) => run(['lookup'], 'readwrite', tx => { const s = tx.objectStore('lookup'); for (const x of put) s.put(x); for (const id of remove) s.delete(id); });
// Saves an answer, unless the band has left the list meanwhile (the app was erased or replaced in another window).
export const updateLookup = (id, fn) => run(['lookup'], 'readwrite', tx => { const s = tx.objectStore('lookup'), r = s.get(id); let out = null; r.onsuccess = () => { if (r.result) { out = fn(r.result); s.put(out); } }; return () => out; });
// Empties this app's own database. Never touches anything belonging to Gig Log. The revision moves on so other windows notice.
export const eraseAll = rev => run(ALL, 'readwrite', tx => { for (const s of ALL) tx.objectStore(s).clear(); addStartingGenres(tx); tx.objectStore('meta').put({ ...newMeta(), rev: rev + 1, records: rev + 1 }, 'app'); });
