// LH 工程表 — 画面だけを保存。データ（Apps Script へのPOST）は保存しない
const CACHE = 'lh-koteihyo-v6';
const SHELL = ['./', 'invoice.js', 'book.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  // いつも最新を取りに行き、圏外のときだけ保存した画面を出す
  e.respondWith(fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(r.mode === 'navigate' ? './' : r, cp)); } return res; })
    .catch(() => caches.match(r.mode === 'navigate' ? './' : r, {ignoreSearch: true})));
});
