/* 學霸網快取程式（Service Worker，2026-12-24 老師：加速）
 * 做法：看過的檔案存在手機裡，下次先用手機裡的（秒開），同時在背景向網站核對，有新版就換掉，下一次用新的。
 *   一律背景核對，不因為網址有 ?v= 就永久相信：題庫、圖片常常更新內容但版本號沒改。
 * 不碰：後台（script.google.com：登入、成績、送出）、POST、拔尖班 fz/、聲音影片的分段下載。
 * 題庫、課文、圖片存的是加密檔原樣（STUENC），鑰匙仍只在登入後的 localStorage；登出後手機裡的檔案打不開。
 * 快取名稱一律 stuapp- 開頭（rayo0113.github.io 底下各網站共用儲存空間，不要刪到別人的）。
 * 要整個停用：把本檔換成「install 時 skipWaiting、activate 時刪 stuapp- 快取並 registration.unregister()」再推送。 */
'use strict';
var CACHE = 'stuapp-files-v1';
var CDN = { 'cdn.jsdelivr.net': 1, 'fonts.googleapis.com': 1, 'fonts.gstatic.com': 1 };
var ROOT = new URL('./', self.location.href);          /* …/stu115/app/ */
var DAY = 864e5, checked = {}, running = {};

self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k.indexOf('stuapp-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

/* 這個網址要不要管；要的話回傳快取用的鍵（網頁去掉 ? 後面，LINE 的 openExternalBrowser=1 才會共用同一份） */
function keyOf(url, page) {
  var u = new URL(url); u.hash = '';
  if (u.origin === ROOT.origin) {
    var p = u.pathname;
    if (p.indexOf(ROOT.pathname) !== 0 || p.indexOf(ROOT.pathname + 'fz/') === 0 || /\/sw\.js$/.test(p)) return null;
    if (/[?&]r=\d+/.test(u.search)) return null;        /* 圖片「重新載入」：一定走網路 */
    if (page || /(\/|\.html)$/.test(p)) { u.search = ''; u.pathname = p.replace(/index\.html$/, ''); }
    return u.href;
  }
  return CDN[u.hostname] ? u.href : null;
}
function isPage(key) { return /(\/|\.html)$/.test(new URL(key).pathname) && key.indexOf(ROOT.origin) === 0; }

/* 向網路拿並存起來。fresh＝要向網站核對（沒變只回 304，幾乎不用流量） */
function pull(key, fresh) {
  if (running[key]) return running[key];
  var own = key.indexOf(ROOT.origin) === 0;
  var p = fetch(key, { mode: 'cors', credentials: own ? 'same-origin' : 'omit', cache: fresh ? 'no-cache' : 'default' }).then(function (r) {
    if (own && (r.status === 404 || r.status === 410)) return caches.open(CACHE).then(function (c) { return c.delete(key); }).then(function () { return r; });
    if (r.status !== 200 || r.redirected) return r;
    checked[key] = Date.now();
    var copy = r.clone();
    return caches.open(CACHE).then(function (c) {
      return c.put(key, copy).then(function () {
        if (!own || key.indexOf('?') < 0) return;       /* 同一個檔的舊版本號清掉，不要越積越多 */
        return c.keys(key, { ignoreSearch: true }).then(function (qs) { return Promise.all(qs.filter(function (q) { return q.url !== key; }).map(function (q) { return c.delete(q); })); });
      });
    }).catch(function () {}).then(function () { return r; });   /* 手機空間滿了：照常顯示，只是沒存 */
  });
  running[key] = p;
  var end = function () { delete running[key]; };
  p.then(end, end);
  return p;
}

/* 背景核對；網頁本身有變才通知畫面 */
function refresh(key, old) {
  if (Date.now() - (checked[key] || 0) < 6e4) return Promise.resolve();
  var own = key.indexOf(ROOT.origin) === 0;
  if (!own && !/fonts\.googleapis/.test(key)) return Promise.resolve();              /* CDN 套件、字型檔：網址帶固定版本，內容不會變 */
  if (!own || /\.(webp|png|jpe?g|svg|woff2?)$/i.test(new URL(key).pathname)) {       /* 圖片、字型：一天核對一次就好 */
    var at = Date.parse(old.headers.get('date') || '');
    if (at && Date.now() - at < DAY) return Promise.resolve();
  }
  var before = isPage(key) ? old.text() : null;
  return pull(key, true).then(function (r) {
    if (!before || r.status !== 200) return;
    return Promise.all([before, r.clone().text()]).then(function (t) {
      if (t[0] === t[1]) return;
      return (key === ROOT.href ? Promise.resolve() : warmPage(key)).then(function () { return self.clients.matchAll({ type: 'window' }); }).then(function (cs) {
        cs.forEach(function (c) { if (keyOf(c.url, true) === key) c.postMessage({ stu: 'updated' }); });
      });
    });
  }).catch(function () {});
}

self.addEventListener('fetch', function (e) {
  var q = e.request;
  if (q.method !== 'GET' || q.headers.has('range')) return;
  var key = keyOf(q.url, q.mode === 'navigate'); if (!key) return;
  var hit = caches.open(CACHE).then(function (c) { return c.match(key); }).catch(function () {});
  e.respondWith(hit.then(function (r) {
    if (r) return r.clone();
    return pull(key, false).then(function (n) { return n.redirected && q.mode === 'navigate' ? Response.redirect(n.url, 302) : n.clone(); });
  }));
  e.waitUntil(hit.then(function (r) { if (r) return refresh(key, r.clone()); }));
});

/* ── 預先下載：首頁閒下來時叫這裡先抓好題庫、段考範圍的課文頁 ── */
function ensure(url) {
  var key = keyOf(url); if (!key) return Promise.resolve();
  return caches.open(CACHE).then(function (c) { return c.match(key); }).then(function (r) { return r ? null : pull(key, false); }).catch(function () {});
}
function chain(list, fn) { return list.reduce(function (p, x) { return p.then(function () { return fn(x); }); }, Promise.resolve()); }   /* 一個一個來，不跟畫面搶網路 */
function warmPage(url) {
  var key = keyOf(url, true); if (!key) return Promise.resolve();
  return ensure(key).then(function () { return caches.open(CACHE); }).then(function (c) { return c.match(key); }).then(function (r) { return r ? r.text() : ''; }).then(function (h) {
    var L = [], m, re = /<(?:script|link)\b[^>]*?\b(?:src|href)="([^"]+\.(?:js|css)(?:\?[^"]*)?)"/g;
    while ((m = re.exec(h))) L.push(new URL(m[1].replace(/&amp;/g, '&'), key).href);
    return chain(L, ensure);
  }).catch(function () {});
}
self.addEventListener('message', function (e) {
  var d = e.data || {}; if (d.stu !== 'warm') return;
  e.waitUntil(chain(d.have || [], ensure).then(function () {
    return chain(d.fresh || [], function (u) {          /* 題庫：有就核對新版，沒有就下載 */
      var key = keyOf(u); if (!key) return;
      return caches.open(CACHE).then(function (c) { return c.match(key); }).then(function (r) { return r ? refresh(key, r) : pull(key, false); }).catch(function () {});
    });
  }).then(function () { return chain(d.pages || [], warmPage); }));
});
