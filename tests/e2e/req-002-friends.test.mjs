// REQ-002 acceptance tests: friends (AC1 to AC7).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from './steps.mjs';
import * as B from './req-002-steps.mjs';
const { go, button, answer, viewText, dialog } = S, { GIG, PICK, saved, rows, dates, openFriend } = B;

const who = p => p.getByLabel('Who came?');
const chips = p => p.locator('form .chips button').allInnerTexts().then(l => l.map(x => x.replace(/\s*×$/, '').replace(' (new)', '')));
const newApp = async t => { const s = await S.start(t), p = await s.open(); await B.sampleB(p); return { ...s, p }; };

test('req002_ac1_whoCameSuggestsAddsReusesAsksAndRefusesCommas', async t => {
  const { p, errors } = await newApp(t); await S.editGig(p, PICK.hall); await who(p).pressSequentially('al');
  const offered = p.locator('[data-field=friendTyped] .suggest button'); await offered.first().waitFor(); assert.deepEqual(await offered.allInnerTexts(), ['Alex']); await offered.click(); await who(p).fill('Jordan'); await S.saveGig(p);
  let s = await saved(p); assert.equal(s.who[GIG.hall], 'Alex, Jordan, Sam'); assert.deepEqual(s.friends, ['Alex', 'Jordan', 'Sam']); assert.match(await viewText(p, '#/friends'), /Jordan/);
  await S.editGig(p, /Unknown venue|Tin Comets.*2 Jul 2022/s); await who(p).fill('alex'); await who(p).press('Enter'); assert.deepEqual(await chips(p), ['Alex']); await S.saveGig(p); s = await saved(p); assert.equal(s.who[GIG.unknown], 'Alex'); assert.deepEqual(s.friends, ['Alex', 'Jordan', 'Sam']);
  await S.editGig(p, PICK.mar); await who(p).fill('Alex, Sam'); await button(p, 'Save gig').click(); const why = p.locator('[data-field=friendTyped] .error'); await why.waitFor(); assert.match(await why.innerText(), /comma/); assert.deepEqual((await saved(p)).who, s.who); assert.deepEqual((await saved(p)).friends, s.friends);
  await who(p).fill('Jordam'); await button(p, 'Save gig').click(); await answer(p, 'Did you mean Jordan?', 'Yes, use Jordan'); await button(p, 'Delete').waitFor(); s = await saved(p); assert.equal(s.who[GIG.mar], 'Alex, Jordan'); assert.deepEqual(s.friends, ['Alex', 'Jordan', 'Sam']);
  await S.addGig(p, { date: '2026-12-05', venue: 'Elsewhere', bands: ['Solo Act'] }); assert.equal((await saved(p)).who['2026-12-05 Elsewhere'], ''); assert.deepEqual(errors, []);
});

test('req002_ac2_unsavedFriendsSurviveAForceCloseAndAreNotOnTheListYet', async t => {
  const { open, p, errors } = await newApp(t); await go(p, '#/add'); await S.fillGig(p, { date: '2026-12-05', venue: 'Elsewhere', bands: ['Solo Act'] });
  for (const n of ['Alex', 'Jordan']) { await who(p).fill(n); await button(p, 'Add friend').click(); await p.locator('form .chips button', { hasText: n }).waitFor(); } await p.waitForTimeout(300); await p.close();
  const q = await open(); assert.deepEqual((await saved(q)).friends, ['Alex', 'Sam']); assert.doesNotMatch(await viewText(q, '#/friends'), /Jordan/); await button(q, 'Continue').click(); await who(q).waitFor(); assert.deepEqual(await chips(q), ['Alex', 'Jordan']);
  await S.saveGig(q); const s = await saved(q); assert.equal(s.who['2026-12-05 Elsewhere'], 'Alex, Jordan'); assert.deepEqual(s.friends, ['Alex', 'Jordan', 'Sam']); assert.deepEqual(errors, []);
});
test('req002_ac2_theSecondWindowDoesNotOverwriteFriendsSavedInTheFirst', async t => {
  const { open, p, errors } = await newApp(t); await S.editGig(p, PICK.hall); const q = await open(new URL(p.url()).hash); await who(q).waitFor();
  await who(p).fill('Alex'); await who(p).press('Enter'); await S.saveGig(p); await who(q).fill('Robin'); await button(q, 'Save gig').click(); await answer(q, 'This was changed in another window', 'Go back to my typing');
  const s = await saved(q); assert.equal(s.who[GIG.hall], 'Alex, Sam'); assert.deepEqual(s.friends, ['Alex', 'Sam']); assert.deepEqual(errors, []);
});

