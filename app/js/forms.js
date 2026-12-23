// The screens you type on: a gig, a festival T-shirt, and rename everywhere.
// Every keystroke is kept as a draft in the database, so closing the app, going back or an update never loses typing.
import { app, change, notSaved, protectStorage } from './app.js';
import * as store from './store.js';
import * as M from './core/model.js';
import { text, keyOf, fmt, todayIso, isFarAhead, newId } from './core/names.js';
import { $, esc, plural, ask, toast, link } from './ui.js';
import { saveBackup } from './files.js';

const WORD = { bands: 'band', venues: 'venue', festivals: 'festival', cities: 'place' };
let cur = null;            // the form on screen: { key, kind, target, form, start, base, saving }

export const formOpen = () => !!cur;
const isDirty = () => cur && JSON.stringify(cur.form) !== cur.start;

// ---------- drafts ----------
function draftSummary(d) {
  const f = d.form;
  if (d.kind === 'rename') return `Rename “${f.from}” to “${text(f.name)}”`;
  if (d.kind === 'shirt') return ['Festival T-shirt', text(f.festival.t), f.year].filter(Boolean).join(', ');
  const place = text(f.where === 'festival' ? f.festival.t : f.venue.t), bands = f.bands.map(b => text(b.name.t)).filter(Boolean);
  return [d.target ? 'Changes to a gig' : 'New gig', f.date && /^\d{4}-/.test(f.date) ? fmt(f.date) : '', place, bands.join(', ')].filter(Boolean).join(' · ');
}
const draftHref = d => d.kind === 'gig' ? (d.target ? link('edit', d.target) : link('add', d.key)) : d.kind === 'shirt' ? link('shirt', ...(d.target ? [d.target] : ['new', d.key])) : link('rename', d.store, d.target);
const draftCard = d => `<div class="banner" role="region" aria-label="Unfinished entry"><b>Unfinished entry</b><p>${esc(draftSummary(d))}</p>
  <div class="pair"><button class="button primary" data-continue="${esc(d.key)}">Continue</button><button class="button" data-discard="${esc(d.key)}">Discard</button></div></div>`;
export const draftBanners = () => app.drafts.map(draftCard).join('');

let warnedFull = false;
function keepDraft() {
  if (!cur || cur.saving) return;
  if (!isDirty()) { if (app.drafts.some(d => d.key === cur.key)) forget(cur.key); return; }
  const d = { key: cur.key, kind: cur.kind, target: cur.target, store: cur.store || null, form: structuredClone(cur.form), start: cur.start, base: cur.base, savedAt: new Date().toISOString() };
  app.drafts = [...app.drafts.filter(x => x.key !== d.key), d];
  store.saveDraft(d).catch(() => { if (!warnedFull) { warnedFull = true; toast('Storage is full, so this entry can\'t be kept if you leave'); } });
}
function forget(key) {
  app.drafts = app.drafts.filter(d => d.key !== key);
  return store.dropDraft(key).catch(() => {});
}
export async function draftClick(e) {
  const go = e.target.closest('[data-continue]'), drop = e.target.closest('[data-discard]');
  if (go) {
    const d = app.drafts.find(x => x.key === go.dataset.continue); if (!d) return true;
    resume = d.key;
    if (location.hash === draftHref(d)) dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = draftHref(d);
  }
  if (drop) {
    const mine = cur?.key === drop.dataset.discard;
    await forget(drop.dataset.discard); if (mine) cur = null;
    dispatchEvent(new HashChangeEvent('hashchange'));
  }
  return !!(go || drop);
}
let resume = null;

// Called when leaving a form by the back gesture or a link. The draft is already saved.
export function leaveForm() {
  if (!cur) return;
  if (isDirty() && !cur.saving) toast('Not saved yet. Your typing is kept: choose Continue to finish');
  cur = null;
}

