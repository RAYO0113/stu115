/*STUENC1*/ /* 學霸網加密資料：登入學霸網才解得開（瑞媛國文教學系統 scripts/stu_encrypt.js 產生，請勿手改） */
/* 學霸網加密內容：手機上的解密程式（2026-12-14 老師：題庫、課文頁全部加密，登入才解得開）
 * 由 scripts/stu_encrypt.js 原樣嵌進每個加密檔（data/drill.js、text/<課>/data/lessons/*.js 等），檔名不變、頁面不用改。
 * 加密檔＝ STUENC(b64)；b64 解開＝ 16 位元組 IV ＋ AES-256-CTR( deflate-raw( "STUENC1\n" ＋ 原本的 JS ) )。
 * 鑰匙：學霸網登入後後台 meGet 回傳 k（64 個十六進位字），存在 localStorage stuapp_k_v1（rayo0113.github.io 同網域共用）。
 * 解開後用 <script> 內嵌執行（同步），效果跟原本直接載入原檔一樣。
 * 沒鑰匙或解不開：課文頁（/app/text/）記下目前網址（stuapp_ret_v1），導回學霸網登入，登入後自動回來；學霸網首頁內（練習題庫）只標記失敗，不跳頁。
 * 不用 crypto.subtle（它只有非同步，課文頁主程式一載入就要讀資料）：AES、inflate 都是這裡的純 JS，約幾十毫秒。 */