// Found in the first test round: the suggestions covered the Save gig button.
test('req002_whoCameSuggestionsNeverCoverTheSaveButton', async t => {
  const { p, errors } = await newApp(t); for (const n of ['Alana', 'Albie', 'Alma']) await B.addFriend(p, n);
  await S.editGig(p, PICK.hall); await who(p).pressSequentially('al'); const list = p.locator('[data-field=friendTyped] .suggest'), save = button(p, 'Save gig'); await list.waitFor(); assert.equal(await list.locator('button').count(), 4);
  await save.scrollIntoViewIfNeeded(); const a = await list.boundingBox(), b = await save.boundingBox(); assert.ok(a.y + a.height <= b.y, `the list ends at ${a.y + a.height} but the button starts at ${b.y}`);
  // A slow press: the button must not move away between finger down and finger up.
  await who(p).fill('Alma'); await list.waitFor(); await save.scrollIntoViewIfNeeded(); await save.click({ delay: 500 }); await button(p, 'Delete').waitFor(); assert.equal((await saved(p)).who[GIG.hall], 'Alma, Sam'); assert.deepEqual(errors, []);
});

test('req002_ac3_andOrLookupsOpenOnBandsThenShowTheGigs', async t => {
  const { p, errors } = await newApp(t); await go(p, '#/friends'); await p.getByRole('link', { name: 'Look up friends together' }).click(); for (const n of ['Alex', 'Sam']) await p.getByLabel(n, { exact: true }).check();
  await p.getByRole('heading', { name: 'Alex and Sam' }).waitFor(); assert.deepEqual(await rows(p), ['Night Ferry 1', 'Paper Lanterns 1', 'Tin Comets 1', 'Velvet Harbour 1']);
  await button(p, 'Gigs').click(); assert.deepEqual(dates(await rows(p)).sort(), ['18 Jan 2020', '19 Jan 2020']);
  await p.getByRole('button', { name: /^Or/ }).click(); await p.getByRole('heading', { name: 'Alex or Sam' }).waitFor(); assert.deepEqual(await rows(p), ['Night Ferry 2', 'Paper Lanterns 2', 'Velvet Harbour 2', 'Tin Comets 1'], '"or" also opens on bands');
  await button(p, 'Gigs').click(); const soon = S.section(p, 'Coming up'); assert.deepEqual(dates(await soon.locator('li').allInnerTexts()), ['20 Feb 2027']); const all = await rows(p); assert.deepEqual(dates(all).sort(), ['14 Mar 2019', '18 Jan 2020', '19 Jan 2020', '2 Jul 2022', '20 Feb 2027']); assert.match(all.find(x => /2 Jul 2022/.test(x)), /Town Hall/); assert.deepEqual(errors, []);
});

test('req002_ac4_aFriendOpensOnBandsWithTotalsAboveAndDatesOnlyAfterGigs', async t => {
  const { p, errors } = await newApp(t), bands = ['Paper Lanterns 2', 'Velvet Harbour 2', 'Night Ferry 1', 'Tin Comets 1']; await openFriend(p, 'Alex'); assert.deepEqual(await rows(p), bands);
  const text = await p.locator('#view').innerText(); assert.equal((await S.tiles(p))['gigs together'], '3'); assert.match(text, /First 14 Mar 2019 · Last 19 Jan 2020/); assert.ok(text.indexOf('First 14 Mar') < text.indexOf('Paper Lanterns')); assert.doesNotMatch(text, /18 Jan 2020|Corner Arcade/);
  await button(p, 'Gigs').click(); assert.deepEqual(dates(await rows(p)), ['19 Jan 2020', '18 Jan 2020', '14 Mar 2019', '20 Feb 2027']); assert.match(await S.section(p, 'Coming up').innerText(), /20 Feb 2027/); await openFriend(p, 'Alex'); assert.deepEqual(await rows(p), bands);
  assert.deepEqual(((await go(p, '#/stats')), await S.section(p, /^Friends/).locator('li').allInnerTexts()).map(x => x.replace(/\s+/g, ' ').trim()), ['Alex 3', 'Sam 3']);
  await go(p, '#/search'); await p.getByRole('searchbox').pressSequentially('sam'); const hits = S.section(p, 'Friends').locator('li'); assert.equal(await hits.count(), 1); await hits.locator('a').click(); await p.getByRole('heading', { name: 'Sam', exact: true }).waitFor(); assert.deepEqual(errors, []);
});

test('req002_ac5_addAFriendToGigsAcrossTwoYearsInOneSave', async t => {
  const { p, errors } = await newApp(t); await B.addFriend(p, 'Jordan'); const before = await B.records(p), start = async () => { await openFriend(p, 'Jordan'); await p.getByRole('link', { name: 'Add to gigs' }).click(); await p.getByLabel('Year').waitFor(); };
  const tick = async () => { await p.getByLabel('Year').selectOption('2020'); assert.equal(await p.locator('[data-pick-gig]').count(), 2); await B.card(p, PICK.jan18).check(); await B.card(p, PICK.jan19).check(); await p.getByLabel('Year').selectOption('2022'); assert.equal(await p.locator('[data-pick-gig]').count(), 2); await B.card(p, PICK.hall).check(); };
  await start(); await tick(); await button(p, 'Cancel').click(); await p.getByRole('link', { name: 'Add to gigs' }).waitFor(); assert.deepEqual(await B.records(p), before); await start(); assert.equal(await p.locator('[data-pick-gig]:checked').count(), 0, 'cancelled ticks are forgotten');
  await tick(); assert.deepEqual(await B.records(p), before); await button(p, 'Add to 3 gigs').click(); await p.getByRole('link', { name: 'Add to gigs' }).waitFor();
  assert.deepEqual((await saved(p)).who, { ...B.B_WHO, [GIG.jan18]: 'Alex, Jordan, Sam', [GIG.jan19]: 'Alex, Jordan, Sam', [GIG.hall]: 'Jordan, Sam' });
  await start(); await p.getByLabel('Search these gigs').fill('night ferry'); assert.equal(await p.locator('[data-pick-gig]').count(), 2); assert.equal(await p.getByText('Already on this gig').count(), 2); assert.deepEqual(errors, []);
});

