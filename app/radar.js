/* 能力圖（2026-12-24）：「我的 → 能力圖」。資料 A = { me: [[做過幾題, 答對幾題] ×6], avg: [班平均答對率或 null ×6] }，順序同 AX。
   每題只算最近一次作答；同一軸做不到 MIN 題＝資料不足，不畫點、不連線。軸的定義見教學系統《學生成績與能力系統_規劃書》。 */
(function () {
  var AX = ['字音字形', '字詞與語句', '文言閱讀', '白話閱讀', '修辭與寫作手法', '國學與文化常識'], MIN = 5;
  var CX = 180, CY = 150, R = 98;
  function pt(i, v) { var a = -Math.PI / 2 + i * Math.PI / 3; return [CX + Math.cos(a) * R * v / 100, CY + Math.sin(a) * R * v / 100]; }
  function f(p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }
  /* 相鄰兩軸都有資料才連線；六軸都有才填色 */
  function shape(vals, cls) {
    var full = vals.every(function (v) { return v != null; });
    if (full) return '<polygon class="' + cls + '" points="' + vals.map(function (v, i) { return f(pt(i, v)); }).join(' ') + '"/>';
    return vals.map(function (v, i) {
      var j = (i + 1) % 6; if (v == null || vals[j] == null) return '';
      var a = pt(i, v), b = pt(j, vals[j]);
      return '<line class="' + cls + '" x1="' + a[0].toFixed(1) + '" y1="' + a[1].toFixed(1) + '" x2="' + b[0].toFixed(1) + '" y2="' + b[1].toFixed(1) + '"/>';
    }).join('');
  }
  /* 後台 meAbl（gr-36）的回傳 → A。mine { 課: { 'q|來源|題號': 1／0 } }、cls { 課: { 同上: [人數, 答對人數] } } 或 null；對照表 STU_ABL（data/abl.js）沒有的題目不算 */
  window.STU_RADAR_CALC = function (r) {
    var M = window.STU_ABL || {}, me = AX.map(function () { return [0, 0]; }), al = AX.map(function () { return [0, 0]; });
    function each(o, fn) { Object.keys(o || {}).forEach(function (les) { Object.keys(o[les]).forEach(function (id) { var a = M[les] && M[les][id.slice(2)]; if (a) fn(a - 1, o[les][id]); }); }); }
    each(r.mine, function (a, v) { me[a][0]++; me[a][1] += v ? 1 : 0; });
    each(r.cls, function (a, v) { al[a][0] += v[0]; al[a][1] += v[1]; });
    return { me: me, avg: al.map(function (x) { return x[0] >= 20 ? x[1] / x[0] * 100 : null; }) };   /* 全班合計不到 20 次作答不畫班平均 */
  };
  window.STU_RADAR = function (A) {
    var me = (A && A.me) || [], tot = me.reduce(function (s, x) { return s + (x[0] || 0); }, 0);
    if (!tot) return '<div class="cd"><div class="empty"><i class="ti ti-chart-radar"></i>還沒有刷題紀錄。<br>到「練習」刷幾題，就會出現能力圖。</div></div>';
    var val = AX.map(function (_, i) { var x = me[i] || [0, 0]; return x[0] >= MIN ? Math.round(x[1] / x[0] * 100) : null; });
    var avg = AX.map(function (_, i) { var v = A.avg && A.avg[i]; return v == null ? null : Math.round(v); });
    var hasAvg = avg.some(function (v) { return v != null; });
    var g = [25, 50, 75, 100].map(function (v) { return '<polygon class="rg" points="' + AX.map(function (_, i) { return f(pt(i, v)); }).join(' ') + '"/>'; }).join('') +
      AX.map(function (_, i) { var p = pt(i, 100); return '<line class="rg" x1="' + CX + '" y1="' + CY + '" x2="' + p[0].toFixed(1) + '" y2="' + p[1].toFixed(1) + '"/>'; }).join('');
    var lb = AX.map(function (n, i) {
      var p = pt(i, 114), an = i % 3 === 0 ? 'middle' : i < 3 ? 'start' : 'end', y = i === 0 ? p[1] - 12 : i === 3 ? p[1] + 8 : p[1];
      var t = n.length > 5 ? [n.slice(0, 3), n.slice(3)] : [n];   /* 長名稱分兩行，窄手機才放得下 */
      if (i % 3 === 0) t = [n];
      return '<text class="rl" text-anchor="' + an + '" x="' + p[0].toFixed(1) + '" y="' + y.toFixed(1) + '">' + t.map(function (s, k) { return '<tspan x="' + p[0].toFixed(1) + '" dy="' + (k ? 17 : 0) + '">' + s + '</tspan>'; }).join('') +
        '<tspan class="rv" x="' + p[0].toFixed(1) + '" dy="17">' + (val[i] == null ? '資料不足' : val[i] + '%') + '</tspan></text>';
    }).join('');
    var dots = val.map(function (v, i) { if (v == null) return ''; var p = pt(i, v); return '<circle class="rd" cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="4.5"/>'; }).join('');
    var rows = AX.map(function (n, i) {
      var x = me[i] || [0, 0], v = val[i];
      return '<div class="sc"><div class="tx"><b>' + n + '</b><span>' + (v == null ? '做過 ' + x[0] + ' 題，再做 ' + (MIN - x[0]) + ' 題就會顯示' : '做過 ' + x[0] + ' 題，答對 ' + x[1] + ' 題') + '</span>' +
        '<div class="bar"><i style="width:' + (v || 0) + '%"></i>' + (avg[i] == null ? '' : '<em style="left:' + avg[i] + '%"></em>') + '</div></div>' +
        '<div class="num"><b>' + (v == null ? '—' : v + '<small>%</small>') + '</b><span>' + (avg[i] == null ? '' : '班平均 ' + avg[i] + '%') + '</span></div></div>';
    }).join('');
    return '<div class="cd radar"><svg viewBox="0 0 360 312" role="img" aria-label="' + AX.map(function (n, i) { return n + (val[i] == null ? '資料不足' : val[i] + '%'); }).join('，') + '">' +
      g + (hasAvg ? shape(avg, 'ra') : '') + shape(val, 'rm') + dots + lb + '</svg>' +
      '<div class="rk"><span><i class="m"></i>你</span>' + (hasAvg ? '<span><i class="a"></i>班平均</span>' : '') + '</div></div>' +
      '<div class="cd">' + rows + '</div>' +
      '<p class="note">只算課內題庫的選擇題，注釋題不算在內。每題看最近一次的對錯，錯過的題目練到會，圖就會變大。</p>';
  };
})();
