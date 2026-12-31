/**
 * js/trip.js — 线路详情页(trip.html#id=线路编号)
 *  有详细行程(trip-data.js)的线路:五天一览表 + 每天时间表 + 吃住 + 地图 + 复制行程;其他线路:亮点 + 行程简版。
 *  后台「研学成本」确认过的安排(航班、酒店、参观、三餐……)会替换草稿里对应的内容,并标上「已确认」。
 *  报名和评论直接在页面里,不用弹窗。
 */
(async function () {
  await Store.init();
  UI.header('routes');
  var esc = UI.esc, main = document.getElementById('main'), id = (location.hash.match(/id=(\w+)/) || [])[1], r = Store.get('routes', id);
  window.addEventListener('hashchange', function () { var n = (location.hash.match(/^#id=(\w+)/) || [])[1]; if (n && n !== id) location.reload(); });
  if (!r || r.status !== 'published') { main.innerHTML = UI.empty('没有找到这条线路,可能已经下架') + '<p class="center"><a class="btn" href="index.html#routes">看全部线路</a></p>'; return; }
  document.title = r.title + ' · 行知研学';
  var live = Store.confirmedTrip(r.id), fixed = live.data ? live.data.items : [], draft = TRIPS[r.id];
  var T = draft && merge(draft), C = !draft && fixed.length ? merge(null) : null, KIND = { move: '路上', rest: '休整', study: '研学', play: '玩', eat: '吃', info: '安排' };
  function lines(t) { return String(t || '').split('\n').filter(Boolean); }

  // ---------- 已确认的安排 ----------
  /** 草稿 + 已确认的安排 → 页面用的行程(不改动 TRIPS)。没有草稿的线路传 null */
  function merge(base) {
    var t = base ? JSON.parse(JSON.stringify(base)) : { places: {}, days: [], hotels: [], facts: [], notes: [] }, n = Number(r.days) || 1, i;
    if (!base) for (i = 0; i < n; i++) t.days.push({ items: [], eat: [], table: {} });
    if (!fixed.length) return t;
    var MEAL = { breakfast: '早餐', lunch: '午餐', dinner: '晚餐' }, WHEN = { '早上': '08', '上午': '09', '接着': '11', '中午': '12', '下午': '14', '傍晚': '17', '晚上': '19' }, hotels = [], nights = {};
    function clock(s) { return /^\d\d:/.test(s) ? s.slice(0, 5) : WHEN[s] || ''; }
    fixed.forEach(function (c, i) {
      var d = t.days[c.day - 1], key = 'c' + i, way = [c.from_place, c.to_place].filter(Boolean).join(' → '), time = [c.time_start, c.time_end].filter(Boolean).join('–');
      if (!d) return;
      if (c.title) t.places[key] = { n: c.title, ja: c.title, a: c.address || '' };
      if (c.category === 'hotel') {
        var last = Number(c.day_end) || Number(c.day) + 1;
        for (var k = Number(c.day); k < last; k++) (nights[k] = nights[k] || []).push(c.title);
        hotels.push([key, '已预订 · ' + md(c.day - 1) + '入住' + (c.day_end ? ',' + md(c.day_end - 1) + '退房' : ''), c.public_note || '']); return;
      }
      if (c.category === 'meal') {
        d.eat = d.eat.filter(function (e) { return e[3] || e[0].indexOf(MEAL[c.meal]) !== 0; });
        d.eat.push([MEAL[c.meal], key, [c.time_start, c.public_note].filter(Boolean).join(' · '), 1]); return;
      }
      var flight = c.category === 'flight', x = flight ? [c.vendor, c.flight_no].filter(Boolean).join(' ') || '航班' : c.title;
      var it = { t: time || '当天', ok: 1, k: { flight: 'move', transfer: 'move', school: 'study', company: 'study', ticket: 'play' }[c.category] || 'info', x: x,
        d: [way, flight ? '' : c.vendor, flight && time ? '时间为当地时间' : '', c.public_note].filter(Boolean).join('。'), at: c.address ? [key] : [] };
      if (flight && c.time_end && c.time_start > c.time_end) it.d += '。次日到达';
      var at = d.items.findIndex(function (o) { return o.slot === c.category; });
      if (at >= 0) { d.items.splice(at, 1, it); return; }   // 草稿里的占位换成确认的内容
      at = c.time_start ? d.items.findIndex(function (o) { return clock(o.t) > c.time_start; }) : 0;
      d.items.splice(at < 0 ? d.items.length : at, 0, it);
    });
    t.days.forEach(function (d) { var o = ['早餐', '午餐', '晚餐'], at = function (e) { return o.indexOf(e[0].slice(0, 2)); }; d.eat.sort(function (a, b) { return at(a) - at(b); }); });
    if (hotels.length) {
      t.hotels = hotels; t.hotelOk = true;
      for (var k = 1, open = 0; k < n; k++) if (nights[k]) t.days[k - 1].table.stay = nights[k].join(' / '); else open++;
      t.hotelNote = open ? '下面是已经预订的酒店,还有 ' + open + ' 晚在安排中。' : '酒店已经预订。';
      t.facts = t.facts.map(function (f) { return f[0] === '住宿' ? ['住宿', hotels.map(function (h) { return t.places[h[0]].n; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).join('、')] : f; });
    }
    var out = fixed.find(function (c) { return c.category === 'flight' && c.from_place; });
    if (out) t.facts = t.facts.map(function (f) { return f[0] === '出发' ? ['出发', out.from_place] : f; });
    return t;
  }

  // ---------- 日期 ----------
  function dayDate(i) { var d = Store.parseTs(r.start_date); if (d) d.setDate(d.getDate() + i); return d; }
  function md(i) { var d = dayDate(i); return d ? (d.getMonth() + 1) + '月' + d.getDate() + '日' : ''; }
  function wk(i) { var d = dayDate(i); return d ? '周' + '日一二三四五六'[d.getDay()] : ''; }
  function range() { var d = dayDate(0), n = Number(r.days) || 1; return d ? d.getFullYear() + '年' + md(0) + (n > 1 ? '–' + md(n - 1) : '') : r.start_date; }

  // ---------- 地图 ----------
  function tmap(p) {   // 腾讯地图 URI:在坐标处标一个点
    return 'https://apis.map.qq.com/uri/v1/marker?marker=' + encodeURIComponent('coord:' + p.p.join(',') + ';title:' + p.n + ';addr:' + p.a) + '&referer=ETWeb';
  }
  function gmap(p) { return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(p.ja + ' ' + p.a); }
  function place(k, note) {
    var p = (T || C).places[k];
    return '<div class="place"><div><b>' + esc(p.n) + '</b>' + (p.ja !== p.n ? ' <span lang="ja">' + esc(p.ja) + '</span>' : '') + (p.a ? '<small lang="ja">' + esc(p.a) + '</small>' : '') + (note ? '<p>' + esc(note) + '</p>' : '') + '</div>' +
      '<div class="maps">' + (p.p ? '<a href="' + esc(tmap(p)) + '" target="_blank" rel="noopener">腾讯地图</a>' : '') + '<a href="' + esc(gmap(p)) + '" target="_blank" rel="noopener">Google 地图</a></div></div>';
  }

  // ---------- 复制用的文字 ----------
  function itemText(x) { return '· ' + x.t + ' ' + x.x + (x.ok ? '(已确认)' : '') + (x.d ? '。' + x.d : '') + (x.at && x.at.length ? '\n  地点:' + x.at.map(function (k) { return (T || C).places[k].n; }).join('、') : ''); }
  function dayText(i) {
    var d = T.days[i], out = ['【第 ' + (i + 1) + ' 天】' + md(i) + ' ' + wk(i) + '|' + d.title];
    d.items.forEach(function (x) { out.push(itemText(x)); });
    (d.plans || []).forEach(function (p) { out.push('◇ ' + p.name + '(' + p.when + ')'); p.items.forEach(function (x) { out.push(itemText(x)); }); });
    out.push('吃:' + d.eat.map(function (e) { return e[0] + ' → ' + T.places[e[1]].n + (e[3] ? '(已订)' : ''); }).join(';'));
    if (d.table.stay !== '—') out.push('住:' + (T.hotelOk ? d.table.stay : T.places[T.hotels[0][0]].n + '(首选,待预订)'));
    return out.join('\n');
  }
  /** 地址统一列在最后,每个地点只写一次(日文名方便问路) */
  function addrText(days, extra) {
    var seen = {}, out = [];
    function add(k) { if (seen[k]) return; seen[k] = 1; var p = T.places[k]; out.push('· ' + [p.n, p.ja !== p.n ? p.ja : '', p.a].filter(Boolean).join('|')); }
    days.forEach(function (d) {
      d.items.concat.apply(d.items, (d.plans || []).map(function (p) { return p.items; })).forEach(function (x) { (x.at || []).forEach(add); });
      d.eat.forEach(function (e) { add(e[1]); });
    });
    (extra || []).forEach(add);
    return '【地址】\n' + out.join('\n');
  }
  function allText() {
    if (!T) return r.title + '\n' + range() + '\n\n' + lines(r.itinerary).join('\n') + (C ? '\n\n【已确认的安排】\n' + C.days.map(function (d, i) { return d.items.map(itemText).concat(d.eat.map(function (e) { return '· ' + e[0] + ' ' + C.places[e[1]].n; })).map(function (s) { return md(i) + ' ' + s; }).join('\n'); }).concat(C.hotels.map(function (h) { return '住:' + C.places[h[0]].n + '(' + h[1] + ')'; })).filter(Boolean).join('\n') : '');
    var hs = T.hotels.map(function (h) { return h[0]; });
    return '【' + r.title + '】' + range() + '\n\n' + T.days.map(function (d, i) { return dayText(i); }).join('\n\n') + '\n\n【酒店】\n' +
      T.hotels.map(function (h) { return '· ' + h[1] + ':' + T.places[h[0]].n; }).join('\n') + '\n' + T.hotelNote + '\n\n' + addrText(T.days, hs) + '\n\n【说明】\n' + T.notes.map(function (n) { return '· ' + n; }).join('\n');
  }
  function oneDay(i) { return r.title + '\n' + dayText(i) + '\n\n' + addrText([T.days[i]]); }

  // ---------- 页面 ----------
  function hero() {
    var s = UI.routeStats(r), facts = T ? T.facts : [['时间', r.days + ' 天'], ['目的地', r.destination]];
    return '<section class="trip-hero"><div class="wrap"><div class="trip-pic">' + (T ? '<img src="' + T.cover + '" alt="手绘:' + esc(r.title) + '" width="640" height="320">' : UI.cover(r, 'big')) + '</div><div>' +
      '<p class="trip-date">' + esc(range()) + '</p><h1>' + esc(r.title) + '</h1><p class="lead">' + esc(r.summary) + '</p>' + (fixed.length ? '<p class="trip-ok"><span class="tag tag-ok">' + fixed.length + ' 项安排已确认</span> <span class="small mut">更新于 ' + esc(UI.cnDate(Store.ts(new Date(live.data.published_at)))) + ',其余仍是计划</span></p>' : '') +
      '<dl class="facts">' + facts.concat([['适合', r.age_range || '不限'], ['费用', UI.priceHtml(r), 1]]).map(function (f) { return '<div><dt>' + esc(f[0]) + '</dt><dd>' + (f[2] ? f[1] : esc(f[1])) + '</dd></div>'; }).join('') + '</dl>' +
      '<div class="hero-cta"><a class="btn btn-accent" href="#join" data-go="join">报名</a>' + (draft && draft.play ? '<a class="btn" href="trip-play.html#id=' + r.id + '">▶ 看模拟行程</a>' : '') + '<button class="btn btn-ghost" data-copy="all">复制全部行程</button><span id="like-box"></span></div>' +
      (s.rating ? '<p class="small mut" style="margin:12px 0 0">' + UI.stars(s.rating) + ' ' + s.rating.toFixed(1) + ' · ' + s.reviews + ' 条评论</p>' : '') + '</div></div></section>';
  }
  function item(x) {
    return '<li class="k-' + x.k + '"><time>' + esc(x.t) + '</time><div><h4><span class="kind">' + KIND[x.k] + '</span>' + esc(x.x) + (x.ok ? ' <span class="tag tag-ok">已确认</span>' : '') + '</h4>' + (x.d ? '<p>' + esc(x.d) + '</p>' : '') + (x.at || []).map(function (k) { return place(k); }).join('') + '</div></li>';
  }
  function eats(d) { return '<div class="eat"><h3>这一天在哪吃</h3>' + d.eat.map(function (e) { return '<div class="eat-row"><span class="meal">' + esc(e[0]) + (e[3] ? '<span class="tag tag-ok">已订</span>' : '') + '</span>' + place(e[1], e[2]) + '</div>'; }).join('') + '</div>'; }
  function stays(t) { return '<div class="hotels">' + t.hotels.map(function (h, i) { var on = t.hotelOk || !i; return '<div class="hotel' + (on ? ' first' : '') + '"><span class="tag ' + (on ? 'tag-ok' : 'tag-mut') + '">' + esc(h[1]) + '</span>' + place(h[0], h[2]) + '</div>'; }).join('') + '</div>'; }
  function day(d, i) {
    return '<section class="day" id="day' + (i + 1) + '"><header><img src="' + d.img + '" alt="" width="640" height="320" loading="lazy"><div><p class="day-no">第 ' + (i + 1) + ' 天 · ' + esc(md(i) + ' ' + wk(i)) + ' · ' + esc(d.label) + '</p><h2>' + esc(d.title) + '</h2><p>' + esc(d.goal) + '</p>' +
      '<button class="btn btn-ghost btn-sm" data-copy="' + i + '">复制这一天</button></div></header>' +
      '<ol class="tl">' + d.items.map(item).join('') + '</ol>' +
      (d.plans ? '<div class="plans">' + d.plans.map(function (p) { return '<div class="plan"><h3>' + esc(p.name) + '</h3><p class="mut">' + esc(p.when) + '</p><ol class="tl">' + p.items.map(item).join('') + '</ol></div>'; }).join('') + '</div>' : '') +
      eats(d) + '</section>';
  }
  function full() {
    var cols = [['am', '上午'], ['noon', '中午'], ['pm', '下午'], ['eve', '晚上'], ['stay', '住']];
    return '<nav class="daynav" aria-label="按天查看"><div class="wrap"><a href="#glance" data-go="glance">一览</a>' + T.days.map(function (d, i) { return '<a href="#day' + (i + 1) + '" data-go="day' + (i + 1) + '">第' + (i + 1) + '天<small>' + esc(md(i)) + '</small></a>'; }).join('') + '<a href="#stay" data-go="stay">住</a><a href="#join" data-go="join">报名</a></div></nav>' +
      '<div class="wrap trip-body"><section id="glance"><h2>五天一览</h2><table class="glance"><thead><tr><th scope="col">日期</th>' + cols.map(function (c) { return '<th scope="col">' + c[1] + '</th>'; }).join('') + '</tr></thead><tbody>' +
      T.days.map(function (d, i) { return '<tr><th scope="row"><a href="#day' + (i + 1) + '" data-go="day' + (i + 1) + '">第 ' + (i + 1) + ' 天</a><small>' + esc(md(i) + ' ' + wk(i)) + '</small></th>' + cols.map(function (c) { return '<td data-th="' + c[1] + '">' + d.table[c[0]].split('<br>').map(function (s) { return '<span>' + esc(s) + '</span>'; }).join('') + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></section>' +
      T.days.map(day).join('') +
      '<section id="stay"><h2>住在哪里</h2><p class="mut">' + esc(T.hotelNote) + '</p>' + stays(T) + '</section>' +
      '<section><h2>出发前要知道</h2><ul class="hl">' + T.notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul></section></div>';
  }
  function simple() {
    return '<div class="wrap trip-body"><section><h2>线路亮点</h2><ul class="hl">' + lines(r.highlights).map(function (h) { return '<li>' + esc(h) + '</li>'; }).join('') + '</ul></section>' +
      '<section><h2>行程安排</h2><ol class="itin">' + lines(r.itinerary).map(function (h) { return '<li>' + esc(h) + '</li>'; }).join('') + '</ol></section>' + (C ? '<section><h2>已确认的安排</h2>' + C.days.map(function (d, i) { return d.items.length + d.eat.length ? '<h3>第 ' + (i + 1) + ' 天 · ' + esc(md(i) + ' ' + wk(i)) + '</h3><ol class="tl">' + d.items.map(item).join('') + '</ol>' + (d.eat.length ? eats(d) : '') : ''; }).join('') + (C.hotels.length ? '<h3>住在哪里</h3>' + stays(C) : '') + '</section>' : '') + '</div>';
  }
  var admin = Auth.current(); admin = admin && admin.role === 'admin';
  main.innerHTML = (live.local && admin ? '<div class="banner wrap"><span>这是你在后台刚确认的版本,目前只有这台电脑能看到。<a href="admin.html#trips">去「确认与发布」</a>把文件上传到网站后,访客才会看到。</span></div>' : '') + hero() + (T ? full() : simple()) + '<div class="wrap trip-body"><section id="join"><h2>报名</h2><div class="side-box" id="enroll-box"></div></section><section><h2 id="cmt-hd"></h2><div class="comments" id="cmts"></div>' + commentForm() + '</section></div>';

  // 页内跳转:地址栏里的 #id=… 要保留,所以自己滚动
  function offset() { document.documentElement.style.setProperty('--hd', document.getElementById('site-header').offsetHeight + 'px'); }
  offset(); window.addEventListener('resize', offset);
  main.querySelectorAll('[data-go]').forEach(function (a) { a.onclick = function (e) { e.preventDefault(); document.getElementById(a.dataset.go).scrollIntoView(); }; });
  main.querySelectorAll('[data-copy]').forEach(function (b) { b.onclick = function () { var k = b.dataset.copy; UI.copy(k === 'all' ? allText() : oneDay(+k), k === 'all' ? '已复制全部行程,可以直接发到微信' : '已复制第 ' + (+k + 1) + ' 天的行程'); }; });
  if (T && window.IntersectionObserver) {
    var links = main.querySelectorAll('.daynav a'), io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) links.forEach(function (a) { var on = a.dataset.go === e.target.id; a.classList.toggle('on', on); if (on) a.parentNode.scrollTo({ left: a.offsetLeft - 80 }); }); });
    }, { rootMargin: '-35% 0px -60% 0px' });
    ['glance', 'day1', 'day2', 'day3', 'day4', 'day5', 'stay', 'join'].forEach(function (x) { var el = document.getElementById(x); if (el) io.observe(el); });
  }

  // ---------- 点赞 ----------
  function like() {
    var on = UI.liked('route', r.id), box = document.getElementById('like-box');
    box.innerHTML = '<button class="like-btn' + (on ? ' on' : '') + '">' + (on ? '♥' : '♡') + ' ' + UI.likeCount('route', r.id) + '</button>';
    box.firstChild.onclick = function () { UI.toggleLike('route', r.id, '线路《' + r.title + '》'); like(); };
  }

  // ---------- 报名 ----------
  function enroll() {
    var u = Auth.current(), box = document.getElementById('enroll-box'), s = UI.routeStats(r), unit = UI.price(r), tbd = r.price === '';
    var top = '<p style="margin:0 0 14px">' + UI.priceHtml(r) + (r.discount_note ? ' <span class="small mut">' + esc(r.discount_note) + '</span>' : '') + (r.quota === '' ? '' : '<br><span class="small mut">名额 ' + s.enrolled + ' / ' + esc(r.quota) + ',剩余 ' + s.left + '</span>') + '</p>';
    if (tbd) top = '<p style="margin:0 0 14px">费用和名额还没公布,现在可以先登记,确定后由老师联系你。</p>';
    var e = u ? Store.find('enrollments', function (x) { return x.route_id === r.id && x.user_id === u.id && x.status !== 'cancelled'; }).pop() : null;
    if (e) {
      box.innerHTML = '<p style="margin:0 0 6px"><b>已登记:' + esc(e.traveler_name) + ',' + esc(e.traveler_count) + ' 人</b></p><p class="small mut" style="margin:0 0 14px">报名记录只保存在你这台设备的浏览器里,老师看不到。请复制报名信息发给老师。</p><button class="btn" id="e-copy">复制报名信息</button> <a class="btn btn-ghost" href="user.html#enroll">我的报名</a>';
      box.querySelector('#e-copy').onclick = function () { UI.copy('【游学报名】' + r.title + '\n时间:' + range() + '\n出行人:' + e.traveler_name + '(' + e.traveler_count + ' 人)\n电话:' + e.contact_phone + (e.note ? '\n备注:' + e.note : ''), '已复制,可以粘贴发给老师'); };
      return;
    }
    if (!s.left) { box.innerHTML = top + '<p class="mut" style="margin:0">名额已满。</p>'; return; }
    if (!u) { box.innerHTML = top + '<a class="btn btn-accent" href="login.html?next=' + encodeURIComponent('trip.html#id=' + r.id) + '">登录后报名</a>'; return; }
    if (u.role === 'admin') { box.innerHTML = top + '<p class="mut" style="margin:0">管理员账号不能报名,请使用会员账号。</p>'; return; }
    box.innerHTML = top + '<form id="enroll-form"><div class="grid3"><div class="field"><span>出行人姓名 <em>*</em></span><input name="traveler_name" value="' + esc(u.name) + '" placeholder="多人请用顿号分隔"></div>' +
      '<div class="field"><span>人数 <em>*</em></span><input name="traveler_count" type="number" min="1" max="' + s.left + '" value="1"></div>' +
      '<div class="field"><span>联系电话 <em>*</em></span><input name="contact_phone" value="' + esc(u.guardian_phone || u.phone) + '"></div></div>' +
      '<div class="field"><span>备注</span><textarea name="note" style="min-height:64px" placeholder="孩子年龄、饮食禁忌、健康情况、同行人等"></textarea></div>' +
      (tbd ? '' : '<p style="margin:0 0 10px">合计:<b class="price" id="enroll-total">' + UI.money(unit) + '</b></p>') + '<button class="btn btn-accent" type="submit">' + (tbd ? '登记报名' : '确认报名') + '</button></form>';
    var f = box.querySelector('form');
    if (!tbd) f.traveler_count.oninput = function () { box.querySelector('#enroll-total').textContent = UI.money(unit * Math.max(1, +f.traveler_count.value || 1)); };
    f.onsubmit = function (ev) {
      ev.preventDefault();
      var d = UI.form(f), n = Math.max(1, parseInt(d.traveler_count, 10) || 1);
      if (!d.traveler_name || !d.contact_phone) return UI.toast('请填写出行人和联系电话', 'bad');
      if (n > UI.routeStats(r).left) return UI.toast('剩余名额不足', 'bad');
      Store.insert('enrollments', { user_id: u.id, route_id: r.id, traveler_name: d.traveler_name, traveler_count: n, contact_phone: d.contact_phone, unit_price: tbd ? '' : unit, amount: tbd ? '' : unit * n, note: d.note, status: 'pending' });
      Store.log(u.id, 'enroll', r.id, '报名 ' + n + ' 人');
      UI.toast('已登记,请把报名信息发给老师'); enroll();
    };
  }

  // ---------- 评论 ----------
  function comments() {
    var list = Store.all('reviews').filter(function (v) { return v.route_id === r.id && v.status === 'visible'; }).sort(function (a, b) { return a.created_at < b.created_at ? 1 : -1; });
    var box = document.getElementById('cmts');
    document.getElementById('cmt-hd').textContent = '评论 (' + list.length + ')';
    box.innerHTML = list.length ? list.map(function (v) {
      var on = UI.liked('review', v.id);
      return '<div class="cmt"><div class="avatar' + (v.user_id ? '' : ' v') + '">' + esc((v.author_name || '游')[0]) + '</div><div class="cmt-bd"><div class="cmt-hd"><b>' + esc(v.author_name) + '</b>' +
        (v.user_id ? '<span class="tag tag-info">会员</span>' : '<span class="tag tag-mut">访客</span>') + (Number(v.rating) ? UI.stars(v.rating) : '') + '<span>' + esc(v.created_at.slice(0, 16)) + '</span></div>' +
        '<p>' + UI.nl2br(v.content) + '</p><button class="like-btn' + (on ? ' on' : '') + '" data-v="' + v.id + '">' + (on ? '♥' : '♡') + ' 有用 ' + UI.likeCount('review', v.id) + '</button></div></div>';
    }).join('') : '<p class="mut">还没有评论,来写第一条吧。</p>';
    box.querySelectorAll('[data-v]').forEach(function (b) { b.onclick = function () { UI.toggleLike('review', b.dataset.v, '一条评论'); comments(); }; });
  }
  function commentForm() {
    var u = Auth.current();
    return '<form class="cmt-form" id="cmt-form"><div class="field"><span>评分</span><div class="star-input">' +
      [5, 4, 3, 2, 1].map(function (n) { return '<input type="radio" name="rating" id="st' + n + '" value="' + n + '"' + (n === 5 ? ' checked' : '') + '><label for="st' + n + '" title="' + n + ' 星">★</label>'; }).join('') + '</div></div>' +
      (u ? '<p class="small mut" style="margin:0 0 8px">以 <b>' + esc(u.name || u.username) + '</b> 的身份发表</p>' : '<div class="field"><span>昵称 <em>*</em></span><input name="author" maxlength="20" placeholder="访客昵称,如:小明妈妈"></div>') +
      '<div class="field"><span>评论内容 <em>*</em></span><textarea name="content" maxlength="500" placeholder="分享你对这条线路的看法或问题…"></textarea></div><div class="form-actions"><button class="btn" type="submit">发表评论</button></div></form>';
  }
  document.getElementById('cmt-form').onsubmit = function (e) {
    e.preventDefault();
    var d = UI.form(e.target), u = Auth.current();
    if (!d.content || d.content.length < 2) return UI.toast('请填写评论内容', 'bad');
    if (!u && !d.author) return UI.toast('请填写昵称', 'bad');
    var review = Store.setting('comment_review', 'off') === 'on';
    Store.insert('reviews', { route_id: r.id, user_id: u ? u.id : '', author_name: u ? (u.name || u.username) : d.author, rating: d.rating || 5, content: d.content, status: review ? 'pending' : 'visible' });
    if (u) Store.log(u.id, 'comment', r.id, d.content.slice(0, 30));
    UI.toast(review ? '评论已提交,审核通过后显示' : '评论已发表'); e.target.reset(); comments();
  };
  like(); enroll(); comments();
})();
