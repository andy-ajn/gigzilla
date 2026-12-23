// What every screen shares: the loaded records, unfinished entries, and the one way to save a change.
import * as store from './store.js';
import { Tx, emptyState } from './core/model.js';
import { PREFIX } from './config.js';
import { ask, esc } from './ui.js';

export const app = { state: emptyState(), drafts: [], ready: false, persisted: null };
const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(`${PREFIX}-changes`) : null;
// what: "changed" for the records, or "lookup" for genre suggestions ("lookup-running" while they come in).
export const announce = (what = 'changed') => channel?.postMessage(what);
export const onOtherWindow = fn => { if (channel) channel.onmessage = fn; };

export async function reload() { app.state = await store.load(); app.drafts = await store.loadDrafts(); }
// Picks up anything saved by another window. Returns true if there was something.
export async function refresh() {
  const drafts = await store.loadDrafts(), changedDrafts = JSON.stringify(drafts) !== JSON.stringify(app.drafts);
  app.drafts = drafts;
  if (await store.currentRev() === app.state.meta.rev) return changedDrafts;
  app.state = await store.load();
  return true;
}

// Makes a change and saves it. fn works out the change on a Tx. If another window saved first, the newer records are
// loaded and fn runs again on those, so an old screen can never write over newer changes.
export async function change(fn, { dropDrafts = [], once = false } = {}) {
  for (let tries = 0; ; tries++) {
    const tx = new Tx(app.state), out = fn(tx);
    tx.finish();
    try { await store.commit(tx, { dropDrafts }); } catch (e) {
      if (!(e instanceof store.Stale) || tries > 4) throw e;
      app.state = await store.load();
      if (once) throw e;
      continue;
    }
    app.state = tx.state;
    if (dropDrafts.length) app.drafts = app.drafts.filter(d => !dropDrafts.includes(d.key));
    announce();
    return out;
  }
}
// Same, for a Tx that has already been worked out (an import or restore). Fails with Stale if anything changed meanwhile.
export async function saveTx(tx) {
  tx.finish();
  await store.commit(tx);
  app.state = tx.state;
  announce();
}

let askedForStorage = false;
export async function protectStorage() {
  try {
    app.persisted = await navigator.storage?.persisted?.() ?? null;
    if (!app.persisted && !askedForStorage) { askedForStorage = true; app.persisted = await navigator.storage?.persist?.() ?? null; }
  } catch { /* the browser doesn't support it */ }
}

// Says plainly that something wasn't saved. saveCopy: the "save a backup" action.
export async function notSaved(e, what, saveCopy) {
  const full = e instanceof store.StorageFull;
  if (!full) console.error(e);
  const v = await ask(`${what} was not saved`, full
    ? '<p>This phone\'s storage is full. Free up some space, then try again.</p><p>Everything saved earlier is still here and unchanged. You can still export or back up.</p>'
    : `<p>Something went wrong: ${esc(e?.message || e)}</p><p>Everything saved earlier is unchanged.</p>`,
  [{ label: 'OK', value: null, primary: true }, ...(saveCopy ? [{ label: 'Save a backup now', value: 'backup' }] : [])]);
  if (v === 'backup') await saveCopy();
}
