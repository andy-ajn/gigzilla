// The starting genre list, and the fixed table that maps MusicBrainz's detailed genres onto it.

export const MAX_METAL = 10;
// [key, name, is it metal?]. The key never changes, so the table below still works after a genre is renamed.
const START = [
  ['heavy', 'Heavy metal', true], ['thrash', 'Thrash metal', true], ['death', 'Death metal', true], ['black', 'Black metal', true], ['doom', 'Doom and stoner metal', true],
  ['power', 'Power and symphonic metal', true], ['prog', 'Progressive metal', true], ['core', 'Metalcore and deathcore', true], ['nu', 'Nu and alternative metal', true], ['othermetal', 'Other metal', true],
  ['rock', 'Rock'], ['indie', 'Alternative and indie'], ['punk', 'Punk and hardcore'], ['pop', 'Pop'], ['electronic', 'Electronic'], ['hiphop', 'Hip hop'], ['soul', 'Soul and R&B'],
  ['blues', 'Blues and jazz'], ['folk', 'Folk and country'], ['reggae', 'Reggae and ska'], ['classical', 'Classical'], ['other', 'Other']
];
// starters: which starting genres this one stands for. Joining two genres combines them.
export const startingGenres = now => START.map(([key, name, metal]) => ({ id: `genre-${key}`, name, oldNames: [], metal: !!metal, starters: [key], createdAt: now }));

const TABLE = {
  heavy: 'heavy metal, traditional heavy metal, classic metal, new wave of british heavy metal, nwobhm, glam metal, hair metal, pop metal, us power metal',
  thrash: 'thrash metal, thrash, speed metal, crossover thrash, technical thrash metal, progressive thrash metal, bay area thrash metal, teutonic thrash metal',
  death: 'death metal, melodic death metal, technical death metal, brutal death metal, progressive death metal, old school death metal, slam death metal, blackened death metal, death \'n\' roll, grindcore, goregrind, deathgrind',
  black: 'black metal, atmospheric black metal, symphonic black metal, melodic black metal, depressive black metal, raw black metal, post-black metal, blackgaze, war metal, black \'n\' roll',
  doom: 'doom metal, stoner metal, sludge metal, atmospheric sludge metal, death-doom metal, death doom metal, funeral doom metal, epic doom metal, traditional doom metal, gothic doom metal, stoner doom, drone metal, stoner rock',
  power: 'power metal, symphonic metal, symphonic power metal, neoclassical metal, epic metal, melodic metal, melodic power metal',
  prog: 'progressive metal, djent, technical metal, math metal',
  core: 'metalcore, melodic metalcore, progressive metalcore, deathcore, mathcore, nu metalcore',
  nu: 'nu metal, alternative metal, rap metal, funk metal, rapcore, nu-metal',
  othermetal: 'industrial metal, groove metal, gothic metal, folk metal, viking metal, pagan metal, post-metal, avant-garde metal, southern metal, trance metal, christian metal, neue deutsche härte',
  rock: 'rock, hard rock, classic rock, progressive rock, psychedelic rock, blues rock, folk rock, southern rock, glam rock, arena rock, aor, garage rock, rock and roll, rockabilly, krautrock, space rock, acid rock, heavy psych, art rock, pop rock, soft rock, surf rock, roots rock, pub rock, australian rock, acoustic rock, instrumental rock, jam band, country rock, symphonic rock, yacht rock, heartland rock, gothic rock, funk rock, piano rock, comedy rock, industrial rock, rap rock',
  indie: 'alternative rock, alternative, indie rock, indie, indie pop, indie folk, grunge, post-grunge, shoegaze, dream pop, noise rock, post-rock, math rock, britpop, new wave, post-punk, post-punk revival, garage rock revival, jangle pop, noise pop, slowcore, lo-fi, college rock, madchester, coldwave, darkwave, alternative pop, alternative/indie rock',
  punk: 'punk, punk rock, hardcore punk, hardcore, post-hardcore, melodic hardcore, pop punk, skate punk, ska punk, emo, screamo, emo pop, emocore, street punk, oi, folk punk, celtic punk, cowpunk, horror punk, psychobilly, crust punk, d-beat, beatdown hardcore, new york hardcore, powerviolence, riot grrrl, garage punk, art punk, anarcho-punk, easycore, noisecore',
  pop: 'pop, synth-pop, synthpop, electropop, dance-pop, teen pop, k-pop, j-pop, power pop, art pop, chamber pop, baroque pop, sophisti-pop, bubblegum pop, europop, hyperpop, country pop, psychedelic pop, singer-songwriter, disco, boy band, girl group',
  electronic: 'electronic, electronica, edm, house, deep house, tech house, progressive house, electro house, techno, trance, psytrance, drum and bass, jungle, dubstep, breakbeat, big beat, ambient, downtempo, trip hop, idm, electro, industrial, ebm, synthwave, dance, dance-punk, hardstyle, gabber, uk garage, future bass, chillwave, vaporwave, electroclash, electro-industrial, aggrotech, dub techno, breakcore, bass music, chillout, new age, dark ambient, alternative dance, electronic rock',
  hiphop: 'hip hop, hip-hop, rap, gangsta rap, conscious hip hop, alternative hip hop, underground hip hop, instrumental hip hop, east coast hip hop, west coast hip hop, southern hip hop, hardcore hip hop, abstract hip hop, boom bap, trap, grime, drill, cloud rap, pop rap, jazz rap, horrorcore, australian hip hop',
  soul: 'soul, r&b, contemporary r&b, rnb, rhythm and blues, neo soul, funk, motown, alternative r&b, new jack swing, gospel, psychedelic soul, southern soul, blue-eyed soul, quiet storm, boogie',
  blues: 'blues, jazz, electric blues, chicago blues, delta blues, country blues, acoustic blues, jazz fusion, acid jazz, smooth jazz, vocal jazz, bebop, hard bop, cool jazz, free jazz, big band, swing, latin jazz, jazz-funk, nu jazz, soul jazz, contemporary jazz, avant-garde jazz, dixieland, ragtime, boogie-woogie',
  folk: 'folk, country, contemporary folk, traditional folk, americana, alt-country, alternative country, bluegrass, outlaw country, country folk, honky tonk, celtic, irish folk, neofolk, progressive bluegrass, contemporary country, psychedelic folk, freak folk, progressive folk, nordic folk, dark folk, acoustic, western swing',
  reggae: 'reggae, ska, roots reggae, dub, dancehall, rocksteady, lovers rock, ragga, two-tone, 2 tone, third wave ska, reggae fusion, ragga jungle, ska jazz',
  classical: 'classical, opera, orchestral, baroque, romantic classical, contemporary classical, modern classical, neoclassical, choral, chamber music, minimalism, symphony, early music, film score, neo-classical',
  other: 'comedy, spoken word, world, world music, latin, salsa, bossa nova, samba, flamenco, afrobeat, afrobeats, reggaeton, tango, cumbia, stand-up comedy, musical, soundtrack, experimental, noise, avant-garde, children\'s music'
};
const STARTER_OF = new Map(Object.entries(TABLE).flatMap(([key, names]) => names.split(', ').map(n => [n, key])));
const METAL = new Set(START.filter(s => s[2]).map(s => s[0]));

