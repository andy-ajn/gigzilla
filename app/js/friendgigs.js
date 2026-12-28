// The page for adding gigs from a friend's file, with who went and the ticket price. Nothing is saved until Add is tapped.
import { app, change, notSaved, protectStorage } from './app.js';
import { planFriendGigs, peopleIn, addFriendGigs } from './core/friendgigs.js';
import { fmt, keyOf } from './core/names.js';
import { fmtPrice } from './core/values.js';
import { $, esc, num, plural, toast } from './ui.js';
import { saveBackup } from './files.js';

let cur = null;                         // { file, people, me, off, use, busy }. me: null until answered, '' if not listed
export const canAdd = file => file.gigs.some(g => g.full);
export function startAdding(file, myName) {
  const people = peopleIn(file), found = people.find(n => myName && keyOf(n) === keyOf(myName));
  cur = { file, people, me: found ?? (people.length ? null : ''), off: new Set(), use: {}, busy: false };
  tickMine();
}
// New gigs start ticked only if the reader is listed on them. Gigs already in the diary aren't affected: the reader was there.
function tickMine() { for (const x of plan().news) cur.off[x.listed ? 'delete' : 'add'](x.i); }
const groups = p => ({ listed: p.news.filter(x => x.listed), others: p.news.filter(x => !x.listed) });
const plan = () => planFriendGigs(app.state, cur.file, cur.me || '');
export const toAdd = () => { const p = plan(); return p.news.length + p.updates.length; };

const short = l => l.length > 4 ? `${l.slice(0, 3).join(', ')} and ${l.length - 3} more` : l.join(', ');
const cost = c => c == null ? '' : c ? fmtPrice(c) : 'Free';
const ticked = p => [p.news, p.updates].map(l => l.filter(x => !cur.off.has(x.i)).length);
const buttonText = p => { const [a, b] = ticked(p); return a || !b ? `Add ${plural(a, 'gig')}${b ? ` and update ${num(b)}` : ''}` : `Update ${plural(b, 'gig')}`; };
const box = (x, title, lines) => `<label class="tick"><input type="checkbox" data-from-friend="${x.i}" ${cur.off.has(x.i) ? '' : 'checked'}><span><b>${esc(title)}</b>${lines.filter(Boolean).map(l => `<small>${esc(l)}</small>`).join('')}</span></label>`;
const newBox = x => box(x, x.gig.festival || x.gig.venue, [[fmt(x.gig.date), x.gig.city, short(x.gig.bands.map(b => b.name))].filter(Boolean).join(' · '), x.price == null ? '' : `Ticket price: ${cost(x.price)}`, x.people.length ? `Who came: ${x.people.join(', ')}` : '']);
const both = kind => `<div class="pair"><button type="button" class="button" data-tick-all="${kind}">Tick all</button><button type="button" class="button" data-untick-all="${kind}">Untick all</button></div>`;