// ---------- opening ----------
// Returns the page's HTML, or null if the address isn't a form.
export function openForm(page, a, b) {
  const s = app.state;
  let kind, target = null, key, make, base = '', st = null;
  if (page === 'add') { kind = 'gig'; key = a || null; make = M.newGigForm; }
  else if (page === 'edit') { kind = 'gig'; target = a; key = `gig:${a}`; make = () => M.gigForm(s, a); base = M.gigFingerprint(s, a); }
  else if (page === 'shirt') { kind = 'shirt'; target = a && a !== 'new' ? a : null; key = target ? `shirt:${a}` : b || null; make = () => M.shirtForm(s, target); base = target ? M.shirtFingerprint(s, target) : ''; }
  else if (page === 'rename' && M.NAMED.includes(a)) { kind = 'rename'; st = a; target = b; key = `rename:${b}`; make = () => { const r = s[a].get(b); return r ? { name: r.name, from: r.name } : null; }; }
  else return null;

  const drafts = app.drafts.filter(d => key ? d.key === key : d.kind === kind && !d.target), wanted = resume;
  resume = null;
  const draft = drafts.find(d => d.key === wanted);
  if (drafts.length && !draft && !(wanted === 'fresh')) {
    cur = null;
    return `<h1>${kind === 'gig' ? (target ? 'Edit gig' : 'Add a gig') : kind === 'shirt' ? 'Festival T-shirt' : 'Rename everywhere'}</h1>
      <p class="note">You started this and didn't save it.</p>${drafts.map(draftCard).join('')}${key ? '' : '<button class="button" data-start-fresh>Start a different one</button>'}`;
  }
  const form = draft ? structuredClone(draft.form) : make();
  if (!form) { cur = null; return '<p class="empty">Not found. It may have been deleted.</p>'; }
  cur = { key: draft?.key || key || `new-${kind}-${newId()}`, kind, target, store: st, form, start: draft?.start ?? JSON.stringify(form), base: draft?.base ?? base };
  return html();
}
export const startFresh = () => { resume = 'fresh'; };

// ---------- drawing ----------
const html = () => cur.kind === 'gig' ? gigHtml() : cur.kind === 'shirt' ? shirtHtml() : renameHtml();
const redraw = () => { $('#view').innerHTML = html(); };
const input = (path, label, value, { store: st = '', type = 'text', extra = '', error = path } = {}) => `<div class="field" data-field="${error}">
  <label for="f-${path}">${esc(label)}</label><input id="f-${path}" data-path="${path}" ${st ? `data-suggest="${st}" role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="s-${path}"` : ''} type="${type}" value="${esc(value)}" autocomplete="off" enterkeyhint="next" ${extra}>
  ${st ? `<ul class="suggest" id="s-${path}" role="listbox" aria-label="Suggestions" hidden></ul>` : ''}<p class="error" role="alert" hidden></p></div>`;
const tick = (path, label, on) => `<label class="tick"><input type="checkbox" data-path="${path}" ${on ? 'checked' : ''}><span>${label}</span></label>`;
const ends = save => `<p class="error" id="form-error" role="alert" hidden></p><div class="pair ends"><button class="button primary" type="submit">${save}</button><button class="button" type="button" data-cancel>Cancel</button></div>`;

