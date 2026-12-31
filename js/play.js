/**
 * js/play.js — 模拟游学行程的播放器(trip-play.html#id=R101&plan=a)
 *  时间推进、画面和地图切换、时间轴、每天的清单、朗读、方案对比、复制行程。
 *  调试或分享某一刻:网址后面加 &e=第几个环节(从 0 数)。
 */
(async function () {
  await Store.init();
  UI.header('routes');
  var esc = UI.esc, main = document.getElementById('main'), q = {};
  location.hash.slice(1).split('&').forEach(function (s) { var k = s.split('='); q[k[0]] = k[1]; });
  var id = /^\w+$/.test(q.id || '') ? q.id : 'R101', D = window.PLAY[id], r = Store.get('routes', id);
  if (!D || !r || r.status !== 'published') { main.innerHTML = UI.empty('这条线路还没有模拟行程') + '<p class="center"><a class="btn" href="index.html#routes">看全部线路</a></p>'; return; }
  document.title = '模拟行程 · ' + r.title;
  var KIND = { move: '路上', eat: '用餐', study: '研学', play: '游玩', free: '自由活动', rest: '休息' }, SRC = { p: ['行程表', 'info'], a: ['公开时刻', 'ok'], q: ['待确认', 'warn'], '': ['推算', 'mut'] };
  var PL = Object.assign({}, (window.TRIPS[id] || {}).places, D.places), LUNAR = Date.UTC(2027, 1, 6);   // 2027 年正月初一

  // ---------- 把方案展开成一个个环节 ----------
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function hm(m) { m = ((m % 1440) + 1440) % 1440; return p2(Math.floor(m / 60)) + ':' + p2(Math.floor(m % 60)); }
  function build(plan) {
    var E = [], days = plan.days.map(function () { return []; });
    plan.days.forEach(function (parts, d) {
      parts.forEach(function (k) {
        D.parts[k].forEach(function (line) {
          var f = line.split('|'), src = f.length > 5 && /^[paq]$/.test(f[f.length - 1]) ? f.pop() : '', china = f[0][0] === 'C', c = f[0].replace('C', '').split(':'), at = f[3].split('>'), sc = f[2].split(':');
          var e = { i: E.length, day: d, t: d * 1440 + c[0] * 60 + +c[1] + (china ? 60 : 0), show: c.join(':'), china: china, kind: f[1], scene: sc[0], label: sc[1] || '', from: at[0], to: at[1] || '', x: f[4], d: f[5] || '', src: src };
          e.play = e.scene === 'sleep' ? 3 : Math.min(7.5, Math.max(3.4, 2.4 + (e.x + e.d).length * .09)) + (e.scene === 'plane' ? 2 : 0);
          days[d].push(e); E.push(e);
        });
      });
    });
    var sum = 0; E.forEach(function (e, i) { e.end = E[i + 1] ? E[i + 1].t : e.t + 30; e.at = sum; sum += e.play; });
    return { plan: plan, E: E, days: days, len: sum };
  }
  var ALL = {}; D.plans.forEach(function (p) { ALL[p.id] = build(p); });
  function dateOf(plan, d) { var s = plan.start.split('-'); return new Date(Date.UTC(+s[0], s[1] - 1, +s[2] + d)); }
  function dateText(plan, d) { var x = dateOf(plan, d); return (x.getUTCMonth() + 1) + '月' + x.getUTCDate() + '日 周' + '日一二三四五六'[x.getUTCDay()]; }
  function lunar(plan, d) { var n = Math.round((dateOf(plan, d) - LUNAR) / 864e5); return n >= 0 && n < 10 ? '初' + '一二三四五六七八九十'[n] : ''; }

  // ---------- 状态 ----------
  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var st = { P: ALL[q.plan] || ALL.a, i: 0, p: 0, on: false, speed: 1, view: 'auto', swap: null, t: 0, voice: false, talking: 0, day: -1, started: false }, cam = null, dirty = true;
  st.i = Math.max(0, Math.min(st.P.E.length - 1, parseInt(q.e, 10) || 0));
  function cur() { return st.P.E[st.i]; }

  main.innerHTML = '<div class="play-hd"><h1>模拟行程 · ' + esc(r.title) + '</h1><p class="mut small">这是按计划推演的一次"预演",不是最终安排。<a href="trip.html#id=' + id + '">看行程介绍</a></p></div>' +
    '<nav class="plans-nav" aria-label="选择方案">' + D.plans.map(function (p) { return '<button data-plan="' + p.id + '">' + esc(p.name) + (p.tag ? '<span class="tag tag-' + (p.tag === '推荐' ? 'ok' : 'warn') + '">' + esc(p.tag) + '</span>' : '') + '<small>' + dateText(p, 0) + '(' + lunar(p, 0) + ')– ' + dateText(p, 4) + '</small></button>'; }).join('') + '</nav>' +
    '<div class="player" id="player"><div class="left"><div class="stage"><canvas id="cv" role="img"></canvas><div class="clock"><span id="c-day"></span><b id="c-time"></b><span id="c-zone"></span> <small id="c-other"></small></div>' +
    '<button class="inset" id="inset" aria-label="切换画面和地图"><canvas id="cv2"></canvas></button><button class="bigplay" id="bigplay" aria-label="开始播放">▶</button></div><div class="now" id="now"></div></div>' +
    '<div class="dayl"><nav id="days" aria-label="选择哪一天"></nav><ol class="evs" id="evs"></ol></div>' +
    '<div class="bar"><div class="dlab" id="dlab"></div><div id="track" role="slider" tabindex="0" aria-label="时间轴" aria-valuemin="0"><div id="segs"></div><div id="knob"></div><div id="tip" hidden></div></div>' +
    '<div class="ctl"><button class="btn" id="b-play"></button><button class="btn btn-ghost" id="b-prev" aria-label="上一个环节">⏮</button><button class="btn btn-ghost" id="b-next" aria-label="下一个环节">⏭</button><select id="speed" aria-label="播放速度"><option value="0.5">0.5 倍速</option><option value="1" selected>1 倍速</option><option value="2">2 倍速</option><option value="4">4 倍速</option></select>' +
    '<span class="seg2" role="group" aria-label="看画面还是地图"><button data-view="auto">自动</button><button data-view="scene">画面</button><button data-view="map">地图</button></span><span class="grow"></span>' +
    ('speechSynthesis' in window ? '<button class="btn btn-ghost" id="b-voice" aria-pressed="false">🔇 朗读</button>' : '') + '<button class="btn btn-ghost" id="b-copy">复制这个方案</button>' + (document.fullscreenEnabled ? '<button class="btn btn-ghost" id="b-full">全屏</button>' : '') + '</div>' +
    '<p class="legend">' + Object.keys(KIND).map(function (k) { return '<span class="k-' + k + '"><i></i>' + KIND[k] + '</span>'; }).join('') + '<span><i class="sl"></i>睡觉</span></p></div></div>' +
    '<section><h2>四个方案有什么不同</h2><div class="table-wrap"><table class="cmp" id="cmp"></table></div></section><section><h2>资料说明</h2><ul class="about">' + D.about.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul></section>';
  var $ = function (x) { return document.getElementById(x); }, cv = $('cv'), cv2 = $('cv2');

  // ---------- 地图 ----------
  var YAMA = [35.6812, 139.7671, 35.6918, 139.7709, 35.6984, 139.7731, 35.7138, 139.777, 35.7278, 139.7709, 35.7381, 139.7609, 35.7365, 139.747, 35.7289, 139.711, 35.7123, 139.7038, 35.6896, 139.7006, 35.658, 139.7016, 35.634, 139.7157, 35.6197, 139.7286, 35.6285, 139.7388, 35.6457, 139.7476, 35.6554, 139.757];
  var RIVER = [[35.746, 139.796, 35.734, 139.812, 35.7205, 139.8055, 35.7108, 139.7985, 35.696, 139.7895, 35.6765, 139.787, 35.662, 139.7745, 35.652, 139.766], [35.777, 139.752, 35.763, 139.776, 35.7485, 139.812, 35.725, 139.837, 35.7, 139.851, 35.665, 139.853, 35.645, 139.851]];
  var STOPS = [['东京站', 35.6812, 139.7671], ['新宿', 35.6896, 139.7006], ['涩谷', 35.658, 139.7016], ['池袋', 35.7289, 139.711], ['滨松町', 35.6554, 139.757]];
  function my(lat) { return Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) * 180 / Math.PI; }
  function km(a, b) { var k = Math.cos(a[0] * Math.PI / 180); return Math.hypot(a[0] - b[0], (a[1] - b[1]) * k) * 111; }
  function pos(k) { return PL[k].p; }
  function here(e, p) {   // 现在在哪里;路线画成一条微弯的弧
    var a = pos(e.from); if (!e.to) return a; var b = pos(e.to), k = p * p * (3 - 2 * p); return arc(a, b, k);
  }
  function arc(a, b, k) { var dx = b[1] - a[1], dy = b[0] - a[0], h = Math.sin(k * Math.PI) * .1; return [a[0] + dy * k + Math.abs(dx) * h, a[1] + dx * k - (dx > 0 ? 1 : -1) * dy * h * .4]; }
  function leg(e) {   // 飞机上的几个环节连成一条线
    if (!e.to || !/plane|cabin/.test(e.scene)) return null; var E = st.P.E, a = e.i, b = e.i;
    while (E[a - 1] && E[a - 1].from === e.from && E[a - 1].to === e.to) a--; while (E[b + 1] && E[b + 1].from === e.from && E[b + 1].to === e.to) b++;
    return { t0: E[a].t, t1: E[b].end };
  }
  function flight(e, p) { var l = leg(e); return l ? (e.t + (e.end - e.t) * p - l.t0) / (l.t1 - l.t0) : null; }
  function camera(e) {
    var pts = e.to ? [pos(e.from), pos(e.to)] : null, lat, lon, span;
    if (!pts) { var c = pos(e.from); return [c[0], c[1], c[1] < 130 ? 6 : .17]; }
    lat = (pts[0][0] + pts[1][0]) / 2; lon = (pts[0][1] + pts[1][1]) / 2; span = Math.max(Math.abs(pts[0][1] - pts[1][1]) * 1.7, Math.abs(pts[0][0] - pts[1][0]) * 1.25 * 16 / 9 * 1.7, lon < 130 ? 4 : .1);
    return [lat + (span > 5 ? 1 : 0), lon, span];
  }
  function drawMap(g, e, p, small) {
    var W = 960, H = 540, c = cam, s = W / c[2], X = function (o) { return W / 2 + (o - c[1]) * s; }, Y = function (a) { return H / 2 - (my(a) - my(c[0])) * s; }, INK = '#2b3a4a', near = c[2] < 1.6, m = small ? 1.9 : 1;
    g.fillStyle = '#d4e9f7'; g.fillRect(0, 0, W, H); g.lineJoin = g.lineCap = 'round';
    PLAY_MAP[near ? 'near' : 'wide'].forEach(function (a) { g.beginPath(); for (var i = 0; i < a.length; i += 2) g.lineTo(X(a[i]), Y(a[i + 1])); g.closePath(); g.fillStyle = '#fbf3df'; g.fill(); g.strokeStyle = INK; g.lineWidth = 2 * m; g.stroke(); });
    function curve(a, b, k0, k1) { g.beginPath(); for (var i = 0; i <= 40; i++) { var q = arc(a, b, k0 + (k1 - k0) * i / 40); g.lineTo(X(q[1]), Y(q[0])); } g.stroke(); }
    if (near) { g.strokeStyle = '#bfe0f3'; g.lineWidth = 9 * m; RIVER.forEach(function (v) { g.beginPath(); for (var i = 0; i < v.length; i += 2) g.lineTo(X(v[i + 1]), Y(v[i])); g.stroke(); }); g.strokeStyle = '#8cc98a'; g.lineWidth = 6 * m; g.beginPath(); for (var i = 0; i < YAMA.length; i += 2) g.lineTo(X(YAMA[i + 1]), Y(YAMA[i])); g.closePath(); g.stroke(); if (!small && c[2] < .35) text('山手线', X(139.7006) - 34, Y(35.7), 15, '#4d8a50'); }
    function text(t, x, y, size, col, al) { g.font = '700 ' + size * (small ? 2 : 1) + 'px "PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif'; g.textAlign = al || 'center'; g.textBaseline = 'middle'; g.lineWidth = 5; g.strokeStyle = 'rgba(255,255,255,.92)'; g.strokeText(t, x, y); g.fillStyle = col || INK; g.fillText(t, x, y); }
    // 今天走过和要走的路线
    var seen = {}, L = st.P.days[e.day], fk = flight(e, p), k = fk === null ? p * p * (3 - 2 * p) : fk;
    L.forEach(function (o) { if (!o.to || o === e || seen[o.from + o.to] || o.from === e.from && o.to === e.to) return; seen[o.from + o.to] = 1; g.setLineDash([3, 11]); g.strokeStyle = o.i < e.i ? '#6b7787' : '#b5bfca'; g.lineWidth = 3.4 * m; curve(pos(o.from), pos(o.to), 0, 1); g.setLineDash([]); });
    if (e.to) { g.setLineDash([12, 10]); g.strokeStyle = '#e5862d'; g.lineWidth = 4 * m; curve(pos(e.from), pos(e.to), 0, 1); g.setLineDash([]); g.lineWidth = 7 * m; curve(pos(e.from), pos(e.to), 0, k); }
    var marks = {}, boxes = [];
    [e.to, e.from].concat(L.map(function (o) { return o.from; }), L.map(function (o) { return o.to; })).forEach(function (key) {
      if (!key || marks[key]) return; marks[key] = 1; var q = pos(key), x = X(q[1]), y = Y(q[0]), hot = key === e.from || key === e.to; if (x < -40 || x > W + 40 || y < -20 || y > H + 20) return;
      g.beginPath(); g.arc(x, y, (hot ? 9 : 6) * m, 0, 7); g.fillStyle = hot ? '#ef7f6d' : '#fff'; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.6 * m; g.stroke();
      if (small && !hot) return; var n = PL[key].n, size = hot ? 21 : 16, w = n.length * size * (small ? 2 : 1), h = size * (small ? 2.2 : 1.4), way = [[0, 25 * m], [0, -24 * m], [w / 2 + 20, 0], [-w / 2 - 20, 0]].map(function (o) { return [Math.max(w / 2 + 6, Math.min(W - w / 2 - 6, x + o[0])) - w / 2, y + o[1] - h / 2, w, h]; }).find(function (b) { return !boxes.some(function (z) { return b[0] < z[0] + z[2] && z[0] < b[0] + b[2] && b[1] < z[1] + z[3] && z[1] < b[1] + b[3]; }); });
      if (!way && !hot) return; way = way || [x - w / 2, y + 12, w, h]; boxes.push(way); text(n, way[0] + w / 2, way[1] + h / 2, size, hot ? INK : '#5b6878');
    });
    if (near && !small && c[2] < .6) STOPS.forEach(function (t) { var x = X(t[2]), y = Y(t[1]), w = t[0].length * 14, b = [x + 8, y - 9, w, 18]; if (x < 0 || x > W - w || y < 10 || y > H - 10 || boxes.some(function (z) { return b[0] < z[0] + z[2] && z[0] < b[0] + w && b[1] < z[1] + z[3] && z[1] < b[1] + 18; })) return; g.fillStyle = '#4d8a50'; g.fillRect(x - 5, y - 5, 10, 10); text(t[0], x + 11, y, 14, '#4d8a50', 'left'); });
    var at = e.to ? arc(pos(e.from), pos(e.to), k) : pos(e.from), x = X(at[1]), y = Y(at[0]) - (e.to ? 0 : 20 * m);
    g.beginPath(); g.arc(x, y, 21 * m, 0, 7); g.fillStyle = '#fbd062'; g.fill(); g.strokeStyle = INK; g.lineWidth = 3 * m; g.stroke(); g.font = 22 * m + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = INK; g.fillText({ plane: '✈️', cabin: '✈️', bus: '🚌', train: '🚃' }[e.scene] || (e.scene === 'sleep' ? '🌙' : '🚶'), x, y + 1);
    if (!small) { var bar = near ? (c[2] > .5 ? 20 : c[2] > .2 ? 5 : 2) : 500, w2 = bar / (111 * Math.cos(c[0] * Math.PI / 180)) * s; g.lineWidth = 3; g.strokeStyle = INK; g.beginPath(); g.moveTo(24, H - 34); g.lineTo(24, H - 26); g.lineTo(24 + w2, H - 26); g.lineTo(24 + w2, H - 34); g.stroke(); text(bar + ' 公里', 24 + w2 / 2, H - 44, 14); }
  }

  // ---------- 画一帧 ----------
  function fit(c) { var w = c.clientWidth, k = Math.min(2, window.devicePixelRatio || 1), n = Math.round(w * k); if (n && c.width !== n) { c.width = n; c.height = Math.round(n * 9 / 16); } return c.width / 960; }
  function frame() {
    var e = cur(), min = e.t + (e.end - e.t) * st.p, far = e.to && km(pos(e.from), pos(e.to)) > 9;
    var map = st.view === 'map' || st.view === 'auto' && (st.swap === null ? far && st.p < (e.scene === 'cabin' ? 0 : .52) : st.swap);
    function paint(c, isMap, small) {
      var k = fit(c), g = c.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0);
      if (isMap) drawMap(g, e, st.p, small);
      else PlayScenes.draw(g, { scene: e.scene, label: e.label, mins: min - (e.china ? 60 : 0), china: e.china, t: st.t, prog: st.p, still: calm, px: Math.ceil(k * 4) / 4 });
    }
    paint(cv, map); if ($('inset').offsetWidth) paint(cv2, !map, true);
    var local = min - (e.china ? 60 : 0), d = Math.floor(local / 1440);
    $('c-time').textContent = hm(local); $('c-day').textContent = '第 ' + (e.day + 1) + ' 天 · ' + dateText(st.P.plan, d); $('c-zone').textContent = e.china ? '成都时间' : '东京时间'; $('c-other').textContent = (e.china ? '东京 ' + hm(min) : '成都 ' + hm(min - 60));
    $('knob').style.left = (e.at + e.play * st.p) / st.P.len * 100 + '%';
  }
  var last = 0;
  function loop(now) {
    var dt = Math.min(.1, (now - last) / 1000 || 0), e = cur(); last = now;
    if (st.on) {
      if (!calm) st.t += dt;
      st.p += dt * st.speed / e.play;
      if (st.p >= 1) {
        if (st.talking && now - st.talking < 20000) st.p = .999;
        else if (st.i < st.P.E.length - 1) go(st.i + 1, 0, true); else { st.p = 1; play(false); }
      }
      dirty = true;
    }
    var c = camera(cur());
    if (!cam) cam = c; else { var k = calm ? 1 : 1 - Math.exp(-dt * 3.2), a = Math.log(cam[2]), b = Math.log(c[2]); if (Math.abs(a - b) + Math.abs(cam[1] - c[1]) / c[2] + Math.abs(cam[0] - c[0]) / c[2] > .002) { cam = [cam[0] + (c[0] - cam[0]) * k, cam[1] + (c[1] - cam[1]) * k, Math.exp(a + (b - a) * k)]; dirty = true; } }
    if (dirty) { dirty = false; frame(); }
    requestAnimationFrame(loop);
  }

  // ---------- 文字部分 ----------
  function maps(k) {
    var p = PL[k]; if (!p || p.soft || !p.a) return '';
    return ' <a class="small" target="_blank" rel="noopener" href="' + esc('https://apis.map.qq.com/uri/v1/marker?marker=coord:' + p.p[0] + ',' + p.p[1] + ';title:' + encodeURIComponent(p.n) + ';addr:' + encodeURIComponent(p.a) + '&referer=ETWeb') + '">腾讯地图</a> <a class="small" target="_blank" rel="noopener" href="' + esc('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(p.ja + ' ' + p.a)) + '">Google 地图</a>';
  }
  function where(e) { return e.to ? PL[e.from].n + ' → ' + PL[e.to].n : PL[e.from].n; }
  function long(m) { var h = Math.floor(m / 60); return (h ? h + ' 小时' : '') + (m % 60 ? (h ? ' ' : '') + m % 60 + ' 分钟' : ''); }
  function text() {
    var e = cur(), s = SRC[e.src];
    $('now').innerHTML = '<h2 class="k-' + e.kind + '"><span class="kind">' + KIND[e.kind] + '</span>' + esc(e.x) + '<span class="tag tag-' + s[1] + '">' + s[0] + '</span></h2><p>' + esc(e.d) + '</p><p class="mut small">' + esc(where(e)) + ' · ' + (e.scene === 'sleep' ? '到第二天早上' : '约 ' + long(e.end - e.t)) + maps(e.to || e.from) + '</p>';
    cv.setAttribute('aria-label', e.show + ' ' + e.x + '。' + where(e));
    if (st.day !== e.day) { st.day = e.day; list(); }
    var box = $('evs'), on = box.querySelector('.on'), b = box.querySelector('[data-i="' + e.i + '"]'); if (on) { on.classList.remove('on'); on.removeAttribute('aria-current'); } b.classList.add('on'); b.setAttribute('aria-current', 'step');
    box.scrollTop = b.offsetTop - box.clientHeight * .38;
    $('track').setAttribute('aria-valuenow', e.i); $('track').setAttribute('aria-valuetext', '第 ' + (e.day + 1) + ' 天 ' + e.show + ' ' + e.x);
  }
  function list() {
    $('days').innerHTML = st.P.days.map(function (d, i) { var x = dateOf(st.P.plan, i); return '<button data-day="' + i + '"' + (i === st.day ? ' class="on" aria-current="true"' : '') + '>第' + (i + 1) + '天<small>' + (x.getUTCMonth() + 1) + '/' + x.getUTCDate() + '</small></button>'; }).join('');
    $('evs').innerHTML = st.P.days[st.day].map(function (e) { return '<li><button class="k-' + e.kind + '" data-i="' + e.i + '"><time>' + e.show + '</time><span>' + esc(e.x) + (e.src === 'q' ? ' <span class="q">待确认</span>' : '') + '</span></button></li>'; }).join('');
  }
  function hours(P) { var o = {}; P.E.forEach(function (e) { if (e.scene !== 'sleep') o[e.kind] = (o[e.kind] || 0) + e.end - e.t; }); return o; }
  function h1(m) { return (Math.round(m / 30) / 2) + ' 小时'; }
  function compare() {
    var ps = D.plans, on = function (p) { return p.id === st.P.plan.id ? ' class="on"' : ''; };
    function row(name, fn) { return '<tr><th scope="row">' + name + '</th>' + ps.map(function (p) { return '<td' + on(p) + '>' + fn(p, ALL[p.id]) + '</td>'; }).join('') + '</tr>'; }
    function first(P, fn) { return P.E.find(fn); }
    $('cmp').innerHTML = '<thead><tr><th></th>' + ps.map(function (p) { return '<th scope="col"' + on(p) + '>' + esc(p.name) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      row('适合什么情况', function (p) { return esc(p.why); }) + row('日期', function (p) { return dateText(p, 0) + '<br>到 ' + dateText(p, 4); }) +
      row('去程', function (p, P) { return P.E.filter(function (e) { return e.day === 0 && e.scene === 'plane'; }).map(function (e) { return esc(PL[e.from].n.replace('国际机场', '').replace('第 3 航站楼', '') + ' → ' + PL[e.to].n.replace('国际机场', '').replace('第 3 航站楼', '')) + ' <span class="tag tag-' + SRC[e.src][1] + '">' + SRC[e.src][0] + '</span>'; }).join('<br>'); }) +
      row('第一天到酒店', function (p, P) { return first(P, function (e) { return e.scene === 'lobby'; }).show; }) +
      row('第 2 天下午', function (p) { return p.days[1].indexOf('d2_school') >= 0 ? '日本初中交流' : '科学技术馆'; }) + row('第 3 天离园', function (p, P) { return P.days[2].filter(function (e) { return e.scene === 'bus'; }).pop().show; }) +
      row('第 4 天傍晚', function (p) { return p.days[3].indexOf('d4_todai') >= 0 ? '东京大学参观、交流、晚餐' : '回酒店休息'; }) +
      row('五天时间分配', function (p, P) { var o = hours(P), all = 0, k; for (k in o) all += o[k]; return '<div class="mix">' + Object.keys(KIND).map(function (k) { return '<i class="k-' + k + '" style="width:' + o[k] / all * 100 + '%"></i>'; }).join('') + '</div>研学 ' + h1(o.study) + ',游玩 ' + h1(o.play) + '<br>自由活动和休息 ' + h1(o.free + o.rest) + '<br>用餐 ' + h1(o.eat) + ',路上 ' + h1(o.move); }) +
      row('还要确认', function (p) { return '<ul>' + p.check.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ul>'; }) + row('', function (p) { return '<button class="btn btn-sm" data-start="' + p.id + '">▶ 播放这个方案</button>'; }) + '</tbody>';
  }
  function copyText() {
    var P = st.P, p = P.plan;
    return '【' + r.title + ' · 模拟行程】' + p.name + '\n' + dateText(p, 0) + ' – ' + dateText(p, 4) + '\n' + p.why + '\n\n' + P.days.map(function (d, i) { return '【第 ' + (i + 1) + ' 天】' + dateText(p, i) + '\n' + d.map(function (e, n) { var z = n === 0 || d[n - 1].china !== e.china; return (z && (e.china || n) ? (e.china ? '(以下为成都时间)\n' : '(以下为东京时间)\n') : '') + e.show + ' ' + e.x + (e.src === 'q' ? '(待确认)' : '') + (e.d ? '。' + e.d : ''); }).join('\n'); }).join('\n\n') + '\n\n【还要确认】\n' + p.check.map(function (c) { return '· ' + c; }).join('\n') + '\n\n以上是模拟,时间会按航班和接待情况调整。';
  }

  // ---------- 操作 ----------
  function hush() { st.talking = 0; if ('speechSynthesis' in window) speechSynthesis.cancel(); }
  function speak() {
    hush(); if (!st.voice || !st.on) return;
    var e = cur(), u = new SpeechSynthesisUtterance(e.x + '。' + e.d), v = speechSynthesis.getVoices().find(function (v) { return /^zh([-_]CN)?$/i.test(v.lang); }), tick = performance.now();
    u.lang = 'zh-CN'; if (v) u.voice = v; u.rate = Math.min(1.6, .95 * Math.max(1, st.speed * .7)); st.talking = tick;
    u.onend = u.onerror = function () { if (st.talking === tick) st.talking = 0; }; speechSynthesis.speak(u);
  }
  function go(i, p, auto) { st.i = Math.max(0, Math.min(st.P.E.length - 1, i)); st.p = p || 0; st.swap = null; dirty = true; text(); if (auto || st.on) speak(); else hush(); }
  function play(on) {
    if (on && st.i === st.P.E.length - 1 && st.p >= 1) go(0, 0);
    st.on = on; if (on) st.started = true; $('b-play').textContent = on ? '⏸ 暂停' : '▶ 播放'; $('bigplay').hidden = st.started; if (on) speak(); else hush();
  }
  function choose(pid, keep) {
    var was = keep ? cur() : null; st.P = ALL[pid]; st.day = -1; cam = null;
    var E = st.P.E, i = was ? E.findIndex(function (e) { return e.day === was.day; }) : 0;
    document.querySelectorAll('[data-plan]').forEach(function (b) { b.classList.toggle('on', b.dataset.plan === pid); b.setAttribute('aria-pressed', b.dataset.plan === pid); });
    $('segs').innerHTML = E.map(function (e, n) { return '<i class="k-' + e.kind + (e.scene === 'sleep' ? ' sl' : '') + (n && E[n - 1].day !== e.day ? ' d' : '') + '" style="flex:' + e.play.toFixed(2) + ' 1 0"></i>'; }).join('');
    $('dlab').innerHTML = st.P.days.map(function (d, i) { var w = d.reduce(function (s, e) { return s + e.play; }, 0); return '<span style="flex:' + w.toFixed(2) + ' 1 0"><b>第 ' + (i + 1) + ' 天</b> <em>' + dateText(st.P.plan, i) + '</em></span>'; }).join('');
    $('track').setAttribute('aria-valuemax', E.length - 1); history.replaceState(null, '', '#id=' + id + '&plan=' + pid); compare(); go(i, 0);
  }
  function at(ev) { var b = $('track').getBoundingClientRect(), s = Math.max(0, Math.min(.9999, (ev.clientX - b.left) / b.width)) * st.P.len, i = st.P.E.findIndex(function (e) { return s < e.at + e.play; }); return { i: i, p: (s - st.P.E[i].at) / st.P.E[i].play, x: ev.clientX - b.left, w: b.width }; }
  var drag = false, tr = $('track');
  function tip(a) { var e = st.P.E[a.i], t = $('tip'); t.hidden = false; t.textContent = '第 ' + (e.day + 1) + ' 天 ' + e.show + ' ' + e.x; var h = t.offsetWidth / 2; t.style.left = Math.max(h, Math.min(a.w - h, a.x)) + 'px'; }
  tr.onpointerdown = function (ev) { drag = true; tr.setPointerCapture(ev.pointerId); var a = at(ev); go(a.i, a.p); tip(a); };
  tr.onpointermove = function (ev) { var a = at(ev); tip(a); if (drag) { if (a.i !== st.i) go(a.i, a.p); else { st.p = a.p; dirty = true; } } };
  tr.onpointerup = tr.onpointercancel = function (ev) { drag = false; if (ev.pointerType !== 'mouse') $('tip').hidden = true; }; tr.onpointerleave = function () { if (!drag) $('tip').hidden = true; };
  main.addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b) return; var d = b.dataset;
    if (d.plan) choose(d.plan, true); else if (d.start) { choose(d.start); play(true); $('player').scrollIntoView({ block: 'center' }); }
    else if (d.day) go(st.P.days[d.day][0].i, 0); else if (d.i) go(+d.i, 0);
    else if (d.view) { st.view = d.view; st.swap = null; views(); dirty = true; }
    else if (b.id === 'inset') { if (st.view === 'auto') { var e = cur(), far = e.to && km(pos(e.from), pos(e.to)) > 9; st.swap = !(st.swap === null ? far && st.p < (e.scene === 'cabin' ? 0 : .52) : st.swap); } else { st.view = st.view === 'map' ? 'scene' : 'map'; views(); } dirty = true; }
    else if (b.id === 'b-play' || b.id === 'bigplay') play(!st.on); else if (b.id === 'b-prev') go(st.p > .4 && st.on ? st.i : st.i - 1, 0); else if (b.id === 'b-next') go(st.i + 1, 0);
    else if (b.id === 'b-copy') UI.copy(copyText(), '已复制这个方案'); else if (b.id === 'b-voice') { st.voice = !st.voice; b.textContent = (st.voice ? '🔊' : '🔇') + ' 朗读'; b.setAttribute('aria-pressed', st.voice); speak(); }
    else if (b.id === 'b-full') { if (document.fullscreenElement) document.exitFullscreen(); else $('player').requestFullscreen(); }
  });
  function views() { document.querySelectorAll('[data-view]').forEach(function (b) { b.classList.toggle('on', b.dataset.view === st.view); b.setAttribute('aria-pressed', b.dataset.view === st.view); }); }
  $('speed').onchange = function () { st.speed = +this.value; };
  document.addEventListener('keydown', function (ev) {
    if (/INPUT|SELECT|TEXTAREA/.test(ev.target.tagName) || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.key === ' ' && ev.target.tagName !== 'BUTTON' && ev.target.tagName !== 'A') { ev.preventDefault(); play(!st.on); } else if (ev.key === 'ArrowRight') { ev.preventDefault(); go(st.i + 1, 0); } else if (ev.key === 'ArrowLeft') { ev.preventDefault(); go(st.i - 1, 0); }
  });
  window.addEventListener('resize', function () { dirty = true; }); window.addEventListener('pagehide', hush); document.addEventListener('fullscreenchange', function () { dirty = true; });
  window.addEventListener('hashchange', function () { location.reload(); });
  var start = st.i; views(); choose(st.P.plan.id); if (start) go(start, .5); play(false); $('bigplay').hidden = false; requestAnimationFrame(loop);
  window.TripPlay = { st: st, all: ALL, go: go, play: play, copyText: copyText };
})();
