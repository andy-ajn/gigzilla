// The friends and genres pages: the two lists, one friend or genre, looking friends up together, and adding a friend to past gigs.
import { app, change, notSaved } from './app.js';
import * as M from './core/model.js';
import { MAX_METAL } from './core/genres.js';
import { fmt, todayIso } from './core/names.js';
import * as V from './core/views.js';
import { $, esc, plural, link, list, section, tiles, ask, toast, genreOptions } from './ui.js';
import { gigList, ui, filterBar, filtered, filtering, sortBar, sortOf } from './pages.js';
import { saveBackup } from './files.js';

const all = () => M.rowsOf(app.state), past = () => V.pastRows(app.state, todayIso()), future = () => V.futureRows(app.state, todayIso());
const missing = '<p class="empty">Not found. It may have been joined or deleted.</p>';
const known = rec => rec.oldNames?.length ? `<p class="note">Also known as: ${esc(rec.oldNames.join(', '))}</p>` : '';

// ---------- friends ----------
function friends() {
  const any = M.liveFriends(app.state).length, rows = filtered(), soon = future(), q = ui.query.toLowerCase().trim();
  const people = V.inOrder(V.friendCounts(app.state, rows).filter(f => (f.n || !filtering()) && (!q || f.name.toLowerCase().includes(q))), sortOf('friends'));
  const item = f => { const mine = V.withFriends(rows, [f.id]), n = V.gigCount(V.withFriends(soon, [f.id])); return { href: link('friend', f.id), title: f.name, sub: [mine.length ? `Last together ${fmt(mine.at(-1).date)}` : '', n ? `${n} upcoming` : ''].filter(Boolean).join(' · '), side: f.n }; };
  return `<h1>Friends</h1>${any ? filterBar() + sortBar('friends') + `<p class="note">${plural(people.length, 'result')} · number on the right is gigs</p>${list(people.map(item))}` : '<p class="note">Nobody yet. Add someone here, or under Who came? on a gig.</p>'}
    ${any > 1 ? '<a class="button" href="#/together">Look up friends together</a>' : ''}<a class="button primary" href="#/newfriend">Add a friend</a>`;
}
// Bands first, always. The dates are behind the Gigs button.
function together(rows, soon) {
  const gigs = ui.view === 'gigs', bands = V.top(rows, 'bandId');
  return tiles([[V.gigCount(rows), V.gigCount(rows) === 1 ? 'gig together' : 'gigs together'], [bands.length, bands.length === 1 ? 'band together' : 'bands together']], 'four') +
    (rows.length ? `<p class="note">First ${fmt(rows[0].date)} · Last ${fmt(rows.at(-1).date)}</p>` : '') +
    `<div class="toggle" role="group" aria-label="What to list">${[['bands', 'Bands'], ['gigs', 'Gigs']].map(([v, t]) => `<button type="button" data-view="${v}" aria-pressed="${(ui.view === 'gigs') === (v === 'gigs')}">${t}</button>`).join('')}</div>` +
    (gigs ? (rows.length ? gigList(rows) : '<p class="empty">No past gigs yet.</p>') + (soon.length ? section('Coming up', gigList(soon, 1)) : '')
      : (bands.length ? `<p class="note">Number of gigs</p>${list(bands.map(b => ({ href: link('band', b.id), title: b.name, side: b.n })))}` : '<p class="empty">No past gigs yet.</p>') + (soon.length ? `<p class="note">${plural(V.gigCount(soon), 'upcoming gig')}, listed under Gigs.</p>` : ''));
}
function friend(id) {
  const f = app.state.friends.get(id);
  if (!f || f.deletedAt) return missing;
  return `<h1>${esc(f.name)}</h1>${together(V.withFriends(past(), [id]), V.withFriends(future(), [id]))}
    <a class="button primary" href="${link('addto', id)}">Add to gigs</a><div class="pair"><a class="button" href="${link('rename', 'friends', id)}">Rename everywhere</a><button class="danger" data-delete-friend="${esc(id)}">Delete</button></div>${known(f)}`;
}
// The address holds the choice, #/together/and/ID,ID, so going back keeps it.
const choice = (how, ids) => ({ how: how === 'or' ? 'or' : 'and', ids: (ids || '').split(',').filter(i => app.state.friends.has(i) && !app.state.friends.get(i).deletedAt) });
function togetherPage(h, i) {
  const { how, ids } = choice(h, i), people = [...M.liveFriends(app.state)].sort((a, b) => a.name.localeCompare(b.name));
  if (!people.length) return '<h1>Look up friends</h1><p class="empty">Nobody on the friends list yet.</p>';
  const names = people.filter(f => ids.includes(f.id)).map(f => f.name);
  return `<h1>Look up friends</h1><fieldset class="band"><legend>Who was there?</legend><div class="ticks">${people.map(f => `<label class="tick"><input type="checkbox" data-with="${esc(f.id)}" ${ids.includes(f.id) ? 'checked' : ''}><span>${esc(f.name)}</span></label>`).join('')}</div></fieldset>
    <div class="toggle" role="group" aria-label="How to match">${[['and', 'And', 'all of them were there'], ['or', 'Or', 'any of them was there']].map(([v, t, s]) => `<button type="button" data-how="${v}" aria-pressed="${how === v}" aria-label="${t}: ${s}">${t}<small>${s}</small></button>`).join('')}</div>
    ${ids.length ? `<h2>${esc(names.length > 2 ? `${names.slice(0, -1).join(', ')} ${how} ${names.at(-1)}` : names.join(` ${how} `))}</h2><p class="note">Others may have been there too.</p>${together(V.withFriends(past(), ids, how), V.withFriends(future(), ids, how))}` : '<p class="empty">Tick the friends to look up.</p>'}`;
}
const chooseTogether = (how, ids) => location.replace(ids.length ? link('together', how, ids.join(',')) : link('together', how));

