/**
 * js/public.js — 大众端:线路浏览 / 筛选、线路点赞、旅行感想墙(线路详情、评论、报名在 trip.html)
 */
(async function () {
  await Store.init();
  UI.header(location.hash === '#journals' ? 'journals' : 'routes');
  var esc = UI.esc, state = { q: '', theme: '', sort: 'hot' };

  function modeText() { return Store.mode === 'folder' ? 'CSV 文件夹「' + Store.folderName + '」' : '浏览器本地(可在后台导出 CSV)'; }
  document.getElementById('ft-mode').textContent = modeText();
  document.getElementById('ft-name').textContent = Store.setting('site_name', '行知研学');
  Store.onMode(function () { document.getElementById('ft-mode').textContent = modeText(); });

  function published() { return Store.all('routes').filter(function (r) { return r.status === 'published'; }); }

  // ---------- Hero 数据 ----------
  function heroStats() {
    var users = Store.all('users').filter(function (u) { return u.role !== 'admin'; }).length;
    var trav = Store.all('enrollments').filter(function (e) { return e.status !== 'cancelled'; }).reduce(function (s, e) { return s + (+e.traveler_count || 1); }, 0);
    var cells = [[published().length, '条精选线路'], [users, '位注册会员'], [trav, '人次报名'], [Store.all('reviews').filter(function (v) { return v.status === 'visible'; }).length, '条真实评价']];
    document.getElementById('hero-stats').innerHTML = cells.map(function (c) { return '<div><b>' + c[0] + '</b><span>' + c[1] + '</span></div>'; }).join('');
  }

  // ---------- 主题筛选 ----------
  function chips() {
    var box = document.getElementById('theme-chips');
    var list = [['', '全部']].concat(Object.keys(UI.THEMES).map(function (k) { return [k, UI.THEMES[k].name]; }));
    box.innerHTML = list.map(function (t) { return '<button class="chip' + (state.theme === t[0] ? ' on' : '') + '" data-t="' + t[0] + '">' + t[1] + '</button>'; }).join('');
    box.querySelectorAll('.chip').forEach(function (b) { b.onclick = function () { state.theme = b.dataset.t; chips(); renderRoutes(); }; });
  }

  // ---------- 线路列表 ----------
  function renderRoutes() {
    var q = state.q.toLowerCase();
    var list = published().filter(function (r) {
      return (!state.theme || r.theme === state.theme) && (!q || (r.title + r.destination + r.summary + UI.themeName(r.theme)).toLowerCase().indexOf(q) >= 0);
    }).map(function (r) { return { r: r, s: UI.routeStats(r) }; });
    var sorters = {
      hot: function (a, b) { return !!TRIPS[b.r.id] - !!TRIPS[a.r.id] || (b.s.likes + b.s.reviews * 2 + b.s.enrolled) - (a.s.likes + a.s.reviews * 2 + a.s.enrolled); },
      rating: function (a, b) { return b.s.rating - a.s.rating; },
      'price-asc': function (a, b) { return UI.price(a.r) - UI.price(b.r); },
      'price-desc': function (a, b) { return UI.price(b.r) - UI.price(a.r); },
      date: function (a, b) { return a.r.start_date < b.r.start_date ? -1 : 1; }
    };
    list.sort(sorters[state.sort]);
    var box = document.getElementById('route-list');
    if (!list.length) { box.innerHTML = UI.empty('没有找到符合条件的线路,换个关键词试试'); return; }
    box.innerHTML = list.map(function (x) {
      var r = x.r, s = x.s, on = UI.liked('route', r.id);
      return '<article class="card" data-id="' + r.id + '">' + UI.cover(r) + '<div class="card-bd">' +
        '<h3><a href="trip.html#id=' + r.id + '">' + esc(r.title) + '</a></h3><div class="meta"><span>🗓 ' + esc(r.days) + ' 天</span><span>🚩 ' + esc(r.start_date) + ' 出发</span><span>👦 ' + esc(r.age_range || '不限') + '</span></div>' +
        '<p>' + esc(r.summary) + '</p>' +
        '<div class="card-ft"><div>' + UI.priceHtml(r) + '</div><div class="social">' +
        (s.rating ? UI.stars(s.rating) + ' ' + s.rating.toFixed(1) : '<span>暂无评分</span>') +
        '<span>💬 ' + s.reviews + '</span><button class="like-btn' + (on ? ' on' : '') + '" data-like="' + r.id + '">' + (on ? '♥' : '♡') + ' ' + s.likes + '</button></div></div>' +
        '</div></article>';
    }).join('');
    box.querySelectorAll('.card').forEach(function (c) {
      c.onclick = function (e) {
        var lb = e.target.closest('[data-like]');
        if (lb) { e.stopPropagation(); var r = Store.get('routes', lb.dataset.like); UI.toggleLike('route', r.id, '线路《' + r.title + '》'); renderRoutes(); return; }
        if (!e.target.closest('a')) location.href = 'trip.html#id=' + c.dataset.id;
      };
    });
  }

  // ---------- 旅行感想墙 ----------
  function renderJournals() {
    var list = Store.all('journals').filter(function (j) { return j.is_public === 'yes' && j.status === 'visible'; })
      .sort(function (a, b) { return a.created_at < b.created_at ? 1 : -1; });
    var box = document.getElementById('journal-list');
    if (!list.length) { box.innerHTML = UI.empty('还没有公开的旅行感想'); return; }
    box.innerHTML = list.map(function (j) {
      var on = UI.liked('journal', j.id), name = UI.userName(j.user_id), r = Store.get('routes', j.route_id);
      return '<article class="journal">' + (r ? '<span class="route-link">📍 ' + esc(r.title) + '</span>' : '') +
        '<h3 data-open="' + j.id + '">' + esc(j.title) + '</h3><p class="excerpt">' + esc(j.content) + '</p>' +
        '<div class="journal-ft"><span class="by"><span class="avatar">' + esc(name[0]) + '</span>' + esc(name) + ' · ' + esc(UI.date(j.created_at)) + '</span>' +
        '<button class="like-btn' + (on ? ' on' : '') + '" data-lj="' + j.id + '">' + (on ? '♥' : '♡') + ' ' + UI.likeCount('journal', j.id) + '</button></div></article>';
    }).join('');
    box.querySelectorAll('[data-lj]').forEach(function (b) {
      b.onclick = function () { var j = Store.get('journals', b.dataset.lj); UI.toggleLike('journal', j.id, '感想「' + j.title + '」'); renderJournals(); };
    });
    box.querySelectorAll('[data-open]').forEach(function (h) {
      h.onclick = function () {
        var j = Store.get('journals', h.dataset.open), r = Store.get('routes', j.route_id);
        UI.modal(j.title, '<p class="mut small">' + esc(UI.userName(j.user_id)) + ' · ' + esc(UI.cnDate(j.created_at)) + (r ? ' · 📍 ' + esc(r.title) : '') + '</p><div class="journal-full">' + esc(j.content) + '</div>');
      };
    });
  }

  // ---------- 事件 ----------
  document.getElementById('q').oninput = function (e) { state.q = e.target.value.trim(); renderRoutes(); };
  document.getElementById('sort').onchange = function (e) { state.sort = e.target.value; renderRoutes(); };
  heroStats(); chips(); renderRoutes(); renderJournals();
  Courses.home(document.getElementById('course-home'));
  var m = location.hash.match(/^#route=(\w+)/);
  if (m) location.replace('trip.html#id=' + m[1]);   // 旧链接
})();
