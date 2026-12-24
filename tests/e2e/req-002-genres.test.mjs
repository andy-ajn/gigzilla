// REQ-002 acceptance tests: genres (AC8 to AC10) and suggestions (AC11 to AC14). MusicBrainz is always a stand-in.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from './steps.mjs';
import * as B from './req-002-steps.mjs';
const { go, button, answer, viewText, dialog } = S, { saved, until, setGenre, openBand, artist, progress } = B;

const START = { list: [...B.METAL, ...B.NOT_METAL].sort(), metal: [...B.METAL].sort() }, listOf = async p => { const { list, metal } = await saved(p); return { list, metal }; };
const openGenre = async (p, name) => { await go(p, '#/genres'); await p.locator('.list a').filter({ has: p.locator(`b:text-is("${name}")`) }).click(); await p.getByRole('heading', { name, exact: true }).waitFor(); };
const newApp = async t => { const s = await S.start(t), p = await s.open(); await B.sampleB(p); return { ...s, p }; };
const sampleBAgain = async (s, file) => { const p = await (await s.phone()).open(); await p.locator('[data-restore]').setInputFiles(file); await answer(p, 'Restore this backup?', 'Restore'); await p.locator('.tiles').waitFor(); assert.deepEqual((await saved(p)).genres, B.B_GENRES); return p; };

test('req002_ac8_theStartingListIsAsSpecifiedAndAnEleventhMetalGenreIsRefused', async t => {
  const { open, errors } = await S.start(t), p = await open(); assert.deepEqual(await listOf(p), START); const text = await viewText(p, '#/genres'); for (const g of START.list) assert.ok(text.includes(g), g);
  const add = async (name, metal) => { await go(p, '#/genres'); if (await button(p, 'Discard').count()) { await button(p, 'Discard').click(); await button(p, 'Discard').waitFor({ state: 'detached' }); } await go(p, '#/newgenre'); await p.getByLabel('Genre name').fill(name); if (metal) await p.getByLabel('This is a metal genre').check(); await button(p, 'Save genre').click(); };
  await add('Folk metal', true); const why = p.locator('[data-field=metal] .error'); await why.waitFor(); assert.match(await why.innerText(), /10 metal genres/); assert.deepEqual(await listOf(p), START); await add('Polka', false); await p.getByRole('heading', { name: 'Polka' }).waitFor(); assert.ok(!(await listOf(p)).metal.includes('Polka'));
  await openGenre(p, 'Black metal'); await button(p, 'Delete').click(); await button(dialog(p), 'Delete genre').click(); await p.waitForFunction(() => location.hash === '#/genres'); await add('Folk metal', true); await p.getByRole('heading', { name: 'Folk metal' }).waitFor(); const now = await listOf(p); assert.ok(now.metal.includes('Folk metal')); assert.equal(now.metal.length, 10); assert.deepEqual(errors, []);
});
test('req002_ac8_renameJoinAndDeleteAGenre', async t => {
  const s = await newApp(t), { p, errors } = s, file = await S.backup(p);
  await S.rename(p, '#/genres', 'Rock', 'Rock and roll'); await button(dialog(p), 'Rename everywhere').click(); await until(async () => (await saved(p)).genres['Paper Lanterns'] === 'Rock and roll', 'the rename'); assert.match(await S.openGig(p, B.PICK.mar), /Rock and roll/);
  await S.rename(p, '#/genres', 'Thrash metal', 'Heavy metal'); await answer(p, 'Join these two genres?', 'Yes, join them'); await until(async () => (await saved(p)).genres['Velvet Harbour'] === 'Heavy metal', 'the join'); assert.ok(!(await saved(p)).list.includes('Thrash metal'));
  for (const [q, choice, now] of [[p, 'Black metal', 'Black metal'], [await sampleBAgain(s, file), 'No genre', '']]) {
    await openGenre(q, 'Doom and stoner metal'); await button(q, 'Delete').click(); assert.match(await dialog(q).innerText(), /1 band uses it/); await dialog(q).getByRole('combobox').selectOption({ label: choice }); await button(dialog(q), 'Delete genre').click();
    await until(async () => !(await saved(q)).list.includes('Doom and stoner metal'), 'the deletion'); await S.reload(q); const x = await saved(q); assert.equal(x.genres['Night Ferry'], now); assert.ok(!x.list.includes('Doom and stoner metal')); assert.doesNotMatch(await viewText(q, '#/genres'), /Doom/);
  }
  assert.deepEqual(errors, []);
});

