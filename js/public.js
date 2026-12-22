/**
 * js/public.js — 大众端:线路浏览 / 筛选 / 详情、评论(发表、点赞)、线路点赞、报名入口、旅行感想墙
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
      hot: function (a, b) { return (b.s.likes + b.s.reviews * 2 + b.s.enrolled) - (a.s.likes + a.s.reviews * 2 + a.s.enrolled); },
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
        '<h3>' + esc(r.title) + '</h3><div class="meta"><span>🗓 ' + esc(r.days) + ' 天</span><span>🚩 ' + esc(r.start_date) + ' 出发</span><span>👦 ' + esc(r.age_range || '不限') + '</span></div>' +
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
        openRoute(c.dataset.id);
      };
    });
  }

  // ---------- 线路详情(弹窗) ----------
  function openRoute(id) {
    var r = Store.get('routes', id);
    if (!r || r.status !== 'published') return;
    history.replaceState(null, '', '#route=' + id);
    var m = UI.modal(r.title, '', { wide: true, onClose: function () { history.replaceState(null, '', '#routes'); renderRoutes(); heroStats(); } });
    function draw() {
      var s = UI.routeStats(r), on = UI.liked('route', r.id), pct = r.quota ? Math.min(100, s.enrolled / r.quota * 100) : 0;
      var lines = function (t) { return String(t || '').split('\n').filter(Boolean); };
      m.body.innerHTML = '<div class="detail"><div>' + UI.cover(r, 'big') +
        '<p style="margin:16px 0 0;font-size:16px">' + esc(r.summary) + '</p>' +
        '<h4>线路亮点</h4><ul class="hl">' + lines(r.highlights).map(function (h) { return '<li>' + esc(h) + '</li>'; }).join('') + '</ul>' +
        '<h4>行程安排</h4><ol class="itin">' + lines(r.itinerary).map(function (h) { return '<li>' + esc(h) + '</li>'; }).join('') + '</ol>' +
        '<h4>评论 (' + s.reviews + ')</h4><div class="comments" id="cmts"></div>' + commentForm() +
        '</div><aside><div class="side-box">' + UI.priceHtml(r) +
        (r.discount_note ? '<div class="note-line">🎁 ' + esc(r.discount_note) + '</div>' : '') +
        '<dl><dt>主题</dt><dd>' + esc(UI.themeName(r.theme)) + '</dd><dt>目的地</dt><dd>' + esc(r.destination) + '</dd><dt>行程</dt><dd>' + esc(r.days) + ' 天</dd>' +
        '<dt>出发日期</dt><dd>' + esc(r.start_date) + '</dd><dt>适合年龄</dt><dd>' + esc(r.age_range || '不限') + '</dd>' +
        '<dt>评分</dt><dd>' + (s.rating ? UI.stars(s.rating) + ' ' + s.rating.toFixed(1) : '暂无') + '</dd></dl>' +
        '<div class="small mut">名额 ' + s.enrolled + ' / ' + esc(r.quota) + ',剩余 <b style="color:var(--accent-d)">' + s.left + '</b></div><div class="quota-bar"><i style="width:' + pct + '%"></i></div>' +
        '<div style="display:flex;gap:10px;margin-top:16px"><button class="btn btn-accent" style="flex:1" id="enroll-btn"' + (s.left ? '' : ' disabled') + '>' + (s.left ? '立即报名' : '名额已满') + '</button>' +
        '<button class="like-btn' + (on ? ' on' : '') + '" id="like-route" style="padding:8px 14px">' + (on ? '♥' : '♡') + ' ' + s.likes + '</button></div>' +
        '<div id="enroll-box"></div></div></aside></div>';
      drawComments();
      m.body.querySelector('#like-route').onclick = function () { UI.toggleLike('route', r.id, '线路《' + r.title + '》'); draw(); };
      m.body.querySelector('#enroll-btn').onclick = function () { enrollForm(r, m.body.querySelector('#enroll-box'), draw); };
      bindCommentForm();
    }
    function drawComments() {
      var list = Store.all('reviews').filter(function (v) { return v.route_id === r.id && v.status === 'visible'; })
        .sort(function (a, b) { return a.created_at < b.created_at ? 1 : -1; });
      var box = m.body.querySelector('#cmts');
      box.innerHTML = list.length ? list.map(function (v) {
        var on = UI.liked('review', v.id);
        return '<div class="cmt"><div class="avatar' + (v.user_id ? '' : ' v') + '">' + esc((v.author_name || '游')[0]) + '</div><div class="cmt-bd"><div class="cmt-hd"><b>' + esc(v.author_name) + '</b>' +
          (v.user_id ? '<span class="tag tag-info">会员</span>' : '<span class="tag tag-mut">访客</span>') + (Number(v.rating) ? UI.stars(v.rating) : '') + '<span>' + esc(v.created_at.slice(0, 16)) + '</span></div>' +
          '<p>' + UI.nl2br(v.content) + '</p><button class="like-btn' + (on ? ' on' : '') + '" data-v="' + v.id + '">' + (on ? '♥' : '♡') + ' 有用 ' + UI.likeCount('review', v.id) + '</button></div></div>';
      }).join('') : '<p class="mut">还没有评论,来写第一条吧。</p>';
      box.querySelectorAll('[data-v]').forEach(function (b) {
        b.onclick = function () { UI.toggleLike('review', b.dataset.v, '一条评论'); drawComments(); };
      });
    }
    function commentForm() {
      var u = Auth.current();
      return '<form class="cmt-form" id="cmt-form"><div class="field"><span>评分</span><div class="star-input">' +
        [5, 4, 3, 2, 1].map(function (n) { return '<input type="radio" name="rating" id="st' + n + '" value="' + n + '"' + (n === 5 ? ' checked' : '') + '><label for="st' + n + '" title="' + n + ' 星">★</label>'; }).join('') + '</div></div>' +
        (u ? '<p class="small mut" style="margin:0 0 8px">以 <b>' + esc(u.name || u.username) + '</b> 的身份发表</p>'
          : '<div class="field"><span>昵称 <em>*</em></span><input name="author" maxlength="20" placeholder="访客昵称,如:小明妈妈"></div>') +
        '<div class="field"><span>评论内容 <em>*</em></span><textarea name="content" maxlength="500" placeholder="分享你对这条线路的看法或问题…"></textarea></div>' +
        '<div class="form-actions"><button class="btn" type="submit">发表评论</button></div></form>';
    }
    function bindCommentForm() {
      m.body.querySelector('#cmt-form').onsubmit = function (e) {
        e.preventDefault();
        var d = UI.form(e.target), u = Auth.current();
        if (!d.content || d.content.length < 2) return UI.toast('请填写评论内容', 'bad');
        if (!u && !d.author) return UI.toast('请填写昵称', 'bad');
        var review = Store.setting('comment_review', 'off') === 'on';
        var v = Store.insert('reviews', { route_id: r.id, user_id: u ? u.id : '', author_name: u ? (u.name || u.username) : d.author, rating: d.rating || 5, content: d.content, status: review ? 'pending' : 'visible' });
        if (u) Store.log(u.id, 'comment', r.id, d.content.slice(0, 30));
        UI.toast(review ? '评论已提交,审核通过后显示' : '评论已发表');
        draw();
        if (!review) m.body.querySelector('[data-v="' + v.id + '"]').scrollIntoView({ block: 'center' });
      };
    }
    draw();
  }

  // ---------- 报名 ----------
  function enrollForm(r, box, done) {
    var u = Auth.current();
    if (!u) {
      box.innerHTML = '<div class="note-line" style="margin-top:14px">报名需要先登录。<a href="login.html?next=' + encodeURIComponent('index.html#route=' + r.id) + '"><b>去登录 / 注册 →</b></a></div>';
      return;
    }
    if (u.role === 'admin') { box.innerHTML = '<div class="note-line" style="margin-top:14px">管理员账号不能报名,请使用会员账号。</div>'; return; }
    var s = UI.routeStats(r), unit = UI.price(r);
    box.innerHTML = '<form id="enroll-form" style="margin-top:16px;border-top:1px dashed var(--line);padding-top:16px">' +
      '<div class="field"><span>出行人姓名 <em>*</em></span><input name="traveler_name" value="' + esc(u.name) + '" placeholder="多人请用顿号分隔"></div>' +
      '<div class="grid2"><div class="field"><span>人数 <em>*</em></span><input name="traveler_count" type="number" min="1" max="' + s.left + '" value="1"></div>' +
      '<div class="field"><span>联系电话 <em>*</em></span><input name="contact_phone" value="' + esc(u.guardian_phone || u.phone) + '"></div></div>' +
      '<div class="field"><span>备注</span><textarea name="note" style="min-height:64px" placeholder="饮食禁忌、健康情况、同行人等"></textarea></div>' +
      '<p style="margin:0 0 10px">合计:<b class="price" id="enroll-total">' + UI.money(unit) + '</b></p>' +
      '<button class="btn btn-accent" style="width:100%" type="submit">确认报名</button></form>';
    var f = box.querySelector('form');
    f.traveler_count.oninput = function () { box.querySelector('#enroll-total').textContent = UI.money(unit * (Math.max(1, +f.traveler_count.value || 1))); };
    f.onsubmit = function (e) {
      e.preventDefault();
      var d = UI.form(f), n = Math.max(1, parseInt(d.traveler_count, 10) || 1);
      if (!d.traveler_name || !d.contact_phone) return UI.toast('请填写出行人和联系电话', 'bad');
      if (n > UI.routeStats(r).left) return UI.toast('剩余名额不足', 'bad');
      Store.insert('enrollments', { user_id: u.id, route_id: r.id, traveler_name: d.traveler_name, traveler_count: n, contact_phone: d.contact_phone, unit_price: unit, amount: unit * n, note: d.note, status: 'pending' });
      Store.log(u.id, 'enroll', r.id, '报名 ' + n + ' 人');
      UI.toast('报名成功!可在用户中心查看进度');
      done();
    };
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
  if (m) openRoute(m[1]);
})();