function addFromPage() {
  if (!cur) return '<h1>Add gigs from a friend</h1><p class="empty">Load your friend\'s file first.</p><a class="button" href="#/sharing">Go to Sharing</a>';
  const p = plan(), who = cur.file.from, { listed, others } = groups(p);
  if (!p.news.length && !p.updates.length) return `<h1>Add gigs from ${esc(who)}</h1><p class="empty">You already have everything in this file.</p><a class="button" href="#/compare">Back to comparing</a>`;
  return `<h1>Add gigs from ${esc(who)}</h1><p class="note">Nothing is saved until you tap the button at the bottom.</p>
    ${cur.people.length ? `<div class="field"><label for="which-me">Which of these people is you?</label><select id="which-me">${cur.me == null ? '<option value="?" selected>Choose…</option>' : ''}<option value="" ${cur.me === '' ? 'selected' : ''}>I'm not listed</option>${cur.people.map(n => `<option value="${esc(n)}" ${n === cur.me ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select><p class="note">This ticks the gigs you're listed on. You're left out of Who came, because this is your diary.</p><p class="error" id="which-me-error" role="alert" hidden>Choose your name, or “I'm not listed”.</p></div>` : ''}
    ${listed.length ? `<section><h2>You're listed on (${num(listed.length)})</h2><p class="note">Untick any gigs you weren't at.</p>${listed.length > 3 ? both('listed') : ''}${listed.map(newBox).join('')}</section>` : ''}
    ${p.updates.length ? `<section><h2>Already in your diary (${num(p.updates.length)})</h2><p class="note">These add what's missing. Prices and people you've already entered stay as they are.</p>${p.updates.length > 3 ? both('updates') : ''}
      ${p.updates.map(x => box(x, x.place, [fmt(x.date), x.price == null ? '' : `Adds ticket price: ${cost(x.price)}`, x.people.length ? `Adds to Who came: ${x.people.join(', ')}` : ''])).join('')}</section>` : ''}
    ${others.length ? `<section><h2>Other gigs (${num(others.length)})</h2><p class="note">${cur.me ? 'You aren\'t listed on these. ' : ''}Tick any you were at.</p>${others.length > 3 ? both('others') : ''}${others.map(newBox).join('')}</section>` : ''}
    ${p.back.length ? `<p class="warn">${esc(p.back.join(', '))} ${p.back.length === 1 ? 'is' : 'are'} in Recently deleted. Adding them to a gig brings them back to your friends, and to their earlier gigs.</p>` : ''}
    ${p.similar.length ? `<section><h2>Did you mean…? (${num(p.similar.length)})</h2>${p.similar.map((s, i) => `<fieldset class="clash"><legend>“${esc(s.name)}” looks like ${esc(s.match)}</legend>
      <label class="tick"><input type="radio" name="same-${i}" data-same="${esc(s.key)}" value="" ${cur.use[s.key] ? '' : 'checked'}><span>Keep ${esc(s.name)} as a separate name</span></label>
      <label class="tick"><input type="radio" name="same-${i}" data-same="${esc(s.key)}" value="${esc(s.matchId)}" ${cur.use[s.key] ? 'checked' : ''}><span>Use ${esc(s.match)}</span></label></fieldset>`).join('')}</section>` : ''}
    <div class="pair ends sticky"><button type="button" class="button primary" data-add-from ${ticked(p).some(Boolean) ? '' : 'disabled'}>${buttonText(p)}</button><a class="button" href="#/compare">Cancel</a></div>`;
}
const redraw = () => dispatchEvent(new Event('gigs:redraw'));
function showCount() { const p = plan(), b = $('[data-add-from]'); if (b) { b.textContent = buttonText(p); b.disabled = !ticked(p).some(Boolean); } }

export function addFromInput(t) {
  if (!cur) return;
  if (t.dataset.fromFriend) { cur.off[t.checked ? 'delete' : 'add'](+t.dataset.fromFriend); showCount(); }
  if (t.dataset.same) { if (t.value) cur.use[t.dataset.same] = t.value; else delete cur.use[t.dataset.same]; }
  if (t.id === 'which-me' && t.value !== '?') { cur.me = t.value; tickMine(); redraw(); $('#which-me')?.focus({ preventScroll: true }); }
}
const tickAll = (kind, on) => { const p = plan(); for (const x of { ...groups(p), updates: p.updates }[kind]) cur.off[on ? 'delete' : 'add'](x.i); redraw(); };
async function addFrom() {
  const c = cur; if (!c || c.busy) return;
  if (c.me == null) { $('#which-me-error').hidden = false; $('#which-me').focus(); $('#which-me').scrollIntoView({ block: 'center' }); return; }
  c.busy = true;
  try {
    const n = await change(tx => addFriendGigs(tx, c.file, { me: c.me, off: c.off, use: c.use }));
    protectStorage(); toast([n.added ? `Added ${plural(n.added, 'gig')}` : '', n.updated ? `${n.added ? 'updated' : 'Updated'} ${plural(n.updated, 'gig')}` : ''].filter(Boolean).join(' and ') || 'You already have these gigs');
    location.replace('#/compare');
  } catch (e) { await notSaved(e, 'These gigs', saveBackup); } finally { c.busy = false; }
}
export const ADD_FROM_PAGES = { addfrom: addFromPage };
export const ADD_FROM_ACTIONS = { addFrom, tickAll: el => tickAll(el.dataset.tickAll, true), untickAll: el => tickAll(el.dataset.untickAll, false) };
