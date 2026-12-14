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
