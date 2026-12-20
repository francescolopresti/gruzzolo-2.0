// Service worker: l'app funziona anche offline. Cambia VERSION a ogni rilascio.
const VERSION = 'gruzzolo2-v1';
const SHELL = ['./', 'index.html', 'css/app.css', 'manifest.webmanifest', 'vendor/chart.umd.min.js',
  'js/app.js', 'js/util.js', 'js/store.js', 'js/categorize.js', 'js/crypto.js', 'js/cloud.js', 'js/auth-ui.js', 'js/firebase-config.js', 'vendor/firebase.js', 'js/insights.js', 'js/charts.js', 'js/ui.js', 'js/forms.js', 'js/views.js',
  'icons/favicon.svg', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('gruzzolo2-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// rete prima (così gli aggiornamenti arrivano subito), cache se offline. Mai per Firebase/AI.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const c = r.clone(); caches.open(VERSION).then(cache => cache.put(e.request, c)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
