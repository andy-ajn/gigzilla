// REQ-008: icons on gig lists for friends and ticket price. Sample D is Sample C (req-003-steps.mjs) with Alex taken
// off the 14 March 2019 gig. All bands, places and friends are made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as S from './steps.mjs';
import * as B from './req-002-steps.mjs';
import * as C from './req-003-steps.mjs';
import { here } from '../helpers.mjs';
const { go, button } = S;

const BOX = 'Show icons on gig lists', KEY = 'gig-diary-gig-icons';
const box = p => p.getByRole('checkbox', { name: BOX });
const setIcons = async (p, on) => { await go(p, '#/settings'); await box(p).setChecked(on); };
// Each gig on screen as "date: icons and count, left to right", going by where they really are.
const marks = (p, sel = '#view') => p.locator(`${sel} .list a[href^="#/gig/"]`).evaluateAll(l => l.map(a => {
  const parts = [...a.querySelectorAll('svg, .n')].map(x => ({ t: x.matches('svg') ? { 'With friends': 'people', 'Ticket price added': 'dollar' }[x.getAttribute('aria-label')] : x.textContent.trim(), x: x.getBoundingClientRect().left }));
  return `${a.textContent.match(/\d{1,2} \w{3} \d{4}/)[0]}: ${parts.filter(x => x.t).sort((m, n) => m.x - n.x).map(x => x.t).join(', ')}`;
}));
const on = async (p, date, hash = '#/gigs') => { await go(p, hash); return (await marks(p)).filter(x => x.startsWith(date)); };
const ALL = ['2 Jul 2022: ', '2 Jul 2022: people', '19 Jan 2020: people, dollar', '18 Jan 2020: people, dollar, 3 bands', '14 Mar 2019: dollar, 2 bands'];
const gigs = async p => { await go(p, '#/gigs'); return marks(p); };
async function dropAlex(p) { await S.openGig(p, B.PICK.mar); await p.getByRole('link', { name: 'Edit', exact: true }).click(); await p.locator('[data-drop-friend]', { hasText: 'Alex' }).click(); await S.saveGig(p); }
async function sampleD(t) { const a = await S.start(t), p = await a.open(); await C.sampleC(p, { withPhotos: false }); await dropAlex(p); return { ...a, p }; }

test('req008_ac1_offInANewOrUpdatedApp', async t => {
  const { phone, errors } = await S.start(t), fresh = await phone(), a = await fresh.open('#/settings');
  assert.equal(await box(a).isChecked(), false);
  const old = await phone(), p = await old.open('#/home'), data = JSON.parse(fs.readFileSync(here('./fixtures/req-006/database.json'), 'utf8'));
  // An updated phone: the old version's records, and no saved choice.
  await p.goto(new URL('manifest.webmanifest', p.url().split('#')[0]).href);
  await p.evaluate(d => new Promise((ok, no) => {
    const gone = indexedDB.deleteDatabase('gig-diary'); gone.onerror = gone.onblocked = () => no(new Error('still open'));
    gone.onsuccess = () => {
      const r = indexedDB.open('gig-diary', 2); r.onerror = () => no(r.error);
      r.onupgradeneeded = () => { for (const [n, l] of Object.entries(d.stores ?? d)) { if (!Array.isArray(l)) continue; const st = r.result.createObjectStore(n, l.length && l[0][1]?.id === l[0][0] ? { keyPath: 'id' } : undefined); for (const [k, v] of l) st.keyPath ? st.put(v) : st.put(v, k); } };
      r.onsuccess = () => { r.result.close(); ok(); };
    };
  }), data);
  await p.goto(p.url().replace('manifest.webmanifest', '#/gigs')); await S.ready(p);
  assert.ok((await marks(p)).length >= 4); assert.equal(await p.locator('#view .list svg').count(), 0);
  assert.equal(await p.evaluate(k => localStorage.getItem(k), KEY), null);
  await go(p, '#/settings'); assert.equal(await box(p).isChecked(), false); assert.deepEqual(errors, []);
});