// The date in words, so day and month can't be mixed up whatever order the phone shows them in.
const dateWords = d => /^\d{4}-\d\d-\d\d$/.test(d) ? `${new Date(d + 'T00:00:00').toLocaleDateString('en-AU', { weekday: 'long' })} ${fmt(d)}` : '';
function gigHtml() {
  const f = cur.form, fest = f.where === 'festival';
  const shirtOptions = b => [['', 'None'], ['Y', 'Band T-shirt'], ['F', 'Festival T-shirt'], ...(['', 'Y', 'F'].includes(b.shirt) ? [] : [[b.shirt, b.shirt]])]
    .map(([v, t]) => `<option value="${esc(v)}" ${v === b.shirt ? 'selected' : ''}>${esc(t)}</option>`).join('');
  return `<h1>${cur.target ? 'Edit gig' : 'Add a gig'}</h1>
  ${cur.target ? '<p class="note">Changing a name here changes this gig only. To fix a name everywhere, open its page and choose Rename everywhere.</p>' : ''}
  <form data-form novalidate>
    ${input('date', 'Date', f.date, { type: 'date' })}<p class="note" id="date-words">${dateWords(f.date)}</p>
    <div class="toggle where" role="group" aria-label="Where">${[['venue', 'At a venue'], ['festival', 'At a festival']].map(([v, t]) => `<button type="button" data-where="${v}" aria-pressed="${f.where === v}">${t}</button>`).join('')}</div>
    ${fest ? input('festival', 'Festival', f.festival.t, { store: 'festivals' }) : input('venue', 'Venue', f.venue.t, { store: 'venues' })}
    ${input('city', 'City', f.city.t, { store: 'cities' })}
    ${input('type', 'Type', f.type, { store: 'types', extra: 'placeholder="Such as Tour or Festival"' })}
    <h2>Bands</h2>
    ${f.bands.map((b, i) => `<fieldset class="band"><legend>Band ${i + 1}</legend>
      ${input(`bands-${i}-name`, 'Band name', b.name.t, { store: 'bands', error: `band-${i}` })}
      ${fest ? input(`bands-${i}-stage`, 'Stage', b.stage.t, { store: 'venues', extra: 'placeholder="Optional"' }) : ''}
      <div class="ticks">${tick(`bands-${i}-headliner`, 'Headliner', b.headliner)}${tick(`bands-${i}-intl`, 'International', b.intl)}</div>
      <div class="field"><label for="f-bands-${i}-shirt">T-shirt</label><select id="f-bands-${i}-shirt" data-path="bands-${i}-shirt">${shirtOptions(b)}</select></div>
      ${input(`bands-${i}-notes`, 'Notes', b.notes)}
      ${b.ownCity ? input(`bands-${i}-ownCity`, 'City (this band only)', b.ownCity.t, { store: 'cities' }) : ''}
      ${b.ownType != null ? input(`bands-${i}-ownType`, 'Type (this band only)', b.ownType, { store: 'types' }) : ''}
      <button type="button" class="small danger" data-remove-band="${i}" aria-label="Remove band ${i + 1}">Remove band</button></fieldset>`).join('')}
    <button type="button" class="button" data-add-band>Add another band</button>
    ${ends('Save gig')}</form>`;
}
function shirtHtml() {
  const f = cur.form;
  return `<h1>${cur.target ? 'Edit festival T-shirt' : 'Add a festival T-shirt'}</h1><form data-form novalidate>
    ${input('festival', 'Festival', f.festival.t, { store: 'festivals' })}${input('year', 'Year', f.year, { extra: 'inputmode="numeric" maxlength="4"' })}
    ${input('type', 'Type', f.type, { extra: 'placeholder="Such as T-shirt or Hoodie"' })}${input('description', 'Description', f.description)}${ends('Save T-shirt')}</form>
    ${cur.target ? '<button class="danger" data-delete-shirt>Delete this T-shirt</button>' : ''}`;
}
function renameHtml() {
  const n = M.gigsUsing(app.state, cur.store, cur.target).size;
  return `<h1>Rename everywhere</h1><p class="note">This changes the ${WORD[cur.store]} “${esc(cur.form.from)}” on every gig that uses it: ${plural(n, 'gig')}. The old name is remembered, so a later import still recognises it.</p>
    <form data-form novalidate>${input('name', 'New name', cur.form.name)}${ends('Next')}</form>`;
}

// ---------- typing ----------
const parts = p => p.split('-');
function setPath(path, v) {
  const f = cur.form, [a, i, k] = parts(path);
  if (a !== 'bands') { if (f[a] && typeof f[a] === 'object') f[a].t = v; else f[a] = v; return; }
  const b = f.bands[i];
  if (b[k] && typeof b[k] === 'object') b[k].t = v; else b[k] = v;
  if (k === 'headliner') f.headTouched = true;
  if (k === 'intl') b.intlTouched = true;
  // "International" starts as it was for that band last time.
  if (k === 'name' && !b.setId && !b.intlTouched) {
    const hit = text(v) && new M.Tx(app.state).find('bands', v);
    b.intl = !!hit && M.lastIntl(app.state, hit.rec.id);
    const box = $(`[data-path="bands-${i}-intl"]`); if (box) box.checked = b.intl;
  }
}
const namesFor = st => st === 'types' ? M.usedTypes(app.state) : M.usedNames(app.state, st).map(r => r.name).filter(n => st !== 'venues' || n !== 'Unknown venue');
function showSuggestions(el) {
  const ul = $('#s-' + el.dataset.path); if (!ul) return;
  const found = M.suggest(namesFor(el.dataset.suggest), el.value).filter(n => n !== el.value);
  ul.innerHTML = found.map(n => `<li role="option"><button type="button" tabindex="-1" data-pick="${esc(n)}">${esc(n)}</button></li>`).join('');
  ul.hidden = !found.length; el.setAttribute('aria-expanded', String(!!found.length));
}
const hideSuggestions = () => document.querySelectorAll('.suggest').forEach(u => { u.hidden = true; });

