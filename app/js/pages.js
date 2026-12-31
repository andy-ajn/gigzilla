// The pages for looking things up. Each returns HTML; nothing here changes any records.
import { app } from './app.js';
import { APP_NAME, PREFIX } from './config.js';
import { fmt, todayIso, until, isoDay, daysBetween, LONG_MONTHS, UNKNOWN_VENUE, keyOf } from './core/names.js';
import { rowsOf, recentlyDeleted, genreList } from './core/model.js';
import * as V from './core/views.js';
import { canRate } from './core/model.js';
import { setlistTools, setlistInside, songLines } from './setlists.js';
import { songsIn, findSong } from './core/songs.js';
import { onSetlistFm } from './core/setlistfm.js';
import { pictureLink } from './picture.js';
import { fmtPrice, fmtRating, stars, parseLink, fileSize } from './core/values.js';
import { kindName } from './core/photos.js';
import { rater } from './rating.js';
import { gigPhotos, thumb } from './photos.js';
import { esc, num, plural, link, bars, list, section, tiles, fold, genreOptions } from './ui.js';
import { reportView } from './reports.js';

export const ui = { filters: V.noFilters(), query: '', limit: 100, view: 'bands', pick: null };
const past = () => V.pastRows(app.state, todayIso());
const future = () => V.futureRows(app.state, todayIso());
export function filtered() {
  const g = ui.filters.genre;
  if (g && g !== 'metal' && g !== 'none' && !app.state.genres.has(g)) ui.filters.genre = '';       // it has since been joined or deleted
  return V.filterRows(app.state, past(), ui.filters);
}
export const filtering = () => Object.values(ui.filters).some(Boolean);
const more = left => left > 0 ? `<button class="more" data-more>Show more (${num(left)} left)</button>` : '';
const KIND = { band: ['bandId', 'bands'], venue: ['venueId', 'venues'], city: ['cityId', 'cities'], festival: ['festivalId', 'festivals'] };

// Whether gig lists show who came and ticket price icons. Off at first, and kept on this device.
let icons = null; const iconsKey = `${PREFIX}-gig-icons`;
export function gigIcons() {
  if (icons == null) { try { icons = localStorage.getItem(iconsKey) === 'on'; } catch { icons = false; } }
  return icons;
}
export function setGigIcons(on) { icons = on; try { localStorage.setItem(iconsKey, on ? 'on' : 'off'); } catch { /* lasts until the app closes */ } }
// An empty space stands in for a missing icon, so the icons line up down the list. A price of 0 is a free gig, so it counts.
const icon = (show, id, label) => show ? `<svg role="img" aria-label="${label}"><use href="#${id}"/></svg>` : '<i></i>';
const gigMarks = r => icon(r.friendIds.length, 'i-friends', 'With friends') + icon(r.price != null, 'i-price', 'Ticket price added');

export function gigList(rows, order = -1) {
  const gigs = [...V.group(rows, r => r.gigId)].map(([id, rs]) => ({ id, rs }))
    .sort((a, b) => order * (a.rs[0].date.localeCompare(b.rs[0].date) || V.placeOf(a.rs[0]).localeCompare(V.placeOf(b.rs[0]))));
  const everyone = V.group(rowsOf(app.state), r => r.gigId);
  const items = gigs.slice(0, ui.limit).map(({ id, rs }) => {
    const all = everyone.get(id), lead = (all.find(r => r.headliner) || rs[0]).band, f = rs[0].festival;
    return {
      href: link('gig', id), title: f || (rs.length === 1 ? rs[0].band : lead),
      sub: [fmt(rs[0].date), f ? rs[0].city : rs[0].venue, rs.length < all.length && !(rs.length === 1 && rs[0].band === (f || lead)) ? rs.map(r => r.band).join(', ') : ''].filter(Boolean).join(' · '),
      side: all.length > 1 ? plural(all.length, 'band') : null, marks: gigIcons() ? gigMarks(all[0]) : ''
    };
  });
  return list(items) + more(gigs.length - ui.limit);
}