test('req008_ac2_ac3_theRightIconsOnEveryGigList', async t => {
  const { p, errors } = await sampleD(t);
  await go(p, '#/gigs'); assert.equal(await p.locator('#view .list svg').count(), 0);
  await setIcons(p, true); assert.deepEqual(await gigs(p), ALL);
  const feb = '20 Feb 2027', jan = '18 Jan 2020';
  assert.deepEqual(await on(p, feb, '#/home'), [`${feb}: people, dollar`]);
  assert.deepEqual(await on(p, feb, '#/calendar/2027-02'), [`${feb}: people, dollar`]);
  for (const [list, name] of [['#/bands', 'Velvet Harbour'], ['#/festivals', 'Saltbush Festival'], ['#/cities', 'Geelong']]) {
    await go(p, list); await p.locator('.list a').filter({ has: p.locator(`b:text-is("${name}")`) }).click(); await p.getByRole('heading', { name, exact: true }).waitFor();
    assert.deepEqual((await marks(p)).filter(x => x.startsWith(jan)), [`${jan}: people, dollar, 3 bands`], name);
  }
  assert.deepEqual(await on(p, jan, '#/year/2020'), [`${jan}: people, dollar, 3 bands`]);
  await B.openFriend(p, 'Alex'); await button(p, 'Gigs').click(); assert.deepEqual((await marks(p)).filter(x => x.startsWith(jan)), [`${jan}: people, dollar, 3 bands`]);
  await go(p, '#/search'); await p.locator('#q').fill('Rained'); assert.deepEqual(await marks(p), [`${jan}: people, dollar, 3 bands`]);
  await go(p, '#/upcoming'); assert.equal(await p.locator('#view .list svg').count(), 0); assert.match((await B.rows(p))[0], /In 59 days$/);
  await go(p, '#/bands'); assert.equal(await p.locator('#view .list svg').count(), 0);
  assert.deepEqual(errors, []);
});

test('req008_ac4_iconsFollowTheRecords', async t => {
  const { p, errors } = await sampleD(t), mar = '14 Mar 2019', hall = '2 Jul 2022', jan = '18 Jan 2020'; await setIcons(p, true);
  await B.addTo(p, 'Alex', [B.PICK.mar]); assert.deepEqual(await on(p, mar), [`${mar}: people, dollar, 2 bands`]);
  await S.editGig(p, B.PICK.mar); await p.getByLabel('Ticket price').fill(''); await S.saveGig(p); assert.deepEqual(await on(p, mar), [`${mar}: people, 2 bands`]);
  await B.openFriend(p, 'Sam'); await p.locator('[data-delete-friend]').click(); await p.getByRole('dialog').getByRole('button', { name: /^Delete/ }).click(); await p.waitForFunction(() => location.hash === '#/friends');
  assert.deepEqual(await on(p, hall), [`${hall}: `, `${hall}: `]); assert.deepEqual(await on(p, jan), [`${jan}: people, dollar, 3 bands`]);
  await go(p, '#/deleted'); await p.locator('[data-restore-item^="friends:"]').click(); await p.locator('#toast', { hasText: 'Restored' }).waitFor();
  assert.deepEqual(await on(p, hall), [`${hall}: `, `${hall}: people`]); assert.deepEqual(errors, []);
});

test('req008_ac5_ac9_theChoiceIsKeptAndTurningItOffPutsListsBack', async t => {
  const { p, context, errors } = await sampleD(t), html = async () => { await go(p, '#/gigs'); return p.locator('#view').innerHTML(); }, before = await html(), records = await B.records(p);
  await p.evaluate(() => navigator.serviceWorker.ready); await context.setOffline(true);
  await setIcons(p, true); await S.reload(p); assert.deepEqual(await gigs(p), ALL);
  await go(p, '#/settings'); assert.equal(await box(p).isChecked(), true); await box(p).uncheck(); assert.equal(await html(), before);
  await S.reload(p); assert.equal(await html(), before); assert.deepEqual(await B.records(p), records); assert.deepEqual(errors, []);
});

