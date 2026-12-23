(() => {
  const { parseWorkbook, showKey, group } = Gigs;
  const $ = s => document.querySelector(s);
  const view = $('#view');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = n => n.toLocaleString('en-AU');
  const plural = (n, w) => `${num(n)} ${w}${n === 1 ? '' : 's'}`;
  const LONG_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const fmt = d => `${+d.slice(8)} ${MONTHS[d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
  const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const uniq = (rows, fn) => new Set(rows.map(fn).filter(Boolean)).size;
  const link = (kind, key) => `#/${kind}/${encodeURIComponent(key)}`;

  let data = null;               // the imported spreadsheet
  const filters = { year: '', type: '', city: '', role: '' };
  let query = '', limit = 100;

  // ---------- storage (stays on this device) ----------
  function db(mode, fn) {
    return new Promise((resolve, reject) => {
      const open = indexedDB.open('gig-log', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('kv');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const tx = open.result.transaction('kv', mode), req = fn(tx.objectStore('kv'));
        tx.oncomplete = () => { resolve(req.result); open.result.close(); };
        tx.onerror = () => reject(tx.error);
      };
    });
  }

  async function importFile(file) {
    try {
      view.innerHTML = '<p class="empty">Reading your spreadsheet…</p>';
      let sheets = await readXlsxFile(file);
      if (sheets.length && !sheets[0].data) sheets = [{ sheet: 'Data', data: sheets }];
      const parsed = parseWorkbook(sheets);
      parsed.fileName = file.name;
      parsed.imported = new Date().toISOString();
      await db('readwrite', s => s.put(parsed, 'data'));
      data = parsed;
      Object.keys(filters).forEach(k => filters[k] = '');
      navigator.storage?.persist?.();
      toast(`Imported ${num(parsed.rows.length)} rows`);
      if (location.hash === '#/home') render(); else location.hash = '#/home';
    } catch (e) {
      render();
      alert(`Import failed. ${e.message || e}\n\nUse an .xlsx file. Your existing data has not changed.`);
    }
  }

  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.hidden = false;
    setTimeout(() => t.hidden = true, 2500);
  }

  // ---------- helpers ----------
  // Dates compare as "YYYY-MM-DD" text, using the phone's own date. Today's show stays "upcoming" until tomorrow.
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const todayIso = () => iso(new Date());
  const pastRows = () => { const t = todayIso(); return data.rows.filter(r => r.date < t); };
  const futureRows = () => { const t = todayIso(); return data.rows.filter(r => r.date >= t); };
  const until = d => { const n = days(todayIso(), d); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${num(n)} days`; };
  // "Y" in the T-Shirt column is a band shirt. "F" is a festival shirt, which belongs to that year's festival.
  // Editions listed on the optional "Festival t-shirts" sheet count too.
  const editionKey = (name, year) => `${Gigs.keyOf(name)}|${year}`;
  const edition = r => editionKey(r.festival || r.venue, r.date.slice(0, 4));
  const festivalShirts = () => new Set([...data.rows.filter(r => r.shirt === 'F').map(edition), ...data.shirts.map(s => editionKey(s.festival, s.year))]);
  const roleTest = () => {
    if (filters.role === 'festshirt') { const s = festivalShirts(); return r => s.has(edition(r)); }
    return { head: r => r.headliner, intl: r => r.intl, local: r => !r.intl, shirt: r => r.shirt === 'Y' }[filters.role] || (() => true);
  };
  const filtered = () => pastRows().filter((role => r =>
    (!filters.year || r.date.startsWith(filters.year)) &&
    (!filters.type || r.type === filters.type) &&
    (!filters.city || r.city === filters.city) &&
    role(r))(roleTest()));

  // A gig is a headliner row, matching the spreadsheet pivot. Without headliner flags, each show counts.
  const gigCount = rows => data.hasHeadliners ? rows.filter(r => r.headliner).length : uniq(rows, showKey);
  // When filtering to non-headliners, headline counts would mislead, so count shows.
  const useShows = () => !data.hasHeadliners || filters.role === 'shirt' || filters.role === 'local' || filters.role === 'intl';

  const top = (rows, field, counter = rs => uniq(rs, showKey)) =>
    [...group(rows, r => r[field])].map(([name, rs]) => ({ name, n: counter(rs), rows: rs }))
      .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));

  function bars(items, max = Math.max(1, ...items.map(i => i.n))) {
    return `<ul class="bars">${items.map(i => `<li>${i.href ? `<a href="${i.href}">` : '<div>'}
      <span class="label">${esc(i.name)}</span><span class="n">${num(i.n)}</span>
      <span class="track"><span style="width:${100 * i.n / max}%"></span></span>${i.href ? '</a>' : '</div>'}</li>`).join('')}</ul>`;
  }
  const list = items => items.length ? `<ul class="list">${items.map(i => `<li><a href="${i.href}">
    <span><b>${esc(i.title)}</b>${i.sub ? `<small>${esc(i.sub)}</small>` : ''}</span>
    ${i.side != null ? `<span class="n">${esc(i.side)}</span>` : ''}</a></li>`).join('')}</ul>` : '<p class="empty">Nothing matches.</p>';
  const section = (title, body, note) => body ? `<section><h2>${esc(title)}</h2>${note ? `<p class="note">${esc(note)}</p>` : ''}${body}</section>` : '';
  const tiles = items => `<div class="tiles">${items.map(([n, l, href]) =>
    `<${href ? `a href="${href}"` : 'div'} class="tile"><b>${typeof n === 'number' ? num(n) : esc(n)}</b><span>${esc(l)}</span></${href ? 'a' : 'div'}>`).join('')}</div>`;

  function showList(rows, order = -1) {
    const shows = [...group(rows, showKey)].sort((a, b) => order * a[0].localeCompare(b[0]));
    const items = shows.slice(0, limit).map(([key, rs]) => {
      const all = data.rows.filter(r => showKey(r) === key);
      const lead = (all.find(r => r.headliner) || rs[0]).band;
      const f = rs[0].festival;
      return {
        href: link('show', key),
        title: f || (rs.length === 1 ? rs[0].band : lead),
        sub: [fmt(rs[0].date), f ? rs[0].city : rs[0].venue, rs.length < all.length && !(rs.length === 1 && rs[0].band === (f || lead)) ? rs.map(r => r.band).join(', ') : ''].filter(Boolean).join(' · '),
        side: all.length > 1 ? plural(all.length, 'band') : null
      };
    });
    return list(items) + (shows.length > limit ? `<button class="more" data-more>Show more (${num(shows.length - limit)} left)</button>` : '');
  }

  function filterBar() {
    const opts = (key, label, values) => `<select data-filter="${key}" aria-label="${label}" class="${filters[key] ? 'on' : ''}"><option value="">${label}</option>${values.map(([v, t]) =>
      `<option value="${esc(v)}" ${filters[key] === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
    const vals = f => [...new Set(pastRows().map(r => r[f]).filter(Boolean))].sort().map(v => [v, v]);
    const years = [...new Set(pastRows().map(r => r.date.slice(0, 4)))].reverse().map(v => [v, v]);
    return `<div class="filters">${opts('year', 'All years', years)}${opts('type', 'All types', vals('type'))}${opts('city', 'All cities', vals('city'))}
      ${opts('role', 'All bands', [['head', 'Headliners'], ['intl', 'International'], ['local', 'Not international'], ['shirt', 'Band T-shirt'], ['festshirt', 'Festival T-shirt']])}
      ${Object.values(filters).some(Boolean) ? '<button data-clear>Clear</button>' : ''}</div>`;
  }

  // ---------- pages ----------
  function home() {
    const rows = filtered();
    const next = futureRows(), nextUp = next.length ? section('Next up', showList(next.filter(r => r.date === next[0].date), 1) + '<p class="note"><a href="#/upcoming">All upcoming shows →</a></p>', until(next[0].date)) : '';
    if (!rows.length) return filterBar() + `<p class="empty">${Object.values(filters).some(Boolean) ? 'Nothing matches these filters.' : 'No past shows yet.'}</p>` + nextUp;
    const count = useShows() ? rs => uniq(rs, showKey) : gigCount;
    const unit = useShows() ? 'Shows' : 'Gigs';
    const years = [...group(rows, r => r.date.slice(0, 4))];
    const first = +rows[0].date.slice(0, 4), last = +rows.at(-1).date.slice(0, 4);
    const perYear = [];
    for (let y = last; y >= first; y--) {
      const rs = years.find(x => x[0] === String(y))?.[1] || [];
      perYear.push({ name: String(y), n: count(rs), href: rs.length ? link('year', y) : null });
    }
    const dates = [...new Set(rows.map(r => r.date))];
    const today = new Date(), md = `-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const onDay = rows.filter(r => r.date.endsWith(md));
    const bands = top(rows, 'band');
    return filterBar() +
      tiles([[count(rows), unit.toLowerCase(), '#/shows'], [bands.length, 'different bands', '#/bands'], [rows.length, 'sets seen'],
        [uniq(rows, r => r.venue), 'venues & stages', '#/venues'], [uniq(rows, r => r.festival), 'festivals', '#/festivals'], [uniq(rows, r => r.city), 'places', '#/cities']]) +
      `<p class="note">${fmt(rows[0].date)} to ${fmt(rows.at(-1).date)} · ${plural(dates.length, 'day')} of live shows · <a href="#/stats">More stats →</a></p>` +
      nextUp +
      section('On this day', onDay.length ? showList(onDay) : '') +
      section('Most seen bands', bars(bands.slice(0, 10).map(b => ({ ...b, href: link('band', b.name) }))), 'Number of shows') +
      section(`${unit} per year`, bars(perYear), data.hasHeadliners && !useShows() ? 'A gig is a row marked as headliner' : '');
  }

  function directory(kind, title, field) {
    const rows = filtered();
    const all = top(rows, field).filter(i => !query || i.name.toLowerCase().includes(query.toLowerCase()));
    const items = all.slice(0, limit).map(i => ({
      href: link(kind, i.name), title: i.name, side: i.n,
      sub: kind === 'band' ? `Last seen ${fmt(i.rows.at(-1).date)}` : kind === 'venue' ? [i.rows[0].city, plural(uniq(i.rows, r => r.band), 'band')].filter(Boolean).join(' · ') : plural(uniq(i.rows, r => r.band), 'band')
    }));
    return `<h1>${title}</h1>${filterBar()}<p class="note">${plural(all.length, 'result')} · number on the right is shows</p>${list(items)}
      ${all.length > limit ? `<button class="more" data-more>Show more (${num(all.length - limit)} left)</button>` : ''}`;
  }
  const searchBox = ph => `<input type="search" id="q" placeholder="${ph}" value="${esc(query)}" autocomplete="off">`;

  function search() {
    const q = query.toLowerCase().trim();
    if (!q) return '<p class="empty">Search bands, venues, cities, festivals, notes or years.</p>';
    const rows = filtered();
    const hits = (field, kind) => section({ band: 'Bands', venue: 'Venues', city: 'Places', festival: 'Festivals' }[kind],
      (() => { const a = top(rows, field).filter(i => i.name.toLowerCase().includes(q)); return a.length ? list(a.slice(0, 15).map(i => ({ href: link(kind, i.name), title: i.name, side: i.n }))) : ''; })());
    const other = rows.filter(r => r.notes.toLowerCase().includes(q) || fmt(r.date).toLowerCase().includes(q));
    const out = hits('band', 'band') + hits('venue', 'venue') + hits('festival', 'festival') + hits('city', 'city') + section('Dates and notes', other.length ? showList(other) : '');
    const soon = futureRows().filter(r => [r.band, r.venue, r.city, r.festival, r.notes, fmt(r.date)].some(v => v.toLowerCase().includes(q)));
    return (soon.length ? section('Upcoming', showList(soon, 1)) : '') + out || '<p class="empty">Nothing matches.</p>';
  }

  function detail(kind, key) {
    const titles = { band: 'band', venue: 'venue', city: 'city', festival: 'festival' };
    const match = r => kind === 'year' ? r.date.startsWith(key) : r[titles[kind]] === key;
    const rows = pastRows().filter(match), soon = futureRows().filter(match);
    const coming = soon.length ? section('Coming up', showList(soon, 1)) : '';
    if (!rows.length) return soon.length ? `<h1>${esc(key)}</h1>${coming}` : '<p class="empty">Not found in your data.</p>';
    const shows = uniq(rows, showKey), first = rows[0], last = rows.at(-1);
    let html = `<h1>${esc(key)}</h1>`;
    if (kind === 'band') {
      const keys = new Set(rows.map(showKey));
      const withThem = pastRows().filter(r => keys.has(showKey(r)) && r.band !== key && !r.festival);
      const mates = top(withThem, 'band').filter(m => m.n > 1).slice(0, 8);
      html += tiles([[shows, shows === 1 ? 'show' : 'shows'], [rows.filter(r => r.headliner).length, 'headlining'], [uniq(rows, r => r.venue), 'venues & stages']]) +
        `<p class="note">First ${fmt(first.date)} · Last ${fmt(last.date)}${shows > 1 ? ` · ${((days(first.date, last.date)) / 365.25).toFixed(1)} years apart` : ''}${rows.some(r => r.shirt === 'Y') ? ' · You have the band T-shirt' : ''}</p>` +
        coming + section('Every time', showList(rows)) +
        section('Often on the same bill', mates.length ? bars(mates.map(m => ({ ...m, href: link('band', m.name) }))) : '', 'Shared non-festival shows');
    } else {
      html += tiles([[gigCount(rows), data.hasHeadliners ? 'gigs' : 'shows'], [uniq(rows, r => r.band), 'bands'], [uniq(rows, r => r.date), 'days']]) +
        `<p class="note">First ${fmt(first.date)} · Last ${fmt(last.date)}</p>` +
        section('Most seen here'.replace(' here', kind === 'year' ? ' that year' : ' here'), bars(top(rows, 'band').slice(0, 5).map(b => ({ ...b, href: link('band', b.name) })))) +
        (kind === 'festival' ? section('Festival T-shirts', shirtList(key)) : '') +
        coming + section('Shows', showList(rows, kind === 'year' ? 1 : -1));
    }
    return html;
  }

  // Combines "F" rows with the optional "Festival t-shirts" sheet, for one festival or all of them.
  function shirtList(only) {
    const items = data.shirts.map(s => ({ festival: s.festival, year: s.year, text: [s.description, s.type && `(${s.type})`].filter(Boolean).join(' ') }));
    for (const r of data.rows) if (r.shirt === 'F') {
      const festival = r.festival || r.venue, year = r.date.slice(0, 4);
      if (!items.some(i => Gigs.keyOf(i.festival) === Gigs.keyOf(festival) && i.year === year)) items.push({ festival, year, text: '' });
    }
    const mine = items.filter(i => !only || Gigs.keyOf(i.festival) === Gigs.keyOf(only)).sort((a, b) => b.year - a.year || a.festival.localeCompare(b.festival));
    return mine.length ? `<ul class="plain">${mine.map(i => `<li><b>${esc(i.festival)} ${esc(i.year)}</b>${i.text ? `: ${esc(i.text)}` : ''}</li>`).join('')}</ul>` : '';
  }

  function showPage(key) {
    const rows = data.rows.filter(r => showKey(r) === key).sort((a, b) => b.headliner - a.headliner || a.band.localeCompare(b.band));
    if (!rows.length) return '<p class="empty">Not found in your data.</p>';
    const r = rows[0];
    const chips = [['year', r.date.slice(0, 4)], ['festival', r.festival], ['city', r.city], ...[...new Set(rows.map(x => x.venue))].map(v => ['venue', v])]
      .filter(c => c[1]).map(([k, v]) => `<a href="${link(k, v)}">${esc(v)}</a>`).join('');
    return `<h1>${esc(r.festival || r.venue)}</h1><p class="note">${new Date(r.date + 'T00:00:00').toLocaleDateString('en-AU', { weekday: 'long' })} ${fmt(r.date)}${r.date >= todayIso() ? ` · <b>${until(r.date)}</b>` : ''}</p>
      <div class="chips">${chips}</div>${festivalShirts().has(edition(r)) ? '<p class="note">You have a festival T-shirt from this one.</p>' : ''}${section(plural(rows.length, 'band'), list(rows.map(x => ({
        href: link('band', x.band), title: x.band,
        sub: [x.headliner ? '★ Headliner' : '', x.festival ? x.venue : '', x.intl ? 'International' : '', x.shirt === 'Y' ? 'Band T-shirt' : '', x.notes !== x.festival ? x.notes : ''].filter(Boolean).join(' · ')
      }))))}`;
  }

  function stats() {
    const rows = filtered();
    if (!rows.length) return '<h1>Stats</h1>' + filterBar() + '<p class="empty">Nothing matches these filters.</p>';
    const bandLink = b => link('band', b);
    const bands = [...group(rows, r => r.band)];
    const once = bands.filter(([, rs]) => uniq(rs, showKey) === 1).length;

    const venues = top(rows.filter(r => !r.festival), 'venue').filter(v => v.name !== 'Unknown venue').slice(0, 10);
    const fests = top(rows, 'festival', rs => uniq(rs, r => r.date)).slice(0, 10);
    const big = [...group(rows, showKey)].map(([k, rs]) => ({ name: `${rs[0].festival || rs[0].venue}, ${fmt(rs[0].date)}`, n: rs.length, href: link('show', k) }))
      .sort((a, b) => b.n - a.n).slice(0, 5);

    const risers = bands.map(([name, rs]) => {
      const support = rs.find(r => !r.headliner && !r.festival);
      const head = support && rs.find(r => r.headliner && r.date > support.date);
      return head && { href: bandLink(name), title: name, sub: `Support ${fmt(support.date)} → headliner ${fmt(head.date)}` };
    }).filter(Boolean);

    const span = bands.map(([name, rs]) => ({ name, n: days(rs[0].date, rs.at(-1).date), a: rs[0].date, b: rs.at(-1).date }))
      .filter(x => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 8)
      .map(x => ({ href: bandLink(x.name), title: x.name, sub: `${fmt(x.a)} → ${fmt(x.b)}`, side: `${(x.n / 365.25).toFixed(1)} yrs` }));

    const dates = [...new Set(rows.map(r => r.date))];
    const gaps = dates.slice(1).map((d, i) => ({ a: dates[i], b: d, n: days(dates[i], d) })).sort((a, b) => b.n - a.n).slice(0, 3);
    let run = 1, best = { n: 1, end: dates[0] };
    dates.slice(1).forEach((d, i) => { run = days(dates[i], d) === 1 ? run + 1 : 1; if (run > best.n) best = { n: run, end: d }; });

    const seen = new Set(), fresh = new Map(), miles = [];
    for (const r of rows) {
      const y = r.date.slice(0, 4); if (!fresh.has(y)) fresh.set(y, 0);
      if (!seen.has(r.band)) {
        seen.add(r.band); fresh.set(y, fresh.get(y) + 1);
        if (seen.size === 1 || seen.size % 100 === 0) miles.push({ href: bandLink(r.band), title: r.band, sub: fmt(r.date), side: `#${seen.size}` });
      }
    }
    const dateRows = dates.map(date => ({ date }));
    const by = (names, fn) => names.map((name, i) => ({ name, n: dateRows.filter(r => fn(r.date) === i).length }));

    return '<h1>Stats</h1>' + filterBar() +
      tiles([[`${Math.round(100 * once / bands.length)}%`, 'of bands seen only once'], [`${Math.round(100 * rows.filter(r => r.intl).length / rows.length)}%`, 'of sets international'], [(rows.length / uniq(rows, showKey)).toFixed(1), 'bands per show']]) +
      section('Top venues', venues.length ? bars(venues.map(v => ({ ...v, href: link('venue', v.name) }))) : '', 'Shows, excluding festivals') +
      section('Festivals', fests.length ? bars(fests.map(v => ({ ...v, href: link('festival', v.name) }))) : '', 'Days attended') +
      section('Show types', bars(top(rows, 'type')), 'Shows') +
      section('Biggest days', bars(big), 'Bands seen') +
      section('From support to headliner', risers.length ? list(risers) : '', 'Seen supporting first, then headlining (festivals excluded for the support slot)') +
      section('Longest spans', span.length ? list(span) : '', 'Time between first and latest sighting') +
      section('New bands per year', bars([...fresh].reverse().map(([name, n]) => ({ name, n, href: link('year', name) })))) +
      section('Band milestones', list(miles.reverse())) +
      section('Busiest months', bars(by(MONTHS, d => d.slice(5, 7) - 1)), 'Days with a show') +
      section('Days of the week', bars(by(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], d => new Date(d + 'T00:00:00Z').getUTCDay())), 'Days with a show') +
      section('Streaks and gaps', `<ul class="plain">${best.n > 1 ? `<li><b>${best.n} days in a row</b>, ending ${fmt(best.end)}</li>` : ''}${gaps.map(g => `<li><b>${num(g.n)} days without a show</b>: ${fmt(g.a)} to ${fmt(g.b)}</li>`).join('')}</ul>`);
  }

  function upcoming() {
    const rows = futureRows();
    if (!rows.length) return '<h1>Upcoming</h1><p class="empty">No upcoming shows. Add future dates to your spreadsheet and import it again.</p>';
    const months = [...group(rows, r => r.date.slice(0, 7))];
    return `<h1>Upcoming</h1><p class="note">${plural(uniq(rows, showKey), 'show')} · ${plural(uniq(rows, r => r.band), 'band')} · next one: ${until(rows[0].date).toLowerCase()}</p>` +
      months.map(([m, rs]) => section(`${LONG_MONTHS[m.slice(5) - 1]} ${m.slice(0, 4)}`, list([...group(rs, showKey)].map(([key, s]) => {
        const lead = s.find(r => r.headliner) || s[0], f = lead.festival;
        return { href: link('show', key), title: f || lead.band, side: until(lead.date),
          sub: [fmt(lead.date), f ? '' : lead.venue, lead.city, s.filter(r => f || r !== lead).map(r => r.band).join(', ')].filter(Boolean).join(' · ') };
      })))).join('');
  }

  // Month view. The address is #/calendar/YYYY-MM or #/calendar/YYYY-MM-DD when a day is selected.
  function calendar(key) {
    const today = todayIso();
    const month = /^\d{4}-(0[1-9]|1[0-2])/.test(key) ? key.slice(0, 7) : today.slice(0, 7);
    const day = key.length === 10 ? key : '';
    const y = +month.slice(0, 4), m = +month.slice(5);
    const shift = n => iso(new Date(y, m - 1 + n, 1)).slice(0, 7);
    const inMonth = data.rows.filter(r => r.date.startsWith(month)), byDay = group(inMonth, r => r.date);
    const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7; // Monday first
    let cells = '<span></span>'.repeat(lead);
    for (let d = 1; d <= new Date(y, m, 0).getDate(); d++) {
      const date = `${month}-${String(d).padStart(2, '0')}`, rs = byDay.get(date);
      const cls = [rs ? (date < today ? 'past' : 'soon') : '', date === today ? 'today' : '', date === day ? 'picked' : ''].filter(Boolean).join(' ');
      cells += rs ? `<a class="${cls}" data-cal="${date}" href="#/calendar/${date}" aria-label="${fmt(date)}, ${plural(rs.length, 'band')}">${d}</a>` : `<span class="${cls}">${d}</span>`;
    }
    const years = data.rows.map(r => +r.date.slice(0, 4)).concat(y, +today.slice(0, 4));
    const from = Math.min(...years), to = Math.max(...years);
    const option = (v, t, on) => `<option value="${v}" ${on ? 'selected' : ''}>${t}</option>`;
    const jump = (n, text) => {
      const dates = [...new Set(data.rows.map(r => r.date.slice(0, 7)))];
      const found = n < 0 ? dates.filter(d => d < month).at(-1) : dates.find(d => d > month);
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
      ${shown.length ? showList(shown, 1) : '<p class="empty">No gigs this month.</p>'}</section>`;
  }

  function more() {
    const noHead = data && data.hasHeadliners ? [...group(pastRows(), showKey)].map(([k, rs]) => ({ k, rs, n: rs.filter(r => r.headliner).length }))
      .filter(x => x.n !== 1).reverse() : [];
    const check = data ? section('Data check',
      `<details><summary>Spellings merged (${data.merged.length})</summary><ul class="plain">${data.merged.map(m => `<li>${esc(m.others.map(o => `“${o}”`).join(', '))} → <b>${esc(m.used)}</b></li>`).join('') || '<li>None</li>'}</ul></details>
       <details><summary>Rows skipped (${data.skipped.length})</summary><ul class="plain">${data.skipped.map(s => `<li>${esc(s)}</li>`).join('') || '<li>None</li>'}</ul></details>
       <details><summary>Shows without exactly one headliner (${noHead.length})</summary>${list(noHead.map(x => ({ href: link('show', x.k), title: x.rs[0].festival || x.rs[0].venue, sub: fmt(x.rs[0].date), side: plural(x.n, 'headliner') })))}</details>`) : '';
    let shirts = '';
    if (data) {
      const bands = top(pastRows().filter(r => r.shirt === 'Y'), 'band').sort((a, b) => a.name.localeCompare(b.name));
      const fest = shirtList();
      const fold = (title, body) => body ? `<details><summary>${title}</summary>${body}</details>` : '';
      const body = fold(`Band T-shirts (${bands.length})`, bands.length ? list(bands.map(b => ({ href: link('band', b.name), title: b.name }))) : '') +
        fold(`Festival T-shirts (${(fest.match(/<li>/g) || []).length})`, fest);
      shirts = section('T-shirts', body);
    }
    return `<h1>More</h1>
      ${data ? `<p class="note">Loaded <b>${esc(data.fileName)}</b> on ${new Date(data.imported).toLocaleString('en-AU')} · ${plural(data.rows.length, 'row')}</p>` : ''}
      <label class="button primary">Import spreadsheet<input type="file" id="file" accept=".xlsx" hidden></label>
      <p class="note">Importing replaces what's in the app with the contents of the file. The file never leaves your phone.</p>
      <a class="button" href="Gig_Log_Template.xlsx" download>Get the blank template</a>
      <section><h2>Appearance</h2><div class="toggle" role="group" aria-label="Colour mode">${['dark', 'light'].map(t =>
        `<button data-theme-choice="${t}" aria-pressed="${Theme.get() === t}">${t === 'dark' ? 'Dark' : 'Light'} mode</button>`).join('')}</div></section>
      ${shirts}${check}
      ${data ? '<section><button class="danger" data-erase>Remove my data from this app</button></section>' : ''}
      <section><h2>Install on your phone</h2><ul class="plain"><li><b>iPhone:</b> open in Safari, tap Share, then Add to Home Screen. Import your file from the Home Screen app.</li><li><b>Android:</b> open in Chrome, tap the ⋮ menu, then Install app or Add to Home screen.</li></ul></section>
      <section><h2>About</h2><p class="note">Test copy</p></section>`;
  }

  const welcome = () => `<div class="welcome"><img src="icons/icon-192.png" alt="" width="96" height="96"><h1>Gig Log</h1>
    <p>Every band you've seen, searchable and offline.</p>
    <label class="button primary">Import spreadsheet<input type="file" id="file" accept=".xlsx" hidden></label>
    <a class="button" href="Gig_Log_Template.xlsx" download>Get the blank template</a>
    <p class="note">Your file stays on this device. On iPhone, add the app to your Home Screen <em>before</em> importing.</p></div>`;

  // ---------- routing ----------
  function render() {
    const [, page = 'home', arg] = location.hash.split('/');
    const key = arg ? decodeURIComponent(arg) : '';
    shownOn = todayIso();
    $('header').hidden = !data;
    $('nav').hidden = !data;
    if (!data) { view.innerHTML = welcome(); return; }
    const searchable = { bands: 'Find a band', venues: 'Find a venue or stage', festivals: 'Find a festival', cities: 'Find a place', search: 'Search everything' };
    $('#searchbar').innerHTML = searchable[page] ? searchBox(searchable[page]) : '';
    paint(page, key);
    document.querySelectorAll('nav a').forEach(a => a.classList.toggle('active', a.dataset.page === page));
  }
  function paint(page, key) {
    const pages = {
      home, stats, search, more, upcoming, calendar: () => calendar(key),
      bands: () => directory('band', 'Bands', 'band'), venues: () => directory('venue', 'Venues', 'venue'),
      festivals: () => directory('festival', 'Festivals', 'festival'), cities: () => directory('city', 'Places', 'city'),
      shows: () => '<h1>Shows</h1>' + filterBar() + showList(filtered()),
      show: () => showPage(key)
    };
    view.innerHTML = (pages[page] || (['band', 'venue', 'city', 'festival', 'year'].includes(page) ? () => detail(page, key) : home))();
  }
  const repaint = () => { const [, page = 'home', arg] = location.hash.split('/'); paint(page, arg ? decodeURIComponent(arg) : ''); };

  let lastPage = location.hash.split('/')[1];
  addEventListener('hashchange', () => {
    const page = location.hash.split('/')[1], stay = page === 'calendar' && lastPage === 'calendar';
    lastPage = page; query = ''; limit = 100; render(); if (!stay) scrollTo(0, 0);
  });
  const goMonth = key => location.replace(`#/calendar/${key}`);
  // If the app is left open overnight, refresh what counts as upcoming.
  let shownOn = '';
  document.addEventListener('visibilitychange', () => { if (!document.hidden && data && shownOn !== todayIso()) render(); });
  document.addEventListener('input', e => { if (e.target.id === 'q') { query = e.target.value; limit = 100; repaint(); } });
  document.addEventListener('change', e => {
    if (e.target.id === 'file' && e.target.files[0]) importFile(e.target.files[0]);
    if (e.target.dataset.calpart) {
      const [y, m] = ['y', 'm'].map(p => document.querySelector(`[data-calpart=${p}]`).value); goMonth(`${y}-${m}`);
    }
    const f = e.target.dataset.filter; if (f) { filters[f] = e.target.value; limit = 100; repaint(); }
  });
  document.addEventListener('click', async e => {
    if (e.target.closest('[data-clear]')) { Object.keys(filters).forEach(k => filters[k] = ''); repaint(); }
    const cal = e.target.closest('[data-cal]');
    if (cal) { e.preventDefault(); goMonth(cal.dataset.cal); }
    const theme = e.target.closest('[data-theme-choice]');
    if (theme) { Theme.set(theme.dataset.themeChoice); repaint(); }
    if (e.target.closest('[data-more]')) { limit += 200; repaint(); }
    if (e.target.closest('[data-erase]') && confirm('Remove the imported data from this app? Your spreadsheet file is not affected.')) {
      await db('readwrite', s => s.delete('data')); data = null; render();
    }
  });
  $('#back').addEventListener('click', () => history.length > 1 ? history.back() : location.hash = '#/home');

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
  db('readonly', s => s.get('data')).then(d => data = d || null).catch(() => {}).finally(render);
})();