// ---------- adding a friend to several gigs ----------
const gigsNewestFirst = () => [...V.group(all(), r => r.gigId)].map(([id, rows]) => ({ id, rows })).reverse();
function addTo(id) {
  const f = app.state.friends.get(id);
  if (!f || f.deletedAt) return missing;
  if (ui.pick?.friend !== id) ui.pick = { friend: id, gigs: new Set(), year: '', q: '' };
  const years = [...new Set(all().map(r => r.date.slice(0, 4)))].reverse();
  return `<h1>Add ${esc(f.name)} to gigs</h1><p class="note">Tick the gigs ${esc(f.name)} was at, then save once. Your ticks stay while you search or change the year.</p>
    <input type="search" id="pick-q" class="search" placeholder="Search these gigs" aria-label="Search these gigs" value="${esc(ui.pick.q)}" autocomplete="off">
    <div class="filters"><select id="pick-year" aria-label="Year"><option value="">All years</option>${years.map(y => `<option ${ui.pick.year === y ? 'selected' : ''}>${y}</option>`).join('')}</select></div>
    <div id="pick-list">${pickList()}</div>
    <div class="pair ends sticky"><button class="button primary" id="pick-save" data-save-pick ${ui.pick.gigs.size ? '' : 'disabled'}>${pickLabel()}</button><button class="button" data-cancel-pick>Cancel</button></div>`;
}
const pickLabel = () => ui.pick.gigs.size ? `Add to ${plural(ui.pick.gigs.size, 'gig')}` : 'Add to gigs';
function pickList() {
  const { friend: id, gigs, year, q } = ui.pick, words = q.toLowerCase().trim();
  const found = gigsNewestFirst().filter(({ rows }) => (!year || rows[0].date.startsWith(year)) && (!words || rows.some(r => [fmt(r.date), r.band, r.venue, r.festival, r.city].some(v => v.toLowerCase().includes(words)))));
  return found.length ? found.map(({ id: g, rows: [r, ...rest] }) => {
    const there = r.friendIds.includes(id);
    return `<label class="tick change"><input type="checkbox" data-pick-gig="${esc(g)}" ${there || gigs.has(g) ? 'checked' : ''} ${there ? 'disabled' : ''}><span><b>${esc(V.placeOf(r))}</b><small>${esc([fmt(r.date), [r, ...rest].map(x => x.band).join(', ')].join(' · '))}</small>${there ? '<small><b>Already on this gig</b></small>' : ''}</span></label>`;
  }).join('') : '<p class="empty">Nothing matches.</p>';
}
async function savePick(el) {
  const { friend: id, gigs } = ui.pick, name = app.state.friends.get(id)?.name;
  el.disabled = true;
  let n;
  try { n = await change(tx => M.addFriendToGigs(tx, id, [...gigs])); } catch (e) { await notSaved(e, `Adding ${name} to gigs`, saveBackup); el.disabled = false; return; }
  ui.pick = null; toast(`${name} added to ${plural(n, 'gig')}`); location.replace(link('friend', id));
}