export function formInput(e) {
  const p = e.target.dataset?.path; if (!cur || !p) return;
  setPath(p, e.target.type === 'checkbox' ? e.target.checked : e.target.value);
  if (e.target.dataset.suggest) showSuggestions(e.target);
  if (p === 'date' && $('#date-words')) $('#date-words').textContent = dateWords(cur.form.date);
  const err = e.target.closest('.field')?.querySelector('.error'); if (err) err.hidden = true;
  keepDraft();
}
export function formKey(e) {
  if (!cur || e.key !== 'Enter' || !e.target.dataset?.path || cur.kind === 'rename') return;
  e.preventDefault();                                             // Enter moves on; only the Save button saves
  hideSuggestions();
  const all = [...document.querySelectorAll('[data-form] input, [data-form] select')]; all[all.indexOf(e.target) + 1]?.focus();
}
export function formFocusOut(e) {
  const ul = e.target.dataset?.path && $('#s-' + e.target.dataset.path);
  if (ul) setTimeout(() => { ul.hidden = true; }, 200);
}
export async function formClick(e) {
  if (!cur) return;
  const q = s => e.target.closest(s), f = cur.form;
  const pick = q('[data-pick]'), where = q('[data-where]'), rem = q('[data-remove-band]');
  if (pick) {
    const el = pick.closest('.field').querySelector('input');
    el.value = pick.dataset.pick; setPath(el.dataset.path, el.value); hideSuggestions(); keepDraft();
  } else if (where && where.dataset.where !== f.where) {
    f.where = where.dataset.where;
    if (!cur.target && !f.headTouched && f.bands[0]) f.bands[0].headliner = f.where === 'venue';   // only a non-festival gig starts with a headliner
    redraw(); keepDraft();
  } else if (q('[data-add-band]')) {
    f.bands.push(M.newBand(!f.bands.length && f.where === 'venue')); redraw(); keepDraft(); $(`#f-bands-${f.bands.length - 1}-name`).focus();
  } else if (rem) {
    const i = +rem.dataset.removeBand, b = f.bands[i], mine = cur;
    if (cur.target && b.setId && f.bands.filter(x => x.setId || text(x.name.t)).length === 1) {
      const v = await ask('Delete the gig instead?', `<p>${esc(text(b.name.t) || 'This')} is the only band on this gig. A gig needs at least one band.</p>`, [{ label: 'Delete the gig', value: 'gig', danger: true }, { label: 'Keep it', value: null, primary: true }]);
      if (v === 'gig' && cur === mine) await deleteGigNow(cur.target, cur.key);
      return;
    }
    if (b.setId) f.removed.push(b.setId);
    f.bands.splice(i, 1); if (!f.bands.length) f.bands.push(M.newBand(f.where === 'venue'));
    redraw(); keepDraft();
  } else if (q('[data-cancel]')) await cancel();
  else if (q('[data-delete-shirt]')) await deleteShirtNow();
}
async function cancel() {
  const mine = cur;
  if (isDirty() && !await ask('Throw away what you typed?', cur.target ? '<p>What was saved before stays as it was.</p>' : '', [{ label: 'Throw it away', value: true, danger: true }, { label: 'Keep typing', value: null, primary: true }])) return;
  if (cur !== mine) return;
  mine.saving = true; await forget(mine.key); cur = null;
  if (history.length > 1) history.back(); else location.hash = '#/home';
}

