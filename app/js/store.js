// Saving and loading. Everything lives in one browser database on this phone.
import { RECORDS, emptyState, newMeta } from './core/model.js';
import { PREFIX } from './config.js';

export const DB_NAME = PREFIX, DB_VERSION = 1;
const ALL = [...RECORDS, 'meta', 'drafts'];

export class StorageFull extends Error { constructor() { super('Not saved: this phone\'s storage is full.'); } }
export class Stale extends Error {}    // another window saved something first

let dbPromise = null;
let onOutdated = () => {};
export const whenOutdated = fn => { onOutdated = fn; };

function open() {
  dbPromise ||= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    // Later versions add steps here. They must keep opening data made by version 1.
    req.onupgradeneeded = e => {
      if (e.oldVersion < 1) for (const s of ALL) req.result.createObjectStore(s, s === 'meta' ? undefined : { keyPath: s === 'drafts' ? 'key' : 'id' });
    };
    req.onerror = () => { dbPromise = null; reject(friendly(req.error)); };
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
        for (const r of RECORDS) {
          const s = tx.objectStore(r);
          if (t.fresh) s.clear();
          for (const id of t.dirty[r]) { const rec = t.state[r].get(id); if (rec) s.put(rec); else if (!t.fresh) s.delete(id); }
        }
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
// Empties this app's own database. Never touches anything belonging to Gig Log. The revision moves on so other windows notice.
export const eraseAll = rev => run(ALL, 'readwrite', tx => { for (const s of ALL) tx.objectStore(s).clear(); tx.objectStore('meta').put({ ...newMeta(), rev: rev + 1, records: rev + 1 }, 'app'); });