// ---------- genres ----------
function genres() {
  const rows = all(), before = past(), s = app.state;
  const item = (id, name) => { const rs = rows.filter(r => V.inGenre(r, id)); return { href: link('genre', id), title: name, sub: plural(V.uniq(rs, 'bandId'), 'band'), side: V.gigCount(before.filter(r => V.inGenre(r, id))) }; };
  const g = M.genreList(s), metal = g.filter(x => x.metal), rest = g.filter(x => !x.metal);
  return `<h1>Genres</h1><p class="note">Each band has one genre. The number on the right is past gigs.</p>
    <a class="button primary" href="#/suggest">Suggest genres</a>
    <section><h2>Metal</h2>${list([item('metal', 'Metal (all)'), ...metal.map(x => item(x.id, x.name))])}</section>
    <section><h2>Other genres</h2>${rest.length ? list(rest.map(x => item(x.id, x.name))) : '<p class="empty">None</p>'}</section>
    <section><h2>Not set</h2>${list([item('none', 'No genre yet')])}</section><a class="button" href="#/newgenre">Add a genre</a>
    <p class="note">The list can hold up to ${MAX_METAL} metal genres. Open a genre to rename, join or delete it.</p>`;
}
function genre(id) {
  const rec = app.state.genres.get(id), name = id === 'metal' ? 'Metal (all)' : id === 'none' ? 'No genre yet' : rec?.name;
  if (!name) return missing;
  const rows = past().filter(r => V.inGenre(r, id)), seen = new Set(rows.map(r => r.bandId)), soon = V.top(future().filter(r => V.inGenre(r, id) && !seen.has(r.bandId)), 'bandId');
  const bands = V.top(rows, 'bandId');
  return `<h1>${esc(name)}</h1>${rec?.metal ? '<p class="note">A metal genre</p>' : ''}${tiles([[V.gigCount(rows), V.gigCount(rows) === 1 ? 'gig' : 'gigs'], [bands.length, bands.length === 1 ? 'band' : 'bands'], [rows.length, rows.length === 1 ? 'set' : 'sets']])}
    ${bands.length ? section('Bands', list(bands.slice(0, ui.limit).map(b => ({ href: link('band', b.id), title: b.name, sub: id === 'metal' ? b.rows[0].genre : '', side: b.n }))) + (bands.length > ui.limit ? '<button class="more" data-more>Show more</button>' : ''), 'Number of gigs') : soon.length ? '' : '<p class="empty">No bands yet.</p>'}
    ${soon.length ? section('Only upcoming', list(soon.map(b => ({ href: link('band', b.id), title: b.name })))) : ''}
    ${id === 'none' ? '<a class="button primary" href="#/suggest">Suggest genres</a>' : ''}
    ${rec ? `<div class="pair"><a class="button" href="${link('rename', 'genres', id)}">Rename everywhere</a><button class="danger" data-delete-genre="${esc(id)}">Delete</button></div><p class="note">To join two genres, rename one to the other's name.</p>${known(rec)}` : ''}`;
}