test('req002_ac9_setAGenreByHandWithNoSignal', async t => {
  const { p, context, errors } = await newApp(t); await p.evaluate(() => navigator.serviceWorker.ready); await S.reload(p); await context.setOffline(true); await setGenre(p, 'Tin Comets', 'Punk and hardcore');
  for (const restart of [false, true]) { if (restart) await S.reload(p); assert.match(await S.openGig(p, B.PICK.jan18), /Tin Comets[^]*?Punk and hardcore/); assert.match(await S.openGig(p, /Tin Comets[\s\S]*2 Jul 2022/), /Punk and hardcore/); await openBand(p, 'Tin Comets'); assert.equal(await p.getByLabel('Genre').evaluate(x => x.selectedOptions[0].text), 'Punk and hardcore'); }
  assert.deepEqual(errors, []);
});
test('req002_ac9_joiningBandsKeepsTheRightGenre', async t => {
  const s = await newApp(t), file = await S.backup(s.p);
  for (const [p, from, into, genre] of [[s.p, 'Paper Lanterns', 'Velvet Harbour', 'Thrash metal'], [await sampleBAgain(s, file), 'Night Ferry', 'Tin Comets', 'Doom and stoner metal']]) { await S.rename(p, '#/bands', from, into); await answer(p, 'Join these two bands?', 'Yes, join them'); await p.getByRole('heading', { name: into }).waitFor(); const g = (await saved(p)).genres; assert.equal(g[into], genre); assert.ok(!(from in g)); assert.equal(await p.getByLabel('Genre').evaluate(x => x.selectedOptions[0].text), genre); }
});

test('req002_ac10_genreStatsPagesFiltersAndSearch', async t => {
  const { p, errors } = await newApp(t); await go(p, '#/stats'); const table = (await S.section(p, /^Genres/).locator('tr').allInnerTexts()).slice(1).map(x => x.trim().split(/\t/).map(y => y.trim()));
  assert.deepEqual(table.sort(), [['Metal (all)', '3', '2', '4'], ['Thrash metal', '2', '1', '2'], ['Doom and stoner metal', '2', '1', '2'], ['Rock', '2', '1', '2'], ['No genre yet', '2', '1', '2']].sort());
  for (const [g, bands] of [['Metal (all)', ['Night Ferry', 'Velvet Harbour']], ['Thrash metal', ['Velvet Harbour']], ['Doom and stoner metal', ['Night Ferry']], ['Rock', ['Paper Lanterns']], ['No genre yet', ['Tin Comets']]]) { await openGenre(p, g); assert.deepEqual((await p.locator('#view .list b').allInnerTexts()).sort(), bands, g); }
  // Every mix of filters, against the answer worked out by hand: each past set as year, type, city, band.
  const sets = [['2019', 'Tour', 'Melbourne', 'Velvet Harbour'], ['2019', 'Tour', 'Melbourne', 'Paper Lanterns'], ['2020', 'Festival', 'Geelong', 'Tin Comets'], ['2020', 'Festival', 'Geelong', 'Velvet Harbour'], ['2020', 'Festival', 'Geelong', 'Night Ferry'], ['2020', 'Festival', 'Geelong', 'Paper Lanterns'], ['2022', 'Sideshow', 'Sydney', 'Night Ferry'], ['2022', 'Tour', '', 'Tin Comets']];
  const groups = { 'All metal': ['Velvet Harbour', 'Night Ferry'], Rock: ['Paper Lanterns'], 'Thrash metal': ['Velvet Harbour'], 'No genre yet': ['Tin Comets'] }, pick = (k, label) => p.locator(`[data-filter=${k}]`).selectOption(label ? { label } : '');
  await go(p, '#/bands'); for (const [g, bands] of Object.entries(groups)) for (const [k, i, v] of [['year', 0, '2020'], ['year', 0, '2022'], ['type', 1, 'Tour'], ['city', 2, 'Geelong'], ['city', 2, 'Sydney'], [null]]) {
    await pick('genre', g); if (k) await pick(k, v); const want = [...new Set(sets.filter(s => bands.includes(s[3]) && (!k || s[i] === v)).map(s => s[3]))].sort(); assert.deepEqual((await p.locator('#view .list b').allInnerTexts()).sort(), want, `${g} with ${v}`); if (k) await pick(k, '');
  }
  await pick('genre', ''); await go(p, '#/search'); await p.getByRole('searchbox').fill('thrash'); await S.section(p, 'Genres').getByText('Thrash metal').click(); await p.getByRole('heading', { name: 'Thrash metal' }).waitFor(); assert.deepEqual(errors, []);
});

