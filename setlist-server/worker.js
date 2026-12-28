// The setlist server, for Gigzilla's Get songs. It adds the secret setlist.fm key to one lookup, and sends back the answer.
// It runs on Cloudflare Workers. It keeps nothing, writes no logs, and answers only the app's own web address.
//   GET /setlists?artist=NAME&date=YYYY-MM-DD   gives { setlists: [{ artist, venue, city, date, url, sets: [{ name, encore, songs: [{ name, cover, tape }] }] }] }
// Settings: SETLISTFM_KEY (secret), ALLOWED_ORIGINS (web addresses, separated by commas), LIMITER (optional rate limit).
const SERVICE = 'https://api.setlist.fm/rest/1.0/search/setlists';

const realDate = d => /^\d{4}-\d\d-\d\d$/.test(d) && !isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);
const dayFirst = d => d.split('-').reverse().join('-');        // setlist.fm writes 18-01-2020
const array = v => Array.isArray(v) ? v : v ? [v] : [];
// Only what the app needs. The service's description puts sets in "set", and its answers are also known to use "sets.set".
export const shorten = json => array(json?.setlist).map(s => ({
  artist: s?.artist?.name || '', venue: s?.venue?.name || '', city: s?.venue?.city?.name || '', date: dayFirst(String(s?.eventDate || '')), url: s?.url || '',
  sets: array(s?.sets?.set ?? s?.set).map(x => ({ name: x?.name || '', encore: +x?.encore || 0, songs: array(x?.song).map(y => ({ name: y?.name || '', cover: y?.cover?.name || '', tape: !!y?.tape })) }))
}));

export async function handle(request, env, ask = fetch) {
  const origin = request.headers.get('origin') || '', allowed = String(env.ALLOWED_ORIGINS || '').split(',').map(o => o.trim()).filter(Boolean);
  const known = allowed.includes(origin);
  const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', vary: 'Origin', ...(known ? { 'access-control-allow-origin': origin } : {}) } });
  const url = new URL(request.url);
  if (!known) return reply(403, { error: 'This server only answers Gigzilla.' });
  if (url.pathname !== '/setlists') return reply(404, { error: 'Not found' });
  if (request.method !== 'GET') return reply(405, { error: 'Only GET is allowed' });
  const artist = (url.searchParams.get('artist') || '').trim(), date = url.searchParams.get('date') || '';
  if (!artist || artist.length > 200 || !realDate(date)) return reply(400, { error: 'Needs an artist, and a date like 2020-01-18' });
  if (!env.SETLISTFM_KEY) return reply(503, { error: 'The setlist.fm key has not been set' });
  if (env.LIMITER && !(await env.LIMITER.limit({ key: request.headers.get('cf-connecting-ip') || 'unknown' })).success) return reply(429, { error: 'Too many lookups. Wait a minute.' });
  let answer, json;
  try {
    answer = await ask(`${SERVICE}?${new URLSearchParams({ artistName: artist, date: dayFirst(date) })}`, { headers: { accept: 'application/json', 'x-api-key': env.SETLISTFM_KEY }, signal: AbortSignal.timeout(15000) });
    if (answer.status === 404) return reply(200, { setlists: [] });          // nothing found
    if (answer.status === 429) return reply(429, { error: 'setlist.fm is busy, or today\'s lookups are used up' });
    if (answer.status === 401 || answer.status === 403) return reply(502, { error: 'setlist.fm turned the key down' });
    if (!answer.ok) return reply(502, { error: 'setlist.fm had a problem' });
    json = await answer.json();
  } catch { return reply(502, { error: 'setlist.fm did not answer properly' }); }
  return reply(200, { setlists: shorten(json) });
}
export default { fetch: (request, env) => handle(request, env) };
