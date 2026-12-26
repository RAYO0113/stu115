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