const shown = p => p.locator('[data-fix]').count(), picked = (p, band) => p.getByLabel(band, { exact: true }).evaluate(x => x.selectedOptions[0].text), blank = /^No genre/;
const item = (p, band) => p.locator('li.review', { has: p.getByLabel(band, { exact: true }) }).innerText();
async function lookUp(p) { await go(p, '#/suggest'); await p.locator('[data-lookup-start]').click(); }

test('req002_ac11_reviewTwentyAtATimeAndNothingIsSavedUntilAccepted', async t => {
  const { open, context, errors } = await S.start(t, { now: null }), names = B.madeUp(46), svc = await B.fakeService(context, name => [artist(name, { 'thrash metal': 5 })]), p = await open(); await S.importFile(p, await B.bandFile(names)); const hand = names[7]; await setGenre(p, hand, 'Reggae and ska');
  await lookUp(p); await progress(p, 'Finished. 45 of 45 bands done.'); assert.equal(svc.asked.length, 45); assert.ok(!svc.names().includes(hand)); const set = async () => Object.values((await saved(p)).genres).filter(Boolean); assert.deepEqual(await set(), ['Reggae and ska']);
  await go(p, '#/review'); assert.equal(await shown(p), 20); const first = await p.locator('[data-fix]').first().getAttribute('data-name'); await p.getByLabel(first, { exact: true }).selectOption({ label: 'Pop' }); await go(p, '#/home'); assert.deepEqual(await set(), ['Reggae and ska']);
  await go(p, '#/review'); assert.equal(await picked(p, first), 'Pop'); await button(p, 'Accept these 20').click(); await until(async () => await shown(p) === 20 && (await set()).length === 21, '20 saved and 20 more shown');
  const g = (await saved(p)).genres; assert.equal(g[first], 'Pop'); assert.equal(g[hand], 'Reggae and ska'); assert.equal((await set()).filter(x => x === 'Thrash metal').length, 19); assert.match(await p.locator('#view').innerText(), /25 bands to review/);
  await button(p, 'Accept these 20').click(); await until(async () => await shown(p) === 5, 'the last 5'); await button(p, 'Accept these 5').click(); await p.getByText('Nothing to review.').waitFor(); assert.equal((await set()).length, 46); assert.deepEqual(errors, []);
});