export function filterBar() {
  const opts = (key, label, values) => `<select data-filter="${key}" aria-label="${label}" class="${ui.filters[key] ? 'on' : ''}"><option value="">${label}</option>${values.map(([v, t]) =>
    `<option value="${esc(v)}" ${ui.filters[key] === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  const rows = past(), byName = (a, b) => a[1].localeCompare(b[1]);
  const types = [...new Set(rows.map(r => r.type).filter(Boolean))].map(t => [t, t]).sort(byName), cities = [...new Map(rows.filter(r => r.cityId).map(r => [r.cityId, r.city]))].sort(byName);
  return `<div class="filters">${opts('year', 'All years', [...new Set(rows.map(r => r.date.slice(0, 4)))].reverse().map(y => [y, y]))}${opts('type', 'All types', types)}${opts('city', 'All cities', cities)}
    ${opts('genre', 'All genres', [['metal', 'All metal'], ...genreList(app.state).filter(g => ui.filters.genre === g.id || rows.some(r => r.genreId === g.id)).map(g => [g.id, g.name]), ['none', 'No genre yet']])}${opts('role', 'All bands', V.ROLES)}${filtering() ? '<button data-clear>Clear</button>' : ''}</div>`;
}

const welcome = () => `<div class="welcome"><img src="icons/icon-192.png" alt="" width="96" height="96"><h1>${APP_NAME}</h1>
  <p>Your concert diary, with or without a signal.</p>
  <a class="button primary" href="#/add">Add your first gig</a>
  <label class="button" tabindex="0">Import a spreadsheet<input type="file" data-import accept=".xlsx" hidden></label>
  <label class="button" tabindex="0">Restore a backup<input type="file" data-restore hidden></label>
  <p class="note">Your diary stays on this device. The one exception is Suggest genres: if you start it, it sends band names to MusicBrainz. On iPhone, add the app to your Home Screen <em>before</em> you start.</p></div>`;

// Today's gig, and last night's until noon, with the two things worth doing while you are there.
const nowCards = () => V.gigsNow(app.state, new Date()).map(({ id, rows: [r, ...rest] }) => `<section class="banner now" aria-label="${esc(V.placeOf(r))}"><p>${r.date === todayIso() ? 'Today' : 'Last night'}</p>
  <h2><a href="${link('gig', id)}">${esc(V.placeOf(r))}</a></h2><p>${esc([r, ...rest].map(x => x.band).join(', '))}</p>
  <div class="pair"><button type="button" class="button primary" data-add-note="${esc(id)}">Add note</button><button type="button" class="button" data-add-photo="${esc(id)}">Add photo</button></div></section>`).join('');

function home() {
  if (!rowsOf(app.state).length) return welcome();
  const rows = filtered(), next = future();
  const nextUp = next.length ? section('Next up', gigList(next.filter(r => r.date === next[0].date), 1) + '<p class="note"><a href="#/upcoming">All upcoming gigs →</a></p>', until(next[0].date, todayIso())) : '';
  if (!rows.length) return nowCards() + filterBar() + `<p class="empty">${filtering() ? 'Nothing matches these filters.' : 'No past gigs yet. A gig counts from the day after.'}</p>` + nextUp;
  const t = V.totals(rows), md = todayIso().slice(4), onDay = rows.filter(r => r.date.endsWith(md));
  const year = i => ({ ...i, href: i.id && link('year', i.id) });
  const friends = V.friendCounts(app.state, rows), withYou = friends.filter(f => f.n).length;
  return nowCards() + filterBar() +
    tiles([[t.gigs, t.gigs === 1 ? 'gig' : 'gigs', '#/gigs'], [t.headlineSets, t.headlineSets === 1 ? 'headline set' : 'headline sets'], [t.bands, 'different bands', '#/bands'], [t.sets, t.sets === 1 ? 'set' : 'sets'],
      [t.venues, 'venues & stages', '#/venues'], [t.festivals, t.festivals === 1 ? 'festival' : 'festivals', '#/festivals'], [t.places, t.places === 1 ? 'place' : 'places', '#/cities'], ...(friends.length ? [[withYou, withYou === 1 ? 'friend' : 'friends', '#/friends']] : [])], friends.length ? 'home eight' : 'home') +
    `<p class="note">${fmt(rows[0].date)} to ${fmt(rows.at(-1).date)} · ${plural(new Set(rows.map(r => r.date)).size, 'day')} of live music · <a href="#/stats">More stats →</a></p>` +
    nextUp + section('On this day', onDay.length ? gigList(onDay) : '') +
    section('Most seen bands', bars(V.top(rows, 'bandId').slice(0, 10).map(b => ({ ...b, href: link('band', b.id) }))), 'Number of gigs') +
    section('Gigs per year', bars(V.perYear(rows, V.gigCount).map(year)), 'A gig is one outing: each day of a festival counts') +
    (t.headlineSets ? section('Headline sets per year', bars(V.perYear(rows, V.headCount).map(year)), 'Bands marked as headliner') : '');
}

// How Bands and Friends are sorted. Each page keeps its own choice on this device.
const sorts = {}, sortKey = page => `${PREFIX}-sort-${page}`;
export function sortOf(page) {
  if (!sorts[page]) { let kept; try { kept = localStorage.getItem(sortKey(page)); } catch { /* use the usual order */ } sorts[page] = kept === 'name' ? 'name' : 'gigs'; }
  return sorts[page];
}
export function setSort(page, sort) { sorts[page] = sort; try { localStorage.setItem(sortKey(page), sort); } catch { /* lasts until the app closes */ } }
export const sortBar = page => `<div class="toggle sort" role="group" aria-label="Sort by">${V.SORTS.map(([v, t]) => `<button type="button" data-sort="${page}:${v}" aria-pressed="${sortOf(page) === v}">${t}</button>`).join('')}</div>`;

function directory(kind, title, sortable) {
  const [field] = KIND[kind], q = ui.query.toLowerCase();
  const found = V.top(filtered(), field).filter(i => !q || i.name.toLowerCase().includes(q)), all = sortable ? V.inOrder(found, sortOf(sortable)) : found;
  const items = all.slice(0, ui.limit).map(i => ({
    href: link(kind, i.id), title: i.name, side: i.n,
    sub: kind === 'band' ? `Last seen ${fmt(i.rows.at(-1).date)}` : kind === 'venue' ? [i.rows[0].city, plural(V.uniq(i.rows, 'bandId'), 'band')].filter(Boolean).join(' · ') : plural(V.uniq(i.rows, 'bandId'), 'band')
  }));
  return `<h1>${title}</h1>${filterBar()}${sortable ? sortBar(sortable) : ''}<p class="note">${plural(all.length, 'result')} · number on the right is gigs</p>${list(items)}${more(all.length - ui.limit)}`;
}

function search() {
  const found = V.search(filtered(), future(), ui.query, app.state), bar = filtering() ? filterBar() : '';
  if (!found) return bar + '<p class="empty">Search bands, friends, genres, venues, places, festivals, songs, notes or dates.</p>';
  const hits = (title, kind, a) => section(title, a.length ? list(a.slice(0, 15).map(i => ({ href: link(kind, i.id), title: i.name, side: i.n }))) : '');
  const out = (found.upcoming.length ? section('Upcoming', gigList(found.upcoming, 1)) : '') + hits('Friends', 'friend', found.friends) + hits('Genres', 'genre', found.genres) + hits('Bands', 'band', found.bands) + hits('Venues', 'venue', found.venues) +
    hits('Festivals', 'festival', found.festivals) + hits('Places', 'city', found.cities) +
    section('Songs', found.songs.length ? list(found.songs.slice(0, ui.limit).map(s => ({ href: link('song', s.key), title: s.name, side: s.n, sub: `${s.bands.join(', ')} · Last heard ${fmt(s.rows.at(-1).date)}` }))) + more(found.songs.length - ui.limit) + (found.songs.some(s => s.rows.some(r => onSetlistFm(r.link))) ? '<p class="note">Some of these setlists are from <a href="https://www.setlist.fm" target="_blank" rel="noopener noreferrer">setlist.fm</a>.</p>' : '') : '', 'Number of times heard') + section('Dates and notes', found.other.length ? gigList(found.other) : '');
  return bar + (out || '<p class="empty">Nothing matches.</p>');
}

// Every time one song was heard. setlist.fm asks for a link to each of its setlists wherever the songs appear.
function songPage(key) {
  const song = findSong(past(), key);
  if (!song) return '<p class="empty">Not found. The setlist may have been changed or deleted.</p>';
  return `<h1>${esc(song.name)}</h1><p class="note">Heard ${plural(song.n, 'time')} · ${esc(song.bands.join(', '))}</p>
    ${section('Every time', `<ul class="list bands">${[...song.rows].reverse().map(r => `<li><a href="${link('gig', r.gigId)}"><span><b>${esc(r.band)}</b><small>${esc([fmt(r.date), V.placeOf(r), r.city].filter(Boolean).join(' · '))}</small></span></a>${onSetlistFm(r.link) ? `<p class="source"><a class="out" href="${esc(parseLink(r.link))}" target="_blank" rel="noopener noreferrer" aria-label="Setlist for ${esc(r.band)}, ${fmt(r.date)}, on setlist.fm">Setlist on setlist.fm</a></p>` : ''}</li>`).join('')}</ul>`)}`;
}

function detail(kind, id) {
  const match = r => kind === 'year' ? r.date.startsWith(id) : r[KIND[kind][0]] === id;
  const rows = past().filter(match), soon = future().filter(match), rec = kind === 'year' ? null : app.state[KIND[kind][1]].get(id);
  const name = kind === 'year' ? id : rec?.name;
  if (!name || !(rows.length || soon.length)) return '<p class="empty">Not found. It may have been renamed, joined or deleted.</p>';
  const coming = soon.length ? section('Coming up', gigList(soon, 1)) : '';
  const rename = !rec ? '' : rec.name === UNKNOWN_VENUE ? '<p class="note">This stands for every gig with no venue recorded. To fix one, edit that gig.</p>'
    : `<a class="button" href="${link('rename', KIND[kind][1], id)}">Rename everywhere</a>${rec.oldNames?.length ? `<p class="note">Also known as: ${esc(rec.oldNames.join(', '))}</p>` : ''}`;
  const genre = kind === 'band' ? `<div class="field"><label for="band-genre">Genre</label><select id="band-genre" data-set-genre="${esc(id)}">${genreOptions(genreList(app.state), rec.genreId || '', 'No genre yet')}</select></div>` : '';
  const rated = kind === 'band' && V.averageRating([...rows, ...soon.filter(r => canRate(r, todayIso()))]);
  const average = rated && rated.n ? `<p class="average"><b>★ ${fmtRating(rated.average)}</b> average from ${plural(rated.n, 'rating')}</p>` : '';
  if (!rows.length) return `<h1>${esc(name)}</h1>${average}${genre}${coming}${rename}`;
  const first = rows[0], last = rows.at(-1), gigs = V.gigCount(rows), heads = V.headCount(rows);
  let html = `<h1>${esc(name)}</h1>`;
  if (kind === 'band') {
    const mates = V.sameBill(past(), id), span = daysBetween(first.date, last.date);
    html += tiles([[gigs, gigs === 1 ? 'gig' : 'gigs'], [heads, 'headlining'], [V.uniq(rows, 'venueId'), 'venues & stages']]) +
      average + `<p class="note">First ${fmt(first.date)} · Last ${fmt(last.date)}${gigs > 1 ? ` · ${(span / 365.25).toFixed(1)} years apart` : ''}${rows.some(r => r.shirt === 'Y') ? ' · You have the band T-shirt' : ''}</p>` +
      genre + coming + section('Every time', gigList(rows)) + section('Often on the same bill', mates.length ? bars(mates.map(m => ({ ...m, href: link('band', m.id) }))) : '', 'Shared non-festival gigs');
  } else {
    html += tiles([[gigs, gigs === 1 ? 'gig' : 'gigs'], [heads, heads === 1 ? 'headline set' : 'headline sets'], [V.uniq(rows, 'bandId'), 'bands'], [V.uniq(rows, 'date'), 'days']], 'four') +
      `<p class="note">First ${fmt(first.date)} · Last ${fmt(last.date)}</p>` +
      section(kind === 'year' ? 'Most seen that year' : 'Most seen here', bars(V.top(rows, 'bandId').slice(0, 5).map(b => ({ ...b, href: link('band', b.id) })))) +
      (kind === 'festival' ? section('Festival T-shirts', festivalShirtList(name)) : '') + coming + section('Gigs', gigList(rows, kind === 'year' ? 1 : -1)) + (kind === 'year' ? pictureLink('year', id) : '');
  }
  return html + rename;
}

function festivalShirtList(only, edit) {
  const items = V.allFestivalShirts(app.state).filter(i => !only || keyOf(i.festival) === keyOf(only));
  const line = i => `<b>${esc(i.festival)} ${esc(i.year)}</b>${i.text ? `: ${esc(i.text)}` : ''}`;
  return items.length ? `<ul class="plain shirts">${items.map(i => `<li><span>${line(i)}</span>${edit && i.id ? `<a href="${link('shirt', i.id)}" aria-label="Edit ${esc(i.festival)} ${esc(i.year)} T-shirt">Edit</a>` : ''}</li>`).join('')}</ul>` : '';
}

function tshirts() {
  const bands = V.top(past().filter(r => r.shirt === 'Y'), 'bandId').sort((a, b) => a.name.localeCompare(b.name)), fest = V.allFestivalShirts(app.state);
  return `<h1>T-shirts</h1><section><h2>Festival T-shirts (${fest.length})</h2>${festivalShirtList(null, true) || '<p class="empty">None yet.</p>'}
    ${fest.some(i => !i.id) ? '<p class="note">T-shirts without an Edit link come from a band marked with a festival T-shirt. Edit that gig to change them.</p>' : ''}
    <a class="button" href="#/shirt">Add a festival T-shirt</a></section>
    <section><h2>Band T-shirts (${bands.length})</h2>${bands.length ? list(bands.map(b => ({ href: link('band', b.id), title: b.name }))) : '<p class="empty">None yet. Mark one when you add or edit a gig.</p>'}</section>`;
}

// The bands at a gig, each with its stars and, folded underneath, its setlist.
const bandList = items => `<ul class="list bands">${items.map(({ x, sub, rate }) => {
  const url = parseLink(x.link), songs = songsIn(x.setlist).length;
  return `<li><a href="${link('band', x.bandId)}"><span><b>${esc(x.band)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span></a>${rate ? rater('sets', x.setId, x.rating, x.band) : ''}
    ${x.setlist || url ? `<details><summary>Setlist${songs ? ` (${plural(songs, 'song')})` : ''}</summary>${x.setlist ? songLines(x) : ''}${url ? `<p><a class="out" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Open the setlist on ${esc(new URL(url).hostname.replace(/^www\./, ''))}</a></p>` : ''}${setlistInside(x)}</details>` : ''}${setlistTools(x)}</li>`;
}).join('')}</ul>`;
function gigPage(id) {
  const rows = rowsOf(app.state).filter(r => r.gigId === id).sort((a, b) => b.headliner - a.headliner || a.band.localeCompare(b.band));
  if (!rows.length) return '<p class="empty">Not found. This gig may have been deleted: see Settings, then Recently deleted.</p>';
  const gig = app.state.gigs.get(id), rate = canRate(gig, todayIso()), city = app.state.cities.get(gig.cityId)?.name || '', r = rows[0], today = todayIso();
  const chips = [['year', r.date.slice(0, 4), r.date.slice(0, 4)], ['festival', r.festivalId, r.festival], ['city', gig.cityId, city], ...[...new Map(rows.map(x => [x.venueId, x.venue]))].map(([v, n]) => ['venue', v, n])]
    .filter(c => c[2]).map(([k, v, n]) => `<a href="${link(k, v)}">${esc(n)}</a>`).join('');
  return `<h1>${esc(V.placeOf(r))}</h1><p class="note">${new Date(r.date + 'T00:00:00').toLocaleDateString('en-AU', { weekday: 'long' })} ${fmt(r.date)}${gig.type ? ` · ${esc(gig.type)}` : ''}${r.date >= today ? ` · <b>${until(r.date, today)}</b>` : ''}</p>
    <div class="chips">${chips}</div>${V.festivalShirts(app.state).has(V.edition(r)) ? '<p class="note">You have a festival T-shirt from this one.</p>' : ''}${rate ? `<h2>Your rating</h2>${rater('gigs', id, r.gigRating, 'the gig')}` : '<p class="note">You can rate it from the day of the gig.</p>'}
    ${section(plural(rows.length, 'band'), bandList(rows.map(x => ({
      x, rate, sub: [x.headliner ? '★ Headliner' : '', x.festival ? x.venue : '', x.genre, x.intl ? 'International' : '', x.shirt === 'Y' ? 'Band T-shirt' : '', x.city !== city ? x.city || 'No city' : '', x.type !== (gig.type || '') ? x.type || 'No type' : '', x.notes !== x.festival ? x.notes : ''].filter(Boolean).join(' · ')
    }))))}
    <section><h2>Notes</h2>${r.gigNotes ? `<p class="prose">${esc(r.gigNotes)}</p>` : ''}<a class="button" href="${link('notes', id)}">${r.gigNotes ? 'Edit notes' : 'Add notes'}</a></section>
    ${gigPhotos(id)}
    ${r.price != null ? `<h2>Ticket price</h2><p>${r.price ? fmtPrice(r.price) : 'Free'}</p>` : ''}
    ${r.friends.length ? `<h2>Who came</h2><div class="chips">${r.friends.map((n, i) => `<a href="${link('friend', r.friendIds[i])}">${esc(n)}</a>`).join('')}</div>` : ''}
    <section><h2>Share</h2><div class="pair"><a class="button" href="${link('share', id)}">Share this gig</a>${pictureLink('gig', id)}</div></section>
    <div class="pair"><a class="button primary" href="${link('edit', id)}">Edit</a><button class="danger" data-delete-gig="${esc(id)}">Delete</button></div>`;
}

function statsPage() {
  const rows = filtered();
  if (!rows.length) return `<h1>Stats</h1>${filterBar()}<p class="empty">${filtering() ? 'Nothing matches these filters.' : 'No past gigs yet.'}</p>`;
  const s = V.stats(rows), to = kind => i => ({ ...i, href: link(kind, i.id) }), range = x => `${fmt(x.from)} → ${fmt(x.to)}`;
  const people = V.friendCounts(app.state, rows).filter(f => f.n), byGenre = V.genreStats(app.state, rows);
  const genreTable = byGenre.some(g => g.id !== 'none') ? `<table class="compare numbers"><tr><th>Genre</th><th>Gigs</th><th>Bands</th><th>Sets</th></tr>${byGenre.map(g => `<tr><th><a href="${link('genre', g.id)}">${esc(g.name)}</a></th><td>${num(g.gigs)}</td><td>${num(g.bands)}</td><td>${num(g.sets)}</td></tr>`).join('')}</table>` : '';
  const cost = V.spending(rows, past()), bestBands = V.topRatedBands(rows);
  const costTable = cost.gigs ? `<p><b>${fmtPrice(cost.total)}</b> spent across ${plural(cost.gigs, 'gig')} with a price</p><table class="compare numbers money"><tr><th>Year</th><th>Spent</th><th>Gigs</th><th>Bands</th><th>Per band</th></tr>${cost.years.map(y => `<tr><th><a href="${link('year', y.year)}">${y.year}</a></th><td>${fmtPrice(y.total)}</td><td>${num(y.gigs)}</td><td>${num(y.bands)}</td><td>${fmtPrice(y.perBand)}</td></tr>`).join('')}</table>` : '';
  const best = V.priceRecords(rows, past()), tied = x => x.ties ? `${plural(x.ties, 'other')} the same` : '';
  const record = (kind, title, x, name, ...about) => x && { href: link(kind, x.id), title, sub: [name, ...about, tied(x)].filter(Boolean).join(' · '), side: fmtPrice(x.amount) };
  const gigRecord = (title, x, ...about) => record('gig', title, x, x && (x.rows[0].festival || [(x.rows.find(r => r.headliner) || x.rows[0]).band, x.rows[0].venue].filter(Boolean).join(', ')), x && fmt(x.date), ...about);
  const records = [
    gigRecord('Most expensive gig', best.dearest), gigRecord('Cheapest gig', best.cheapest),
    record('band', 'Most expensive band on average', best.dearestBand, best.dearestBand?.name, best.dearestBand && `${plural(best.dearestBand.gigs, 'gig')} with a price`),
    record('band', 'Most spent on one band', best.mostSpent, best.mostSpent?.name, best.mostSpent && `${plural(best.mostSpent.gigs, 'gig')} with a price`),
    gigRecord('Best value for international bands', best.bestIntl, best.bestIntl && `${fmtPrice(best.bestIntl.price)} for ${plural(best.bestIntl.intl, 'international band')}`)
  ].filter(Boolean);
  const recordList = records.length ? `${list(records)}<p class="note">Each ticket is shared evenly between all the bands that played. Best value is the lowest ticket price for each international band. Free gigs can't be the cheapest or the best value.</p>` : '';
  const score = n => `★ ${fmtRating(n)}`;
  return `<h1>Stats</h1>${filterBar()}` +
    tiles([[`${s.once}%`, 'of bands seen only once'], [`${s.international}%`, 'of sets international'], [s.bandsPerShow, 'bands per show']]) +
    section('Genres', genreTable, 'A gig counts once for each genre that played') +
    section('Gig types', s.types.length ? bars(s.types.map(({ name, n }) => ({ name, n }))) : '', 'Gigs') +
    section('Top venues', s.venues.length ? bars(s.venues.map(to('venue'))) : '', 'Gigs, excluding festivals') +
    section('Top rated bands', bestBands.length ? list(bestBands.map(b => ({ href: link('band', b.id), title: b.name, sub: plural(b.n, 'rating'), side: score(b.average) }))) : '', 'Average of your ratings') +
    section('Friends', people.length ? bars(people.map(to('friend'))) : '', 'Gigs together') +
    section('Festivals', s.festivals.length ? bars(s.festivals.map(to('festival'))) : '', 'Days attended') +
    section('Biggest days', bars(s.biggest.map(to('gig'))), 'Bands seen') +
    section('Ticket prices', costTable && costTable + recordList, 'Only gigs with a price are counted. A band counts every time you see it.') +
    section('From support to headliner', s.risers.length ? list(s.risers.map(x => ({ href: link('band', x.id), title: x.name, sub: `Support ${fmt(x.from)} → headliner ${fmt(x.to)}` }))) : '', 'Seen supporting first, then headlining (festivals excluded for the support slot)') +
    section('Longest spans', s.spans.length ? list(s.spans.map(x => ({ href: link('band', x.id), title: x.name, sub: range(x), side: `${(x.n / 365.25).toFixed(1)} yrs` }))) : '', 'Time between first and latest sighting') +
    section('New bands per year', bars(s.newBands.map(to('year')))) +
    section('Band milestones', list(s.milestones.map(m => ({ href: link('band', m.id), title: m.name, sub: fmt(m.date), side: `#${m.n}` })))) +
    section('Busiest months', bars(s.months), 'Days with a gig') + section('Days of the week', bars(s.weekdays), 'Days with a gig') +
    section('Streaks and gaps', `<ul class="plain">${s.streak.n > 1 ? `<li><b>${s.streak.n} days in a row</b>, ending ${fmt(s.streak.end)}</li>` : ''}${s.gaps.map(g => `<li><b>${plural(g.n, 'day')} without a gig</b>: ${fmt(g.from)} to ${fmt(g.to)}</li>`).join('')}</ul>`);
}

function upcoming() {
  const rows = future(), today = todayIso();
  if (!rows.length) return '<h1>Upcoming</h1><p class="empty">No upcoming gigs. Add one with a future date.</p>';
  return `<h1>Upcoming</h1><p class="note">${plural(V.gigCount(rows), 'gig')} · ${plural(V.uniq(rows, 'bandId'), 'band')} · next one: ${until(rows[0].date, today).toLowerCase()}</p>` +
    [...V.group(rows, r => r.date.slice(0, 7))].map(([m, rs]) => section(`${LONG_MONTHS[m.slice(5) - 1]} ${m.slice(0, 4)}`, list([...V.group(rs, r => r.gigId)].map(([id, s]) => {
      const lead = s.find(r => r.headliner) || s[0], f = lead.festival;
      return { href: link('gig', id), title: f || lead.band, side: until(lead.date, today),
        sub: [fmt(lead.date), f ? '' : lead.venue, lead.city, s.filter(r => f || r !== lead).map(r => r.band).join(', ')].filter(Boolean).join(' · ') };
    })))).join('');
}

// The address is #/calendar/YYYY-MM, or #/calendar/YYYY-MM-DD when a day is picked.
function calendar(key) {
  const today = todayIso(), rows = rowsOf(app.state);
  const month = /^\d{4}-(0[1-9]|1[0-2])/.test(key) ? key.slice(0, 7) : today.slice(0, 7), day = key.length === 10 ? key : '';
  const y = +month.slice(0, 4), m = +month.slice(5), shift = n => isoDay(new Date(y, m - 1 + n, 1)).slice(0, 7);
  const inMonth = rows.filter(r => r.date.startsWith(month)), byDay = V.group(inMonth, r => r.date);
  let cells = '<span></span>'.repeat((new Date(y, m - 1, 1).getDay() + 6) % 7);           // Monday first
  for (let d = 1; d <= new Date(y, m, 0).getDate(); d++) {
    const date = `${month}-${String(d).padStart(2, '0')}`, rs = byDay.get(date);
    const cls = [rs ? (date < today ? 'past' : 'soon') : '', date === today ? 'today' : '', date === day ? 'picked' : ''].filter(Boolean).join(' ');
    cells += rs ? `<a class="${cls}" data-cal="${date}" href="#/calendar/${date}" aria-label="${fmt(date)}, ${plural(rs.length, 'band')}">${d}</a>` : `<span class="${cls}">${d}</span>`;
  }
  const years = rows.map(r => +r.date.slice(0, 4)).concat(y, +today.slice(0, 4)), from = Math.min(...years), to = Math.max(...years);
  const option = (v, t, on) => `<option value="${v}" ${on ? 'selected' : ''}>${t}</option>`;
  const jump = (n, text) => {
    const months = [...new Set(rows.map(r => r.date.slice(0, 7)))], found = n < 0 ? months.filter(d => d < month).at(-1) : months.find(d => d > month);
    return found ? `<a data-cal="${found}" href="#/calendar/${found}">${text}</a>` : '<span></span>';
  };
  const shown = day ? byDay.get(day) || [] : inMonth;
  return `<h1>Calendar</h1>
    <div class="calhead"><a data-cal="${shift(-1)}" href="#/calendar/${shift(-1)}" aria-label="Previous month">‹</a>
      <select data-calpart="m" aria-label="Month">${LONG_MONTHS.map((n, i) => option(String(i + 1).padStart(2, '0'), n, i + 1 === m)).join('')}</select>
      <select data-calpart="y" aria-label="Year">${Array.from({ length: to - from + 1 }, (_, i) => option(to - i, to - i, to - i === y)).join('')}</select>
      <a data-cal="${shift(1)}" href="#/calendar/${shift(1)}" aria-label="Next month">›</a></div>
    <div class="cal" data-month="${month}">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<b>${d}</b>`).join('')}${cells}</div>
    <p class="legend"><span class="past">Been</span><span class="soon">Upcoming</span><span class="today">Today</span></p>
    <div class="caljump">${jump(-1, '« Earlier gig')}${month === today.slice(0, 7) ? '<span></span>' : `<a data-cal="${today.slice(0, 7)}" href="#/calendar/${today.slice(0, 7)}">This month</a>`}${jump(1, 'Later gig »')}</div>
    <section><h2>${day ? fmt(day) : `${LONG_MONTHS[m - 1]} ${y}`}</h2>${day ? `<p class="note"><a data-cal="${month}" href="#/calendar/${month}">Show the whole month</a></p>` : ''}
    ${shown.length ? gigList(shown, 1) : '<p class="empty">No gigs this month.</p>'}</section>`;
}

function check() {
  const c = V.dataCheck(app.state, todayIso()), last = app.state.reports[0], none = '<p class="note">None</p>';
  const r = last ? reportView(last, ['merged', 'skipped', 'duplicates', 'unread']) : '';
  return `<h1>Data check</h1><p class="note">Things that may be worth a look. They aren't always mistakes.</p>
    ${fold(`Gigs without exactly one headliner (${c.headliners.length})`, c.headliners.length ? list(c.headliners.map(x => ({ href: link('gig', x.id), title: V.placeOf(x.rows[0]), sub: fmt(x.rows[0].date), side: plural(x.n, 'headliner') }))) : none)}
    ${fold(`Venues in more than one city (${c.twoCities.length})`, c.twoCities.length ? '<p class="note">If these are different venues, edit each gig and give one of them its own name.</p>' + list(c.twoCities.map(x => ({ href: link('venue', x.id), title: x.name, sub: x.cities.join(', ') }))) : none)}
    ${fold(`Days with a festival and another gig (${c.mixedDays.length})`, c.mixedDays.length ? '<p class="note">A band at a festival may be missing its festival name.</p>' + list(c.mixedDays.map(d => ({ href: link('calendar', d.date), title: d.gigs.map(g => g.name).join(' and '), sub: fmt(d.date) }))) : none)}
    ${last ? `<h2>From the last import</h2>${r}` : ''}`;
}

function deleted() {
  const items = recentlyDeleted(app.state, todayIso());
  const what = i => i.store === 'photos' ? [`${kindName(i.kind)}${i.kind === 'concert' ? ' photo' : ''}`, `${i.place}, ${fmt(i.date)}`, fileSize(i.size)] : i.store === 'friends' ? [i.friend, `Friend, on ${plural(i.gigs, 'gig')}`] : i.store === 'shirts' ? [`${i.shirt.festival} ${i.shirt.year} T-shirt`, i.shirt.description]
    : i.store === 'gigs' ? [`${i.rows[0] ? V.placeOf(i.rows[0]) : 'Gig'}, ${fmt(i.date)}`, i.rows.map(r => r.band).join(', '), i.photos ? plural(i.photos, 'photo') : ''] : [i.rows[0].band, `Removed from ${V.placeOf(i.rows[0])}, ${fmt(i.date)}`];
  return `<h1>Recently deleted</h1><p class="note">Deleted gigs, bands, photos, T-shirts and friends can be restored for 30 days. After that the details are removed.</p>
    ${items.length ? `<ul class="plain rows">${items.map(i => { const [a, b, c] = what(i); return `<li>${i.store === 'photos' ? thumb(i.id) : ''}<span><b>${esc(a)}</b><small>${esc([b, c, `${plural(i.left, 'day')} left`].filter(Boolean).join(' · '))}</small>${i.store === 'photos' ? `<button class="link" data-forget-photo="${esc(i.id)}" aria-label="Delete for good: ${esc(a)}, ${esc(b)}">Delete for good</button>` : ''}</span><button class="small" data-restore-item="${i.store}:${esc(i.id)}" aria-label="Restore ${esc(a)}">Restore</button></li>`; }).join('')}</ul>` : '<p class="empty">Nothing here.</p>'}`;
}

const reportsPage = () => `<h1>Past imports</h1>${app.state.reports.length ? list(app.state.reports.map(r => ({ href: link('report', r.id), title: r.fileName, sub: new Date(r.at).toLocaleString('en-AU', { dateStyle: 'medium', timeStyle: 'short' }), side: r.fresh ? 'Replaced' : `${num(r.counts.new)} new` }))) : '<p class="empty">No imports yet.</p>'}`;
function reportPage(id) {
  const r = app.state.reports.find(x => x.id === id);
  return r ? `<h1>${esc(r.fileName)}</h1><p class="note">Imported ${new Date(r.at).toLocaleString('en-AU', { dateStyle: 'medium', timeStyle: 'short' })}</p>${reportView(r)}` : '<p class="empty">Not found.</p>';
}

export const PAGES = {
  home, search, upcoming, calendar, tshirts, check, deleted, stats: statsPage, gig: gigPage, song: songPage, imports: reportsPage, report: reportPage,
  gigs: () => `<h1>Gigs</h1>${filterBar()}${gigList(filtered())}`,
  bands: () => directory('band', 'Bands', 'bands'), venues: () => directory('venue', 'Venues'), festivals: () => directory('festival', 'Festivals'), cities: () => directory('city', 'Places'),
  ...Object.fromEntries(['band', 'venue', 'city', 'festival', 'year'].map(k => [k, id => detail(k, id)]))
};
export const SEARCHABLE = { bands: 'Find a band', venues: 'Find a venue or stage', festivals: 'Find a festival', cities: 'Find a place', friends: 'Find a friend', search: 'Search everything' };
