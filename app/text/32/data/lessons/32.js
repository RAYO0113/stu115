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