test('req002_ac12_whatIsSuggestedFlaggedLeftBlankAndSkipped', async t => {
  const odd = 'Tin "Comets" / Co', other = (n, tags) => artist(n, tags, { country: 'SE', disambiguation: 'the wrong one' }), answers = {
    'Votes Many': n => [artist(n, { 'hard rock': 21, metal: 34, 'heavy metal': 41, 'thrash metal': 67 })], 'Shared Name': n => [other('Shared Names', { pop: 99 }), artist(n, { 'death metal': 4 }, { country: 'FI', disambiguation: 'five piece from the north' }), ...Array.from({ length: 4 }, () => other(n, { pop: 50 }))],
    'Nobody Alike': () => [other('Nobody Similar', { rock: 9 })], 'No Artists': () => [], 'No Votes': n => [artist(n)], 'Factory Noise': n => [artist(n, { 'industrial metal': 3 })], 'Plain Label': n => [artist(n, { metal: 8 })], 'Exact Wins': n => [artist(n, { metal: 10, 'death metal': 3 })], 'Plain Beats Rock': n => [artist(n, { metal: 10, rock: 3 })], [odd]: n => [artist(n, { ska: 2 })], 'Zz Later': n => [artist(n, { jazz: 2 })]
  };
  const { open, context, errors } = await S.start(t, { now: null }), svc = await B.fakeService(context, n => answers[n](n)), p = await open(), first = Object.keys(answers).slice(0, -1); await S.importFile(p, await B.bandFile(first)); await lookUp(p); await progress(p, `Finished. ${first.length} of ${first.length} bands done.`); assert.deepEqual(svc.names().sort(), [...first].sort());
  await go(p, '#/review'); const got = {}; for (const n of first) got[n] = await picked(p, n); for (const n of ['Nobody Alike', 'No Artists', 'No Votes']) { assert.match(got[n], blank, n); delete got[n]; }
  assert.deepEqual(got, { 'Votes Many': 'Thrash metal', 'Shared Name': 'Death metal', 'Factory Noise': 'Other metal', 'Plain Label': 'Other metal', 'Exact Wins': 'Death metal', 'Plain Beats Rock': 'Other metal', [odd]: 'Reggae and ska' });
  const s = await item(p, 'Shared Name'); assert.match(s, /Check this one/); assert.match(s, /Finland/); assert.match(s, /five piece from the north/); assert.equal(await p.getByText('Check this one').count(), 1); assert.match(await item(p, 'Votes Many'), /Norway[\s\S]*made up/);
  await p.locator('[data-accept-genres]').click(); await p.getByText('Nothing to review.').waitFor(); const g = (await saved(p)).genres; assert.equal(g['No Votes'], ''); assert.equal(g[odd], 'Reggae and ska');
  await S.addGig(p, { date: '2026-12-05', venue: 'Elsewhere', bands: ['Zz Later'] }); await lookUp(p); await progress(p, 'Finished. 1 of 1 band done.'); assert.deepEqual(svc.names().slice(first.length), ['Zz Later']);
  await setGenre(p, 'No Votes', 'Classical'); assert.deepEqual(errors, []);
});