test('req008_ac6_ac9_backupsAndErasingLeaveTheSettingAlone', async t => {
  const { p, phone, errors } = await sampleD(t), values = await C.values(p), sheet = async q => S.sheetsOf(fs.readFileSync(await S.export_(q))).then(l => JSON.stringify(l).replace(/"\d{4}-\d\d-\d\dT(?!00:00:00)[\d:.]+Z"/g, '"when it was exported"'));
  const offSheet = await sheet(p); await S.backup(p); const status = async () => { await go(p, '#/home'); await go(p, '#/settings'); return p.locator('#backup-status').innerText(); };
  assert.match(await status(), /Nothing has changed since/); await box(p).check(); assert.match(await status(), /Nothing has changed since/);
  assert.deepEqual(await sheet(p), offSheet);
  const file = await S.backup(p), restore = async q => { await go(q, '#/settings'); await q.locator('main [data-restore]').setInputFiles(file); await button(S.dialog(q), 'Restore').click(); await q.waitForFunction(() => location.hash === '#/home'); };
  const other = await phone(), q = await other.open(); await restore(q);
  assert.deepEqual(await C.values(q), values); await go(q, '#/gigs'); assert.equal(await q.locator('#view .list svg').count(), 0); await go(q, '#/settings'); assert.equal(await box(q).isChecked(), false);
  await button(p, 'Erase everything in Gigzilla').click(); await S.dialog(p).getByRole('button', { name: /^Erase/ }).first().click(); await p.locator('#toast', { hasText: 'Everything was erased' }).waitFor();
  await go(p, '#/settings'); assert.equal(await box(p).isChecked(), true);
  await restore(p); assert.deepEqual(await gigs(p), ALL); assert.deepEqual(errors, []);
});

test('req008_ac7_ac8_layoutAndScreenReader', async t => {
  const { p, errors } = await sampleD(t), LONG = 'The Extraordinarily Long And Winding Made Up Orchestra Of Oz'; assert.equal(LONG.length, 60);
  const plain = await p.evaluate(() => { location.hash = '#/gigs'; }).then(() => p.locator('.list a', { hasText: 'Tin Comets' }).first().ariaSnapshot());
  await S.addGig(p, { date: '2021-06-01', venue: 'Corner Arcade', bands: [LONG, ...Array.from({ length: 11 }, (_, i) => `Support Act ${'ABCDEFGHIJK'[i]}`)] });
  await setIcons(p, true); assert.ok((await p.locator('label.tick', { hasText: BOX }).boundingBox()).height >= 44);
  await B.addTo(p, 'Alex', [/1 Jun 2021/]);
  for (const width of [320, 384]) for (const theme of ['Dark mode', 'Light mode']) {
    await p.setViewportSize({ width, height: 832 }); await go(p, '#/settings'); await button(p, theme).click(); assert.equal(await box(p).isChecked(), true); await go(p, '#/gigs');
    const r = await p.evaluate(() => {
      const rect = x => { const b = x.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; };
      return { wide: document.documentElement.scrollWidth, rows: [...document.querySelectorAll('#view .list a')].map(a => ({ row: rect(a), parts: [a.querySelector('span'), ...a.querySelectorAll('.marks>*')].map(x => ({ ...rect(x), cut: x.scrollWidth > x.clientWidth + 1 && x.clientWidth > 0, name: x.getAttribute('aria-label') })) })) };
    });
    const at = `${width} ${theme}`; assert.equal(r.wide, width, at); assert.equal(r.rows.length, 6);
    for (const { row, parts } of r.rows) parts.forEach((x, i) => { assert.ok(!x.cut && x.l >= row.l && x.r <= row.r && x.t >= row.t && x.b <= row.b, `${at}: cut off`); if (i) assert.ok(x.l >= parts[i - 1].r, `${at}: overlap`); });
    for (const n of ['With friends', 'Ticket price added']) { const l = r.rows.flatMap(x => x.parts).filter(x => x.name === n).map(x => Math.round(x.l)); assert.ok(l.length >= 3); assert.equal(new Set(l).size, 1, `${at}: ${n} lines up`); }
  }
  const both = await p.locator('.list a', { hasText: '18 Jan 2020' }).ariaSnapshot(); assert.match(both, /With friends/); assert.match(both, /Ticket price added/);
  assert.equal(await p.locator('.list a', { hasText: 'Tin Comets' }).first().ariaSnapshot(), plain); assert.deepEqual(errors, []);
});
