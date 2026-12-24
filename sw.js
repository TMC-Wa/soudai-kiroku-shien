// 訪問看護 記録支援：オフラインでも開けるようにするための仕組み
// アプリの画面ファイルだけを端末に保存する。記録の内容はここでは扱わない（端末のブラウザ内にだけ保存）。
// 公開ツール（公開する.bat）が VERSION を自動で書き換える。手で公開する場合は数字を上げる。
const VERSION = 'houkan-kiroku-2026.12.24_v1.2';
// 同じ github.io のアドレスに置いたほかのアプリ（別リポジトリ）の保存分を消さないよう、
// 保存場所の名前に「このアプリの場所」を付け、自分の古い版だけを消す
const SCOPE = new URL(self.registration.scope).pathname;
const CACHE = VERSION + '|' + SCOPE;
const FILES = ['./', './index.html', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './icons/favicon-32.png'];

// ブラウザの一時保存（HTTPキャッシュ）を通さず、サーバーから最新のファイルを取って保存する
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(FILES.map(u => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE &&
        (k.endsWith('|' + SCOPE) || /^houkan-kiroku-[^|]*$/.test(k)))
      .map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const same = url.origin === self.location.origin;
  const font = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!same && !font) return;

  // 画面（index.html）：通信できるときは必ず最新版を表示し、圏外のときだけ保存済みの画面を使う
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await fetch(req, { cache: 'no-cache' });
        if (res && res.ok) cache.put('./index.html', res.clone());
        return res;
      } catch {
        return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
      }
    })());
    return;
  }

  // アイコン・フォントなど：保存済みをすぐ使い、裏で新しいものを取りに行く
  e.respondWith(caches.open(CACHE).then(async cache => {
    const hit = await cache.match(req);
    const net = fetch(req).then(res => {
      if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
      return res;
    }).catch(() => hit);
    return hit || net;
  }));
});