function STUENC(b64) {
  'use strict';
  var KEY = 'stuapp_k_v1', RET = 'stuapp_ret_v1';
  function fail(why) {
    try { if (why === 'bad') localStorage.removeItem(KEY); } catch (e) {}
    window.STUENC_FAIL = why;
    var w = window; try { if (window.top && window.top.location.href) w = window.top; } catch (e) {}
    var href = w.location.href, m = /^(.*\/app\/)text\//.exec(href);
    if (m) {   /* 導回登入：先把畫面藏起來、關掉 alert（主程式讀不到課文會跳「沒有完整載入」，正在跳頁不用看到） */
      try { w.document.documentElement.style.visibility = 'hidden'; w.alert = window.alert = function () {}; } catch (e) {}
      try { localStorage.setItem(RET, JSON.stringify({ u: href, at: Date.now() })); } catch (e) {}
      w.location.replace(m[1]);
    }
    throw new Error('STUENC ' + why);
  }

  /* ── AES-256（只要加密方向；CTR 解密＝加密計數器再 XOR） ── */
  var SB = new Uint8Array(256), T0 = new Uint32Array(256), T1 = new Uint32Array(256), T2 = new Uint32Array(256), T3 = new Uint32Array(256);
  (function () {
    var d = new Uint8Array(256), t = new Uint8Array(256), x, i;
    for (i = 0; i < 256; i++) d[i] = (i << 1) ^ ((i >> 7) * 0x11b);
    for (i = 0, x = 1; i < 256; i++) { t[i] = x; x ^= d[x]; }   /* t[i]＝3^i */
    var lg = new Uint8Array(256); for (i = 0; i < 255; i++) lg[t[i]] = i;
    for (i = 0; i < 256; i++) {
      var inv = i ? t[255 - lg[i]] : 0, s = inv;
      s ^= ((inv << 1) | (inv >> 7)) & 255; s ^= ((inv << 2) | (inv >> 6)) & 255; s ^= ((inv << 3) | (inv >> 5)) & 255; s ^= ((inv << 4) | (inv >> 4)) & 255;
      SB[i] = s ^ 0x63;
    }
    for (i = 0; i < 256; i++) {
      var a = SB[i], a2 = d[a] & 255, a3 = a2 ^ a, w = (a2 << 24) | (a << 16) | (a << 8) | a3;
      T0[i] = w >>> 0; T1[i] = ((w >>> 8) | (w << 24)) >>> 0; T2[i] = ((w >>> 16) | (w << 16)) >>> 0; T3[i] = ((w >>> 24) | (w << 8)) >>> 0;
    }
  })();
  function expand(k) {   /* 32 位元組 → 60 個字 */
    var W = new Uint32Array(60), i, t, rc = 1;
    for (i = 0; i < 8; i++) W[i] = (k[4 * i] << 24 | k[4 * i + 1] << 16 | k[4 * i + 2] << 8 | k[4 * i + 3]) >>> 0;
    for (i = 8; i < 60; i++) {
      t = W[i - 1];
      if (i % 8 === 0) {
        t = (SB[(t >>> 16) & 255] << 24 | SB[(t >>> 8) & 255] << 16 | SB[t & 255] << 8 | SB[t >>> 24]) ^ (rc << 24);
        rc = (rc << 1) ^ ((rc >> 7) * 0x11b);
      } else if (i % 8 === 4) {
        t = SB[t >>> 24] << 24 | SB[(t >>> 16) & 255] << 16 | SB[(t >>> 8) & 255] << 8 | SB[t & 255];
      }
      W[i] = (W[i - 8] ^ t) >>> 0;
    }
    return W;
  }
  function ctr(W, iv, data) {   /* 就地 XOR */
    var c0 = (iv[0] << 24 | iv[1] << 16 | iv[2] << 8 | iv[3]) >>> 0, c1 = (iv[4] << 24 | iv[5] << 16 | iv[6] << 8 | iv[7]) >>> 0,
        c2 = (iv[8] << 24 | iv[9] << 16 | iv[10] << 8 | iv[11]) >>> 0, c3 = (iv[12] << 24 | iv[13] << 16 | iv[14] << 8 | iv[15]) >>> 0;
    var n = data.length, p, r, s0, s1, s2, s3, t0, t1, t2, t3, k;
    for (p = 0; p < n; p += 16) {
      s0 = c0 ^ W[0]; s1 = c1 ^ W[1]; s2 = c2 ^ W[2]; s3 = c3 ^ W[3]; k = 4;
      for (r = 1; r < 14; r++) {
        t0 = T0[s0 >>> 24] ^ T1[(s1 >>> 16) & 255] ^ T2[(s2 >>> 8) & 255] ^ T3[s3 & 255] ^ W[k];
        t1 = T0[s1 >>> 24] ^ T1[(s2 >>> 16) & 255] ^ T2[(s3 >>> 8) & 255] ^ T3[s0 & 255] ^ W[k + 1];
        t2 = T0[s2 >>> 24] ^ T1[(s3 >>> 16) & 255] ^ T2[(s0 >>> 8) & 255] ^ T3[s1 & 255] ^ W[k + 2];
        t3 = T0[s3 >>> 24] ^ T1[(s0 >>> 16) & 255] ^ T2[(s1 >>> 8) & 255] ^ T3[s2 & 255] ^ W[k + 3];
        s0 = t0; s1 = t1; s2 = t2; s3 = t3; k += 4;
      }
      t0 = (SB[s0 >>> 24] << 24 | SB[(s1 >>> 16) & 255] << 16 | SB[(s2 >>> 8) & 255] << 8 | SB[s3 & 255]) ^ W[56];
      t1 = (SB[s1 >>> 24] << 24 | SB[(s2 >>> 16) & 255] << 16 | SB[(s3 >>> 8) & 255] << 8 | SB[s0 & 255]) ^ W[57];
      t2 = (SB[s2 >>> 24] << 24 | SB[(s3 >>> 16) & 255] << 16 | SB[(s0 >>> 8) & 255] << 8 | SB[s1 & 255]) ^ W[58];
      t3 = (SB[s3 >>> 24] << 24 | SB[(s0 >>> 16) & 255] << 16 | SB[(s1 >>> 8) & 255] << 8 | SB[s2 & 255]) ^ W[59];
      var ks = [t0, t1, t2, t3];
      for (var j = 0; j < 16 && p + j < n; j++) data[p + j] ^= (ks[j >> 2] >>> (24 - 8 * (j & 3))) & 255;
      c3 = (c3 + 1) >>> 0;   /* 128 位元大端計數器（同 Node aes-256-ctr） */
      if (c3 === 0) { c2 = (c2 + 1) >>> 0; if (c2 === 0) { c1 = (c1 + 1) >>> 0; if (c1 === 0) c0 = (c0 + 1) >>> 0; } }
    }
  }

  /* ── inflate（raw deflate，RFC 1951） ── */
  function inflate(src) {
    var out = new Uint8Array(src.length * 6 + 1024), op = 0, ip = 0, bb = 0, bc = 0;
    function grow(n) { if (op + n > out.length) { var o = new Uint8Array(Math.max(out.length * 2, op + n)); o.set(out); out = o; } }
    function bits(n) {
      while (bc < n) { if (ip >= src.length) throw 0; bb |= src[ip++] << bc; bc += 8; }
      var v = bb & ((1 << n) - 1); bb >>>= n; bc -= n; return v;
    }
    function build(lens, n) {   /* 回 { c: 每長度幾個, s: 依碼排序的符號 } */
      var c = new Uint16Array(16), s = new Uint16Array(n), off = new Uint16Array(16), i;
      for (i = 0; i < n; i++) c[lens[i]]++;
      c[0] = 0;
      for (i = 1; i < 16; i++) off[i] = off[i - 1] + c[i - 1];
      for (i = 0; i < n; i++) if (lens[i]) s[off[lens[i]]++] = i;
      return { c: c, s: s };
    }
    function sym(h) {
      var code = 0, first = 0, idx = 0;
      for (var l = 1; l < 16; l++) {
        code |= bits(1); var cnt = h.c[l];
        if (code - first < cnt) return h.s[idx + code - first];
        idx += cnt; first = (first + cnt) << 1; code <<= 1;
      }
      throw 0;
    }
    var LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258],
        LE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0],
        DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577],
        DE = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13],
        CL = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
    var fl = new Uint8Array(288), fd = new Uint8Array(30), i;
    for (i = 0; i < 144; i++) fl[i] = 8; for (; i < 256; i++) fl[i] = 9; for (; i < 280; i++) fl[i] = 7; for (; i < 288; i++) fl[i] = 8;
    for (i = 0; i < 30; i++) fd[i] = 5;
    var FL = build(fl, 288), FD = build(fd, 30), last, type;
    do {
      last = bits(1); type = bits(2);
      if (type === 0) {
        bb = 0; bc = 0;
        if (ip + 4 > src.length) throw 0;
        var len = src[ip] | src[ip + 1] << 8; ip += 4;
        if (ip + len > src.length) throw 0;
        grow(len); out.set(src.subarray(ip, ip + len), op); op += len; ip += len;
      } else if (type === 1 || type === 2) {
        var HL = FL, HD = FD;
        if (type === 2) {
          var hl = bits(5) + 257, hd = bits(5) + 1, hc = bits(4) + 4, cl = new Uint8Array(19);
          for (i = 0; i < hc; i++) cl[CL[i]] = bits(3);
          var HC = build(cl, 19), ll = new Uint8Array(hl + hd), k = 0;
          while (k < hl + hd) {
            var s = sym(HC);
            if (s < 16) ll[k++] = s;
            else {
              var rep = 0, val = 0;
              if (s === 16) { if (!k) throw 0; val = ll[k - 1]; rep = 3 + bits(2); }
              else if (s === 17) rep = 3 + bits(3);
              else rep = 11 + bits(7);
              if (k + rep > hl + hd) throw 0;
              while (rep--) ll[k++] = val;
            }
          }
          HL = build(ll.subarray(0, hl), hl); HD = build(ll.subarray(hl), hd);
        }
        for (;;) {
          var s2 = sym(HL);
          if (s2 < 256) { grow(1); out[op++] = s2; }
          else if (s2 === 256) break;
          else {
            s2 -= 257; if (s2 > 28) throw 0;
            var L = LB[s2] + bits(LE[s2]), dsym = sym(HD);
            if (dsym > 29) throw 0;
            var D = DB[dsym] + bits(DE[dsym]);
            if (D > op) throw 0;
            grow(L);
            for (var q = 0; q < L; q++, op++) out[op] = out[op - D];
          }
        }
      } else throw 0;
    } while (!last);
    return out.subarray(0, op);
  }

  /* ── 12/14 老師「圖片也要鎖」：課文頁 text/<課>/img/（ui/、hj/ 除外）與題庫 data/img/ 的圖也是加密檔（檔名不變）。
     加密圖＝"STUENCI1"＋16 位元組 IV＋AES-256-CTR(原檔)。頁面放進 <img> 時先換成透明小圖，再用鑰匙解開（crypto.subtle）換成 blob 網址。
     沒加密的圖（開頭不是 STUENCI1）照原網址顯示。 */
  function hookImgs(kb) {
    if (window.__STUIMG) return;
    window.__STUIMG = 1;
    if (!(window.crypto && crypto.subtle && window.MutationObserver && window.fetch && window.URL && URL.createObjectURL)) return;
    var RE = /\/app\/(?:text\/[^\/]+\/img\/(?!ui\/|hj\/)|data\/img\/)/,
        PH = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
        MAG = 'STUENCI1', cache = {}, kp = null;
    function mime(u) {
      var x = (/\.(\w+)(?:[?#].*)?$/.exec(u) || [])[1] || '';
      x = x.toLowerCase();
      return x === 'jpg' || x === 'jpeg' ? 'image/jpeg' : x === 'webp' ? 'image/webp' : x === 'gif' ? 'image/gif' : x === 'svg' ? 'image/svg+xml' : 'image/png';
    }
    function get(u) {
      if (cache[u]) return cache[u];
      return (cache[u] = fetch(u).then(function (r) { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(function (b) {
        var a = new Uint8Array(b), i;
        if (a.length < 25) return u;
        for (i = 0; i < 8; i++) if (a[i] !== MAG.charCodeAt(i)) return u;
        kp = kp || crypto.subtle.importKey('raw', kb, { name: 'AES-CTR' }, false, ['decrypt']);
        return kp.then(function (k) { return crypto.subtle.decrypt({ name: 'AES-CTR', counter: a.slice(8, 24), length: 128 }, k, a.subarray(24)); })
          .then(function (p) { return URL.createObjectURL(new Blob([p], { type: mime(u) })); });
      }).catch(function () { return u; }));
    }
    function fix(img) {
      if (!img.getAttribute('src')) return;
      var u = img.src;
      if (!RE.test(u) || img.__stuU === u) return;
      img.__stuU = u;
      img.src = PH;
      get(u).then(function (v) { if (img.__stuU === u) img.src = v; });
    }
    function scan(n) {
      if (n.nodeType !== 1) return;
      if (n.tagName === 'IMG') fix(n);
      else if (n.querySelectorAll) { var l = n.querySelectorAll('img[src]'); for (var i = 0; i < l.length; i++) fix(l[i]); }
    }
    new MutationObserver(function (ms) {
      for (var i = 0; i < ms.length; i++) {
        var m = ms[i];
        if (m.type === 'attributes') { if (m.target.tagName === 'IMG') fix(m.target); }
        else for (var j = 0; j < m.addedNodes.length; j++) scan(m.addedNodes[j]);
      }
    }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['src'] });
    scan(document.documentElement);
  }

  var key = ''; try { key = localStorage.getItem(KEY) || ''; } catch (e) {}
  if (!/^[0-9a-f]{64}$/.test(key)) fail('nokey');
  var raw, bytes, kb = new Uint8Array(32), i;
  for (i = 0; i < 32; i++) kb[i] = parseInt(key.substr(2 * i, 2), 16);
  raw = atob(b64); bytes = new Uint8Array(raw.length);
  for (i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  var body = bytes.slice(16);
  ctr(expand(kb), bytes.subarray(0, 16), body);
  var txt;
  try { txt = new TextDecoder('utf-8').decode(inflate(body)); } catch (e) { txt = ''; }
  if (txt.slice(0, 8) !== 'STUENC1\n') fail('bad');
  try { hookImgs(kb); } catch (e) {}
  var sc = document.createElement('script');
  sc.textContent = txt.slice(8);
  (document.head || document.documentElement).appendChild(sc);
  sc.parentNode.removeChild(sc);
}

STUENC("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");