test('req002_ac13_theLookupStopsWithoutASignalAndCarriesOnWhenAsked', async t => {
  const { open, context, errors } = await S.start(t, { now: null }), names = B.madeUp(45); let signal = true; const svc = await B.fakeService(context, (name, n) => !signal || n === 11 ? 'offline' : [artist(name, { ska: 5 })]);
  let p = await open(); await p.evaluate(() => navigator.serviceWorker.ready); await S.importFile(p, await B.bandFile(names)); await lookUp(p); await progress(p, /Stopped.*signal.*10 of 45 bands done/); const done = svc.names().slice(0, 10); signal = false; await context.setOffline(true); await p.close();
  p = await open('#/review'); assert.equal(await shown(p), 10); await button(p, 'Accept these 10').click(); await p.getByText('Nothing to review.').waitFor(); assert.deepEqual(Object.entries((await saved(p)).genres).filter(x => x[1]).map(x => x[0]).sort(), [...done].sort());
  signal = true; await context.setOffline(false); await S.reload(p); await go(p, '#/suggest'); await p.waitForTimeout(3000); assert.equal(svc.asked.length, 11, 'nothing is asked before Continue');
  // Two windows: the second can't run beside the first, and takes over only when told to.
  const q = await open('#/suggest'); await button(p, 'Continue').click(); await until(() => svc.asked.length > 13, 'the lookup carries on'); await button(q, 'Continue').click().catch(() => {}); await q.waitForTimeout(2500); await button(p, 'Pause').click(); await progress(p, 'Paused'); await button(q, 'Continue').click(); await progress(q, 'Finished. 45 of 45 bands done.');
  const later = svc.names().slice(11); assert.ok(!later.some(n => done.includes(n)), 'the first 10 are not asked again'); assert.deepEqual([...new Set([...done, ...later])].sort(), [...names].sort()); B.apart(svc.asked); assert.deepEqual(errors, []);
});
test('req002_ac13_busyTwiceStillGetsASuggestionAndFiveTimesPauses', async t => {
  const names = ['Aardvark Choir', 'Bramble Hour', 'Cinder Row'], { open, context, errors } = await S.start(t, { now: null }), tries = {}; let stuck = true;
  const svc = await B.fakeService(context, n => { tries[n] = (tries[n] || 0) + 1; return n === names[0] && tries[n] <= 2 || n === names[1] && stuck ? 'busy' : [artist(n, { ska: 5 })]; });
  const p = await open(); await S.importFile(p, await B.bandFile(names)); await lookUp(p); await progress(p, /Paused.*busy.*1 of 3 bands done/); assert.deepEqual(tries, { [names[0]]: 3, [names[1]]: 5 }); const at = svc.asked.slice(3).map(a => a.at), gaps = at.slice(1).map((x, i) => x - at[i]); gaps.slice(1).forEach((g, i) => assert.ok(g > gaps[i], `the gaps grow: ${gaps}`));
  await p.waitForTimeout(3000); assert.equal(svc.asked.length, 8, 'it really has paused'); await go(p, '#/review'); assert.equal(await shown(p), 1); assert.equal(await picked(p, names[0]), 'Reggae and ska');
  stuck = false; await go(p, '#/suggest'); await button(p, 'Continue').click(); await progress(p, 'Finished. 3 of 3 bands done.'); await go(p, '#/review'); assert.equal(await shown(p), 3); assert.equal(await picked(p, names[1]), 'Reggae and ska'); B.apart(svc.asked); assert.deepEqual(errors, []);
});