test('req002_ac6_renamingAFriendChangesEveryGig', async t => {
  const { p } = await newApp(t); await S.rename(p, '#/friends', 'Alex', 'Lex'); assert.match(await dialog(p).innerText(), /4 gigs/); await button(dialog(p), 'Rename everywhere').click(); await p.getByRole('heading', { name: 'Lex', exact: true }).waitFor();
  assert.deepEqual((await saved(p)).who, Object.fromEntries(Object.entries(B.B_WHO).map(([k, v]) => [k, v.replace('Alex', 'Lex')]))); for (const g of [PICK.mar, PICK.jan18, PICK.jan19]) assert.match(await S.openGig(p, g), /Who came\s+Lex/); assert.match(await S.openGig(p, PICK.feb, '#/upcoming'), /Who came\s+Lex/);
});
test('req002_ac6_renamingOntoAnotherFriendAsksToJoin', async t => {
  const { p, errors } = await newApp(t), before = await B.records(p); await S.rename(p, '#/friends', 'Sam', 'Alex'); await answer(p, 'Join these two friends?', 'No, change nothing'); assert.deepEqual(await B.records(p), before);
  await button(p, 'Next').click(); await answer(p, 'Join these two friends?', 'Yes, join them'); await p.getByRole('heading', { name: 'Alex', exact: true }).waitFor(); assert.equal((await S.tiles(p))['gigs together'], '4'); await button(p, 'Gigs').click(); assert.equal(await S.section(p, 'Coming up').locator('li').count(), 1);
  const s = await saved(p); assert.deepEqual(s.friends, ['Alex']); assert.deepEqual(s.who, { ...Object.fromEntries(Object.keys(B.B_WHO).map(k => [k, 'Alex'])), [GIG.unknown]: '' }); assert.deepEqual(errors, []);
});

const deleteSam = async p => { await openFriend(p, 'Sam'); await button(p, 'Delete').click(); const text = await answer(p, 'Delete Sam?', 'Delete friend'); await p.waitForFunction(() => location.hash === '#/friends'); return text; };
test('req002_ac7_aDeletedFriendDisappearsAndRestoringKeepsLaterEdits', async t => {
  const { p, errors } = await newApp(t); assert.match(await deleteSam(p), /3 gigs/); const hrefs = async h => { await go(p, h); return p.locator('#view .list a').evaluateAll(l => l.map(a => a.getAttribute('href'))); };
  for (const h of ['#/home', '#/friends', '#/together', '#/stats', '#/gigs', '#/settings', '#/upcoming', '#/genres', '#/check', ...await hrefs('#/gigs'), ...await hrefs('#/bands'), ...await hrefs('#/friends')]) { assert.doesNotMatch(await viewText(p, h), /\bSam\b/, h); assert.equal(await p.locator('option', { hasText: /^Sam$/ }).count(), 0, h); }
  await go(p, '#/search'); await p.getByRole('searchbox').fill('sam'); assert.equal(await p.locator('#view a').count(), 0);
  await S.editGig(p, PICK.jan18); assert.deepEqual(await chips(p), ['Alex']); await p.getByLabel('Type').fill('Outdoor'); await S.saveGig(p); await go(p, '#/deleted'); await button(p, 'Restore Sam').click(); await p.getByText('Nothing here.').waitFor();
  assert.deepEqual((await saved(p)).who, B.B_WHO); assert.match(await S.openGig(p, PICK.jan18), /Outdoor/); assert.deepEqual(errors, []);
});
test('req002_ac7_aDeletedFriendCanBeRestoredUpToDay29ButNotAfter30Days', async t => {
  const { p, context } = await newApp(t); await deleteSam(p); const day = async d => { await context.clock.setFixedTime(new Date(`${d}T12:00:00+11:00`)); await S.reload(p); return viewText(p, '#/deleted'); };
  assert.match(await day('2027-01-21'), /Sam[\s\S]*1 day left/); assert.doesNotMatch(await day('2027-01-23'), /Sam/); assert.ok(!JSON.stringify(await B.records(p)).includes('"Sam"')); assert.deepEqual((await saved(p)).friends, ['Alex']);
});
