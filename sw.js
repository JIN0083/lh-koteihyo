// LH管理システム（携帯。index.html）・（株）ライヴヘリテージ管理システム（desk.html） — 画面だけを保存。データ（Apps Script へのPOST）は保存しない
const CACHE = 'lh-koteihyo-v42', LIB = 'lh-pdfjs-6.5.438'; // LIB: コグニのPDFを読む部品（vendor/）。使ったときに1回だけ取って、版が変わるまで残す
const SHELL = ['./', 'invoice.js', 'book.js', 'manifest.webmanifest', 'desk.html', 'kit.js', 'grid.js', 'price.js', 'ledger.js', 'pics.js', 'why.js', 'cogni.js', 'parts.js', 'scan.js', 'desk.js', 'desk.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, {cache: 'reload'}))))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== LIB).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  if (/\/vendor\//.test(u.pathname)) return e.respondWith(caches.open(LIB).then(c => c.match(r).then(hit => hit || fetch(r).then(x => { if (x.ok) c.put(r, x.clone()); return x; }))));
  // 保存してある画面をすぐ出す（電波を待たない）。画面を直したら CACHE の番号を上げる。番号が変わると全部まとめて取り直す
  const page = /\/desk(\.html)?$/.test(u.pathname) ? 'desk.html' : './'; // ひらく画面は2つ: 携帯用とパソコン用
  e.respondWith(caches.open(CACHE).then(c => c.match(r.mode === 'navigate' ? page : r, {ignoreSearch: true})).then(hit => hit || fetch(r)));
});