// ---------- saving ----------
function showProblems(list) {
  document.querySelectorAll('[data-form] .error').forEach(p => { p.hidden = true; });
  for (const p of list) { const el = $(`[data-field="${p.field}"] .error`); if (el) { el.textContent = p.message; el.hidden = false; } }
  const all = $('#form-error'); all.hidden = !list.length; all.textContent = list.length ? `Not saved. ${list.map(p => p.message).join(' ')}` : '';
  if (list.length) { const el = $(`[data-field="${list[0].field}"] input`); el?.focus({ preventScroll: true }); el?.scrollIntoView({ block: 'center' }); }
}

// "Did you mean...?" for look-alike names and old names. Returns the choices, or null to go back to typing.
async function settleNames(find) {
  const choices = {};
  for (let q; (q = find(choices)[0]);) {
    const word = WORD[q.store], old = q.status === 'old', first = q.matches[0];
    const v = await ask(old ? `Did you mean ${first.name}?` : q.matches.length === 1 ? `Did you mean ${first.name}?` : 'Did you mean one of these?',
      old ? `<p>“${esc(q.typed)}” is an old name of ${esc(first.name)}.</p>` : `<p>You typed “${esc(q.typed)}”.</p>`,
      [...q.matches.map(m => ({ label: `Yes, use ${m.name}`, value: m.id, primary: true })), { label: `No, it's a new ${word}`, value: 'new' }]);
    if (v == null) return null;
    choices[q.key] = v;
  }
  return choices;
}

export async function submitForm() {
  const c = cur; if (!c || c.saving || c.busy) return;
  c.busy = true;
  try { await (c.kind === 'gig' ? submitGig(c) : c.kind === 'shirt' ? submitShirt(c) : submitRename(c)); } finally { c.busy = false; }
}

class Changed extends Error {}
async function save(c, what, fn, done) {
  c.saving = true;                                                 // from here, typing can't recreate the draft
  let out;
  for (;;) {
    try { out = await change(tx => { if (c.target && !c.force && c.check(tx.state) !== c.base) throw new Changed(); return fn(tx); }, { dropDrafts: [c.key] }); break; } catch (e) {
      c.saving = false; keepDraft();
      if (!(e instanceof Changed)) { await notSaved(e, what, saveBackup); return false; }
      const gone = c.check(app.state) === 'gone';
      const v = await ask(gone ? 'This was deleted' : 'This was changed in another window',
        gone ? '<p>It was deleted after you opened it here. Your typing is still here.</p>' : '<p>Newer changes were saved after you opened it here, so yours were not saved over them. Your typing is still here.</p>',
        [{ label: gone ? 'Save mine as a new one' : 'Use mine instead', value: 'force' }, ...(gone ? [] : [{ label: 'Open the newer version', value: 'open' }]), { label: 'Go back to my typing', value: null, primary: true }]);
      if (v === 'open') { await forget(c.key); c.saving = true; cur = null; dispatchEvent(new HashChangeEvent('hashchange')); return false; }
      if (v !== 'force') return false;
      c.force = true; c.saving = true;
    }
  }
  if (cur === c) cur = null;
  protectStorage();
  done(out);
  return true;
}