// Which starting genre a MusicBrainz genre belongs to, or undefined. Metal styles that aren't in the table are "Other metal".
export function starterFor(name) {
  const n = String(name).toLowerCase().trim();
  return STARTER_OF.get(n) || (n === 'metal' || /\Smetal$|\smetal$/.test(n) ? 'othermetal' : undefined);
}

// votes: [[detailed genre, number of votes]]. Returns the id of the genre to suggest from Andy's list, or null.
export function pickGenre(votes, genres) {
  const owner = new Map();
  for (const g of genres) for (const key of g.starters || []) owner.set(key, g.id);
  const plain = name => name.toLowerCase().trim() === 'metal';
  const usable = votes.filter(([, n]) => n > 0), exactMetal = usable.some(([name]) => !plain(name) && METAL.has(starterFor(name)));
  let best = null;
  for (const [name, n] of usable) {
    if (plain(name) && exactMetal) continue;                      // "metal" only counts when nothing more exact is known
    const id = owner.get(starterFor(name));
    // When votes are equal, the longer name is usually the more exact one ("thrash metal" over "rock").
    if (id && (!best || n > best.n || (n === best.n && name.length > best.name.length))) best = { id, n, name };
  }
  return best?.id || null;
}

// Metal genres first, then the rest, each A to Z with "Other" last.
const rank = g => (g.metal ? 0 : 2) + (/^other\b/i.test(g.name) ? 1 : 0);
export const sortGenres = genres => [...genres].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
