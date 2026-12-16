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