async function submitGig(c) {
  const f = c.form;
  const problems = M.gigProblems(f); showProblems(problems); if (problems.length) return;
  c.check = s => M.gigFingerprint(s, c.target);
  const was = JSON.parse(c.start);                                 // what the form held when it opened: no need to ask about that again
  if (isFarAhead(f.date, todayIso()) && f.date !== was.date && !await ask('Check the date', `<p>${fmt(f.date)} is more than two years away. Is that right?</p>`, [{ label: 'Yes, that\'s right', value: true, primary: true }, { label: 'Change it', value: null }])) return;
  const choices = await settleNames(ch => M.nameQuestions(app.state, f, ch)); if (!choices) return;
  const twice = M.repeatedBands(f).filter(n => ![...(c.okTwice || []), ...M.repeatedBands(was)].includes(n));
  if (twice.length) {
    if (!await ask('Same band twice?', `<p>${esc(twice.join(', '))} is on this gig more than once.</p>`, [{ label: 'Yes, they played twice', value: true, primary: true }, { label: 'Go back', value: null }])) return;
    c.okTwice = twice;
  }
  await save(c, 'The gig', tx => M.saveGig(tx, f, choices), id => { toast('Gig saved'); location.replace(link('gig', id)); });
}
async function submitShirt(c) {
  const problems = M.shirtProblems(c.form); showProblems(problems); if (problems.length) return;
  c.check = s => M.shirtFingerprint(s, c.target);
  const choices = await settleNames(ch => M.nameQuestions(app.state, { where: 'festival', festival: c.form.festival, bands: [] }, ch)); if (!choices) return;
  await save(c, 'The T-shirt', tx => M.saveShirt(tx, c.form, choices), () => { toast('T-shirt saved'); location.replace('#/tshirts'); });
}
async function submitRename(c) {
  const name = text(c.form.name), rec = app.state[c.store].get(c.target), word = WORD[c.store];
  if (!rec) return showProblems([{ field: 'name', message: 'This has since been joined or removed.' }]);
  if (!name) return showProblems([{ field: 'name', message: 'Type a new name.' }]);
  if (name === rec.name) return showProblems([{ field: 'name', message: 'That is already its name.' }]);
  if (/^\?*$/.test(name) || keyOf(name) === keyOf('Unknown venue')) return showProblems([{ field: 'name', message: 'Choose a real name.' }]);
  showProblems([]);
  const n = plural(M.gigsUsing(app.state, c.store, c.target).size, 'gig'), found = M.checkName(app.state, c.store, name, c.target);
  let into = found.status === 'existing' ? found.matches[0] : null;
  if (found.status === 'similar') {
    const v = await ask(`Did you mean ${found.matches[0].name}?`, `<p>There is already a ${word} called ${esc(found.matches[0].name)}. You typed “${esc(name)}”.</p>`,
      [{ label: `Yes, join with ${found.matches[0].name}`, value: 'join', primary: true }, { label: `No, use “${name}”`, value: 'new' }]);
    if (!v) return;
    if (v === 'join') into = found.matches[0];
  }
  const ok = into
    ? await ask(`Join these two ${WORD[c.store]}s?`, `<p>There is already a ${word} called <b>${esc(into.name)}</b>. Joining makes “${esc(rec.name)}” and “${esc(into.name)}” one ${word}, and ${n} will change.</p><p>This can't be undone, except by restoring a backup.</p>`,
      [{ label: 'Yes, join them', value: true, primary: true }, { label: 'No, change nothing', value: null }])
    : await ask(`${n} will change`, `<p>“${esc(rec.name)}” will become “${esc(name)}” everywhere.</p>`, [{ label: 'Rename everywhere', value: true, primary: true }, { label: 'Cancel', value: null }]);
  if (!ok) return;
  c.check = s => s[c.store].get(c.target)?.name || 'gone'; c.base = rec.name;
  const kind = { bands: 'band', venues: 'venue', festivals: 'festival', cities: 'city' }[c.store];
  await save(c, 'The new name', tx => into && tx.get(c.store, into.id) ? M.joinRecords(tx, c.store, c.target, into.id) : M.renameRecord(tx, c.store, c.target, name),
    id => { toast(into ? 'Joined' : 'Renamed'); location.replace(link(kind, id)); });
}

// ---------- deleting ----------
export async function deleteGigNow(id, draftKey) {
  try { await change(tx => M.deleteGig(tx, id), { dropDrafts: [draftKey || `gig:${id}`] }); } catch (e) { return notSaved(e, 'The change', saveBackup); }
  cur = null;
  toast('Gig deleted. Restore it from More, then Recently deleted');
  location.replace('#/gigs');
}
async function deleteShirtNow() {
  const id = cur.target, s = cur.form;
  if (!await ask('Delete this T-shirt?', `<p>${esc(`${s.festival.o} ${s.year}`)} ${esc(s.description)}</p><p>You can restore it for 30 days.</p>`, [{ label: 'Delete', value: true, danger: true }, { label: 'Keep it', value: null, primary: true }])) return;
  try { await change(tx => M.deleteShirt(tx, id), { dropDrafts: [`shirt:${id}`] }); } catch (e) { return notSaved(e, 'The change', saveBackup); }
  cur = null; toast('T-shirt deleted'); location.replace('#/tshirts');
}
