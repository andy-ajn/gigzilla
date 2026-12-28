// Adding gigs from a friend's file: which are new, which of mine have gaps it can fill, and saving the ones that are ticked.
import { keyOf, isSimilar, UNKNOWN_VENUE } from './names.js';
import { usedNames, deletedFriend, friendFor, saveGig, setValue, setGigFriends, Tx } from './model.js';
import { priceText } from './values.js';
import { matchUp } from './compare.js';
import { formFrom } from './share.js';

const ANY_DAY = '9999-12-31';            // a gig of mine counts as already here whatever its date
const once = names => [...new Map(names.map(n => [keyOf(n), n])).values()];

// me: the reader's own name in the file, left off every gig because this is their diary.
// news: gigs to add, with listed: true if the reader is named on it. updates: gigs already here with no price, or without some of the people. i: the gig's place in the file.
// similar: new names one letter away from one of mine. back: people who are in Recently deleted, and would return.
export function planFriendGigs(state, file, me = '') {
  const tx = new Tx(state), mine = keyOf(me), others = g => once(g.full.friends).filter(n => !me || keyOf(n) !== mine), news = [], updates = [];
  for (const g of matchUp(state, file, ANY_DAY).theirs) {
    if (!g.full) continue;
    if (!g.mine) { news.push({ i: g.i, gig: g.full, price: g.full.price, people: others(g), listed: !!me && g.full.friends.some(n => keyOf(n) === mine) }); continue; }
    const was = state.gigs.get(g.mine.id), here = new Set(was.friendIds || []);
    // Someone I deleted who is still linked to this gig stays off it.
    const people = others(g).filter(n => !here.has((tx.find('friends', n)?.rec || deletedFriend(state, n))?.id)), price = was.price == null ? g.full.price : null;
    if (people.length || price != null) updates.push({ i: g.i, id: was.id, date: g.mine.date, place: g.mine.place, price, people });
  }
  const latest = (a, b) => a < b ? 1 : a > b ? -1 : 0;
  news.sort((a, b) => latest(a.gig.date, b.gig.date)); updates.sort((a, b) => latest(a.date, b.date));

  const names = new Map(), note = (store, n) => { if (n && n !== UNKNOWN_VENUE) names.set(`${store}:${keyOf(n)}`, [store, n]); };
  for (const { gig } of news) {
    note('festivals', gig.festival); note('venues', gig.venue); note('cities', gig.city);
    for (const b of gig.bands) { note('bands', b.name); note('venues', b.stage); note('cities', b.city); }
  }
  for (const x of [...news, ...updates]) for (const n of x.people) note('friends', n);
  const used = {}, similar = [], back = [];
  for (const [key, [store, name]] of names) {
    if (tx.find(store, name)) continue;
    if (store === 'friends' && deletedFriend(state, name)) { back.push(deletedFriend(state, name).name); continue; }
    used[store] ||= usedNames(state, store).filter(r => r.name !== UNKNOWN_VENUE);
    const like = used[store].find(r => isSimilar(r.name, name));
    if (like) similar.push({ key, name, match: like.name, matchId: like.id });
  }
  return { news, updates, similar, back };
}
// Everyone named in the file except the friend who made it: the reader may be one of them.
export const peopleIn = file => once(file.gigs.flatMap(g => g.full?.friends || [])).filter(n => keyOf(n) !== keyOf(file.from)).sort((a, b) => a.localeCompare(b));

// off: the gigs that were unticked, by their place in the file. use: { "bands:key": id } for look-alikes that mean one of mine.
// Works from the newest records, so a gig added in another window meanwhile isn't added twice. Never replaces a price or removes anyone.
export function addFriendGigs(tx, file, { me = '', off = new Set(), use = {} } = {}) {
  const plan = planFriendGigs(tx.base, file, me), person = t => ({ id: use[`friends:${keyOf(t)}`] || null, t }), wanted = x => !off.has(x.i);
  const news = plan.news.filter(wanted), updates = plan.updates.filter(wanted);
  for (const x of news) {
    const id = saveGig(tx, { ...formFrom(x.gig), price: priceText(x.price), friends: x.people.map(person) }, use);
    if (x.gig.id) tx.put('gigs', { ...tx.get('gigs', id), sharedId: x.gig.id });
  }
  for (const x of updates) {
    if (x.price != null) setValue(tx, 'gigs', x.id, 'price', x.price);
    if (x.people.length) setGigFriends(tx, x.id, [...(tx.get('gigs', x.id).friendIds || []), ...x.people.map(n => friendFor(tx, person(n)))]);
  }
  return { added: news.length, updated: updates.length };
}
