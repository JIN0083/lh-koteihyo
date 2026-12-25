// LH 工程表 — 画面だけを保存。データ（Apps Script へのPOST）は保存しない
const CACHE = 'lh-koteihyo-v10';
const SHELL = ['./', 'invoice.js', 'book.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, {cache: 'reload'}))))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  // 保存してある画面をすぐ出す（電波を待たない）。画面を直したら CACHE の番号を上げる。番号が変わると全部まとめて取り直す
  e.respondWith(caches.open(CACHE).then(c => c.match(r.mode === 'navigate' ? './' : r, {ignoreSearch: true})).then(hit => hit || fetch(r)));
});
