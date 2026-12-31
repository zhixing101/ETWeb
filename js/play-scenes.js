/**
 * js/play-scenes.js — 模拟游学行程的手绘画面(canvas,960×540 的坐标)
 *  PlayScenes.draw(ctx, { scene, label, mins, china, t, prog, still, px })  画一帧
 *    mins 当地几点(0–1440),决定天色;china 在成都还是东京(日出日落不同);t 秒;prog 这一段走了多少;px 清晰度倍数
 *  手绘感:每条线画两遍并带一点抖动,涂色故意错开几个像素;同一画面准备 3 张,轮流显示,看起来像翻页动画。
 *  加新画面:在 S 里加一个函数,返回 { bg 背景, fg 前景, people 人物站位, live 会动的部分 }。
 */
(function () {
  var W = 960, H = 540, G = 452, INK = '#2b3a4a';
  var C = { red: '#ef7f6d', yellow: '#fbd062', green: '#8cc98a', blue: '#86bfe6', orange: '#f6a95b', purple: '#b7a0dc', grey: '#d5dbe1', white: '#ffffff', brown: '#c99a6b', wood: '#e8c79a', dark: '#5b6878', pink: '#f6c1cf' };

  // ---------- 画笔 ----------
  function Pen(g, seed) {
    var s = seed * 7919 + 13;
    function rnd() { s = (s * 16807) % 2147483647; return s / 2147483647; }
    function j(n) { return (rnd() - .5) * 2 * n; }
    function shake(p, n) { return p.map(function (q) { return [q[0] + j(n), q[1] + j(n)]; }); }
    function path(p, closed) {   // 过所有点的平滑曲线
      var n = p.length, at = function (i) { return closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]; };
      g.beginPath(); g.moveTo(p[0][0], p[0][1]);
      for (var i = 0; i < (closed ? n : n - 1); i++) {
        var a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
        g.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]);
      }
    }
    function ink(o) { g.strokeStyle = o.c || INK; g.lineWidth = o.w || 2.6; g.lineCap = g.lineJoin = 'round'; g.setLineDash(o.dash || []); g.stroke(); g.setLineDash([]); }
    function paint(col) { g.save(); g.translate(4, 3); g.globalAlpha *= .9; g.fillStyle = col; g.fill(); g.restore(); }
    var P = {
      g: g, rnd: rnd,
      line: function (x1, y1, x2, y2, o) {
        o = o || {};
        for (var k = 0; k < (o.once || o.dash ? 1 : 2); k++) { path(shake([[x1, y1], [(x1 + x2) / 2 + j(1.6), (y1 + y2) / 2 + j(1.6)], [x2, y2]], 1.2)); ink(o); }
        return P;
      },
      curve: function (p, o) {
        o = o || {};
        if (o.fill) { path(shake(p, .8), o.closed); paint(o.fill); }
        if (o.w !== 0) for (var k = 0; k < (o.once || o.dash ? 1 : 2); k++) { path(shake(p, 1.1), o.closed); ink(o); }
        return P;
      },
      poly: function (p, o) {
        o = o || {};
        if (o.fill) { var q = shake(p, 1); g.beginPath(); q.forEach(function (a, i) { g[i ? 'lineTo' : 'moveTo'](a[0], a[1]); }); g.closePath(); paint(o.fill); }
        if (o.w !== 0) p.forEach(function (a, i) { var b = p[(i + 1) % p.length]; P.line(a[0], a[1], b[0], b[1], o); });
        return P;
      },
      rect: function (x, y, w, h, o) { return P.poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], o); },
      oval: function (x, y, rx, ry, o) {
        var p = [], n = 10, t = rnd() * 6; for (var i = 0; i < n; i++) p.push([x + Math.cos(t + i / n * 6.283) * rx, y + Math.sin(t + i / n * 6.283) * ry]);
        o = o || {}; var q = {}; for (var k in o) q[k] = o[k]; q.closed = true; return P.curve(p, q);
      },
      dot: function (x, y, r, c) { g.beginPath(); g.arc(x + j(.4), y + j(.4), r || 3, 0, 7); g.fillStyle = c || INK; g.fill(); return P; },
      face: function (x, y, s) { s = s || 1; P.dot(x - 9 * s, y, 2.8 * s).dot(x + 9 * s, y, 2.8 * s); return P.curve([[x - 7 * s, y + 8 * s], [x, y + 13 * s], [x + 7 * s, y + 8 * s]], { once: 1, w: 2.2 }); },
      text: function (s, x, y, size, c, font) { g.fillStyle = c || INK; g.font = '700 ' + (size || 22) + 'px ' + (font || '"PingFang SC","Hiragino Sans","Microsoft YaHei","Noto Sans SC",sans-serif'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y); return P; },
      sign: function (s, x, y, col, size) { size = size || 24; var w = Math.max(70, s.length * size + 34); return P.rect(x - w / 2, y - size * .9, w, size * 1.8, { fill: col || C.white }).text(s, x + 2, y + 3, size); },
      tint: function (c) { g.fillStyle = c; g.fillRect(0, 0, W, H); for (var y = 40; y < H; y += 40) { g.fillStyle = 'rgba(43,58,74,.045)'; g.fillRect(0, y, W, 1.5); } return P; },
      tree: function (x, y, s, col) { return P.line(x, y, x, y - 50 * s, { w: 5 * s }).oval(x, y - 78 * s, 30 * s, 36 * s, { fill: col || C.green }); },
      lamp: function (x, y, r) { return P.line(x, 0, x, y).curve([[x - r, y + r * .7], [x - r * .6, y], [x + r * .6, y], [x + r, y + r * .7]], { fill: C.yellow }).line(x - r, y + r * .7, x + r, y + r * .7); }
    };
    return P;
  }

  // ---------- 天色 ----------
  function mix(a, b, k) { var h = function (s, i) { return parseInt(s.substr(i, 2), 16); }; return '#' + [1, 3, 5].map(function (i) { return ('0' + Math.round(h(a, i) + (h(b, i) - h(a, i)) * k).toString(16)).slice(-2); }).join(''); }
  var SKY = { night: ['#4b5d8c', '#8b93bd'], dawn: ['#a9c5e8', '#fbd9c0'], day: ['#cfe6f8', '#f3f9fd'], dusk: ['#9fa8d8', '#f9bd93'] };
  function sky(m, china) {
    var up = china ? 470 : 392, down = china ? 1120 : 1032;   // 二月上旬:东京 06:32–17:12,成都 07:50–18:40
    var K = [[0, 'night'], [up - 50, 'night'], [up, 'dawn'], [up + 70, 'day'], [down - 70, 'day'], [down, 'dusk'], [down + 45, 'night'], [1441, 'night']], i = 0;
    while (m >= K[i + 1][0]) i++;
    var k = (m - K[i][0]) / (K[i + 1][0] - K[i][0]), a = SKY[K[i][1]], b = SKY[K[i + 1][1]], n = function (x) { return x === 'night' ? 1 : x === 'dusk' ? .35 : x === 'dawn' ? .15 : 0; };
    return { top: mix(a[0], b[0], k), low: mix(a[1], b[1], k), night: n(K[i][1]) + (n(K[i + 1][1]) - n(K[i][1])) * k, sun: (m - up) / (down - up) };
  }
  function outdoors(P, e, flat) {
    var g = P.g, l = g.createLinearGradient(0, 0, 0, G); l.addColorStop(0, e.sky.top); l.addColorStop(1, e.sky.low); g.fillStyle = l; g.fillRect(0, 0, W, H);
    if (e.sky.night > .6) for (var i = 0; i < 26; i++) P.dot((i * 137) % W, (i * 71) % 200 + 12, i % 4 ? 1.4 : 2.4, '#fff6d8');
    if (e.sky.sun > 0 && e.sky.sun < 1) P.oval(90 + e.sky.sun * 780, 200 - Math.sin(e.sky.sun * 3.14) * 130, 27, 27, { fill: e.sky.sun > .88 || e.sky.sun < .08 ? C.red : C.yellow });
    else P.curve([[846, 60], [826, 88], [846, 116], [806, 108], [798, 78], [818, 58]], { closed: 1, fill: '#fff1b8' });
    if (!flat) { P.g.fillStyle = e.sky.night > .6 ? '#a9acb9' : '#efe9dc'; P.g.fillRect(0, G, W, H - G); P.line(0, G, W, G); }
    return P;
  }
  function win(e, day) { return e.sky.night > .4 ? C.yellow : day || C.blue; }
  function houses(P, e, y, xs) {   // [x, 宽, 高, 颜色]
    xs.forEach(function (b, n) {
      P.rect(b[0], y - b[2], b[1], b[2], { fill: b[3] });
      for (var r = 0; r * 34 + 40 < b[2]; r++) for (var c = 0; c * 30 + 34 < b[1]; c++) P.rect(b[0] + 14 + c * 30, y - b[2] + 16 + r * 34, 14, 16, { fill: (n + r * 3 + c) % 4 ? win(e, C.white) : C.white, once: 1, w: 1.8 });
    });
  }
  function room(P, tint, floor) { P.tint(tint); P.g.fillStyle = floor || '#eadcc6'; P.g.fillRect(0, G, W, H - G); return P.line(0, G, W, G); }
  function windowPane(P, e, x, y, w, h) {
    var g = P.g, l = g.createLinearGradient(0, y, 0, y + h); l.addColorStop(0, e.sky.top); l.addColorStop(1, e.sky.low); g.fillStyle = l; g.fillRect(x, y, w, h);
    return P.rect(x, y, w, h).line(x + w / 2, y, x + w / 2, y + h);
  }
  function lantern(P, x, y, s) { return P.oval(x, y, 48 * s, 52 * s, { fill: C.red }).rect(x - 26 * s, y - 62 * s, 52 * s, 13 * s, { fill: C.dark }).rect(x - 26 * s, y + 49 * s, 52 * s, 13 * s, { fill: C.dark }).face(x, y - 4 * s, s * 1.1); }
  function skytree(P, x, y, h) {
    var w = h * .16; P.poly([[x - w, y], [x - w * .32, y - h * .72], [x + w * .32, y - h * .72], [x + w, y]], { fill: '#d6e4f1' });
    for (var i = 0; i < 6; i++) { var a = w * (1 - i * .115), b = w * (1 - (i + 1) * .115), u = y - h * .12 * i, v = y - h * .12 * (i + 1); P.line(x - a, u, x + b, v, { once: 1, w: 1.8 }).line(x + a, u, x - b, v, { once: 1, w: 1.8 }); }
    return P.rect(x - w * .62, y - h * .77, w * 1.24, h * .055, { fill: C.white }).rect(x - w * .24, y - h * .85, w * .48, h * .08, { fill: C.blue }).rect(x - w * .42, y - h * .885, w * .84, h * .036, { fill: C.white }).line(x, y - h * .885, x, y - h * 1.12, { w: 5 });
  }
  function castle(P, x, y, s, e) {
    var r = function (a, b, w, h, c) { P.rect(x + a * s, y - (b + h) * s, w * s, h * s, { fill: c }); }, roof = function (a, b, w, h, c) { P.poly([[x + (a - 6) * s, y - b * s], [x + (a + w / 2) * s, y - (b + h) * s], [x + (a + w + 6) * s, y - b * s]], { fill: c }); };
    r(-110, 0, 46, 116, '#dbe7f4'); roof(-110, 116, 46, 60, C.blue); r(64, 0, 46, 116, '#dbe7f4'); roof(64, 116, 46, 60, C.blue);
    r(-64, 0, 128, 150, C.white); roof(-64, 150, 44, 58, C.purple); roof(20, 150, 44, 58, C.purple); r(-22, 150, 44, 34, C.white); roof(-22, 184, 44, 70, C.red);
    P.line(x, y - 254 * s, x, y - 284 * s).poly([[x, y - 284 * s], [x + 24 * s, y - 276 * s], [x, y - 267 * s]], { fill: C.yellow });
    [[-87, 78], [87, 78], [-42, 108], [42, 108], [0, 158]].forEach(function (p) { P.oval(x + p[0] * s, y - p[1] * s, 7 * s, 11 * s, { fill: win(e, C.yellow) }); });
    return P.curve([[x - 22 * s, y], [x - 22 * s, y - 40 * s], [x, y - 58 * s], [x + 22 * s, y - 40 * s], [x + 22 * s, y]], { fill: C.brown });
  }
  function burst(P, x, y, r, c) { for (var i = 0; i < 9; i++) { var a = i / 9 * 6.283; P.line(x + Math.cos(a) * r * .35, y + Math.sin(a) * r * .35, x + Math.cos(a) * r, y + Math.sin(a) * r, { c: c, once: 1, w: 4 }); } return P; }
  function stall(P, x, w, col, name, goods) {
    P.rect(x, 236, w, G - 236, { fill: '#fdf4e4' }); for (var i = 0; i < 5; i++) P.poly([[x - 8 + i * (w + 16) / 5, 236], [x - 8 + (i + 1) * (w + 16) / 5, 236], [x - 14 + (i + 1) * (w + 28) / 5, 282], [x - 14 + i * (w + 28) / 5, 282]], { fill: i % 2 ? C.white : col });
    P.sign(name, x + w / 2, 208, C.white, 20).rect(x + 8, 372, w - 16, 26, { fill: C.wood }); for (i = 0; i < goods; i++) P.oval(x + 28 + i * (w - 52) / (goods - 1), 358, 12, 13, { fill: [C.red, C.yellow, C.green, C.blue, C.pink][i % 5] });
  }

  // ---------- 人物 ----------
  var GROUP = [   // 领队 + 几个大人和孩子(只是示意,不是实际人数)
    { h: 1.12, c: C.orange, hair: '#3a2f2a', lead: 1 }, { h: .66, c: C.red, hair: '#2d2a2a' }, { h: 1.06, c: '#7fa6c9', hair: '#4a3a30' }, { h: .74, c: C.yellow, hair: '#3a2f2a', bun: 1 }, { h: .6, c: C.green, hair: '#2d2a2a' },
    { h: 1.02, c: C.purple, hair: '#3a2f2a', bun: 1 }, { h: .8, c: C.blue, hair: '#4a3a30' }, { h: .64, c: C.pink, hair: '#2d2a2a', bun: 1 }, { h: 1.1, c: '#9bb7a0', hair: '#4a4038' }];
  function person(g, x, y, s, o, t, m) {   // m:walk 走 / stand 站 / sit 坐(只画上半身) / hand 举手
    var b = m.walk ? Math.abs(Math.sin(t * 6 + x)) * 4 * s : Math.sin(t * 1.6 + x) * 1.2, ph = Math.sin(t * 6 + x), leg = 44 * s, top = y - leg - 46 * s - b, lw = 2.8;
    g.save(); g.lineWidth = lw; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = INK;
    if (!m.sit) { var k = m.walk ? ph * 13 * s : 7 * s; g.beginPath(); g.moveTo(x - 5 * s, y - leg - b); g.lineTo(x - 5 * s - k, y); g.moveTo(x + 5 * s, y - leg - b); g.lineTo(x + 5 * s + k, y); g.stroke(); }
    var up = m.hand || o.lead && !m.sit, arm = m.walk ? ph * 12 * s : 4 * s;
    g.beginPath(); g.moveTo(x - 13 * s, top + 12 * s); g.lineTo(x - 22 * s - arm * .4, top + 34 * s); g.moveTo(x + 13 * s, top + 12 * s); if (up) g.lineTo(x + 27 * s, top - 14 * s); else g.lineTo(x + 22 * s + arm * .4, top + 34 * s); g.stroke();
    g.beginPath(); g.moveTo(x - 11 * s, top + 3 * s); g.quadraticCurveTo(x, top - 3 * s, x + 11 * s, top + 3 * s); g.lineTo(x + 17 * s, top + 49 * s); g.lineTo(x - 17 * s, top + 49 * s); g.closePath(); g.fillStyle = o.c; g.fill(); g.stroke();
    if (o.lead && !m.sit) { g.beginPath(); g.moveTo(x + 27 * s, top + 2 * s); g.lineTo(x + 30 * s, top - 62 * s); g.stroke(); var w = Math.sin(t * 4) * 4; g.beginPath(); g.moveTo(x + 30 * s, top - 62 * s); g.quadraticCurveTo(x + 48 * s, top - 66 * s + w, x + 64 * s, top - 54 * s + w); g.lineTo(x + 30 * s, top - 38 * s); g.closePath(); g.fillStyle = C.yellow; g.fill(); g.stroke(); }
    var hy = top - 17 * s, r = 18 * s * (o.h < .85 ? 1.16 : 1);
    if (o.bun) { g.beginPath(); g.arc(x - r * .9, hy - r * .5, r * .42, 0, 7); g.arc(x + r * .9, hy - r * .5, r * .42, 0, 7); g.fillStyle = o.hair; g.fill(); }
    g.beginPath(); g.arc(x, hy, r, 0, 7); g.fillStyle = '#ffe9d6'; g.fill(); g.stroke();
    g.beginPath(); g.arc(x, hy, r, Math.PI * 1.06, Math.PI * 1.94); g.quadraticCurveTo(x, hy - r * .35, x - r * .98, hy - r * .18); g.fillStyle = o.hair; g.fill();
    g.fillStyle = INK; g.beginPath(); if ((t + x * .37) % 3.7 > .14) { g.arc(x - r * .36, hy + r * .12, r * .11, 0, 7); g.arc(x + r * .36, hy + r * .12, r * .11, 0, 7); } g.fill();
    g.lineWidth = 2; g.beginPath(); g.arc(x, hy + r * .3, r * .32, .35, 2.8); g.stroke(); g.restore();
  }
  function crowd(g, e, o) {
    var n = o.n || GROUP.length, x0 = o.x0 === undefined ? 170 : o.x0, x1 = o.x1 || 790, k = o.scale || 1, go = o.walk ? (e.prog - .5) * 90 : 0;
    for (var i = 0; i < n; i++) { var q = GROUP[i]; person(g, x0 + (x1 - x0) * i / (n - 1 || 1) + go, (o.y || 508) + (o.sit ? -(1 - q.h) * 84 : i % 2 * 9), q.h * k, q, e.t + i, { walk: o.walk, sit: o.sit, hand: o.hands && Math.sin(e.t * .9 + i * 2.1) > .72 }); }
  }

  // ---------- 会跑的东西 ----------
  function bus(P, e) {
    P.curve([[30, 150], [24, 60], [44, 24], [240, 18], [452, 22], [478, 60], [484, 150]], { fill: C.green }).line(26, 150, 486, 150).line(28, 116, 482, 116);
    for (var i = 0; i < 5; i++) P.rect(54 + i * 76, 42, 62, 52, { fill: win(e, '#e6f3fb') });
    P.rect(434, 44, 40, 62, { fill: win(e, '#e6f3fb') }).text('包车', 240, 134, 19); P.dot(478, 134, 6, C.yellow);
  }
  function train(P, e) {
    P.curve([[14, 150], [10, 40], [30, 22], [520, 20], [586, 44], [612, 104], [610, 150]], { fill: C.white }).line(12, 150, 612, 150); P.g.fillStyle = '#8cc98a'; P.g.fillRect(14, 114, 594, 14);
    for (var i = 0; i < 6; i++) P.rect(44 + i * 82, 42, 60, 50, { fill: win(e, '#e6f3fb') }); P.curve([[546, 48], [580, 60], [598, 100], [548, 98]], { closed: 1, fill: win(e, '#e6f3fb') });
  }
  function plane(P) {
    P.poly([[62, 92], [22, 18], [66, 20], [120, 84]], { fill: C.red }).curve([[40, 104], [110, 78], [300, 66], [420, 78], [462, 108], [430, 134], [280, 146], [110, 138], [40, 104]], { fill: C.white }).poly([[214, 118], [300, 118], [220, 214], [174, 214]], { fill: C.blue });
    for (var i = 0; i < 8; i++) P.oval(142 + i * 30, 100, 7, 9, { fill: '#dff0fb', once: 1 }); P.face(410, 100, 1);
  }
  function riders(g, e, x, y, list) { list.forEach(function (p, i) { var o = GROUP[p[1]]; g.save(); g.beginPath(); g.rect(x + p[0] - 27, y + p[2], 54, 45); g.clip(); person(g, x + p[0], y + p[2] + 118, .92, o, e.t + i, { sit: 1 }); g.restore(); }); }

  // ---------- 画面 ----------
  var S = {
    room: function () { return {
      bg: function (P, e) {
        room(P, e.sky.night > .5 ? '#fbeed3' : '#fdf6ea'); windowPane(P, e, 600, 90, 200, 170);
        if (e.label !== '成都') houses(P, e, 260, [[612, 40, 70, C.grey], [664, 34, 110, C.purple], [744, 44, 84, C.blue]]);
        P.lamp(480, 70, 46).rect(70, 330, 230, 122, { fill: C.wood }).rect(70, 372, 230, 80, { fill: C.blue }).oval(116, 352, 34, 18, { fill: C.white }).rect(322, 330, 230, 122, { fill: C.wood }).rect(322, 372, 230, 80, { fill: C.orange }).oval(368, 352, 34, 18, { fill: C.white });
        P.rect(826, 356, 66, 92, { fill: C.red }).curve([[842, 356], [844, 332], [874, 332], [876, 356]]).line(848, 366, 848, 438).line(870, 366, 870, 438); P.rect(110, 110, 130, 90, { fill: '#e7f1e4' }).curve([[118, 190], [158, 136], [182, 168], [204, 146], [232, 190]]);
      }, people: { n: 6, x0: 330, x1: 770 } }; },
    sleep: function () { return {
      bg: function (P, e) {
        P.tint('#7f8bb8'); P.g.fillStyle = '#6a76a4'; P.g.fillRect(0, G, W, H - G); P.line(0, G, W, G); windowPane(P, e, 380, 70, 200, 150).curve([[506, 100], [492, 122], [508, 144], [478, 138], [472, 114], [486, 98]], { closed: 1, fill: '#fff1b8' });
        [[60, C.blue, 1], [350, C.orange, 4], [640, C.green, 3]].forEach(function (b) {
          P.rect(b[0], 300, 260, 150, { fill: C.wood }).oval(b[0] + 66, 336, 48, 24, { fill: C.white }).oval(b[0] + 190, 336, 48, 24, { fill: C.white });
          [[66, b[2]], [190, b[2] + 2]].forEach(function (h) { var o = GROUP[h[1] % 9]; P.oval(b[0] + h[0], 330, 22, 21, { fill: '#ffe9d6' }).curve([[b[0] + h[0] - 21, 324], [b[0] + h[0], 306], [b[0] + h[0] + 21, 324]], { closed: 1, fill: o.hair }).line(b[0] + h[0] - 12, 334, b[0] + h[0] - 4, 334, { once: 1 }).line(b[0] + h[0] + 4, 334, b[0] + h[0] + 12, 334, { once: 1 }); });
          P.rect(b[0], 358, 260, 92, { fill: b[1] });
        });
      }, live: function (g, e) { for (var i = 0; i < 6; i++) { var k = (e.t * .35 + i * .37) % 1; g.globalAlpha = Math.sin(k * 3.14); g.fillStyle = '#fff'; g.font = '700 ' + (16 + k * 20) + 'px sans-serif'; g.fillText('z', [150, 274, 440, 564, 730, 854][i] + Math.sin(k * 6) * 8, 290 - k * 70); } g.globalAlpha = 1; } }; },
    meal: function () { return {
      bg: function (P, e) {
        room(P, '#fdf0e2', '#e6cfae'); windowPane(P, e, 70, 90, 180, 150); windowPane(P, e, 710, 90, 180, 150);
        for (var i = 0; i < 5; i++) P.rect(324 + i * 63, 60, 60, 74, { fill: i % 2 ? '#3f6590' : '#4f77a5' }); P.line(310, 60, 652, 60, { w: 5 }).text((e.label || '食堂').slice(0, 5), 482, 98, 30, '#fff');
        [300, 664].forEach(function (x) { P.line(x, 0, x, 58).oval(x, 88, 24, 30, { fill: C.red }); });
      }, people: { sit: 1, y: 474, x0: 130, x1: 830 },
      fg: function (P) {
        P.poly([[50, 408], [910, 408], [946, 456], [14, 456]], { fill: C.wood }).rect(14, 456, 932, 16, { fill: C.brown }).line(90, 474, 90, 540, { w: 5 }).line(870, 474, 870, 540, { w: 5 });
        for (var i = 0; i < 8; i++) { var x = 112 + i * 106; if (i % 3 === 0) P.curve([[x - 28, 416], [x - 20, 440], [x + 20, 440], [x + 28, 416]], { fill: C.red }).oval(x, 416, 28, 8, { fill: '#fff3d0' }); else if (i % 3 === 1) P.oval(x, 430, 34, 11, { fill: C.white }).oval(x - 10, 424, 10, 7, { fill: C.orange }).oval(x + 10, 424, 10, 7, { fill: C.green }); else P.rect(x - 11, 402, 22, 32, { fill: C.blue }).line(x + 22, 436, x + 44, 414, { once: 1 }).line(x + 28, 438, x + 50, 416, { once: 1 }); }
      }, live: function (g, e) { g.strokeStyle = 'rgba(43,58,74,.35)'; g.lineWidth = 2.4; [112, 430, 748].forEach(function (x, i) { for (var k = 0; k < 2; k++) { g.beginPath(); for (var y = 0; y < 34; y += 4) g.lineTo(x - 7 + k * 14 + Math.sin(y * .22 - e.t * 3 + i) * 4, 404 - y); g.stroke(); } }); }, liveTop: 1 }; },
    airport: function () { return {
      bg: function (P, e) {
        room(P, '#eef4f8', '#dde3e8'); windowPane(P, e, 60, 110, 840, 220); [270, 480, 690].forEach(function (x) { P.line(x, 110, x, 330, { w: 4 }); });
        P.g.save(); P.g.translate(150, 170); P.g.scale(.62, .62); plane(P); P.g.restore();
        P.sign('✈ ' + (e.label || '出发'), 480, 62, C.yellow, 30); P.line(0, 330, W, 330); [90, 700].forEach(function (x) { for (var i = 0; i < 4; i++) P.rect(x + i * 44, 384, 38, 40, { fill: C.blue }); P.line(x, 426, x + 176, 426, { w: 4 }); });
      }, people: { walk: 1 } }; },
    counter: function () { return {
      bg: function (P, e) {
        room(P, '#f2f1f8', '#dfdde8'); P.sign(e.label || '柜台', 480, 74, C.blue, 32);
        for (var i = 0; i < 4; i++) { var x = 90 + i * 205; P.rect(x, 210, 160, 160, { fill: [C.yellow, C.green, C.pink, C.orange][i] }).rect(x + 18, 128, 124, 46, { fill: C.dark }).text(String(i + 1), x + 82, 154, 26, '#fff').oval(x + 80, 216, 20, 20, { fill: '#ffe9d6' }).face(x + 80, 214, .6).rect(x + 56, 236, 48, 34, { fill: '#4f77a5' }).rect(x - 6, 270, 172, 16, { fill: C.wood }); }
        for (i = 0; i < 6; i++) P.line(60 + i * 168, 404, 60 + i * 168, 452, { w: 5 }); P.line(60, 412, 900, 412, { c: C.red, w: 5 });
      }, people: { x0: 200, x1: 800, hands: 1 } }; },
    gate: function () { return {
      bg: function (P, e) {
        room(P, '#eaf3f6', '#d9e2e4'); windowPane(P, e, 40, 70, 880, 280); P.g.save(); P.g.beginPath(); P.g.rect(40, 70, 880, 280); P.g.clip(); P.g.translate(250, 90); P.g.scale(1.15, 1.15); plane(P); P.g.restore();
        P.line(40, 350, 920, 350, { w: 4 }); P.rect(780, 372, 120, 80, { fill: C.blue }).text('登机口', 842, 414, 24); for (var i = 0; i < 7; i++) P.rect(70 + i * 58, 392, 50, 40, { fill: C.orange }); P.line(70, 434, 470, 434, { w: 4 });
      }, people: { x0: 160, x1: 740, y: 512 } }; },
    cabin: function () { return {
      bg: function (P, e) {
        P.tint('#f3f0ea'); P.curve([[0, 70], [200, 44], [480, 36], [760, 44], [960, 70]], { w: 3 }); P.rect(-10, 76, 980, 40, { fill: C.white });
        for (var i = 0; i < 6; i++) { var x = 90 + i * 156, g = P.g, l = g.createLinearGradient(0, 150, 0, 250); l.addColorStop(0, e.sky.top); l.addColorStop(1, e.sky.low); g.fillStyle = l; g.beginPath(); g.ellipse(x, 200, 34, 46, 0, 0, 7); g.fill(); P.oval(x, 200, 34, 46).curve([[x - 28, 216], [x - 10, 204], [x + 8, 212], [x + 28, 202]], { c: '#fff', w: 5, once: 1 }); }
      }, people: { sit: 1, y: 482, x0: 120, x1: 840, n: 6 },
      fg: function (P) { for (var i = 0; i < 6; i++) { var x = 56 + i * 146; P.curve([[x, 560], [x + 4, 420], [x + 20, 396], [x + 108, 396], [x + 124, 420], [x + 128, 560]], { fill: '#5f86b3' }).rect(x + 28, 410, 72, 26, { fill: C.white }); } } }; },
    lobby: function () { return {
      bg: function (P, e) {
        room(P, '#fbeee4', '#e5d2c2'); P.rect(300, 270, 360, 130, { fill: C.brown }).rect(286, 256, 388, 18, { fill: C.wood }).sign('フロント', 480, 170, C.yellow, 28).oval(420, 220, 22, 22, { fill: '#ffe9d6' }).face(420, 218, .7).oval(540, 220, 22, 22, { fill: '#ffe9d6' }).face(540, 218, .7).rect(394, 240, 54, 18, { fill: '#4f77a5' }).rect(514, 240, 54, 18, { fill: '#4f77a5' });
        P.lamp(150, 90, 50).lamp(810, 90, 50); windowPane(P, e, 730, 200, 160, 200); P.rect(70, 340, 180, 70, { fill: C.red }).rect(56, 370, 208, 60, { fill: C.red }); P.rect(700, 410, 0, 0, { w: 0 }).tree(272, 452, .9);
      }, people: { x0: 230, x1: 850 } }; },
    office: function () { return {
      bg: function (P, e) {
        room(P, '#eaf3fb', '#d6dfe8'); P.rect(310, 70, 340, 200, { fill: C.white }).poly([[340, 240], [400, 190], [450, 214], [520, 140], [610, 100], [610, 240]], { fill: C.blue }).text('Hello!', 420, 118, 34); windowPane(P, e, 60, 90, 180, 150); houses(P, e, 240, [[70, 36, 80, C.grey], [120, 40, 116, C.purple], [180, 48, 64, C.orange]]);
        [[60, C.yellow], [700, C.green]].forEach(function (d) { P.rect(d[0], 360, 200, 14, { fill: C.wood }).line(d[0] + 14, 374, d[0] + 14, 450).line(d[0] + 186, 374, d[0] + 186, 450).rect(d[0] + 30, 296, 82, 56, { fill: C.dark }).line(d[0] + 42, 314, d[0] + 86, 314, { c: '#9fe0a4', once: 1 }).line(d[0] + 42, 328, d[0] + 98, 328, { c: '#fbd062', once: 1 }).line(d[0] + 70, 352, d[0] + 70, 360).rect(d[0] + 140, 330, 26, 28, { fill: d[1] }); });
        P.rect(770, 130, 96, 84, { fill: C.blue }).face(818, 162, 1.3).line(818, 130, 818, 104).dot(818, 100, 8, C.red).rect(784, 218, 68, 62, { fill: C.grey }).line(784, 236, 750, 214).line(852, 236, 886, 214);
      }, people: { x0: 180, x1: 780, hands: 1 } }; },
    school: function () { return {
      bg: function (P, e) {
        outdoors(P, e); P.rect(180, 180, 600, 272, { fill: '#fff8ea' }).rect(410, 120, 140, 332, { fill: C.orange }).poly([[396, 120], [480, 66], [564, 120]], { fill: C.red }).oval(480, 160, 30, 30, { fill: C.white }).line(480, 160, 480, 142).line(480, 160, 494, 166);
        for (var r = 0; r < 3; r++) for (var c = 0; c < 6; c++) P.rect((c < 3 ? 204 : 370) + c * 66, 206 + r * 72, 44, 40, { fill: win(e) }); P.rect(446, 350, 70, 102, { fill: C.brown }).line(481, 350, 481, 452).tree(100, G, 1.5, C.pink).tree(870, G, 1.6); P.rect(14, 400, 46, 52, { fill: C.grey }).rect(900, 400, 46, 52, { fill: C.grey });
      }, people: { walk: 1 } }; },
    class: function () { return {
      bg: function (P, e) {
        room(P, '#fdf5e4', '#e9d3b0'); P.rect(270, 70, 420, 170, { fill: '#4d7a66' }).text(e.label === '研究室' ? '宇宙 · AI · 生命' : 'ようこそ!你好!', 482, 138, 38, '#fff').curve([[330, 200], [390, 184], [450, 204]], { c: '#fbd062', once: 1 }).oval(600, 196, 18, 18, { c: '#f8c3b8', once: 1 }); windowPane(P, e, 50, 80, 170, 160); windowPane(P, e, 740, 80, 170, 160);
        P.rect(300, 252, 360, 12, { fill: C.wood }); if (e.label === '研究室') P.rect(770, 300, 110, 90, { fill: C.dark }).line(784, 370, 830, 320, { c: '#9fe0a4' }).line(830, 320, 866, 350, { c: '#9fe0a4' });
      }, people: { sit: 1, y: 486, x0: 120, x1: 840, hands: 1 },
      fg: function (P) { for (var i = 0; i < 5; i++) { var x = 60 + i * 176; P.poly([[x, 432], [x + 136, 432], [x + 146, 456], [x - 10, 456]], { fill: C.wood }).line(x + 4, 458, x, 540, { w: 4 }).line(x + 132, 458, x + 136, 540, { w: 4 }).poly([[x + 40, 436], [x + 88, 434], [x + 92, 450], [x + 40, 452]], { fill: C.white }); P.poly([[x + 104, 446], [x + 116, 426], [x + 128, 446]], { fill: [C.red, C.blue, C.yellow, C.green, C.pink][i] }); } } }; },
    science: function () { return {
      bg: function (P, e) { room(P, '#eef0fb', '#d7d9ea'); P.sign('科学技術館', 480, 60, C.yellow, 26).rect(700, 280, 180, 172, { fill: C.grey }).rect(724, 306, 132, 70, { fill: C.dark }).curve([[736, 342], [756, 316], [778, 366], [800, 316], [822, 366], [846, 336]], { c: '#9fe0a4' }).dot(748, 410, 9, C.red).dot(790, 410, 9, C.yellow).dot(832, 410, 9, C.green).line(470, G, 470, 230, { w: 5 }).oval(470, 190, 46, 46, { fill: C.purple }).poly([[430, 452], [470, 410], [512, 452]], { fill: C.orange }); burst(P, 470, 190, 78, C.yellow); },
      live: function (g, e) { [[160, 250, 74, 1, C.blue], [272, 318, 50, -1.48, C.orange]].forEach(function (w) { g.save(); g.translate(w[0], w[1]); g.rotate(e.t * .5 * w[3]); g.beginPath(); for (var i = 0; i < 24; i++) { var a = i / 24 * 6.283, r = i % 4 < 2 ? w[2] : w[2] - 14; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fillStyle = w[4]; g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke(); g.beginPath(); g.arc(0, 0, w[2] * .3, 0, 7); g.fillStyle = '#fff'; g.fill(); g.stroke(); g.restore(); }); }, people: { x0: 200, x1: 800, hands: 1 } }; },
    street: function () { return {
      bg: function (P, e) {
        outdoors(P, e); houses(P, e, G, [[10, 110, 270, C.grey], [128, 100, 200, C.purple], [730, 110, 236, C.blue], [848, 104, 296, C.orange]]);
        P.rect(250, 230, 450, 222, { fill: C.white }).rect(240, 200, 470, 44, { fill: C.green }).text(e.label || 'レストラン', 476, 224, 26); P.rect(280, 276, 150, 130, { fill: win(e, '#e6f3fb') }).rect(530, 276, 150, 130, { fill: win(e, '#e6f3fb') }).rect(446, 280, 70, 172, { fill: win(e, C.blue) }).line(481, 280, 481, 452); for (var i = 0; i < 4; i++) P.oval(306 + i * 32, 388, 11, 14, { fill: [C.red, C.yellow, C.blue, C.pink][i] }).oval(556 + i * 32, 388, 11, 14, { fill: [C.orange, C.green, C.purple, C.yellow][i] });
      }, people: { walk: 1 } }; },
    park: function () { return {
      bg: function (P, e) { outdoors(P, e); P.g.fillStyle = e.sky.night > .6 ? '#8fa08f' : '#d8ecd2'; P.g.fillRect(0, G, W, H - G); houses(P, e, G - 40, [[120, 60, 90, C.grey], [420, 80, 130, C.blue], [620, 60, 100, C.purple]]); P.curve([[0, 440], [240, 402], [480, 420], [720, 398], [960, 434], [960, 470], [0, 470]], { closed: 1, fill: '#b9dcb0' }).tree(80, G + 6, 2, '#b7cfa0').tree(230, G - 10, 1.5).tree(720, G - 6, 1.7, C.pink).tree(880, G + 8, 2.2); P.rect(380, 408, 200, 14, { fill: C.brown }).rect(380, 384, 200, 12, { fill: C.brown }).line(400, 422, 400, 452).line(560, 422, 560, 452); }, people: { walk: 1 } }; },
    seaside: function () { return {
      bg: function (P, e) {
        outdoors(P, e, 1); houses(P, e, 300, [[30, 50, 90, C.grey], [90, 40, 130, C.purple], [820, 50, 110, C.blue], [880, 60, 80, C.orange]]); P.g.fillStyle = e.sky.night > .5 ? '#6f86b4' : '#b9dcf0'; P.g.fillRect(0, 300, W, 130); P.g.fillStyle = '#f2e3c2'; P.g.fillRect(0, 430, W, 120); P.line(0, 300, W, 300);
        [290, 670].forEach(function (x) { P.rect(x - 14, 110, 28, 210, { fill: C.white }); }); P.curve([[0, 250], [140, 214], [290, 112], [390, 210], [480, 232], [570, 210], [670, 112], [820, 214], [960, 250]], { w: 3.4 }).line(0, 262, W, 262, { w: 4 }).line(0, 278, W, 278); for (var i = 0; i < 9; i++) P.line(330 + i * 38, 262, 330 + i * 38, 176 + Math.sin(i / 8 * 3.14) * 58, { once: 1, w: 1.8 });
        if (e.sky.night > .25) for (i = 0; i < 24; i++) P.dot(i * 41 + 10, 258, 4.5, [C.red, C.yellow, C.green, C.blue, C.purple][i % 5]);
      }, live: function (g, e) { g.strokeStyle = '#4b86bd'; g.lineWidth = 2.6; for (var i = 0; i < 16; i++) { var x = (i * 127 + e.t * 9) % 1000 - 30, y = 324 + (i * 37) % 92; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 10, y - 9, x + 20, y); g.quadraticCurveTo(x + 30, y + 9, x + 40, y); g.stroke(); } }, people: { walk: 1 } }; },
    akiba: function () { return {
      bg: function (P, e) {
        outdoors(P, e); [[6, 150, 330, C.blue, '電器'], [164, 130, 270, C.yellow, '模型'], [302, 150, 350, C.red, 'ラジオ会館'], [460, 140, 290, C.green, 'ゲーム'], [608, 160, 360, C.purple, 'アニメ'], [776, 176, 300, C.orange, 'カメラ']].forEach(function (b, n) {
          P.rect(b[0], G - b[2], b[1], b[2], { fill: b[3] }); var v = b[4].length > 3 && b[4].length < 5; P.sign(b[4], b[0] + b[1] / 2, G - b[2] + 44, C.white, b[4].length > 4 ? 22 : 28); for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) P.rect(b[0] + 18 + c * (b[1] - 30) / 3, G - b[2] + 88 + r * 44, (b[1] - 60) / 3, 26, { fill: win(e, C.white), once: 1 }); P.rect(b[0] + 14, G - 66, b[1] - 28, 66, { fill: win(e, '#fdf4e4') });
        });
      }, people: { walk: 1 } }; },
    gacha: function () { return {
      bg: function (P) { room(P, '#fdf0f0', '#ecd5cf'); P.sign('ガチャガチャ', 480, 52, C.yellow, 28); for (var r = 0; r < 2; r++) for (var i = 0; i < 7; i++) { var x = 46 + i * 126, y = 100 + r * 176, c = [C.red, C.blue, C.green, C.orange, C.purple][(i + r * 2) % 5]; P.rect(x, y, 108, 90, { fill: C.white }).rect(x, y + 90, 108, 74, { fill: c }).oval(x + 54, y + 120, 15, 15, { fill: C.white }).line(x + 44, y + 120, x + 64, y + 120).rect(x + 34, y + 144, 40, 14, { fill: C.dark }); for (var k = 0; k < 6; k++) P.oval(x + 24 + k % 3 * 30, y + 44 + (k > 2 ? 26 : 0), 13, 13, { fill: [C.yellow, C.pink, C.green, C.blue, C.red, C.purple][(k + i) % 6], once: 1 }); } }, people: { x0: 190, x1: 800, hands: 1, y: 516 } }; },
    castle: function () { return {
      bg: function (P, e) { outdoors(P, e); castle(P, 480, G, 1.32, e); P.tree(120, G, 1.7).tree(232, G, 1.2, C.pink).tree(850, G, 1.7).tree(738, G, 1.2, C.pink); if (e.label) P.sign(e.label, 800, 220, C.yellow, 26); if (e.sky.night > .5) { burst(P, 190, 120, 50, C.red); burst(P, 770, 110, 56, C.yellow); burst(P, 660, 60, 34, C.green); } },
      live: function (g, e) { [[130, C.red], [160, C.yellow], [188, C.blue]].forEach(function (b, i) { var y = 250 + Math.sin(e.t + i) * 8, x = b[0] + Math.sin(e.t * .7 + i) * 6; g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.moveTo(160, 420); g.quadraticCurveTo(150, 340, x, y + 28); g.stroke(); g.beginPath(); g.ellipse(x, y, 20, 26, 0, 0, 7); g.fillStyle = b[1]; g.fill(); g.lineWidth = 2.6; g.stroke(); }); }, people: { walk: 1 } }; },
    ride: function () { return {
      bg: function (P, e) { outdoors(P, e); castle(P, 850, G - 70, .5, e); P.tree(70, G, 1.6).tree(700, G - 60, .8); P.oval(430, 452, 300, 34, { fill: C.pink }).line(430, 440, 430, 150, { w: 9 }).poly([[250, 176], [430, 92], [610, 176]], { fill: C.red }).poly([[330, 176], [430, 92], [530, 176]], { fill: C.yellow }).dot(430, 84, 10, C.blue); },
      live: function (g, e) { var L = []; for (var i = 0; i < 5; i++) { var a = e.t * .55 + i / 5 * 6.283; L.push({ z: Math.sin(a), x: 430 + Math.cos(a) * 250, y: 330 + Math.sin(a) * 26 + Math.sin(e.t * 1.3 + i * 2) * 26, i: i }); } L.sort(function (a, b) { return a.z - b.z; }).forEach(function (c) { var s = .84 + c.z * .16; g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.moveTo(430 + (c.x - 430) * .5, 172); g.lineTo(c.x, c.y - 20); g.stroke(); person(g, c.x - 16 * s, c.y + 62 * s, .62 * s, GROUP[[1, 3, 4, 6, 7][c.i]], e.t + c.i, { sit: 1, hand: 1 }); person(g, c.x + 18 * s, c.y + 66 * s, .72 * s, GROUP[[2, 5, 8, 2, 5][c.i]], e.t + c.i, { sit: 1 }); g.beginPath(); g.moveTo(c.x - 52 * s, c.y); g.quadraticCurveTo(c.x - 46 * s, c.y + 52 * s, c.x, c.y + 52 * s); g.quadraticCurveTo(c.x + 46 * s, c.y + 52 * s, c.x + 52 * s, c.y); g.closePath(); g.fillStyle = [C.blue, C.orange, C.green, C.purple, C.yellow][c.i]; g.fill(); g.stroke(); }); } }; },
    parade: function () { return {
      bg: function (P, e) { outdoors(P, e); castle(P, 480, G - 60, .8, e); houses(P, e, G - 40, [[20, 90, 110, C.pink], [118, 80, 140, C.yellow], [760, 90, 130, C.blue], [856, 90, 100, C.green]]); P.g.fillStyle = e.sky.night > .6 ? '#a9acb9' : '#e6dccb'; P.g.fillRect(0, G - 44, W, 200); P.line(0, G - 44, W, G - 44); },
      live: function (g, e) { for (var i = 0; i < 3; i++) { var x = (e.t * 34 + i * 400) % 1200 - 140, y = 432, on = e.sky.night > .5; g.strokeStyle = INK; g.lineWidth = 3; g.fillStyle = [C.purple, C.orange, C.blue][i]; g.beginPath(); g.moveTo(x - 100, y); g.lineTo(x - 84, y - 56); g.lineTo(x + 84, y - 56); g.lineTo(x + 100, y); g.closePath(); g.fill(); g.stroke(); g.fillStyle = [C.yellow, C.pink, C.green][i]; g.beginPath(); g.arc(x, y - 92, 40, Math.PI, 0); g.lineTo(x + 40, y - 56); g.lineTo(x - 40, y - 56); g.closePath(); g.fill(); g.stroke(); g.beginPath(); for (var k = 0; k < 10; k++) { var a = k / 10 * 6.283 - 1.57, r = k % 2 ? 9 : 22; g.lineTo(x + Math.cos(a) * r, y - 154 + Math.sin(a) * r); } g.closePath(); g.fillStyle = C.yellow; g.fill(); g.stroke(); for (k = 0; k < 8; k++) { g.beginPath(); g.arc(x - 78 + k * 22, y - 12, 5, 0, 7); g.fillStyle = (k + Math.floor(e.t * 3)) % 2 ? C.yellow : C.red; g.fill(); if (on) { g.globalAlpha = .3; g.beginPath(); g.arc(x - 78 + k * 22, y - 12, 13, 0, 7); g.fill(); g.globalAlpha = 1; } } [-56, 56].forEach(function (d, n) { person(g, x + d, y - 56, .62, GROUP[(i * 2 + n + 3) % 9], e.t + n, { hand: 1 }); }); } }, people: { y: 528, x0: 140, x1: 830, hands: 1 } }; },
    shop: function () { return {
      bg: function (P, e) { room(P, '#fdf6e0', '#ead9b4'); P.sign(e.label || '礼品店', 480, 56, C.orange, 28); for (var s = 0; s < 3; s++) { var y = 176 + s * 84; P.rect(50, y, 860, 12, { fill: C.wood }); for (var i = 0; i < 15; i++) { var x = 82 + i * 56, c = [C.red, C.yellow, C.blue, C.green, C.pink, C.purple][(i * 2 + s) % 6]; if (e.label === '文具') P.poly([[x - 7, y], [x - 7, y - 42], [x, y - 56], [x + 7, y - 42], [x + 7, y]], { fill: c, once: 1 }); else if ((i + s) % 3 === 0) P.oval(x, y - 20, 17, 19, { fill: c, once: 1 }).oval(x - 11, y - 38, 7, 7, { fill: c, once: 1 }).oval(x + 11, y - 38, 7, 7, { fill: c, once: 1 }).face(x, y - 23, .45); else if ((i + s) % 3 === 1) P.rect(x - 15, y - 32, 30, 32, { fill: c, once: 1 }).line(x, y - 32, x, y, { once: 1 }).line(x - 8, y - 42, x, y - 32, { once: 1 }).line(x + 8, y - 42, x, y - 32, { once: 1 }); else P.rect(x - 9, y - 40, 18, 40, { fill: c, once: 1 }); } } P.line(50, 170, 50, G, { w: 5 }).line(912, 170, 912, G, { w: 5 }); }, people: { x0: 190, x1: 800, hands: 1, y: 514 } }; },
    temple: function () { return {
      bg: function (P, e) { outdoors(P, e); P.tree(70, G, 1.7).tree(896, G, 1.7, '#b7cfa0'); P.rect(236, 210, 34, 242, { fill: C.red }).rect(690, 210, 34, 242, { fill: C.red }).rect(236, 196, 488, 26, { fill: C.red }).poly([[150, 176], [226, 84], [734, 84], [810, 176]], { fill: '#8d99a8' }).line(140, 180, 820, 180, { w: 5 }).line(226, 84, 734, 84, { w: 6 }); for (var i = 0; i < 9; i++) P.line(240 + i * 60, 90, 220 + i * 65, 172, { once: 1, w: 1.8 }); lantern(P, 480, 308, 1.42); [330, 630].forEach(function (x) { P.line(x, 222, x, 250).oval(x, 282, 24, 32, { fill: C.yellow }); }); },
      people: { walk: 1 } }; },
    nakamise: function () { return { bg: function (P, e) { outdoors(P, e); stall(P, 20, 200, C.red, '人形焼', 5); stall(P, 250, 200, C.blue, 'せんべい', 5); stall(P, 510, 200, C.green, '扇子', 5); stall(P, 740, 200, C.orange, 'こけし', 5); for (var i = 0; i < 7; i++) P.oval(70 + i * 136, 150 + Math.sin(i / 6 * 3.14) * 20, 17, 21, { fill: i % 2 ? C.yellow : C.red }); P.curve([[0, 118], [240, 134], [480, 140], [720, 134], [960, 118]], { once: 1 }); }, people: { walk: 1 } }; },
    tower: function () { return { bg: function (P, e) { outdoors(P, e); houses(P, e, G, [[20, 90, 110, C.orange], [120, 80, 150, C.grey], [214, 100, 90, C.purple], [640, 100, 120, C.blue], [752, 80, 170, C.yellow], [846, 96, 100, C.green]]); skytree(P, 470, G, 376); }, people: { x0: 190, x1: 800, hands: 1 } }; },
    deck: function () { return {
      bg: function (P, e) { outdoors(P, e, 1); P.curve([[250, 330], [370, 220], [410, 214], [450, 220], [570, 330]], { fill: '#cddae8' }).curve([[356, 240], [384, 252], [410, 240], [436, 254], [464, 240]], { once: 1 }).text('富士山', 412, 196, 18); P.g.fillStyle = e.sky.night > .5 ? '#7c86ad' : '#dfe6ea'; P.g.fillRect(0, 330, W, 130); for (var i = 0; i < 30; i++) { var h = 18 + (i * 53) % 46; P.rect(8 + i * 32, 396 - h + (i % 3) * 18, 24, h, { fill: [C.grey, C.blue, C.purple, C.orange, C.white][i % 5], once: 1, w: 1.8 }); } P.g.fillStyle = '#e8e2d6'; P.g.fillRect(0, 446, W, 100); P.line(0, 446, W, 446, { w: 5 }).line(0, 400, W, 400, { w: 3 }); [160, 320, 480, 640, 800].forEach(function (x) { P.line(x, 0, x, 446, { w: 5 }); }); P.sign('350 m', 850, 56, C.yellow, 26); }, people: { x0: 170, x1: 800, hands: 1 } }; },
    museum: function () { return {
      bg: function (P) {
        room(P, '#f4efe6', '#d9cdb8'); P.rect(70, 90, 150, 200, { fill: C.white }).curve([[80, 250], [120, 190], [150, 220], [180, 150], [212, 200], [212, 280], [80, 280]], { closed: 1, fill: C.blue }).oval(178, 128, 16, 16, { fill: C.red });
        P.rect(300, 150, 170, 220, { fill: '#e8f3f8' }).rect(290, 370, 190, 82, { fill: C.brown }).curve([[340, 250], [352, 196], [386, 180], [420, 196], [432, 250]], { closed: 1, fill: C.dark }).curve([[352, 196], [330, 168], [336, 200]], { fill: C.yellow }).curve([[420, 196], [442, 168], [436, 200]], { fill: C.yellow }).rect(350, 256, 74, 84, { fill: C.red }).line(350, 280, 424, 280).line(350, 304, 424, 304).face(386, 222, .8);
        P.rect(540, 210, 200, 120, { fill: '#e8f3f8' }).rect(530, 330, 220, 122, { fill: C.brown }).curve([[560, 290], [620, 262], [690, 246], [722, 232]], { w: 5 }).line(600, 256, 610, 278, { w: 5 }).rect(800, 220, 110, 130, { fill: '#e8f3f8' }).rect(790, 350, 130, 102, { fill: C.brown }).curve([[836, 338], [822, 300], [844, 270], [838, 246], [872, 246], [866, 270], [888, 300], [874, 338]], { closed: 1, fill: C.blue }); P.lamp(385, 60, 34).lamp(640, 60, 34);
      }, people: { x0: 190, x1: 800, hands: 1, y: 514 } }; },
    dino: function () { return {
      bg: function (P) {
        room(P, '#eef3ea', '#d3dcc9'); P.sign('恐竜', 130, 80, C.green, 30); var w = { w: 5 };
        P.curve([[120, 330], [230, 300], [360, 236], [500, 214], [600, 180], [660, 124]], { w: 6 }).curve([[650, 126], [690, 84], [770, 92], [812, 122], [800, 140], [720, 146], [650, 126]], { closed: 1, fill: C.white, w: 4 }).curve([[700, 148], [760, 166], [800, 156]], { w: 4 }).oval(716, 112, 9, 9, { fill: C.dark }); for (var i = 0; i < 6; i++) P.line(740 + i * 11, 146, 743 + i * 11, 156, { once: 1 });
        for (i = 0; i < 8; i++) { var x = 380 + i * 24, y = 232 - i * 5; P.curve([[x, y], [x + 18, y + 40 + Math.sin(i / 7 * 3.14) * 26], [x + 4, y + 74 + Math.sin(i / 7 * 3.14) * 24]], { w: 3.4 }); }
        P.line(400, 250, 372, 336, w).line(372, 336, 420, 396, w).line(420, 396, 404, 440, w).line(404, 440, 444, 444, w).line(430, 246, 470, 340, w).line(470, 340, 450, 400, w).line(450, 400, 470, 440, w).line(470, 440, 510, 444, w).line(580, 214, 612, 252, w).line(612, 252, 640, 236, w); P.rect(330, 444, 260, 12, { fill: C.brown });
      }, people: { x0: 180, x1: 820, hands: 1, y: 518, scale: .92 } }; },
    campus: function () { return {
      bg: function (P, e) {
        outdoors(P, e); P.rect(210, 262, 540, 190, { fill: '#cf9370' }).rect(400, 120, 160, 332, { fill: '#c98662' }); [0, 1, 2, 3].forEach(function (i) { P.rect(406 + i * 40, 104, 26, 18, { fill: '#c98662' }); }); P.oval(480, 172, 30, 30, { fill: C.white }).line(480, 172, 480, 152).line(480, 172, 496, 180); P.curve([[432, 452], [432, 330], [480, 286], [528, 330], [528, 452]], { fill: '#fbe9d4' }).line(480, 296, 480, 452);
        for (var i = 0; i < 6; i++) { var x = i < 3 ? 232 + i * 54 : 422 + i * 54; P.rect(x, 294, 28, 130, { fill: win(e) }); } P.tree(80, G, 2, C.yellow).tree(170, G, 1.4, C.yellow).tree(800, G, 1.4, C.yellow).tree(890, G, 2, C.yellow);
      }, people: { walk: 1 } }; }
  };
  // 路上的画面:背景横着滚动,车和飞机在中间
  function strip(P, e, kind) {
    if (kind === 'plane') { for (var i = 0; i < 7; i++) { var x = 90 + i * 128, y = 80 + (i * 97) % 330, s = .8 + (i % 3) * .35; P.curve([[x - 46 * s, y], [x - 36 * s, y - 22 * s], [x - 8 * s, y - 34 * s], [x + 24 * s, y - 24 * s], [x + 46 * s, y - 4 * s], [x + 40 * s, y + 8 * s], [x - 40 * s, y + 8 * s]], { closed: 1, fill: e.sky.night > .6 ? '#aab1d2' : C.white }); } return; }
    houses(P, e, 392, [[20, 90, 150, C.grey], [124, 70, 210, C.purple], [206, 110, 120, C.yellow], [336, 80, 240, C.blue], [430, 100, 160, C.pink], [548, 70, 200, C.orange], [634, 110, 130, C.green], [762, 80, 220, C.grey], [856, 84, 150, C.blue]]);
    P.tree(330, 396, .8).tree(545, 396, .8).tree(752, 396, .8);
  }
  var RUN = { bus: { w: 520, h: 180, x: 220, y: 300, draw: bus, speed: 190 }, train: { w: 640, h: 180, x: 160, y: 262, draw: train, speed: 260 }, plane: { w: 500, h: 230, x: 230, y: 150, draw: plane, speed: 70 } };

  // ---------- 缓存与合成 ----------
  var cache = {}, order = [];
  function cached(key, w, h, px, draw) {
    if (cache[key]) return cache[key];
    var c = document.createElement('canvas'); c.width = Math.ceil(w * px); c.height = Math.ceil(h * px);
    var g = c.getContext('2d'); g.scale(px, px); draw(g); cache[key] = c; order.push(key);
    while (order.length > 40) delete cache[order.shift()];
    return c;
  }
  function draw(ctx, e) {
    e.sky = sky(((e.mins % 1440) + 1440) % 1440, e.china); e.label = e.label || '';
    var v = e.still ? 0 : Math.floor(e.t * 2.6) % 3, slot = Math.floor(e.mins / 20), px = e.px, id = [e.scene, e.label, e.china ? 1 : 0, slot, px, v].join('|');
    function layer(name, w, h, fn, x, y) { ctx.drawImage(cached(name + id, w, h, px, function (g) { fn(Pen(g, v * 31 + 7), e); }), x || 0, y || 0, w, h); }
    ctx.save();
    var R = RUN[e.scene];
    if (R) {
      layer('sky', W, H, function (P) { outdoors(P, e, 1); if (e.scene !== 'plane') { P.g.fillStyle = e.sky.night > .6 ? '#8f93a6' : '#e4dfd3'; P.g.fillRect(0, 392, W, 160); P.line(0, 392, W, 392); if (e.scene === 'train') { P.rect(0, 440, W, 16, { fill: C.grey }); for (var i = 0; i < 6; i++) P.rect(60 + i * 160, 456, 34, 90, { fill: C.grey }); } else P.line(0, 512, W, 512, { w: 3 }); } });
      var off = (e.t * R.speed * (e.still ? 0 : 1)) % W, st = cached('strip' + id, W, H, px, function (g) { strip(Pen(g, v * 31 + 7), e, e.scene); });
      ctx.drawImage(st, -off, 0, W, H); ctx.drawImage(st, W - off, 0, W, H);
      if (e.scene === 'bus') { ctx.fillStyle = '#fff'; for (var i = 0; i < 9; i++) ctx.fillRect((i * 120 - e.t * 420 % 120 + 960) % 1080 - 60, 492, 56, 6); }
      var y = R.y + Math.sin(e.t * (e.scene === 'plane' ? 1.2 : 7)) * (e.scene === 'plane' ? 9 : 1.6);
      if (e.scene === 'plane') { ctx.strokeStyle = 'rgba(43,58,74,.4)'; ctx.lineWidth = 3; ctx.setLineDash([12, 12]); ctx.beginPath(); ctx.moveTo(0, y + 122); ctx.lineTo(258, y + 106); ctx.stroke(); ctx.setLineDash([]); }
      layer('veh', R.w, R.h, function (P) { R.draw(P, e); }, R.x, y);
      if (e.scene === 'bus') riders(ctx, e, R.x, y, [[88, 0, 47], [164, 3, 47], [240, 4, 47], [316, 5, 47], [392, 7, 47]]);
      if (e.scene === 'train') riders(ctx, e, R.x, y, [[76, 2, 45], [158, 1, 45], [240, 3, 45], [322, 8, 45], [404, 6, 45], [486, 7, 45]]);
      if (e.scene !== 'plane') [e.scene === 'bus' ? 96 : 110, e.scene === 'bus' ? 400 : 200, e.scene === 'bus' ? 0 : 440, e.scene === 'bus' ? 0 : 520].filter(Boolean).forEach(function (x) { ctx.save(); ctx.translate(R.x + x, y + 156); ctx.rotate(e.t * 9); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.beginPath(); ctx.arc(0, 0, e.scene === 'bus' ? 25 : 17, 0, 7); ctx.fillStyle = '#5b6878'; ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, 9, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(16, 0); ctx.stroke(); ctx.restore(); });
    } else {
      var s = (S[e.scene] || S.street)();
      layer('bg', W, H, s.bg);
      if (s.live && !s.liveTop) s.live(ctx, e);
      if (s.people) crowd(ctx, e, s.people);
      if (s.fg) layer('fg', W, H, s.fg);
      if (s.live && s.liveTop) s.live(ctx, e);
    }
    ctx.restore();
  }
  window.PlayScenes = { W: W, H: H, draw: draw, sky: sky, names: Object.keys(S).concat(Object.keys(RUN)), clear: function () { cache = {}; order = []; } };
})();
