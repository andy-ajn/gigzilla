import test from 'node:test';
import assert from 'node:assert/strict';
import { searchUrl, readAnswer, runLookup, busyWait, stillWanted } from '../../app/js/core/lookup.js';

const silent = { ok: false, status: 0 }, ok = json => ({ ok: true, status: 200, json }), busy = { ok: false, status: 503 };
// answers: what the service says to each request in turn; the last one repeats.
async function run(names, answers) {
  const queue = names.map(n => ({ id: n, name: n })), log = { asked: [], saved: {}, slept: [] };
  log.end = await runLookup({
    next: () => queue[0] || null, ready: async () => {}, sleep: async ms => { log.slept.push(ms); },
    ask: async url => { log.asked.push(new URL(url).searchParams.get('query')); const a = answers.length > 1 ? answers.shift() : answers[0]; if (a instanceof Error) throw a; return a; },
    save: async (b, a) => { log.saved[b.id] = a; queue.shift(); }
  });
  return log;
}
test('the search holds only the band\'s name, with quotes escaped', () => {
  const u = new URL(searchUrl('Tin "Comets" / Co')); assert.equal(u.origin + u.pathname, 'https://musicbrainz.org/ws/2/artist'); assert.equal(u.searchParams.get('query'), 'artist:"Tin \\"Comets\\" / Co"'); assert.deepEqual([...u.searchParams.keys()], ['fmt', 'query']);
  assert.equal(new URL(searchUrl('a\\b & c?')).searchParams.get('query'), 'artist:"a\\\\b & c?"');
});
test('only an artist with the same name counts, and a shared name is flagged', () => {
  const a = (name, o = {}) => ({ name, tags: [{ name: 'rock', count: 3 }, { name: 'pop', count: 0 }], ...o });
  assert.deepEqual(readAnswer({ artists: [a('Tin Comets Tribute')] }, 'Tin Comets'), { artist: null, votes: [] });
  const r = readAnswer({ artists: [a('Other'), a('The Tin Comets', { country: 'AU', disambiguation: 'Made up' }), a('Tin Comets')] }, 'tin comets'); assert.deepEqual([r.artist.country, r.artist.about, r.artist.shared, r.votes], ['AU', 'Made up', true, [['rock', 3]]]);
  assert.deepEqual(readAnswer({ artists: [{ name: 'Tin Comets' }] }, 'Tin Comets').votes, []); assert.equal(readAnswer({}, 'x').artist, null);
});
test('busy twice, then works; five in a row pauses and keeps the band; no signal stops', async () => {
  let r = await run(['A', 'B'], [busy, busy, ok({ artists: [] })]); assert.equal(r.end, 'finished'); assert.deepEqual(r.asked, ['artist:"A"', 'artist:"A"', 'artist:"A"', 'artist:"B"']); assert.deepEqual(r.slept, [2000, 4000]);
  r = await run(['A'], [busy]); assert.equal(r.end, 'busy'); assert.equal(r.asked.length, 5); assert.deepEqual(r.saved, {});
  r = await run(['A'], [silent, busy, silent, ok({ artists: [] })]); assert.equal(r.end, 'finished'); r = await run(['A'], [silent]); assert.equal(r.end, 'silent'); assert.equal(r.asked.length, 5); assert.deepEqual(r.saved, {});
  r = await run(['A', 'B'], [ok({ artists: [] }), new TypeError('Failed to fetch')]); assert.equal(r.end, 'offline'); assert.deepEqual(Object.keys(r.saved), ['A']);
  r = await run(['A'], [{ ok: false, status: 403 }]); assert.equal(r.end, 'refused'); assert.deepEqual(r.saved, {}); assert.equal(busyWait(1, '30'), 30000);
});
test('suggestions are dropped when the band has changed', () => {
  const st = b => ({ bands: new Map([['x', { id: 'x', name: 'A', ...b }]]) }), live = new Set(['x']), rec = { id: 'x', name: 'A', done: true };
  assert.equal(stillWanted(st({}), live, rec), true); for (const b of [{ name: 'B' }, { genreId: 'g' }, { genreReviewed: true }]) assert.equal(stillWanted(st(b), live, rec), false); assert.equal(stillWanted(st({}), new Set(), rec), false); assert.equal(stillWanted(st({ name: 'B' }), live, { ...rec, done: false }), true);
});