// Found when shipping: the real service sometimes sends a 504 that a web page can't read. The lookup took it for a lost signal and stopped.
test('req002_ac13_anUnreadableAnswerIsTriedAgainAndIsNotCalledNoSignal', async t => {
  const names = ['Aardvark Choir', 'Bramble Hour'], { open, context } = await S.start(t, { now: null }), tries = {};
  const svc = await B.fakeService(context, n => { tries[n] = (tries[n] || 0) + 1; return n === names[1] || tries[n] <= 2 ? 'gateway' : [artist(n, { ska: 5 })]; });
  const p = await open(); await S.importFile(p, await B.bandFile(names)); await lookUp(p); await progress(p, /Paused: MusicBrainz isn't answering.*1 of 2 bands done/); assert.deepEqual(tries, { [names[0]]: 3, [names[1]]: 5 }); B.apart(svc.asked);
  await go(p, '#/review'); assert.equal(await shown(p), 1); assert.equal(await picked(p, names[0]), 'Reggae and ska');
});

test('req002_ac14_nothingLeavesThePhoneExceptBandNamesToMusicBrainz', async t => {
  const { open, context, errors, site } = await S.start(t, { now: null }), svc = await B.fakeService(context, n => [artist(n, { ska: 5 })]), p = await open(); await B.sampleB(p); await S.editGig(p, B.PICK.mar); await p.getByLabel('Notes').first().fill('Private words'); await S.saveGig(p);
  for (const h of ['#/home', '#/friends', '#/together', '#/stats', '#/genres', '#/settings', '#/review']) await go(p, h); await openBand(p, 'Tin Comets'); const file = await S.export_(p); await S.preview(p, file); await button(p, 'Cancel').click(); await S.backup(p); await go(p, '#/suggest');
  assert.match(await p.locator('#view').innerText(), /Band names will be sent to musicbrainz\.org/i); await p.waitForTimeout(500); assert.deepEqual(svc.sent, []); await p.locator('[data-lookup-start]').click(); await progress(p, 'Finished. 1 of 1 band done.');
  assert.equal(svc.sent.length, 1); assert.deepEqual(svc.names(), ['Tin Comets']); const u = new URL(svc.sent[0]); assert.equal(u.origin, 'https://musicbrainz.org'); assert.deepEqual([...u.searchParams].sort(), [['fmt', 'json'], ['query', 'artist:"Tin Comets"']]); assert.equal(svc.asked[0].body, null);
  assert.doesNotMatch(decodeURIComponent(svc.sent.join(' ')), /Alex|Sam|2020|2022|Town Hall|Saltbush|Private|opener/i);
  assert.match(await viewText(p, '#/review'), /MusicBrainz/); await go(p, '#/settings'); await p.getByText('About Gigzilla').click(); assert.match(await viewText(p), /MusicBrainz/); assert.ok(await p.getByRole('link', { name: 'MusicBrainz' }).count());
  // The page may reach MusicBrainz, and the browser itself stops anything else.
  const reach = url => p.evaluate(async url => { const seen = []; addEventListener('securitypolicyviolation', e => seen.push(e.blockedURI)); const r = await fetch(url).then(() => 'sent', () => 'failed'); await new Promise(ok => setTimeout(ok, 50)); return [r, seen.length > 0]; }, url);
  for (const url of ['https://example.com/x', 'http://musicbrainz.org/x', 'https://api.musicbrainz.org/x', 'https://coverartarchive.org/x']) assert.deepEqual(await reach(url), ['failed', true], url); assert.equal((await reach('https://musicbrainz.org/ws/2/artist?query=artist:"x"'))[1], false); assert.ok(svc.sent.every(x => x.startsWith('https://musicbrainz.org/'))); assert.ok(site); assert.deepEqual(errors, []);
});

// A rule in the spec with no criterion of its own.
test('req002_rule_aWaitingSuggestionIsDroppedIfTheBandIsChangedMeanwhile', async t => {
  const names = ['Aardvark Choir', 'Bramble Hour', 'Cinder Row', 'Dapple Engine', 'Ember Post'], { open, context, errors } = await S.start(t, { now: null }), svc = await B.fakeService(context, n => [artist(n, { ska: 5 })]), p = await open(); await S.importFile(p, await B.bandFile(names)); await lookUp(p); await progress(p, 'Finished. 5 of 5 bands done.');
  await S.rename(p, '#/bands', names[0], 'Quiet Choir'); await button(dialog(p), 'Rename everywhere').click(); await p.getByRole('heading', { name: 'Quiet Choir' }).waitFor(); await S.rename(p, '#/bands', names[1], names[4]); await answer(p, 'Join these two bands?', 'Yes, join them'); await p.getByRole('heading', { name: names[4] }).waitFor();
  await S.openGig(p, names[2]); await button(p, 'Delete').click(); await answer(p, 'Delete this gig?', 'Delete gig'); await p.waitForFunction(() => location.hash === '#/gigs'); await setGenre(p, names[3], 'Classical');
  await go(p, '#/review'); assert.deepEqual(await p.locator('[data-fix]').evaluateAll(l => l.map(x => x.dataset.name)), [names[4]]); await p.locator('[data-accept-genres]').click(); await p.getByText('Nothing to review.').waitFor(); const g = (await saved(p)).genres; assert.equal(g['Quiet Choir'], ''); assert.equal(g[names[3]], 'Classical'); assert.equal(g[names[4]], 'Reggae and ska'); assert.equal(svc.asked.length, 5); assert.deepEqual(errors, []);
});
