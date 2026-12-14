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