export const LIST_PAGES = { friends, friend, together: togetherPage, addto: addTo, genres, genre };
const redraw = () => dispatchEvent(new Event('gigs:redraw'));
const here = () => location.hash.split('/').slice(2).map(decodeURIComponent);

export const LIST_ACTIONS = {
  view: el => { ui.view = el.dataset.view; redraw(); },
  how: el => chooseTogether(el.dataset.how, choice(...here()).ids),
  savePick,
  cancelPick: () => { const id = ui.pick.friend; ui.pick = null; if (history.length > 1) history.back(); else location.hash = link('friend', id); },
  deleteFriend: async el => {
    const f = app.state.friends.get(el.dataset.deleteFriend); if (!f) return;
    const n = M.gigsUsing(app.state, 'friends', f.id).size;
    if (!await ask(`Delete ${f.name}?`, `<p>${plural(n, 'gig')} ${n === 1 ? 'is' : 'are'} affected. ${esc(f.name)} comes off ${n === 1 ? 'it' : 'them'}, and nothing else changes.</p><p>You can restore ${esc(f.name)} for 30 days from Settings, then Recently deleted.</p>`, [{ label: 'Delete friend', value: true, danger: true }, { label: 'Keep', value: null, primary: true }])) return;
    try { await change(tx => M.deleteFriend(tx, f.id)); } catch (e) { return notSaved(e, 'The change', saveBackup); }
    toast(`${f.name} deleted. Restore from Settings, then Recently deleted`); location.replace('#/friends');
  },
  deleteGenre: async el => {
    const g = app.state.genres.get(el.dataset.deleteGenre); if (!g) return;
    const n = M.bandsWithGenre(app.state, g.id).length, others = M.genreList(app.state).filter(x => x.id !== g.id);
    const asked = ask(`Delete ${g.name}?`, `<p>${n ? `${plural(n, 'band')} ${n === 1 ? 'uses' : 'use'} it.` : 'No bands use it.'}</p>${n ? `<div class="field"><label for="move-to">Move ${n === 1 ? 'that band' : 'those bands'} to</label><select id="move-to">${genreOptions(others, '', 'No genre')}</select></div>` : ''}<p>This can't be undone, except by restoring a backup.</p>`,
      [{ label: 'Delete genre', value: true, danger: true }, { label: 'Keep it', value: null, primary: true }]), move = $('#move-to');
    if (!await asked) return;
    try { await change(tx => M.deleteGenre(tx, g.id, move?.value || null)); } catch (e) { return notSaved(e, 'The change', saveBackup); }
    toast(`${g.name} deleted`); location.replace('#/genres');
  }
};
export async function listInput(e) {
  const t = e.target, d = t.dataset;
  if (e.type === 'input') {
    if (t.id === 'pick-q') { ui.pick.q = t.value; $('#pick-list').innerHTML = pickList(); }
    return;
  }
  if (t.id === 'pick-year') { ui.pick.year = t.value; $('#pick-list').innerHTML = pickList(); }
  if (d.pickGig) {
    if (t.checked) ui.pick.gigs.add(d.pickGig); else ui.pick.gigs.delete(d.pickGig);
    const b = $('#pick-save'); b.disabled = !ui.pick.gigs.size; b.textContent = pickLabel();
  }
  if (d.with) { const { how, ids } = choice(...here()); chooseTogether(how, t.checked ? [...ids, d.with] : ids.filter(i => i !== d.with)); }
  if (d.setGenre) {
    const id = d.setGenre, genreId = t.value || null;
    try { await change(tx => M.setGenre(tx, id, genreId)); toast(genreId ? `Genre set to ${app.state.genres.get(genreId)?.name}` : 'Genre cleared'); } catch (x) { await notSaved(x, 'The genre', saveBackup); }
    redraw();
  }
}
