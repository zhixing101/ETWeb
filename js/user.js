/**
 * js/user.js — 用户端(用户中心)
 *  概览 · 个人信息 · 我的报名 · 定制线路 · 旅行感想 · 月度祝福 · 成长记录 · 账户安全
 */
(async function () {
  await Store.init();
  var me = Auth.require();
  if (!me) return;
  if (me.role === 'admin') { location.replace('admin.html'); return; }
  UI.header('user');
  var esc = UI.esc, main = document.getElementById('main');
  var fresh = Monthly.sync(me);   // 每满一个月:补发祝福
  if (fresh.length) setTimeout(function () { UI.toast('🎉 你收到了 ' + fresh.length + ' 封新的月度祝福!'); }, 300);

  var TABS = [
    ['overview', '🏠', '概览'], ['profile', '👤', '个人信息'], ['enroll', '🧳', '我的报名'], ['courses', '📚', '我的课程'], ['custom', '🧭', '定制线路'],
    ['journals', '✍️', '旅行感想'], ['greetings', '🎁', '月度祝福'], ['growth', '🌱', '成长记录'], ['security', '🔒', '账户安全']
  ];
  function mine(t) { return Store.all(t).filter(function (r) { return r.user_id === me.id; }); }
  function unread() { return mine('greetings').filter(function (g) { return g.is_read !== 'yes'; }).length; }
  function desc(a, b) { return a.created_at < b.created_at ? 1 : -1; }

  function side(cur) {
    var n = unread();
    document.getElementById('side').innerHTML = '<div class="side-user"><span class="avatar">' + esc((me.name || me.username)[0]) + '</span><div><b>' + esc(me.name || me.username) +
      '</b><small>注册于 ' + esc(UI.date(me.registered_at)) + '</small></div></div>' +
      TABS.map(function (t) {
        return '<a href="#' + t[0] + '"' + (t[0] === cur ? ' class="on"' : '') + '>' + t[1] + ' ' + t[2] + (t[0] === 'greetings' && n ? '<span class="dot">' + n + '</span>' : '') + '</a>';
      }).join('') + '<a href="index.html#routes">🗺 浏览线路</a>';
  }

  // ---------- 概览 ----------
  function overview() {
    var reg = Store.parseTs(me.registered_at), now = Store.now(), days = UI.daysBetween(reg, now);
    var months = Monthly.completedMonths(me, now), next = Monthly.nextDate(me), left = Math.ceil((next - now) / 864e5);
    var myJ = mine('journals').map(function (j) { return j.id; });
    var got = Store.all('likes').filter(function (l) { return l.target_type === 'journal' && myJ.indexOf(l.target_id) >= 0; }).length;
    var latest = mine('greetings').sort(function (a, b) { return b.month_no - a.month_no; })[0];
    var n = unread();
    return '<div class="welcome"><div><h2>你好,' + esc(me.name || me.username) + '!</h2><p>你于 <b>' + esc(UI.cnDate(me.registered_at)) + '</b> 加入平台,已累计登录 ' + (+me.login_count || 0) + ' 次。</p>' +
      '<p style="margin-top:6px">距离第 ' + (months + 1) + ' 个月的祝福还有 <b style="color:#ffc37e">' + left + '</b> 天(' + esc(Store.ts(next).slice(0, 10)) + ')</p></div>' +
      '<div class="days"><b>' + days + '</b><span>天 · 与平台同行</span></div></div>' +
      (n ? '<div class="notice">🎉 <span>你有 <b>' + n + '</b> 封未读的月度祝福,里面有这个月的成长回顾和为你挑选的推荐。</span><a class="btn btn-accent btn-sm" href="#greetings">立即查看</a></div>' : '') +
      '<div class="kpis">' + [['报名线路', mine('enrollments').filter(function (e) { return e.status !== 'cancelled'; }).length, '次'], ['定制需求', mine('custom_requests').length, '份'],
        ['旅行感想', mine('journals').length, '篇'], ['感想获赞', got, '个'], ['发表评论', mine('reviews').length, '条'], ['月度祝福', mine('greetings').length, '封']]
        .map(function (k) { return '<div class="kpi"><span>' + k[0] + '</span><b>' + k[1] + ' <small>' + k[2] + '</small></b></div>'; }).join('') + '</div>' +
      (latest ? '<div class="panel"><div class="panel-hd"><h2>最新祝福</h2><a class="btn btn-ghost btn-sm" href="#greetings">全部祝福 →</a></div><p class="greet-bless" style="margin:0">' + esc(latest.blessing) + '</p></div>'
        : '<div class="panel"><h2>月度祝福</h2><p class="mut" style="margin:0">注册满一个月后,你会在这里收到第一封祝福:包括这一个月的互动回顾、成长往事,以及为你推荐的图书、电影、音乐和人物。</p></div>') +
      '<div class="panel"><div class="panel-hd"><h2>最近动态</h2><a class="btn btn-ghost btn-sm" href="#growth">成长记录 →</a></div>' + timeline(8) + '</div>';
  }

  // ---------- 个人信息 ----------
  function profile() {
    var ints = String(me.interests || '').split('|');
    return '<div class="panel"><div class="panel-hd"><div><h2>个人信息</h2><p>完善资料后,报名时将自动填写;兴趣主题会影响月度推荐</p></div></div><form id="f-profile">' +
      '<div class="grid3"><div class="field"><span>用户名</span><input value="' + esc(me.username) + '" disabled></div>' +
      '<div class="field"><span>姓名 <em>*</em></span><input name="name" value="' + esc(me.name) + '" required></div>' +
      '<div class="field"><span>性别</span><select name="gender">' + UI.options([['', '未填写'], ['男', '男'], ['女', '女']], me.gender) + '</select></div></div>' +
      '<div class="grid3"><div class="field"><span>出生日期</span><input type="date" name="birthday" value="' + esc(me.birthday) + '"></div>' +
      '<div class="field"><span>手机</span><input name="phone" value="' + esc(me.phone) + '"></div>' +
      '<div class="field"><span>邮箱</span><input type="email" name="email" value="' + esc(me.email) + '"></div></div>' +
      '<div class="grid3"><div class="field"><span>学校</span><input name="school" value="' + esc(me.school) + '"></div>' +
      '<div class="field"><span>年级</span><input name="grade" value="' + esc(me.grade) + '"></div>' +
      '<div class="field"><span>注册日期</span><input value="' + esc(me.registered_at) + '" disabled></div></div>' +
      '<div class="grid2"><div class="field"><span>监护人</span><input name="guardian" value="' + esc(me.guardian) + '"></div>' +
      '<div class="field"><span>监护人电话</span><input name="guardian_phone" value="' + esc(me.guardian_phone) + '"></div></div>' +
      '<div class="field"><span>兴趣主题</span><div class="checks">' + Object.keys(UI.THEMES).map(function (k) {
        return '<label><input type="checkbox" name="interests" data-multi="1" value="' + k + '"' + (ints.indexOf(k) >= 0 ? ' checked' : '') + '> ' + UI.THEMES[k].name + '</label>';
      }).join('') + '</div></div>' +
      '<div class="field"><span>个人简介</span><textarea name="bio" maxlength="300">' + esc(me.bio) + '</textarea></div>' +
      '<div class="form-actions"><button class="btn" type="submit">保存资料</button></div></form></div>';
  }

  // ---------- 我的报名 ----------
  function enroll() {
    var list = mine('enrollments').sort(desc);
    return '<div class="panel"><div class="panel-hd"><div><h2>我的报名</h2><p>报名后由平台确认;确认前可随时取消</p></div><a class="btn btn-accent btn-sm" href="index.html#routes">+ 报名新线路</a></div>' +
      (list.length ? '<div class="table-wrap"><table><thead><tr><th>线路</th><th>出发日期</th><th>出行人</th><th>人数</th><th>金额</th><th>状态</th><th>报名时间</th><th></th></tr></thead><tbody>' +
        list.map(function (e) {
          var r = Store.get('routes', e.route_id) || {};
          return '<tr><td><a href="trip.html#id=' + esc(e.route_id) + '">' + esc(UI.routeTitle(e.route_id)) + '</a></td><td class="nowrap">' + esc(r.start_date || '') + '</td><td>' + esc(e.traveler_name) +
            '</td><td>' + esc(e.traveler_count) + '</td><td class="nowrap">' + (e.amount === '' ? '待公布' : UI.money(e.amount)) + '</td><td>' + UI.badge(e.status) + '</td><td class="nowrap">' + esc(e.created_at.slice(0, 16)) +
            '</td><td>' + (e.status === 'pending' ? '<button class="btn btn-danger btn-xs" data-cancel="' + e.id + '">取消</button>' : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>' : UI.empty('还没有报名记录,去看看感兴趣的线路吧'));
  }

  // ---------- 我的课程 ----------
  function courses() {
    var list = mine('course_enrollments').sort(desc);
    return '<div class="panel"><div class="panel-hd"><div><h2>我的课程</h2><p>开课前可以取消报名</p></div><a class="btn btn-accent btn-sm" href="courses.html">+ 去看课程</a></div>' +
      (list.length ? '<div class="table-wrap"><table><thead><tr><th>课程</th><th>上课时间</th><th>方式</th><th>参加人</th><th>报名状态</th><th></th></tr></thead><tbody>' + list.map(function (e) {
        var c = Store.get('courses', e.course_id), ph = c ? Courses.phase(c) : '';
        return '<tr><td>' + (c ? '<a href="course.html#id=' + c.id + '">' + esc(c.title) + '</a>' : '(课程已删除)') + '</td><td>' + (c ? esc(Courses.when(c)) : '') + '</td><td class="nowrap">' + (c ? Courses.modeName(c) : '') +
          '</td><td>' + esc(e.student_name) + '</td><td>' + UI.badge(e.status) + '</td><td><div class="ops">' + (c && e.status !== 'cancelled' ? '<button class="btn btn-ghost btn-xs" data-ccopy="' + e.id + '">复制报名信息</button>' : '') +
          (e.status !== 'cancelled' && (ph === 'open' || ph === 'full') ? '<button class="btn btn-danger btn-xs" data-ccancel="' + e.id + '">取消</button>' : '') + '</div></td></tr>';
      }).join('') + '</tbody></table></div>' : UI.empty('还没有报名课程')) + '</div>';
  }

  // ---------- 定制线路 ----------
  function custom() {
    var list = mine('custom_requests').sort(desc);
    return '<div class="panel"><div class="panel-hd"><div><h2>提交定制教育旅行线路</h2><p>学校、班级或家庭都可以提交,平台会在 1–2 个工作日内回复方案与报价</p></div></div><form id="f-custom">' +
      '<div class="grid3"><div class="field"><span>目的地 <em>*</em></span><input name="destination" placeholder="如:福建 泉州" required></div>' +
      '<div class="field"><span>主题方向</span><select name="theme">' + UI.themeOptions('history') + '</select></div>' +
      '<div class="field"><span>期望出发日期</span><input type="date" name="start_date"></div></div>' +
      '<div class="grid3"><div class="field"><span>天数 <em>*</em></span><input type="number" min="1" max="30" name="days" value="4" required></div>' +
      '<div class="field"><span>人数 <em>*</em></span><input type="number" min="1" name="people" value="10" required></div>' +
      '<div class="field"><span>预算</span><input name="budget" placeholder="如:每人 4000 以内"></div></div>' +
      '<div class="field"><span>研学目标与特别需求 <em>*</em></span><textarea name="goals" required placeholder="希望学到什么?必去的地方、课程衔接、年龄段、住宿饮食要求等"></textarea></div>' +
      '<div class="form-actions"><button class="btn btn-accent" type="submit">提交定制需求</button></div></form></div>' +
      '<div class="panel"><div class="panel-hd"><h2>我的定制需求</h2></div>' + (list.length ? list.map(function (c) {
        return '<div style="border:1px solid var(--line);border-radius:12px;padding:16px 18px;margin-bottom:12px"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><b>' + esc(c.destination) + '</b>' +
          '<span class="tag tag-info">' + esc(UI.themeName(c.theme)) + '</span>' + UI.badge(c.status) + '<span class="small mut" style="margin-left:auto">' + esc(c.created_at.slice(0, 16)) + '</span></div>' +
          '<p class="small mut" style="margin:6px 0">' + esc(c.days) + ' 天 · ' + esc(c.people) + ' 人 · ' + esc(c.budget || '预算未填') + (c.start_date ? ' · ' + esc(c.start_date) + ' 出发' : '') + '</p>' +
          '<p style="margin:0 0 6px">' + UI.nl2br(c.goals) + '</p>' +
          (c.admin_reply ? '<div class="note-line" style="color:var(--text)"><b>平台回复' + (Number(c.quote_price) ? ' · 报价 ' + UI.money(c.quote_price) + '/人' : '') + ':</b>' + UI.nl2br(c.admin_reply) + '</div>' : '<p class="small mut" style="margin:0">等待平台回复…</p>') + '</div>';
      }).join('') : UI.empty('还没有提交过定制需求')) + '</div>';
  }

  // ---------- 旅行感想 ----------
  function journals() {
    var list = mine('journals').sort(desc);
    var routes = Store.all('routes').filter(function (r) { return r.status === 'published'; });
    var mineR = mine('enrollments').map(function (e) { return e.route_id; });
    routes.sort(function (a, b) { return (mineR.indexOf(b.id) >= 0) - (mineR.indexOf(a.id) >= 0); });
    return '<div class="panel"><div class="panel-hd"><div><h2>发表旅行感想</h2><p>公开的感想会展示在首页「旅行感想」,大家可以点赞</p></div></div><form id="f-journal"><input type="hidden" name="id">' +
      '<div class="grid2"><div class="field"><span>标题 <em>*</em></span><input name="title" maxlength="40" required></div>' +
      '<div class="field"><span>关联线路</span><select name="route_id"><option value="">不关联线路</option>' + routes.map(function (r) {
        return '<option value="' + r.id + '">' + (mineR.indexOf(r.id) >= 0 ? '★ ' : '') + esc(r.title) + '</option>';
      }).join('') + '</select></div></div>' +
      '<div class="field"><span>内容 <em>*</em></span><textarea name="content" style="min-height:160px" required placeholder="记录你看到的、学到的、想到的…"></textarea></div>' +
      '<div class="form-actions" style="justify-content:space-between;align-items:center"><div class="checks"><label><input type="checkbox" name="is_public" checked> 公开到首页</label></div>' +
      '<div style="display:flex;gap:10px"><button class="btn btn-ghost hidden" type="button" id="j-cancel">取消编辑</button><button class="btn" type="submit" id="j-submit">发表感想</button></div></div></form></div>' +
      '<div class="panel"><div class="panel-hd"><h2>我的感想 (' + list.length + ')</h2></div>' + (list.length ? '<div class="journals">' + list.map(function (j) {
        return '<article class="journal">' + (j.route_id ? '<span class="route-link">📍 ' + esc(UI.routeTitle(j.route_id)) + '</span>' : '') + '<h3>' + esc(j.title) + '</h3><p class="excerpt">' + esc(j.content) + '</p>' +
          '<div class="journal-ft"><span>' + esc(UI.date(j.created_at)) + ' · ' + (j.is_public === 'yes' ? '公开' : '仅自己可见') + (j.status === 'hidden' ? ' · <span class="tag tag-bad">已被管理员隐藏</span>' : '') + ' · ♥ ' + UI.likeCount('journal', j.id) + '</span>' +
          '<span class="ops" style="display:flex;gap:6px"><button class="btn btn-ghost btn-xs" data-edit="' + j.id + '">编辑</button><button class="btn btn-danger btn-xs" data-del="' + j.id + '">删除</button></span></div></article>';
      }).join('') + '</div>' : UI.empty('还没有感想,写下第一篇吧')) + '</div>';
  }

  // ---------- 月度祝福 ----------
  function greetings() {
    var list = mine('greetings').sort(function (a, b) { return b.month_no - a.month_no; });
    var next = Monthly.nextDate(me);
    list.forEach(function (g) { if (g.is_read !== 'yes') { g.is_read = 'yes'; } });
    if (list.length) Store.save('greetings');
    return '<div class="panel"><div class="panel-hd"><div><h2>月度祝福</h2><p>注册日 ' + esc(UI.date(me.registered_at)) + ' 起,每满一个月自动生成。下一封:' + esc(Store.ts(next).slice(0, 10)) + '</p></div></div>' +
      (list.length ? '<div class="greet-list">' + list.map(function (g) { return '<a class="chip" href="#greetings-' + g.month_no + '">第 ' + g.month_no + ' 个月</a>'; }).join('') + '</div>' : UI.empty('注册满一个月后,这里会出现你的第一封祝福')) + '</div>' +
      list.map(function (g) { return '<div id="greetings-' + g.month_no + '">' + Monthly.render(g) + '</div>'; }).join('');
  }

  // ---------- 成长记录 ----------
  function timeline(limit) {
    var logs = Store.all('logs').filter(function (l) { return l.user_id === me.id && l.action !== 'logout'; }).sort(desc);
    if (limit) logs = logs.slice(0, limit);
    if (!logs.length) return UI.empty('暂无记录');
    return '<ol class="timeline">' + logs.map(function (l) {
      var r = Store.get('routes', l.target);
      return '<li><time>' + esc(l.created_at.slice(0, 16)) + '</time><span><span class="tag tag-info">' + esc(UI.ACTIONS[l.action] || l.action) + '</span> ' + esc(l.detail) + (r && l.detail.indexOf(r.title) < 0 ? ' · ' + esc(r.title) : '') + '</span></li>';
    }).join('') + '</ol>';
  }
  function growth() {
    var logs = Store.all('logs').filter(function (l) { return l.user_id === me.id; });
    var cnt = {}; logs.forEach(function (l) { cnt[l.action] = (cnt[l.action] || 0) + 1; });
    return '<div class="panel"><div class="panel-hd"><div><h2>成长记录</h2><p>你在平台上的每一次互动都记录在 logs.csv 中,注册日期:' + esc(me.registered_at) + '</p></div></div>' +
      '<div class="kpis">' + ['login', 'enroll', 'custom', 'journal', 'comment', 'like'].map(function (a) {
        return '<div class="kpi"><span>' + UI.ACTIONS[a] + '</span><b>' + (cnt[a] || 0) + '</b></div>';
      }).join('') + '</div>' + timeline() + '</div>';
  }

  // ---------- 账户安全 ----------
  function security() {
    return '<div class="panel" style="max-width:560px"><div class="panel-hd"><div><h2>修改密码</h2><p>上次登录:' + esc(me.last_login || '—') + '</p></div></div><form id="f-pwd">' +
      '<div class="field"><span>原密码</span><input type="password" name="old" autocomplete="current-password" required></div>' +
      '<div class="field"><span>新密码</span><input type="password" name="pwd" autocomplete="new-password" required placeholder="至少 6 位"></div>' +
      '<div class="field"><span>确认新密码</span><input type="password" name="pwd2" autocomplete="new-password" required></div>' +
      '<div class="form-actions"><button class="btn" type="submit">修改密码</button></div></form></div>';
  }

  var VIEWS = { overview: overview, profile: profile, enroll: enroll, courses: courses, custom: custom, journals: journals, greetings: greetings, growth: growth, security: security };

  function render() {
    var h = location.hash.slice(1), tab = h.split('-')[0];
    if (!VIEWS[tab]) tab = 'overview';
    me = Store.get('users', me.id);
    main.innerHTML = VIEWS[tab]();
    side(tab);
    bind(tab);
    if (h.indexOf('-') > 0) { var t = document.getElementById(h); if (t) t.scrollIntoView(); } else window.scrollTo(0, 0);
  }

  function bind(tab) {
    function on(id, fn) { var el = document.getElementById(id); if (el) el.onsubmit = function (e) { e.preventDefault(); fn(el); }; }
    on('f-profile', function (f) {
      var d = UI.form(f);
      if (!d.name) return UI.toast('请填写姓名', 'bad');
      Store.update('users', me.id, d); Store.log(me.id, 'profile', '', '完善了个人资料');
      UI.toast('资料已保存'); UI.header('user'); render();
    });
    main.querySelectorAll('[data-cancel]').forEach(function (b) {
      b.onclick = function () {
        if (!confirm('确定取消这条报名吗?')) return;
        var e = Store.update('enrollments', b.dataset.cancel, { status: 'cancelled' });
        Store.log(me.id, 'enroll_cancel', e.route_id, '取消报名'); UI.toast('已取消报名'); render();
      };
    });
    main.querySelectorAll('[data-ccopy]').forEach(function (b) { b.onclick = function () { Courses.copy(Store.get('course_enrollments', b.dataset.ccopy)); }; });
    main.querySelectorAll('[data-ccancel]').forEach(function (b) {
      b.onclick = function () {
        if (!confirm('确定取消这门课的报名吗?')) return;
        var e = Store.update('course_enrollments', b.dataset.ccancel, { status: 'cancelled' }), c = Store.get('courses', e.course_id);
        Store.log(me.id, 'course_cancel', e.course_id, '取消了课程《' + (c ? c.title : '') + '》的报名'); UI.toast('已取消报名'); render();
      };
    });
    on('f-custom', function (f) {
      var d = UI.form(f);
      if (!d.destination || !d.goals) return UI.toast('请填写目的地和研学目标', 'bad');
      d.user_id = me.id; d.status = 'pending';
      Store.insert('custom_requests', d);
      Store.log(me.id, 'custom', '', d.destination + ' · ' + d.days + ' 天 · ' + d.people + ' 人');
      UI.toast('定制需求已提交,请留意平台回复'); render();
    });
    var f = document.getElementById('f-journal');
    if (f) {
      f.onsubmit = function (e) {
        e.preventDefault(); var d = UI.form(e.target);
        if (!d.title || !d.content) return UI.toast('请填写标题和内容', 'bad');
        if (d.id) { Store.update('journals', d.id, { title: d.title, content: d.content, route_id: d.route_id, is_public: d.is_public }); UI.toast('感想已更新'); }
        else {
          Store.insert('journals', { user_id: me.id, route_id: d.route_id, title: d.title, content: d.content, is_public: d.is_public, status: 'visible' });
          Store.log(me.id, 'journal', d.route_id, d.title); UI.toast('感想已发表');
        }
        render();
      };
      document.getElementById('j-cancel').onclick = render;
      main.querySelectorAll('[data-edit]').forEach(function (b) {
        b.onclick = function () {
          var j = Store.get('journals', b.dataset.edit);
          f.id.value = j.id; f.title.value = j.title; f.content.value = j.content; f.route_id.value = j.route_id; f.is_public.checked = j.is_public === 'yes';
          document.getElementById('j-submit').textContent = '保存修改'; document.getElementById('j-cancel').classList.remove('hidden');
          f.scrollIntoView({ behavior: 'smooth' });
        };
      });
      main.querySelectorAll('[data-del]').forEach(function (b) {
        b.onclick = function () {
          if (!confirm('确定删除这篇感想吗?')) return;
          Store.remove('journals', b.dataset.del);
          Store.removeWhere('likes', function (l) { return l.target_type === 'journal' && l.target_id === b.dataset.del; });
          UI.toast('已删除'); render();
        };
      });
    }
    on('f-pwd', function (f) {
      var d = UI.form(f);
      if (d.pwd !== d.pwd2) return UI.toast('两次输入的新密码不一致', 'bad');
      try { Auth.changePassword(me, d.old, d.pwd); UI.toast('密码已修改'); f.reset(); } catch (x) { UI.toast(x.message, 'bad'); }
    });
    if (tab === 'greetings') side(tab);
  }

  window.addEventListener('hashchange', render);
  render();
})();
