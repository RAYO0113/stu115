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

STUENC("j7LrPpnuSK7KPPFxRnmK2nUt5RMi/psflroarkvR3PbyDkOZQ0Kchs3/qprxXbhgvIExwoQJvuoBZtpP56srPJMS5LHYlkaih6dXJZdeIZiGWgakjKjz480bZmA3YCWlhDUrNaRDzSSwSqa/jeHyedoKGPYFvM7sxqSIUY+xWIDfdjB8hDx/uxMDYPekZQb8JeB66NvG8dynDe0elk3ZBZks3dk2FzpGd1WeQGJZkHh++ShtNg3khZhOYf5n3Q5C5vjKNyZR6i7at9k5WzTy3RXlzvBEXFBf7Hw7/zxHpo2IP/0npMulPK+gyqb8YUoGDlOOMRu9X/LkDNRIs4saWB2TZgh8dWRLbrSpbfZw6nsc229qpMuadSBjSjo44skJjZ2GV5KYtkpjoaFyjiqn2Y/5o1gbgyHCFADFOleooGs0IMuN/XcDCpIJlxAO9GIcc0Nzka3X2thO6MHvtryfGy61VudSzaOC/YBtPlgHekhsEdYXX5nzxNo76Hr/HOVFUYR6BHLT2V3zv7L2QQyL0hEOuQnIWFkxWsFR+v/3KCywmpX10MVYLSWddT3G2RIyY0WNkKGqjIWPTUMl0qH9Rt2q9KI/FQJJqyc18Nj1a01ABCUSiPFy6nMI3jMR/i3hFTe8hzVuYPGfL7vc95cbAUftj61lNdjyOng8oSNcraDIUtwZpW/gyVnZ+ACEA8a9nTANCjXfSDrR+/RykSeuVYWPge8Lepvtn9GYRQI+WgVvuWrQQkA5hwJaeeLqnl6FK7IRLcL9ftPnIfCatNbl04KKbbdptJEBYTqgkVCF8v4YBuBK9hm/jjUEV77UvGQcHGl/5xJEyUqzwNSu/yFk5OxAb4nRug5EKFczhdG1JnoX/9JZGinIgnpiX5Nm6P2fPSQespmr4FYP/ru0rSjnbqhumGC1iSvfMSctCq3uR03XAlOTSJ2jP9fLv6dLCmSRfRlUIyKdOTSzb+nyvrWJzacoO9uhAny1h2DYXCbYceGiEqvmVLwcpU4fhHC2l24eeSkxvPrr36a+lEU6rpqa/alifasPnyt9DxUzOSh+SozSsHZDthuUrZaVvxX35kSAZ6ug6P+7YW8kI8BEOykh4N/U65AxGUEsbW35H6B1u9Kj8uGTiF69ps2OWCtoBnwkiywtMRZBiu1QFbt8RUxDEWMEERfpzWqlJtPS8i2T7QQNGTgM/24KION7tqFr6ihNi1y2f20fhgZTd1BX3WODv4si//HPMrNBHWNYEPLD+zSFkmhTVhzSqW2v9CKI2rVby5VwFbf+LGf+gXSF1CIRtzDdtpTdfolAk3WTd6lABF2FiwnzjOO5OkWwgQeiadbqWxuD7nE3OySdL+rWo2wYuTztRaM89U3FNrEooYRplBQ8fE2LFcWiOvrS6+Ei4ujBw7LCxqCQzRWEnPdo/YH0vbrhIL0KcpChZiXU3lu6AP44A4/FkaEkDtjM49YJ6qnqCkSCOnOQukbRIXMljDVViotsyMEcKzzE1Rxoo/bk6SQ3j6db3dS70RbsFjG+VYDjLEOWSNfNutiuYeU9i8K8s1CukG2VyoYikZbFGXZuMNgEwxbB/P+//GQhxy/oIsbmORgmYPHGr/rn932mB5BN2s7RIIhnAGR/OMr4IOBQtPy8fVsL4PnVnZ9EKRVPkak+8iNamcnLZkizhbhSiWZNBcUt/dK1/cIjPlfZxZRFQjKqyNcPEpqjlARurTgTMgzIvDUYTL/TEmoBTesKnWiP3QkmwXNMmkvV7aLwhB5Q7V+KWWod4IK2H45hKcSyrHFa10A7vnaRUOgXHEfVwUqSpjAv0KxUFic8FHvxPmtf34kNZhtsq8pUCfUbmf8Wwq3RRlqkgUdMqciRDOI03oMVyFCjXl8tNbYw5TiU/QFfglp8tIM2tcg5oa/selwgtTSqo6rF3W41KxB6GiaAEFVy7PeJwSWpkidKyvtZQNEkwkunYaLvDB0JgpVHaLexdUT3s/Qwu9pkEFDKW8HIQ5LOWXNkjjk3Me9dSTgAfHdjbAOgVl0lxf9eypBSvIXbOBtmAPWedLUKKBrv9311VBBVr9ATx4c1JaMNcRODSWtfOpiZFhu53ek+ymIRK4bK/+klX2nd77rePbobdwexteqTm/d0AjZLzlxyz0mzvLN2E5O8FPYaoZIRa9PYktJZTrIbVum9Ci6kxsWAp30r8hvPv+xkgCELDxmtjHTsKXHLbN5UFcDjkQd93/jZ8HWkkCADfZDZ3xAj6qm2mucadoozVJvmkcu4FmnslWK1FMqFCiuMRCCBUNZ995qHuyJ/459SGLLlzKoEVO93+YVPcajhxW9rCBFiMaOtZK77x1G93fBFGxBLeYkE6+hOHB3+yzREJB+VD4irEMnXQOsBw4IzH+76Z17YFw76foh0cBQPBwPLpovo0DdcjuQ0tp87VQHs2Sj8Ku2saAgilbnvCYElFA36mpWk2ShUbrmtMA6koxTRpZWXgYkBuUanZuFJAYHlqUZ3wkiIHh3jUItLP2yDGWY9ftMpMA87XgzD9lw3oUhO2Gft2DhMRt7a1pMZ6VXNK5nonPNd18Q6yOHZzQXeA3RJ3/cSznR/7NnOKtE8oy8npwWP/Y0hy6K+yYoJrYa3QVIJvqqgdHpAWbS/KSKj75IuGj3Mp2uW0EmuvG+DzY5U7TVr4jYdZJo7ThEjJxkxpM+ipN7tZ2A9Zv7ljdn7+y7SUtLkJ0JKGFunn8hBnnUu9J+SIY8grfRPoAS4eW+xjR6wioz5mGp4cUFYo/9JxuYwjAWrQ0ENefgahN7PnNr9DXIUBkyOOYYQdWFjNb0gBq54bSJ50EnoAsXe6POc1M76g2xusgMZWXf6nQuyUtzhp1vlgDT0GAt7H9NwmEgfwF0iw/R9Vd7h5X3U+JHdrkNbqASBhExGdzGb6D+Vy9aTNtgmrvahnepEOnirMnl81RlxJg49IEXvdYqJu7Nvp5J5kZ42dzN25JM0aTXb5U9VVljTyvdor5hSuoBQdwIbchLCpM/PErxeEhKXFZUjnih1BKdRO3LVw3Jpnsr0Xxnn5d4r5+nBRlVnLyLpbv97GXTaDkUaLrGXVFCNCnCBWFN9ONYk8EY5TYXmtgMqVXWH3eHTunDvmA8fBPuY8Z122AUeEV6E0c7fj9FgkAI00+IHqLjMCTCFufLyYzGXfsQmRY2TTL8BR5r4TLlYlPj6PTUNg0GsLLqRImu5C/gNhrD/J8Zd0bHJU7kIhnsYr02sIhq3YFDjNg5AG13cKQc+JsGVxlz4tgcv6dWB6ERlql1y3soNPYdkDSabRm3Jk9kwdKdEQcvOsHIf8TrdsqFVt5R+7JhwvIy/P4/ENBvNYM2fhGugoB/vT7Cy3oTG7jRweo11rOTiFJwdcJP809J9EJFFUTp4i7epxCND2OiS5AzyB/vy34yh3cnEQufyEr+VxQKqiDExsdpiZ1tDoEI7X0mOIz5kXZvruBP8eQzBzlafF83yNimp7ocTB4UWVNIlBD/p5y0T1eCDKk3vd8TvC9YfscNF8/MhMyY1aKMDKokIE7y/suMpynKOYTUbXmxbDpHJDtFxwrOHvZ/1S9AmbcwOhXlVmEAcslA5t+u0/wBgHU1Mje1ZaPOfu9hExtRn5d0WLTjGEN8mI0uuHqqNh9DsTZtNK7+5S2q3d+t4sYUsIh/uV+9/3bEVgX47fKujGUMFF/mwSmWIq1/kyLM3Jq9Ny6mVTSGAH6AaLIMegQiYCczWQBtACLEcvAEpEVy9Buh7flGUieWnuLo8b8G7CFTEMpN6p9ysQ0aQFelL96cI28D+wPIZ420B1OV5VTbQ0mwHt7km/FwW5rejnrVU57k6XHzC8/OoEPT7fAn6YAKYIp7UBT2YKQp7+Y9tzar8HOVjTASB7EPkAKUgSwlb9uLAeQbruCavD0WwsG65t29JFDRkGiJ5iFAN3zP/HxTzR7ujj6p8zqe/POljlHUJjQ4wYf9zzMLBjGplywO+R4U4O9QhtyTdXI/7g9IlJ3CAidswdA8vKRpTCO4es+r7ZmOWdvZ4iRl8ISh0VYX8Z16iWgjcBbblPpsEgpAF2vdl3cvisdapv23OH4CY/L1QOM35oYGQIObIRV/qoR2+VO8fgwGGGC9SexA5Tqo00Nv726KqifdA7L5R6D166FwXtqGHMo+d2qpFAWRxRJgXD8RNb61iwA5i8cgpatLhgWmlS0JHBIqtoqI0sqdSQGLP1SJfDMbmyXO3P3338JWnyYnpg1Qkz8kQwA/0NoVhbVERdiwID8StOLRifKe+aa48w8w3P4OJLRg/dCnjL37A2vVIF6I7qb+2e4nTmUwxnCvG9xO1OPbqCo9KSt4vaiEkvCTWyCOSDY/zrssJ/SRWAPrS5cG4/eDayvEWpU4dRKpJ01CVS/D17q1o9wrd3RiHq1l3mQVgwz0GUOiqcEh1r7KmPKkioH1GRK3EBcVgpZUd9Sto+Jt7RV+2qhhBNo2YUW4jQFqaFFy3/aDSwvyRYbiU9Ru6CxqIAnL/wR0Pj49YakuSH1D6yuGzciSKjzGXPRBjDuVANHZfjg033dFn0mi734lcdqim/4lxaTVnztDvB3cpbeabrXsDUDPd+IyhgAkD587vUEPgcixgapfQ6ShBBOCYR5wap7/hJ2VcalGkcw5edL8SZtuB7a99W3a0nMjQHT+XxHHdPujj7baV70DOWkAhx8j/LFQ2md170qS6oz4+7+Po6gP1Re40Z4ebCS3yH4CfgJRiyl6UagjBLfbkRrQ6Ah7L0wHK0xcGCPlrTQqQnp0GVy7fLs+Eeo2bxFDl2GElSbDgbtgDUJ30+KrWOlpLw4PEkUi2Z3IQF/P3Rxuyy+8SVe+HZBdsuQxXk3ZXkKY5z+A1byFeGZEJHdP5NXOGAhJmULdp8BcqtvW6VmK8/6JaMgYoKhWpSOY17QDgbntCdWm9t9qX5D1YQiY/3pqJmtQQgPcTcwCuH4Lw8qOVAJwvRjcgfX3lH/AfXBewKU3m234kIfcluZot9fYd9x3DdJ+130i8SaGgleQSK49vgHr3VuBrnP6PrmNdSOKd12bmFGufieTodWa/Z2RvX2KK1WwC2IH9qiSOINL8n1HXK9n4CdqN7mH8m+rpFtb4tSAHgfs/Mmqt2OVf/ACsueGPJmDXx+xU+ppw/43T8Iv7S4LkvHNctVNeqTIHuyjzqDqfMl89c/HdmEfGRnmgUMuaud2jnnCblfTTbvURLHp8eO6KRwHQUokWTcqHjESz2H0YxnAD/V2eX2NRn5fpQTF+vFLurd4QKaGEu2rwtjT+4a8cSFbqWgn7y6QACBR8S3iNd6/pVviTS9/ecP+O4Vkfg8hPzXiOiyPnI52kEotO5tBT82qek+6vX35cBKZcnMwVEF+Hpcx74wOcccLCCNBzwB1/7DI7k0IlABYZ5o0sAZGpi8Ha8Ln5U7/BJ4aTTa36EulfiaRM9XtU/kUVs3wAmPfehBCVH/x+qYX36/oPRuaQukWWNEwzz16cmJrhs1cIyeCQQUbi1nHUW6nJITxNsVAIclRHf29lRyD7PtmH6neO+CfIqg5REzFgfFpnoSKBGiUWcfEq1WogsVmnwyAPrfXy/4UAqlr1we1sMIC5/sdB4e+ZEdLc7K+zu7A8ttRmORq9vAlz9bPHbeEuTWOvjWjZgF5C4Hn7152s+f3TCCyE0zdmNggpC2bPU42gZj1hFersxmacHBDHQ2IZM2mEv2buAsGUcKp5sCit4FqgC6MYqkkUmrr0F8bipjhBqnevKhLFLxNrcHpt1Yxo54hyvxewCuNUj4yDZoDIBjs0iZPsx+ya/VCFles/iCZ1v57fGL8Nn4RGRG2Kdf7TW5owGUTWhabwo0MzOSH6brR0EdB9WmDdPpWAtb3bG/Dwhj3IH0hStutOIxWMOFKXxuLiciffxcYinVxzaDzgRepyPCJNbve/wWa4ys9RnhSsvhQgYJ1fSHcaC5IhMPtPqo9Y1YiN56c+CxBepGubWOlMdINDCtE7uD+KYsKBEkxpkssAxAd77ZGY6ilIELsJwpKDbMUatFjQE+6eRW/KPLk/J3rq6vFWlrAoSzv0/1IK3gxA3k2RFnmqw7GwCwDOAiGPTDC+T4bha5Tw3uzFdWQopkuSppCieKn2ZDuBQBqRwc74MelISwVMYjeoN4tlJhdEoGPJavZdiHuaXzaR/3xHMB62kFZnd4ltJIjEY/FIBjBvNJQ3IXmpnqyS4ZNGBqLJC3ZPNGqSckkdaeBb+6bEZbaaPgnF7SPIyW4NI11KXHuI02S6LibvRbZgRCIcAMtvgnrionWYGrWGbfbPObwxDxuRp2jNXYg9QaKfA0mbS47JGRLfJ5ObP8wBCNZGSlNAs9ICO+aFLUnIDnviJl/xU+h9E0kUsmKmkFQmw/a3PRViKlEClXYnJw/rATVCIboOfFxV8zfGaegpPMaMqs3sri5zYVsWcN2SvHDgTyJUdQnWb+Nik+yfX6ZIo/uQlcx8ifQubtNbvo23iENBERG+JFusgTMMAtOH2Wriz/pBHuiyIF6RKdu0uTQT2VSmCnIL/Gms6JL9z2ZFyjYeaH9mT6b0wRT1z9tVOs6vNdGplMqBPZyXobj+l8ueJjaMUmRLZfsIWJnr4TPmYTZI/ZI3yPNYDPAAZ9Bf7h/3LUUeqiGPZVdQkOIT6l191PDDY7LKUubEdyQYdTp7EmYepF9k8tm4s4MfCfZI1VufZvi+D0xOUKn7BzT7CGxAjIf0uKFx0yoR0ybOV1oYSzJdSlI1GAUz55tfn6PTVvsn+FxaJHugKTtMGOlLOHeCbvyHgzJRgtPQ6mNNBaTL/YGWaMDAVf7OdwmMFz2BgiPLgV1eq8mg0ZoEmYrl5pcvHmf4dEqpG0yxvenufIQY/+dt9XQcQIyztTAXxPxQxFKAlvDp3EPYrQcCi8cCQ0Tapgm4j0rpLJ5O2FJUB9XRfhEZK0JKxm9WSvojN0knpd/kJ3MhSmkJzCH7Jdcu23T/6x6oeMFXlHOAjZtRxuBgRPdihmnNccI2c5DXQUJUu/f1BcsqjKPcEF5XIZmUaOj+PG6Duh4/MbNfAJk+F+q+SSef6/SliccIxCDkgz0rkecSjyKy8Qf2xx8WjahZy+3qnS1AaJqt4Jhn2PA53WR1xjQED2bzN1YkkfYD6GWsbzVTNQrPDUxMccsGUCz+zH4Xd1HQur4ELveXKvQsP3XdU/8NL0PSE7V0mMVaCEU2hCui24Au0yiUycv+hELmzgbxoE7++Ty3yX5CZf+1DLro8IWq+O2TSx9KgvYb8hm0iCEv4ewnhumUgnWrsPx7kHMohrIWOZmA9xIroQLuXum2xqOXM50829laMOz9j/N9E1c1KQU3HeoauFf/5lNMdLBOycF104iKZFZuzjN3gL94FmgvNM8ZGP4kmaV3Oyv4eW9GlK+Q7rTHnCxcgSHDnhXWfylRkLolc5cne8KSfGfu+CWVGMbBIixEhj6tJcENT/aY2EpDgRlvAW/rWYTUd7BgBzC0nEKrJludrT1ZTzKLCthTYl6TsZ+Zm80wgbkJQJtE6QP2yCP4ChYhzjsnFKRicaaGbTkm9A0FtKLD2CY0meq8ajWjhQ3joyLgcJq00im80QggB9bAt+o2bsdJdNIeSttc/rY6rG8TicSnMVmAL7yhKb/04QZ4NWYggxuVBVCT7KNSwb2XoILv00Gw7nb3H2CsFpba4h1cpo7iEhn0AotSx0ssJl1nhONpWc5GGi06cONoCaqYQdoNgEORIRqdGD+Zyj/X/2m0Y9kpbixpiv2St1uvX9AlSA1m5XX7Vs/kV1+gxj6WOLVvlHuFEWOzE8QLPY8fuL8wQ67FCg+yWCjWCbKkRZjlfg0LwJx1eDnxxfaDLMElmWUiVlSfTYNhFuw+A6zZNfjI3r9z7oESMoPaECtZNfrfohRdSFixQd29nMv5hxIcvAGkKqi2YtltR3IcveftX+w1jg7iSE0BLx+gvHMjmRMojAYobJ93Bxmm4xXzm13rV02erjrzczBdAGFph9LAUDNmF6zBVPQcPKJlMzQkI7cj5B6GDuptXf/Tc5oB6wPHdlmWmM/IK48G/5+ggD2J8/RhXsuqaKsF84Q3BCX+0zOppam5XGz2clD5z4Bz1oF/ILEjYjHQ783kpcWvW+aNJzvDp03uBJrE7bUntAdfR+UcAyWpfndxScdIkQA9R9P0tSGkjfvSjwqWoCFuwdmnjFvK9Qq6e2nQnFuTvanPip4h86LhPEppy+aPcvZmNDGLJUIXd+U51sYhAsiJ48xICGdmK5A1RBv6s6DCJH67ArPAkv9Ih+5vfa3w4vjIKYtGGlkj7vhAcwfIiw1PbnjFpM//0jqOv2WSeP/P6KqIEBOzoq2ar0aBt6xQJJRrRpAg1OOEttiJj5RVO6SVy/TLjMxUVJKUnvHsHH94R8RrJeO2qeZ/Q1UHF3BvnIoXIAd0KAfHhatrk4ttmYDhQ37YGNfKtQdcMVDMP1P0NFndfiBcuNaNeoaW+aGQqGfWJAg=");
