// Keeps a copy of the app on the phone so it opens offline. The build fills in the file list and the cache name.
// Gig Log shares this web address: only ever touch caches that start with this app's own prefix.
const PREFIX = 'gig-diary-files-';
const CACHE = PREFIX + '__BUILD__';
const FILES = ['./'/*__FILES__*/];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
// A new version waits until the app is closed, or "Update now" is tapped, so it never interrupts typing.
self.addEventListener('message', e => { if (e.data === 'update-now') self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })
    .then(hit => hit || (e.request.mode === 'navigate' ? c.match('./') : null) || fetch(e.request))));
});
