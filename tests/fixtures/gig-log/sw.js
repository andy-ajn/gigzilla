// Change VERSION whenever any app file changes, so installed phones pick up the update.
const VERSION = 'gig-log-v6';
const FILES = ['./', 'index.html', 'style.css', 'data.js', 'app.js', 'theme.js', 'manifest.webmanifest', 'Gig_Log_Template.xlsx',
  'vendor/read-excel-file.min.js', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k.startsWith('gig-log-') && k !== VERSION).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request)));
});
