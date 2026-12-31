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

STUENC("QTY/yznndjBu2oQGCdpQzsdLqU1jFUOSW2zDFJKgY44EKGP98fjTa3cbfV0y6JsyKp++i0sGiz+D88XwKw7QCitw6Qk/2ElaGyFdD+TOSX8Hmm4eb5bl9reGpAr/6NVQeqTC1qoMYaM0Pb3OC7Wf0mtPajx//d263qzHmUB+fYkHtmfgZSLFAYohofKIo0gnEHW9jKQ0EAmvLi1HLhr3kbdaMUrw07fjRhRf3oK4q+zz3/dhJe8rCfQoA9ykvbejPHlbRDhm+CiiBcNd2gk76U9U6jNbccH6U0cD1Xz2OKmdG3mTG0o4dreunbHLcmbOI/DLqZmYysK9Pc4eum6RCAYpfLQHwuLCl//Py3I0VWvu/02w4k25zwrXdBXaLzLDe0I0XZsVmVlhQUnxrlylZe9g7vI55Y03h20lse+8vdyxB0VP+TMjLSjJem2K7VYy+bpFsanHrY4c6T2uqat+QXWHO8H0ofNxy2yq2ia3Ax49F4oJvB1ihvLwArkRK2P1AWtC3VuuyGNOw3r415g+Xf+zxyVpxJKdhWjFLhnQunHuRrZoO7YcSPmLLPCqKLBzWsz+o97yoRk6syjOjZ1qA1/KaEOnNzGW/6Z+MMSk9eIb+5CnN4/KzHNK1uZTpMFXzPd4QFFCNy2tcZDj1dvSW56WJETMKx1kNrtM0gbjpU/ptA/vrGThlSluYU5RFceXepbwRAYiZLJTIkjVPt8JnSIbaWu9iEuhM7Uec1nhHtCZsdgAolVlIsLU4YIvZtHcS4Y9YF4I0VqPlLleFnoD7q4QGWAjODv855v7j6oOUpq9mZ5oFolxJ424oJ+1WNoI5k8xBwgs56GtfTiz+GDlKz6LA1HtbLWXkyGHI0S66QxTeQyBOf5LQB8zJKVL1/hsYCm1MWWeOILrRR+9KtdIYYNh/9b0ihhc5+cft5bYz89OvpCiVs7ojV6yBd7CFsvyEX1nMgbc6iQe8ZO3WRKHPI6zt1cSOz1bKwrCBLm5q/W1eJb/xQqn4e4Cj/Mst6F3mJkcDg1Hl9tOjMYN+Xv0f5tfNP9M3rC5Yuv8EXVKYNSItpaTvt+V9R0eiIbzj7ynyjAjJaGfNgi69w2h0msO0nrrlX/D0yhWGAvLV9gk7yCvtPOCiTY+WbaM9o9uxaHX7slHSPp7r779TaLOYSHoZ4BHy30HqxGSNHlr4O8DTWBn3eScUO641mCVkQujqMTObigP95N0D40+FIhH1cJJ138aMoHVyNoaAXQZsD8bSBJs0MuDUkxN0NTvRnu4e8fNjUPmjq8N4rzdg+CAlZznYAa+bHLyMvUIa7M8Wyb8TZCpQi+4jBnP7caKEHMqHJ7dYqHIcitAK2BRtvzVHAn7rTKqRH5OqrvFLJagySMRfO7ce8mvOVxtFb+7SXIpnd7NBszGuIH5CUZsiD8BXSxbfOpNtEyifkHQvblueG18a5vBjH2rK6rGwkXlrMDSdcxgMoK9QgqDg8lzUQJn9+bvOJsGM7E+AjaN7k1dVoawjL1wYO/wGZDDp2JSdaVM9O7I/47JXWVVJKyjm+CyoAI4o9bH7aefDtr2rCNwz/OdTMTNwQRUCsSBcNx290a8ZUMWjZvInhiJ7EjM3DjNSF+gbtBYdm9bHbznGV9k3lpXkby62sohkL1kMWYQvILxpLhUGIWzkPSkuZrU3uYWqlS6Ew0Nt10lww+gL6lpbgZ72sSffyI0frXUpIWP//W0o8svvaFfBSB69Tja8vmz6nZEGhxKZsljoRCbPZ9c2l9ekePf47zJz8Niof24bftbawUZu9mycpD5gIhJ1wFexf7JZzwQcZt4xcTTwno7IEnbOdduqnBhratJ90EypIAGMK8a9KXysboS//Rpwo5J5XTPVx1oimMs25knYuJ8r94El2IKKnOuKBIYXWlQRZqYbodJ3a7UGw3QfhXKt+wN7F/y6kQM3D0O17N2qZL87ydi0zWuFbf3rNxAiRHDV8mtl1wsQhBi2EdKJFxCI9yHF7w/WRm2HV3Pr4rqxTi9oO6brsDLTsO9AcWzpTXxVX7pW8KG+z3X6By54RfUy1A4YY9LLrkB0LeCXoJILIb2qesKwRf+/tIpLjBaBLzgprK/4cj2reIku39ABz56hjRhl4LyGwXOtVU3WPiVbVLVaObQbegMH7y9fNr77y2Q/Adle4Ax/5t7rXa0aZ4QiQgqQZKrUH24B4CBmSQ1lziXE2hZYNrSvj8LolDBSJaXFUCoJOCNjWEkDNBq7B9Oey6+uAKg/o6Zy0vvvTdEjZrZs4QvpmAuZ4pEjWrYEuxH27zGEvM9gte5mAoHdGaRhJJZk4O9V5CpTIaAgWhnJyjMyvBjZKzuDXOFeiF4FaO01a19SvoL7/b1FW8YO6dTp3EDMaXf3G4OISuEZl9uQsmUFMLM0JVcmD9BELfUa64WXZM4p9aoNeygEcXT4pmAa0aocIyl0L265+ve5mkwRY9vE56OWFxDPVyVUV5mXKSDqhYVIMoQpg9RffIWh4vYsgN84oTOef9eEY189hTPjbUXD94cfGUay5CKYbk06fSmEehrolUymWx94Ojgg8Rfx8VONW1oQZxIJ6Sedcv7Js6VB8WAdC0zCBsYXzEgCyTj9qR88das8z9648jiAwKKqBhn/imZzmT+Du0tOKcmN7XbD50d+fRwJi2txc+JsA9S9w9phdCWrr3z5RfVBfl1RMP9NrS0aOZJpvc0w3/0msFJfFjy8dcIRXs3kXN4jV5m9lvr/OERIVEtGZ61+nSbzbPPEbawIXoBGPzemAr8Vi151B8vsVDNNzaiBbS1lH9qzSvFJy3UpfTRO51uxm2hlTEh6FtrgBt+kYqpBpA1NWcllPwZtBxllpfnmiGEnvoqA+UplHX5jasCvrDNX7c/K9BF03np/xju2I30Qvf4mXEAJZs+1a2HYwk0naDTXle3ZURYqPlWMTWz9C7OrNdIymNP56iIC/ut9TGx2WnIO31j1vtjdPFUqiUtwoRHbgFEP8MoDxqNgK8nsdxJAtKS/K8zGYUSj/Ts8qQCjQIDqtS/lqYaSlN8hIRBWhnuKzfgByf8PM0FXvL5PB0u1r230oArLUB8l93v9PhldrKtnjv5SSDdmz8VUtYmvIRHdGWSeMNISSFhhr69oEwO5aTQiCH1yimTlQFO3l4Av71rNHKwBibq8+ggrv0UDaiqsRKaXJbRs4QwPOYPK6zyyE0UebWb3/0meFdLuRvwUMXtkZr0IA/a17UBxnCZGjAIWXmTJyYCxvMu6eWgBCKIGTXqwBTdPfW0lvQBxbbpNyp0rwAjqlvt5K7xcTVUqk5Bg6SZnihl6c8hK6rYMeYmcuClWfkvy4J5jgAflF9z3PiPuU/89UC+PFOttGP/erfBAbSmBLfjoXpOxInZGiZuPNZotdBfK9JzSZHIZNyWXhOzqLkqm9dbPz4pIwzY0+S6smKlfDnyLkbiNC5l4XH3VYDM22chYbKg3ZoWYsSb0Dv4sRM5uXQRKJNE+7sbcGIyGDwA11zTLlIcPc7S9MLmeWNk2zlOmu3CmUXdsL/QQ7X3pMzxOUl32lrvxo2XomQlResxhgK5ofI0jSTGPYuB4OU3mHtHBP1vKMEDlkwgqR0nVlWGS+cisCcGxpHTCZ0Tkio1Tho7XHrWE0uUyt35hYk6RTBGVbvbjdYC7zc23Mi0tusCEw4Ah8oA8tXvKTTaP2gz0EN9pCRc9AWcd0BHvX1QYaAyiUtllCcLvtFL8rHsy+XpT0Sx53oV3MNkDrpaGeYUO+6Woqkl2q5tpjJcdXC5Y1IiJGUN0NrR7xKhQUYM7XaF7BpyohWplWN8ilYCq7YeJEJ6lSN1d3wi7Q5OvHVV+51m5HWCaIAOfueeFi1Xb6DVRLxg6fNtvmW8lIHN2IEVIWFkHZe91kv9KwvaDrnxfAcHV5uS5D7HdGxOGzcijdxq/VZyUHKyQKG7N8wlH/n4nqUOlfItn/GOEuZCR6IoPzreUP5MJgtIbGJM60GnX93ApU8xHs4H6y379uYIP/x8osX06n/ki4ytdFxBRSyhW5NsVMSOo48+Cd8quOX/7JIImNSx9ZOqcluC1FFQgiFXYbtIA+MH5XYzptsLAjFsLfFAzigNYjB4Mvdt2L/tQKtL5wAwSykIiFCjFQsRWO/2Od4SLrSfPiwXN0DqSPTh1N53hmFuQ6qNVRvRA/ZHIt/tGDMOcRl/6VDHsk8MP05JYe2yY2WIouLHi7NgQAj4Ir4dQhm8x1W820wSMufulax3Vr+97x0IfZkqLAuPkFIweUEMxO1UuaqhecEIb20pIJXLSYZYJLO9cix7i/JCasTQ3V8aPvJ4xd7ZKybZcvJPbdDcjXLvhn4VEsSpJ28uxoSTrUgB4kBMf7rjVMlf4y1SL1mOXk2apiqDO3RtupgCJvS5Hff+qqK70UCEHuDsnkIXGe7oEGUjtYR6j236s21PcjkTwP73y5EJNBK4/T8ANXDuZ+sEHWdy51SAspCKMpDyS0u/NTWv1cBd4c3yh+K16VVRsC+su7Dy627VAwGO5n70fSumzqlwN0TR0TKkY1vPeI+xlTFwHFnd7cKETP8fpiuYgO7ofJomaMGEGEfCQO6vZf3L0KpG8EZmru0uEAQ8o9lPndOv9Wvaq/CqtB7jrik9S4ys+ezBt7VCqlt7K7RS2CFdZrPtXp6+1GLfnTrP/BF/VDcOpztiB7bCFk4HZq4AMSaGDXSeWwVY5qkFVr8GpmHKNEesEfo2NYTyUjCy5yXe2g17htAWlG8LqKD/+hUGNusJFB/WGVN8cc0+Qso1SnI5EhqZMWvMTgIhWN0e9tmEGk78LhjgkAMTqoQp4mgmxd9UZ4DdJN4bbgK33OK1SdS8Usl+wy3gavA3tYYRV+oX32mwLylesi1TKLEgysQZRc6q51bldhJi6CBXpZFpN4x5/95FQjOuTc/+HTZkIjB/DsaNiUFWL6yeIaPvmVw23Gmjznn+BAuIDrHuvGVib8MyZpquCUj2lnKEPmTBx5Y48pHKtzniqCtssIlvzWZepkAh7EcbmFB1DYjFiKwuT8XV7bLHWw6dMQcKPWUXeWv3TV4NdBbVwWWhzX/vdIGE1XmM6/0kI+bkL59VVgmkiSsfL7qxtS2JR+gcmP0nF56OgAqboUVUMlnFnDaKzDBk0xiCOXs4wfJqLqtlkhedJ0HYZV1nbaqWOAr0vA3LstGwz3xhMxTogKNnNfuBK/zJUK+UKqLzpxlvnW71uk71jFtqTVLHAhoGlIEltY4Qx9Pu5QTivIzjdgUs5EmhPnoyE/BKHkYd4M3oz8Ptx8xV3624PKeDLcDWfuuL+Tp91xKwBJ251Xwa5ozMo/yQBGmYtqT2n9NjiGDQoyAmmbjf3iHQN/PUySoeY4/ncLS6LxF+TkrPQwmae8ZrQFOosIIedZIphI5m2P7yfsAETdHJf0kosx5ocjLZPIezYDB3wYZ3jxJjoO+rb9kDb2meTSu1QgZNAvr9QRnhYgz4cwDx1pp1lBe5wK0BQJxFUHxmmWcCs9nWVkzxiY67OSiAkS7jiIbA2fpIQChbeJCrgS+tgPO3UPZ625keJck0pY9tzdRurSpcZjmDNr+KEZVgsPlze2w0t948o7Gz9c4yooM4wChZExpy8mNkZhpVrJIfW9H4k9AvFXvWn8v966hOJdYQcM5Fc5iBKEYpFR9YbZxfsyrQmSqFKtSe6hh/OVx/qmHaeh9N8+IoIgGDSsQ0mMkQ379V3VkcIb7g7iCIYUHRMXjLGNBCxc76j/OgKz1Bc/6IwE6D5UmAdKUK8K4kQzcRsVxmKnEsYmTdUWrL21moQVt8UUtxgdH5FSqyVYaPuRkPOZB7q2B4QZ0ZNYooxXTX7enBcJyw4A8in772yBxlTMNRN4IHK9q9VWrZ6uRR3CCm2GXHNEChBEk+Wkxvuaj12jG16rXaEuRmOMMvJRonsJGLfRK5REb3qrUH8BvpfNeYQtbvpS7eO2v/+WGxIi3TETO3L05CJleqEHZ+9bDu43+rJdyoVgGbcoPEocySg0kFqqntvVBaI9NLn3NyNTJ5lt/U4Ox52FBHPYa++6Zog1wr5Ott3enzk/vt9GYJAZcu8h0IJJQ9BxirIJJsacEO9JHvLzTCGVdXQkapCJ1ZLVEpZ8rXCzwgfx/ZX9NJ/qX50m2h+72WtGkNaEKMiB/dva/4BYU0siN0gtOYdB9O3Qq/fOHkgpE2Md2ucF2O0lJMHVxar5CzIz8R2/XxIrNJC1CMjYYfHcStB1EDY7q7de5CybDTuw/TU/jN8ua8/gMQrDAo9EJtY0gNWLs+mpWABKkCp47zUMGQOoEVZVp24ZYaNt4LH8UOs/rz3nJtu5zBb9ZHnbp0jy6kPrXK2Uv2DBAEoQFL9246Yo+2kt0MiPGGN4C6PDIHRUyQKylIVFGv8ZzEShkrm4CC1ZB+S5Fk7HfmMkU1Qo+0Vt3syA1X7FdqllqnSC6ZeaDzbUBFHnUrnqnQoLVr6xM21Qu7AlWxRA2tB3MgH3V7V1RgiLcYuVjAJvhLirrJKZ3+DXawBP8PF0I7hujzsnMZ1iBWMMlvZbiL+zdiasmrHD+Niciyq1hrWfUvNhWl6XB9XevxsQfhU1zpafM5A0ZKvWOyzSKCSlNWgbArSPcXYc+qX0SiCF5nUhGAnrScaIRA2AOxvQ8EGKVy4Ul2EyZsY0/7DwPzp2a3pMzBLxmZeohHn9FcTHsdSUnzp/K2lSanU95DPfGIdKbggm7wSPy3MouxFpXBHW/Zrd5R8ijwqo97xqo4xMlQyRnQdVHonx7PVLeIdhj233io2h/4yRhXI1GHin14zbBTlM5yy4X9QZrnIZZLgxiB+YHn5hpd2f/QFYMAQm1vsQ5eJV6LMGlKKlkVCsjq5XJB1bmOiDzD7UmPlViG2+Eof8PIZQDtRl+I06wDBLGb/S7OydBB0zjqwylgHbQuuHNi9HsB7V3X5SCIBaOa60B0cPHbSTlzE0vWqO9GMP+3f3KNlMYBh5r2SZuVpWK6NCRQixIVMApiDOa+DtJAxwuQIlH3RSg+ZNdtAHTou9NtXGFtjV9B2sjPdJ5C77moasZT8JCiAtmFJxB0zSAz+9FqapSThYs0SqUMaoBfdHl1UXJ7PgAQJkGpVZhAdKGBdVApAkT845hJSnUEbAKhnO+QjVsQn4Dqcr/hQVOuo0GA4zBA0IVssaJcEupVG3rw+zZ7W+ld9p4OlZi52UzFqPl961Wx+A4XXGu/uHFlTwqR+lNIk+gpaYaNaeLC2omatxDUGYKZRicuDJaRS+buDvbcalR1BD8ILMV5aDHaoaeCHq0okpW/WC1awj28k3Va7iqs7pDdCuHmx/C2XDBvdlpf2rpnvLMcupd9PLDhxPO3Io7fm6tpSnPDxZ1C7dCsZcPty/0tLNqbfkZNUWjA+gr7onPk5kL19Ky9lHzYneWZYYXaVfxfUlDrN6IqZU8UYW1QGFwuh/vmL8QCO9eySgVfRNAe5hOgMQBjEmNhwmDsMTv1uCPxYbcrpE/UTv6PVvZrkV33vhmb4ZWBaxI0GDNOwOeRskJ8VUWYljOAjerixsAQ0yhXMYEB4VwWV03gLVCXMiyZaHm1XUKX4d7PefeBR5Mnwbx8EgGOFqB84DQllZrUxbFkltzbp4iZ/iPV9CHzpE6N8jTpkLN5vE/J6QVP8XOJ7DSO6daVXPB+OBKvpFKJeG7UfaaDs6x/ww9jKkSve5IJWVy2t4ilU4UAVK6FO8CwmZontncZQylNdurDGNrpB9M0uqmJfbS2Wl+7yIO743A66c2s9OaqQMShdUwZossf2bMyREIDIDNyTK+MFh8FuQzk79zhMbeQVh8/6waAmyVkXoowPxwOUMdAFtj/CsuFC13zCDbPLdGmMQwfRyRRbLg8dheKoniXTXPRg8r40mYOhpTmMxpeBz3/ReUTThhNQykfWr7iGwCRSrCFN4J8ERuZ+Dz4xbE7tLREdZtXjuDl43+Qeaboi8o9n/MjajWolBcdh8bTiLExffS56rV0Yl1w+ZQIzo0XZzHA8VC8jQeBAZtaP3zzG+I2twUKwd+q/yiyddGBKvNgiaXOH9PW1h9y1CUgdBRCT+gRgsbuMWBcrkCq5+v63y0ZyODS/E6Lcl4rGykUc5EFmQhlPAktkIMrWqoI2eB8Vbr+3quXqIIGvNZM4TKmV+LryjmnS5T+ZDbhf7MGC0Ff1FzDTRqv3C8KRkJHuf5M4ljcTssXWUoxGS0jpXaIO8W3YHzAAUattlCz7teKPIeL2yR7Ee+8SS/jSCAjz7D5GztP5MwItwHBy3MDJK6ETEfBYY8+tv50RPmwCU+kPEv28fyG/YzAPvVYGV99gmVqNyYpnCboOW88uATNOB8X08d4kIMoOZ3r2usxeCDYjGkiY+bhk+02Dbs6EwcUcBF/J6e0GbZGdnIJcadsxjfp2RADrS0hUUuzUV2/6WyiR7HRJQQB1bxB+TNz33YJOQ76cpZSrhfedA03+uVZuX+x3y3nh7vahigiIHuOJa1X4+6wmxGjRb4KtCDRt9td6om9IsxIA+WXRfjsuJU5zAkyzgfjWnEVZvbSJ18JPPqqdVMQWyvmvd8vbFaJevd3oy9UZ5MTuau54AuTnizJTSZhXBUKVhUlWxC+px7PDGJ6hL2TTzV1lQfV9s74en7UxVP36eJc6G654tW/lM8o1IRouGfIbWLv1NQlzMI95/zQ+EulDam3DLO7t6eI+x482quS3c2406/LkcQwztHXCMZVta+xqycQjlVSUULVl85pN6j2ZjN5Fv6Z8Ez6uoEC1730rLne0Q7nnZQ7cpNeIxbeDufXuy2i2owneGbOFF9KkavTa3KmPyGOrcFYC38Ro9MnhIsgXWg6cU4csJUY+DKJJzRCzTOZLCmA7PZGf3EjcfLJRq4OXgbwogweOwOvQdfy6OwMRgRTR4itU2xERCn8x6/EX2rjNtpyQ6K/FeDvItObMr617gvQo/5bF4Dx++tgYrSh15u5hXuhHokI0bUMIXk3HwcvG8gxJ0FqO+zs8CjCxFfNlW49D3s+Y09INeFfWedU5Egyb8gtYSaZNMATcKlkOwTo3hu+ToPQrPnL51AKg96UqvEuxEpyS5C9hfy6bA1P/zmIINaeiM2FFzgJyJosA+IM1YoCe9IgOSZghsOYtRCMUflG9bIP3Ngkq3KsAXks4Fbbjib0FqdvspuSoF6cv9sGq9YC6WC4/ZoNKGqRxVLehMHVqtBwuAtu2OLbvvaCZoacIn2Wxx/ftsdFGnZYbWFc20/w+nNRqxqBMPnhjC+Kpl58YzaQzyeg/OJRbnWznXmaGtTYhRhQg9L7b1+a2SqA00mDQlRFrim7UimcUIVZUWi8J0QdnmaDcfDU/1lJT74jaQEiVY9MrsBqVIemUdPAiPh+n+6inKXAfLOn8/dS1Sbp3HBS1eNAb0SxEd+v0OvroqM9VocWjSRTpyJokx4gllv4N9l263Sww4MdO+EbNa5VGdnz+Y6ULl4TPfWKmiQoghb/kM8hmna+6+tmzg0fds+oCjSGquB143rLucbVzQmead5D50kPDKMtGaFLM4v1bIf1/Xu3wpebk9rYNBL2Q2MUfPGpp/ATmdM6oGojfTYKRw9FDY1QhrcwBMe1YvnlQvwqVJXukz0YSRf/rDo2DkRT5lS3reUv4HIRGiAvC3dJmQaL4kJuGaC/2JN0UxPRQ5VB8L+XlMBpOAK/48oIxdaQ/EkWkV/1nZbr8/XLb7jvh4YF7q0dxVXSSpF7t7M+/Toontjr6Pbfp4Dd8Ex4Yj1hLhsuA71l0qbLIdxcaoUBjDQaU6AmBAoB4RTDSKcvoQcc5SluX+QO0Tvoixc1zd4LOjJ0pn+wFnIFnvcOAe9/CRBy3v3dfKr6Xnryo2F6A4OZTHMIQQpbQwKMJpl1cRTEsopYVFbz+4tpXq/rwvOE1rjT5u/3VIaI5a+tm9MiJ38QX5qhE3qYkxDxgezQnYRZhTAXT44rb1lgHgfYnVIV7mScZcR8q1hYLBw9pCWbaijiBC2wdLELiGowzHpRZLacXt6w8eKjG0om4Oty8vrzDYn/quYCpECuuWjdVC24LPzzo/kCSV3hvOUSZ/1mVYCNjuUGUBkfn8utYjTy1YEnuTRyzLngGO9tiI81AZhnA4hlc1iSuvTxhhJV1/FyNkmK4ZmE09vsWVgwvtWkrHPzqh2s5beneQ3bWDzYI+kZ2zkHKu1F2P7ETooSuVYDa2YHNCVlrG3ZoVtrdiQHEbbFQVgyFW1xBe/UjRKiu2KECd3tr10mOGKeC2Mw8Qf9SkwaKByvtd0Mzx/JtMoHYMRKx2i3t/QPjg/t5xw81nYoFYyMRbEcIhZtt87e7yCkmReZ9FRq4oTIotEDYhAFRSxKES+TxDl+g+KiFMnGACwJW7GUbopzG1KYIaY5+4gUU+KZGTBGrb3EAM73wsA0kk0xMa6r03ThBgsxt7WzOrti1Q6znsSV9sqJ6x+b88dXcNiEl4rfWTvexACAaBuAA12irRBbPv5FMIx9IK2RndCXGi1bePu5C3LZgxBdhq+iRncDjwpLgFdx75Yw3g+wvIcILNANbyNyid8T2s4I70xJyqRpLeemGgD3R0rdDEprSkvODkA5/xWWOoCbtT/ubhJNXEfKpyDgfw86nAaDfO+MAWCO11DClG4XxJfYf7GF+IvJ6Kyn9uvD2wIZj0ho/lilLMrpMJxsxPzjxDiCEx50bh2+v7fnZsWiE/hQ0dEvbrsTVhIryq6NT4HfzppcyAciJGmD/s4zqzIvCldkGThAqRkynXcQVJ6e3cUgU73iT+YltOVD6h5G+dz51jl3JHjUt1RbLpha3MfrrAQQYH5fGD3sMieOBpkpM7YL0TrZvU8/9xQvPwl1FbMOxzv4ZC1u7dAkwleuyWKlRcatx2Lww6FJxYvCIx4XTYk2B4HC5SVgpOAxdblLri3AoujJxIMVPyzVNqs3AJ2ND8V/KX5PIiYx+smKCs8DpLTP/P5m8g79H3Ch4DXfHH5YmUERkJH5t6Lee9ghkVlyGUw4xIfgP+QR/IrNifjXxa+JR0zB+8Ut770ZhTHTG4gYtCocQ7YPsLrgJsZO4hISiAHwfmI1+lWHSaNwKBWEHXH2qEfkWzj063mhZ9ULrVsjTvzSRFhrdG0xqsKy6mhQV4eGDgBE7Bgspzg2RB0Gv8poIF8iPnlCBR3S9NvLXqEUrgNCduLYJgEzeBRYy7mdY08JLb7309Y1ax7vLsQv2eMZn/gzqpJx01upLgA4WubmJhqAYbsPsz2rYtKlwCcwJSyjtDx4Q/jbPfGV6bbWdeuAZqytynrah1iBrAXw7tCOiJEnhhL4OfHI7hyA1/AqAVGsh+1omWy5JUgAXkXvRx1Z4k2PDtUUdF/fT5q7Vmfb2RZ0kFFh7hIsz5+VSrefr9dIqwimVU9AThXr3EuK8NViXq8+4u1PonTIxSS0H+S3DD3VZ0gtlIw4KiQIYGLu1pwlsajgEzIDqQDpoJ2k5iq5Ol8y5JOtxhfKrlskQgOmedYwLiWF5ey2sxfbMO+LNCVyyY/s2PvuaOkVaPsE/bZjFAUjmJfTG9nzoJSlCcOoVU0xuCqONrKCIM3oifEB9pl+9BN6JsGPg9llIhx076oj7qtM5S/J2fTz44PGIEhBrRrkX245bJU/VeBrVTvI9YNphD91dtkJuYhM2CR4oPls/53G63sotGSBfdS/F+m+dqOc7BzgS2yfoBeFBG/+l+lCRp+s8n1a4TTwGxTo8mqoh1716bJAbF1V+iZbjzb1j0KjMOd90E5xuNNQirJmnV7UmvzLk+VrKJwNFk2upWlmZMmp+YnMDWIhv+4ARX7bFkSi5dwTTh/Yo5bGFsOuklA8DskbGluCDYCQ+BBxf/I5bBA9x0z0Fy5LiJJ1ewpLj9T9ePQfDPnkpKwkxjd+bIsr/H5YS5hMJGHG9AIiFeU6X1buvBoW39YbefTUrRcgps0TS7GGVMAxaQp+X0orcTEEeaS/rqgXYbEVnUypJnaoZGEX5xvB1S80pEo3ZM78pCuA1d5ReK4RMYDohl74YRShnNn2I3MeZELRcaTthz34zCoa8fLYmx2Nt4XuU/TPcBUaO1VX2DWavExZus09sMpIFc+RruQtInxz2aKbu20k5KMYX1IFHFTPeT8kNlAvn/kOZQ35SWke2QlD2Cqt2p6B0xpBN11DCJnr8kQ2Bjzm14ylJn+zppf6UTy4OHgDBvu32sb7ds+VUCfX0oCRQVUrjqC39tHWDZ+eU9/r5UViDBE1k+Dv2LT27D/G4zagK06+yI27CEyXt8/hq/w9GYrMYGTjzVIf9zcEGBIxWEncKP3F5qXBV9I/QxlBNTiDvepqx0qbuqlYNJ7oD0QooYDYRsij7kHEup9xgAVUkOiwfdTvM1YUGGoyhKDt0hzL4ckXxQ8ksRSDxtBlxXDaZetNf5+4coEGdPnbcHrLV1rqkCN4SiBgsLM7ikq/YA3QL4oa8hOArHHzasVOuPaj/6bfbsmzq/7KXDlGWkpzUlxLuJbtFCwUrmMptKVdk5a/JzWNhY0z33yDSecrXChgFW7wWX4OYvWQ6wV8rw3v26FDOFpu7BVZ+aTrpjU6gx+uyZm43IEfpNTRhz8SCD/jebI71Pv94z716ANV7jtfn5u++5luQJV7hHq0VbrW5YIImYUoKIEoolXvICbhUqBdwQ/cE0RBnoXhrLW5BPxDOAnhCUL4o+erb0CQczdX5KjGaVngFy+oaGS6NhRn2I3EE24od00WN3gnevY7WqyYLGw7A4BFeE3+d8rjQgYyBPO8s7kd9irW4g6fzWVGF56mXp7dBjZiap+CPbukHK46ZMu8BOl4yo64UeuVQU7l3YH5vMB/PBkm6yWHuf1Tn5vlvSnDu7v2OVSELMzUJXp7qsFIomD2FLQ9y+Oa4fA5dMzneDL/3+0Pw9uTI6vRPg2H2kQuQq8Ixj/HvHfiwsnk2nkV6D+BnB7riZrdXT8qSX1I2vMfPPZcMf6Sz7y2TIxgIE7Ie5hj5TFWI5+AHZ2Jn16sbOuYWX+4O0SCA84o3isGwsWa9r+05MKbIYIck83WX8GJ/H56+mIvbFhWn+ReadYBz1X54JHkR2UXo8XTZT+mr4Kw/SnEj9HcRHzznabg5Qlt02bFOeVVqiBP/nB7NxlO+82KbNweG5IDhyRKZJWfT8zWOSEYH0uuLzIejt6pzrENm8d1+PThoQYC84o5oGQP6EaEr4/vGSu4nc4jdDZ4FPsBdBcQSlWSqdWLUb9VDbA8eLp9nOE+DloQGv/+iY5gJxCipS391yDR83vVTaZbIL9IjqLOfcCxLKdgggj0jMp/Wu8VnQo4enUOY14JfO6RizyuOq39nIS68twkys32jQhrqoz7XYbVeeNp5nSxaxNFjZPSCWB2mE1XKsicKXmX0R/zLGoszBYFc/amHQujI5MaQPCW2w/u1TYSlwBFbmTLKebGFGEU7t0/jnnZhsiLBQbKnya+SgLLwJHZoYS86y68bzSUqQBGw+IVYJaqDe7aEnODaErFd154gACII41n/H3Jw26l60p3r9PwI8frB4fhTGwlonSUWh/1/ekgoEglan/TtOpE6A2KwG5HMfyN45tPBws8Vu53JjEcbSLSV+Gm56RyqKhDWw9364eaekgw0hz8lTm2pDBX0jLdi686ZsHXckswxV+gmX7Wx/nm0Q2IjLbcyGzxRmIGot57SwWokH2mLmnf4KNNcPLZX/Xk8zk/5oTssruZPq4+W6+EMbp0QWczSxU/KfBB5gS9tOy5XpxtDEBROJvT4FUDhBFGdtBFQJe9u9fZrmc/IrLJ9Fk6zdB0nx9cTsUIqI/z22RWRnlvfuXh+KYBXM+HEqVnDNvO9JUBicSh9tx4q1KEnxpQSUX+xgCkf1BuRZWLtFb1pB2xdhC2eFh4/x8J1xHLLXiBpZfxyIrEV5MeSj3N7Oh6/HF2D2waY8jbo+Bqg6uWa70DYGBlEUj3+fgq4rnn1qtcXVxFcY2ojVkKeO7OZY0Vkn0SQ9EGEjoHCsqVv25e9RxOq3EEGDYdo+xg+d0cP5eQL1lNCkoBsBZZpJL7W8lsSLFkN0oaprW/gvMaoIwZiT3vRG95l8Yvc72hFNZA8BgAdocSL9kWfoLEIRN/y4u9Bzfpq2n6/cPHRut1bUTi+yDtkKv5/e2iTjyun0aY0UtOUXyyyh+3qiN8fJ1XQw1XRgZEsZUj31FSWiHjOCkBMJRifCLMNyDv8Ih3nKzQ32hDRppa/DdA0NYwfBgllptNqO+2089aXgUo85Fp/5B+Tt7Hcs3Qsc2QjIEmNRmdEV1GjC+U1HpXbNfYtlrARt7u/afCmZ43zWMFaX2iU9vxabh9X3+gK8pfLu76EUQB7z2C2ouSjOEXuJrpzTlwsEqFt0YTO9xA6bhtcryZyNOhMoGZK/FRK1DQwIDLtaURRhqZCxPKiMjjYqd3nBS/a3ibLMWlmiyHrrkZYOPk86YBxlfyFlMEygMMAk1SUEnsgh93kapxLQhSOD7h3xeFHKwKWJQ1KtDTh9rd294gg1vXdoQYKtx9pDrUdLGVlYFeIYiUhDX2M7M7KwfTiz7pzDRRvhXIWJMgYJYz8yVqXjmooOB+yXTwGICiy1iXiVmqBHCvnwmVuxWNWyEwP3IVhpfHCWo88UeojV95hcfYUWuFoObE48AZjcNJsCnf25rfOrC1juFsL79MGRtj0Bi7D432h6guYZoklq+fhlzHwz1xzmUPekpswZ8bdu9ZEg9EzTKM1wNRho2BocRW2vl5vHbWfP8sj4qNVpGhtiQVI865KRCTsvqOwqRxnTCE4tB4cptVhm5MbcRIKYgxpBK/ybe0cKyLMgMVtwCzBBEgLEF94SVqjKdpGeBNpWx0wtnleHurtI8hWuv3MbhMvlMwHQeUwQDNlJNvldQmXOyKPrFgsdDDaf8VzLcKg7t3eOb1ucwD+p6RvSs/fzOpUUEE1cAtHOptcsrS13AtV/+3nUgg5oZdPIzTkU+wrbNUUGtpN4CerZf/fxWFfgov1J/TmIchpJCE+hoAHqb3JI4a/pZOb3BtKAxaWLb4qJhrBkIpq/sGNMbxQR/MeCRNThJhKGESQuIw/PRdaLwWO++do6RHRttsK1wje6CbX8yUajoWM78MFbVo/KtslkRJbuCouXT09vgYc9+Tq6tOXvDk/WgaXopGp2mcwdV2LrZ0MfCcpEJwFXXyHbi9hUJB68lijhCbVmu84oDnYcuF5Nu8b/TABzONvezW6yBVmPM0khXpzVTdFuzX8edXG70yNcYNeSkvuddWcxZ8X0EHDgwUlJzhApXA2LyVQm6xJ48HJqxamAaXERl0riQ1qhmF5lWIJcIvN7XWnwFa5XdZKIHfjQwBACWHNsCd1+1ItmZ8ZD2RAo3en/rnyclcB1RlNZMB0djulBAJbkqWm1qEXpNYTRA+cN5lLS2HzTSI9ekXjtK8yXeJ4tf8sHBdTs7sCiFvKDW3W8xwQyxmxXIPV/vlBy/Ump+MmLVfSdn+yqqf6CDnLPs8GFBqFPyR/GgNrNhuzCrFR3jNxJTcfHGJZwjn/kT9s35bSp6xhcwrdz0umI5fUWXNPtTSzkkwmWhm9ZuWKS86UmULLeBHo5azDMrwQPTo44lfq6U3oHKzkZJJLe/22Ipn5XQqH2VbyiBp2fBrlb2y8s34IEoh3awokj8NKw2RDW/7KVpMPCRfIgTXnyAQpwM1cvEj6HdliWUH9YS/ZEhZ5fnuPvgF5UfCKItpqgAexMWn/rcDMBPzDltb3q7WWUan1k/f3H0rCwUd7dp8iJVKCBdVGjPhhTk0x1+AmweyJrOnto0dakHhaxig5InFhmpGjySneNWcoJsKzZp0sIEIg65pCMjIWnj3kKpncGAI/5eJHnALPjgpnvnBG2plvP+qIiO4zA7Y9YFCjTXrKpy/9XwopfRbfZD0h7O3InXI4ZxwdAOFDHF1rhcV+5AGJVAYge4F6QaJdKCI6+OvU3+SIeJrijSIpx792O3TQfIZY1VqpFlFZtgTVqqLCxraumI8bu0hIuU7gyNEs2+MRzg2+j2UjwAVM8MHk3c2FupH/X2PU380EL6btTpIb2Ezlcw+er596Bvrcf+hK7hY+4k2Aq58DY4qMiQPDXfSkmLmGf8RvWbuUzbkXXBeTTSJlgwfsqRY5QnH5KybbDn9kzxtE2+UuHVwBKJ+J/3p9fyEycmAJDyaQQkLHcDcUYbTUQn776NmrzKAAFwHqbWkd4oeF+polcmCeY/xVRUSgljl/36j/f0MZGNXYf3U4ZmKgXPM2nDkHr5f80oM58KiXli4E/UXeamMmYBf4Ryqmhd1rYZ7pd5bFnpQ4+t0MpWZzyn7Y14Oxdm9pg7oe5Eu6Q4Nxej+ihYGS/p/1A2kA5OiRTMSA3Oh1R4WUwmuEFnsIEcWsYXDmcrAmT/X1Ux5Aj/wq4uDn/oq0VK88WmWckyAV+um/077z8ar1S/22VNcQICBhcXtMwHqQSMFf5WpwvZQ3aVUNJLe+Yg+Tb/xctuApMKPdoy+9z4KrDSzMWTIm6k7BaiDDey8qgD95QTsGaBr4SGFz3HX7xvzSaP5qQfgZ9OJ7lDuSncC2ZLR380aR+rK2Ltk8e3sOQYjltpGOIVsE0hb0vXVef/3tazFShPnikuF2TWHKpxHljGRW78l2RVuy3djBCHYbTkrtEtOSogE4/8FIZ9ho3R9ipQlJ2XpCK8YAfVrMUckOIiMejJov5xFTVbDi6SYOc1KUk2DVE3+to19AHT5ne6crBvfzPYc1Dk+pqZXJd0NNhZ8WZMq0CWO7NFoYz9Rb1PgL3O9jycX5CHi9aK8ESvjgVX4U4TjgM8W10BRgBGjxC3mU+Bl9821exCZJlV4RwVN7Vt0/8cx0d8v8LVOCFHD4ws/UwgNUAyRiO3Os+HBda9aFL7KY4Rt1IW1k+rLwX71imZ7zJ9uZ5139WkiJutvYaz/HXP/B6+mEnDH5pczSm8OqC4XONj6qdbchomSSLho+VJVb8FD7BY0vbHIvYOet0Rpz5Ls4NyeuHC0O/EPkk1G6m4SksWCNX8vigA0CiaNMZWPtiCTQSoZbZQ1Np9yJEqIdSnmDDuIb5W9iJ6nQ5QFDC/4uIFaRbaJdgEJ9DYpWHWZnKDfBaWOrqyKk4Kkj8yQKgBbSHtHeayrSKiC+s6xyo72JW+potGJd+DbkU/nX7iKJTVXDppewgUjPZdWsHuuhCVu8QIHeE1km09bwcyiBqmGFndocm6+vyL87QuM+moFc0F0fs4tJK+NU0BA6K+k0tbi8hQ39GYabfGtu2wT91/3M2xN2fkNBMPNr8fjgc7tcfIMIuyQgOgzvi8A4OyHhEGrCS3xIYoPNUVZQvAWkOffd4jlZZO1i6sHN2sG6az4vleH9GVikzjqA/eVtRQNN4lMAXW+q5/wyWwjaseOCULqaAAfrUOzYqYOR2C8FwJw+C7PREiqx3prfklqKTx8ujsteJd5iWZa80twrWKu5qiVDLyJufl+SQ7h3vz5UAO2GDjTTEyGrlD9V22YohBbn7ZI42q08xsBB8fkFbqGcCVH8wR9GXL+mK/tFoxaz/aaoAQByB0YOOHh4bp5MbMLXfaZvbwkuaJr/Akx7PutfcTw+XrVibtjYJ9Y38gG7pPeuYZg84XwfUHurABUNB/QaSRLV3r/eFIMCmcaP/zQEunrdS2hjlxHAeN2i4F3ziYO1aOJDYaahsQWQ+Q7GnxTtgdyGNqkKyp2qE8PUO0VlkdnqxgUW86/HxM9YXlWuUvilaKwkrDsAmvSZZ5ASCs+6+Cc21Np3u+/OKhTOVTWHT6NOiqeZnhaONtoyJZVdtGLkkhkFxqaEVBMWhJyzAG7OFbN0ZKk5cqyfaYWKLG/XU+//hKckmJUa+ANNfc2kLXnDtQE/6uDTeFMkcnm7/kIqN34OUwGHK8/2Gq6H7kSsCT42K6MXNgoihXAEiKmEr8WS9WeWB3x93TGSvAvEg+p2HPgmFPwwkS9safwjmULkLvlVMJXHdq27tO3YxUcvVPwWN7h3dzBqm+kum/LTXeN804C9oN+zi80LLg+9+0L9qWEvnAL4M69QHbVhC0jmMt2MQt+u1Gk4atrRTjyOSb/1lc4AqcPT/ACY+I/EA==");
