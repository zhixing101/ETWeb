/**
 * js/admin.js — 管理端
 *  数据概览 · 用户管理 · 线路管理 · 定价管理 · 报名管理 · 研学成本(trip-cost.js) · 定制需求 · 评论管理 · 感想管理 · 推荐资源 · 互动记录 · 数据与设置
 */
(async function () {
  await Store.init();
  var me = Auth.require('admin');
  if (!me) return;
  UI.header('admin');
  var esc = UI.esc, main = document.getElementById('main');

  var TABS = [
    ['运营', [['dash', '📊', '数据概览'], ['users', '👥', '用户管理'], ['routes', '🗺', '线路管理'], ['pricing', '💴', '定价管理'], ['enrolls', '🧳', '报名管理'], ['trips', '🧾', '研学成本'], ['courses', '📚', '课程管理'], ['cenrolls', '📝', '课程报名'], ['customs', '🧭', '定制需求']]],
    ['内容', [['reviews', '💬', '评论管理'], ['journals', '✍️', '感想管理'], ['recs', '🎁', '推荐资源']]],
    ['系统', [['logs', '📜', '互动记录'], ['data', '💾', '数据与设置']]]
  ];
  var filters = {};   // 每个列表页的搜索 / 筛选条件
  function f(tab, k, def) { return (filters[tab] || {})[k] !== undefined ? filters[tab][k] : def; }
  function setF(tab, k, v) { filters[tab] = filters[tab] || {}; filters[tab][k] = v; render(); }
  function desc(a, b) { return a.created_at < b.created_at ? 1 : -1; }
  function count(t, fn) { return Store.all(t).filter(fn).length; }
  function pendingCounts() {
    return {
      enrolls: count('enrollments', function (e) { return e.status === 'pending'; }),
      cenrolls: count('course_enrollments', function (e) { return e.status === 'pending'; }),
      customs: count('custom_requests', function (c) { return c.status === 'pending'; }),
      reviews: count('reviews', function (v) { return v.status === 'pending'; })
    };
  }
  function side(cur) {
    var p = pendingCounts();
    document.getElementById('side').innerHTML = '<div class="side-user"><span class="avatar" style="background:linear-gradient(135deg,#f3b36e,#e5862d)">' + esc((me.name || 'A')[0]) +
      '</span><div><b>' + esc(me.name) + '</b><small>管理员 · ' + esc(me.username) + '</small></div></div>' +
      TABS.map(function (g) {
        return '<div class="side-group">' + g[0] + '</div>' + g[1].map(function (t) {
          return '<a href="#' + t[0] + '"' + (t[0] === cur ? ' class="on"' : '') + '>' + t[1] + ' ' + t[2] + (p[t[0]] ? '<span class="dot">' + p[t[0]] + '</span>' : '') + '</a>';
        }).join('');
      }).join('');
  }
  function panel(title, sub, actions, body) {
    return '<div class="panel"><div class="panel-hd"><div><h2>' + title + '</h2>' + (sub ? '<p>' + sub + '</p>' : '') + '</div><div style="display:flex;gap:8px;flex-wrap:wrap">' + (actions || '') + '</div></div>' + body + '</div>';
  }
  function table(heads, rows, emptyMsg) {
    if (!rows.length) return UI.empty(emptyMsg || '暂无数据');
    return '<div class="table-wrap"><table><thead><tr>' + heads.map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table></div>';
  }
  function toolbar(tab, opts) {
    var h = '<div class="toolbar">';
    if (opts.search) h += '<input class="search" data-f="q" type="search" placeholder="' + opts.search + '" value="' + esc(f(tab, 'q', '')) + '">';
    (opts.selects || []).forEach(function (s) { h += '<select data-f="' + s[0] + '">' + UI.options(s[1], f(tab, s[0], '')) + '</select>'; });
    return h + '</div>';
  }
  function match(q, parts) { q = String(q || '').toLowerCase(); return !q || parts.join(' ').toLowerCase().indexOf(q) >= 0; }
  var STATUS_OPTS = function (keys) { return [['', '全部状态']].concat(keys.map(function (k) { return [k, UI.STATUS[k][0]]; })); };

  // ================= 数据概览 =================
  function dash() {
    var en = Store.all('enrollments'), p = pendingCounts();
    var revenue = en.filter(function (e) { return e.status === 'confirmed'; }).reduce(function (s, e) { return s + (+e.amount || 0); }, 0);
    var users = Store.all('users').filter(function (u) { return u.role !== 'admin'; });
    var now = Store.now(), monthAgo = Store.ts(new Date(now - 30 * 864e5));
    var kpi = [
      ['注册会员', users.length, '近 30 天新增 ' + users.filter(function (u) { return u.registered_at >= monthAgo; }).length],
      ['已发布线路', count('routes', function (r) { return r.status === 'published'; }), '共 ' + Store.all('routes').length + ' 条'],
      ['报名总数', en.filter(function (e) { return e.status !== 'cancelled'; }).length, '待确认 ' + p.enrolls, p.enrolls],
      ['已确认营收', UI.money(revenue), '仅统计已确认报名'],
      ['定制需求', Store.all('custom_requests').length, '待回复 ' + p.customs, p.customs],
      ['评论 / 感想', Store.all('reviews').length + ' / ' + Store.all('journals').length, '待审核评论 ' + p.reviews, p.reviews]
    ];
    var rank = Store.all('routes').map(function (r) { return { r: r, s: UI.routeStats(r) }; }).sort(function (a, b) { return b.s.enrolled - a.s.enrolled; });
    var logs = Store.all('logs').slice().sort(desc).slice(0, 10);
    return '<div class="kpis">' + kpi.map(function (k) { return '<div class="kpi' + (k[3] ? ' hl' : '') + '"><span>' + k[0] + '</span><b>' + k[1] + '</b><small>' + k[2] + '</small></div>'; }).join('') + '</div>' +
      panel('线路热度', '按报名人数排序', '', table(['线路', '状态', '报名人数 / 名额', '点赞', '评论', '评分'], rank.map(function (x) {
        return '<tr><td>' + esc(x.r.title) + '</td><td>' + UI.badge(x.r.status) + '</td><td>' + x.s.enrolled + ' / ' + esc(x.r.quota) + '</td><td>' + x.s.likes + '</td><td>' + x.s.reviews + '</td><td>' + (x.s.rating ? x.s.rating.toFixed(1) : '—') + '</td></tr>';
      }))) +
      panel('最新互动', '', '<a class="btn btn-ghost btn-sm" href="#logs">全部记录 →</a>', table(['时间', '用户', '动作', '内容'], logs.map(logRow)));
  }

  // ================= 用户管理 =================
  function users() {
    var q = f('users', 'q', ''), role = f('users', 'role', ''), st = f('users', 'status', '');
    var list = Store.all('users').filter(function (u) {
      return (!role || u.role === role) && (!st || u.status === st) && match(q, [u.username, u.name, u.phone, u.email, u.school]);
    }).sort(function (a, b) { return a.registered_at < b.registered_at ? 1 : -1; });
    return panel('用户管理', '共 ' + Store.all('users').length + ' 个账号;密码以加盐 SHA-256 存储在 users.csv', '<button class="btn btn-sm" id="add-user">+ 新增用户</button>',
      toolbar('users', { search: '搜索用户名、姓名、电话、学校…', selects: [['role', [['', '全部角色'], ['user', '会员'], ['admin', '管理员']]], ['status', STATUS_OPTS(['active', 'disabled'])]] }) +
      table(['用户名', '姓名', '角色', '学校 / 年级', '联系方式', '注册日期', '最近登录', '状态', '操作'], list.map(function (u) {
        return '<tr><td><b>' + esc(u.username) + '</b></td><td class="nowrap">' + esc(u.name) + '</td><td>' + (u.role === 'admin' ? '<span class="tag tag-warn">管理员</span>' : '<span class="tag tag-info">会员</span>') +
          '</td><td>' + esc(u.school) + (u.grade ? ' · ' + esc(u.grade) : '') + '</td><td class="small">' + esc(u.phone) + '<br>' + esc(u.email) + '</td><td class="nowrap">' + esc(UI.date(u.registered_at)) +
          '</td><td class="nowrap small">' + esc(String(u.last_login).slice(0, 16)) + '<br><span class="mut">共 ' + (+u.login_count || 0) + ' 次</span></td><td>' + UI.badge(u.status) +
          '</td><td><div class="ops"><button class="btn btn-ghost btn-xs" data-act="edit-user" data-id="' + u.id + '">编辑</button><button class="btn btn-ghost btn-xs" data-act="pwd-user" data-id="' + u.id + '">重置密码</button>' +
          (u.id !== me.id ? '<button class="btn btn-ghost btn-xs" data-act="toggle-user" data-id="' + u.id + '">' + (u.status === 'disabled' ? '启用' : '停用') + '</button><button class="btn btn-danger btn-xs" data-act="del-user" data-id="' + u.id + '">删除</button>' : '') +
          '</div></td></tr>';
      }), '没有匹配的用户'));
  }
  function userForm(u) {
    var isNew = !u; u = u || { role: 'user', status: 'active' };
    var m = UI.modal(isNew ? '新增用户' : '编辑用户 · ' + u.username, '<form id="uf">' +
      '<div class="grid2"><div class="field"><span>用户名 <em>*</em></span><input name="username" value="' + esc(u.username) + '"' + (isNew ? '' : ' disabled') + '></div>' +
      (isNew ? '<div class="field"><span>初始密码 <em>*</em></span><input name="password" value="123456"></div>' : '<div class="field"><span>注册日期</span><input name="registered_at" value="' + esc(u.registered_at) + '"></div>') + '</div>' +
      '<div class="grid3"><div class="field"><span>姓名 <em>*</em></span><input name="name" value="' + esc(u.name) + '"></div>' +
      '<div class="field"><span>角色</span><select name="role"' + (u.id === me.id ? ' disabled' : '') + '>' + UI.options([['user', '会员'], ['admin', '管理员']], u.role) + '</select></div>' +
      '<div class="field"><span>状态</span><select name="status"' + (u.id === me.id ? ' disabled' : '') + '>' + UI.options([['active', '正常'], ['disabled', '停用']], u.status) + '</select></div></div>' +
      '<div class="grid3"><div class="field"><span>性别</span><select name="gender">' + UI.options([['', '未填写'], ['男', '男'], ['女', '女']], u.gender) + '</select></div>' +
      '<div class="field"><span>出生日期</span><input type="date" name="birthday" value="' + esc(u.birthday) + '"></div><div class="field"><span>手机</span><input name="phone" value="' + esc(u.phone) + '"></div></div>' +
      '<div class="grid3"><div class="field"><span>邮箱</span><input name="email" value="' + esc(u.email) + '"></div><div class="field"><span>学校</span><input name="school" value="' + esc(u.school) + '"></div>' +
      '<div class="field"><span>年级</span><input name="grade" value="' + esc(u.grade) + '"></div></div>' +
      '<div class="grid2"><div class="field"><span>监护人</span><input name="guardian" value="' + esc(u.guardian) + '"></div><div class="field"><span>监护人电话</span><input name="guardian_phone" value="' + esc(u.guardian_phone) + '"></div></div>' +
      '<div class="field"><span>备注 / 简介</span><textarea name="bio">' + esc(u.bio) + '</textarea></div>' +
      '<div class="form-actions"><button class="btn" type="submit">保存</button></div></form>', { wide: true });
    m.body.querySelector('form').onsubmit = function (e) {
      e.preventDefault(); var d = UI.form(e.target);
      if (!d.name) return UI.toast('请填写姓名', 'bad');
      try {
        if (isNew) {
          if (!/^[A-Za-z0-9_]{3,20}$/.test(d.username)) throw new Error('用户名需为 3–20 位字母、数字或下划线');
          if (Store.all('users').some(function (x) { return x.username.toLowerCase() === d.username.toLowerCase(); })) throw new Error('用户名已存在');
          if (d.password.length < 6) throw new Error('密码至少 6 位');
          var s = Auth.salt(), pwd = d.password; delete d.password;
          d.salt = s; d.password_hash = Auth.hash(s, pwd); d.registered_at = Store.ts(); d.login_count = 0;
          var nu = Store.insert('users', d); Store.log(nu.id, 'register', '', '由管理员创建账号');
        } else {
          if (u.id === me.id) { delete d.role; delete d.status; }
          if (d.registered_at && !Store.parseTs(d.registered_at)) throw new Error('注册日期格式应为 YYYY-MM-DD HH:mm:ss');
          Store.update('users', u.id, d);
        }
        m.close(); UI.toast('已保存'); render();
      } catch (x) { UI.toast(x.message, 'bad'); }
    };
  }

  // ================= 线路管理 =================
  function routes() {
    var q = f('routes', 'q', ''), th = f('routes', 'theme', ''), st = f('routes', 'status', '');
    var list = Store.all('routes').filter(function (r) { return (!th || r.theme === th) && (!st || r.status === st) && match(q, [r.title, r.destination]); });
    return panel('线路管理', '发布、编辑、下架研学线路', '<button class="btn btn-sm" id="add-route">+ 发布新线路</button>',
      toolbar('routes', { search: '搜索线路名称、目的地…', selects: [['theme', [['', '全部主题']].concat(Object.keys(UI.THEMES).map(function (k) { return [k, UI.THEMES[k].name]; }))], ['status', STATUS_OPTS(['published', 'draft'])]] }) +
      table(['编号', '线路', '主题', '出发 / 天数', '价格', '名额', '状态', '操作'], list.map(function (r) {
        var s = UI.routeStats(r);
        return '<tr><td class="mut">' + r.id + '</td><td><b>' + esc(r.title) + '</b><br><span class="small mut">' + esc(r.destination) + '</span></td><td>' + esc(UI.themeName(r.theme)) + '</td><td class="nowrap">' + esc(r.start_date) + '<br><span class="small mut">' + esc(r.days) + ' 天</span></td>' +
          '<td class="nowrap">' + UI.priceHtml(r).replace('class="price"', 'class="price" style="font-size:16px"') + '</td><td>' + s.enrolled + ' / ' + (esc(r.quota) || '待定') + '</td><td>' + UI.badge(r.status) + '</td>' +
          '<td><div class="ops"><button class="btn btn-ghost btn-xs" data-act="edit-route" data-id="' + r.id + '">编辑</button><button class="btn btn-ghost btn-xs" data-act="toggle-route" data-id="' + r.id + '">' + (r.status === 'published' ? '下架' : '发布') + '</button>' +
          (r.status === 'published' ? '<a class="btn btn-ghost btn-xs" href="trip.html#id=' + r.id + '" target="_blank">预览</a>' : '') + '<button class="btn btn-danger btn-xs" data-act="del-route" data-id="' + r.id + '">删除</button></div></td></tr>';
      }), '没有匹配的线路'));
  }
  function routeForm(r) {
    var isNew = !r; r = r || { theme: 'history', status: 'draft', days: 5, quota: 30 };
    var m = UI.modal(isNew ? '发布新线路' : '编辑线路 · ' + r.title, '<form>' +
      '<div class="field"><span>线路名称 <em>*</em></span><input name="title" value="' + esc(r.title) + '" maxlength="40"></div>' +
      '<div class="grid3"><div class="field"><span>主题</span><select name="theme">' + UI.themeOptions(r.theme) + '</select></div>' +
      '<div class="field"><span>目的地 <em>*</em></span><input name="destination" value="' + esc(r.destination) + '"></div>' +
      '<div class="field"><span>适合年龄</span><input name="age_range" value="' + esc(r.age_range) + '" placeholder="如:10–15 岁"></div></div>' +
      '<div class="grid3"><div class="field"><span>天数 <em>*</em></span><input type="number" min="1" name="days" value="' + esc(r.days) + '"></div>' +
      '<div class="field"><span>出发日期 <em>*</em></span><input type="date" name="start_date" value="' + esc(r.start_date) + '"></div>' +
      '<div class="field"><span>名额(空 = 待公布)</span><input type="number" min="1" name="quota" value="' + esc(r.quota) + '"></div></div>' +
      '<div class="grid3"><div class="field"><span>标准价(元/人,空 = 待公布)</span><input type="number" min="0" name="price" value="' + esc(r.price) + '"></div>' +
      '<div class="field"><span>优惠价(可空)</span><input type="number" min="0" name="discount_price" value="' + esc(r.discount_price) + '"></div>' +
      '<div class="field"><span>优惠说明</span><input name="discount_note" value="' + esc(r.discount_note) + '" placeholder="如:早鸟价"></div></div>' +
      '<div class="field"><span>简介 <em>*</em></span><textarea name="summary" style="min-height:70px">' + esc(r.summary) + '</textarea></div>' +
      '<div class="grid2"><div class="field"><span>亮点(每行一条)</span><textarea name="highlights" style="min-height:130px">' + esc(r.highlights) + '</textarea></div>' +
      '<div class="field"><span>行程(每行一天,如 D1 …)</span><textarea name="itinerary" style="min-height:130px">' + esc(r.itinerary) + '</textarea></div></div>' +
      '<div class="form-actions" style="justify-content:space-between"><div class="checks"><label><input type="radio" name="status" value="published"' + (r.status === 'published' ? ' checked' : '') + '> 立即发布</label>' +
      '<label><input type="radio" name="status" value="draft"' + (r.status !== 'published' ? ' checked' : '') + '> 存为草稿</label></div><button class="btn" type="submit">保存线路</button></div></form>', { wide: true });
    m.body.querySelector('form').onsubmit = function (e) {
      e.preventDefault();
      var d = {}; Array.prototype.forEach.call(e.target.elements, function (el) { if (el.name && (el.type !== 'radio' || el.checked)) d[el.name] = el.value.trim ? el.value.replace(/\r/g, '') : el.value; });
      d.title = d.title.trim(); d.destination = d.destination.trim();
      if (!d.title || !d.destination || !d.start_date || !(+d.days > 0) || !d.summary.trim()) return UI.toast('请完整填写带 * 的项目', 'bad');
      if (d.discount_price && +d.discount_price >= +d.price) return UI.toast('优惠价应低于标准价', 'bad');
      if (isNew) Store.insert('routes', d); else Store.update('routes', r.id, d);
      m.close(); UI.toast(isNew ? '线路已创建' : '线路已更新'); render();
    };
  }

  // ================= 定价管理 =================
  function pricing() {
    var list = Store.all('routes');
    return panel('定价管理', '直接修改价格、优惠与名额,点「保存」生效;也可批量调价', '',
      '<div class="toolbar"><span>批量调价:所有' + '<select id="bulk-scope" style="min-width:110px"><option value="published">已发布</option><option value="all">全部</option></select>线路的标准价</span>' +
      '<select id="bulk-dir" style="min-width:90px"><option value="1">上调</option><option value="-1">下调</option></select><input id="bulk-pct" type="number" min="1" max="50" value="5" style="min-width:80px;width:90px"> %' +
      '<button class="btn btn-sm" id="bulk-go">应用</button><span class="small mut">(按百元取整,优惠价不变)</span></div>' +
      table(['线路', '状态', '标准价', '优惠价', '优惠说明', '名额', '已报名', ''], list.map(function (r) {
        var s = UI.routeStats(r);
        return '<tr data-row="' + r.id + '"><td><b>' + esc(r.title) + '</b></td><td>' + UI.badge(r.status) + '</td>' +
          '<td><input type="number" min="0" data-k="price" value="' + esc(r.price) + '"></td><td><input type="number" min="0" data-k="discount_price" value="' + esc(r.discount_price) + '" placeholder="无"></td>' +
          '<td><input data-k="discount_note" value="' + esc(r.discount_note) + '" style="min-width:180px"></td><td><input type="number" min="1" data-k="quota" value="' + esc(r.quota) + '" style="width:80px;min-width:70px"></td>' +
          '<td>' + s.enrolled + '</td><td><button class="btn btn-sm" data-act="save-price" data-id="' + r.id + '">保存</button></td></tr>';
      })));
  }

  // ================= 报名管理 =================
  function enrolls() {
    var q = f('enrolls', 'q', ''), st = f('enrolls', 'status', ''), rt = f('enrolls', 'route', '');
    var list = Store.all('enrollments').filter(function (e) {
      return (!st || e.status === st) && (!rt || e.route_id === rt) && match(q, [UI.userName(e.user_id), e.traveler_name, e.contact_phone]);
    }).sort(desc);
    var total = list.filter(function (e) { return e.status !== 'cancelled'; }).reduce(function (s, e) { return s + (+e.amount || 0); }, 0);
    return panel('报名管理', '当前筛选 ' + list.length + ' 条,有效金额 ' + UI.money(total), '<button class="btn btn-ghost btn-sm" data-act="export" data-t="enrollments">导出 CSV</button>',
      toolbar('enrolls', { search: '搜索用户、出行人、电话…', selects: [['status', STATUS_OPTS(['pending', 'confirmed', 'cancelled'])], ['route', [['', '全部线路']].concat(Store.all('routes').map(function (r) { return [r.id, r.title]; }))]] }) +
      table(['编号', '用户', '线路', '出行人', '人数', '单价 / 金额', '联系电话', '备注', '状态', '报名时间', '操作'], list.map(function (e) {
        return '<tr><td class="mut">' + e.id + '</td><td>' + esc(UI.userName(e.user_id)) + '</td><td>' + esc(UI.routeTitle(e.route_id)) + '</td><td>' + esc(e.traveler_name) + '</td><td>' + esc(e.traveler_count) +
          '</td><td class="nowrap">' + (e.amount === '' ? '待公布' : UI.money(e.unit_price) + '<br><b>' + UI.money(e.amount) + '</b>') + '</td><td class="nowrap">' + esc(e.contact_phone) + '</td><td><div class="clip small">' + esc(e.note) + '</div></td><td>' + UI.badge(e.status) +
          '</td><td class="nowrap small">' + esc(e.created_at.slice(0, 16)) + '</td><td><div class="ops">' +
          (e.status !== 'confirmed' ? '<button class="btn btn-xs" data-act="enroll-st" data-st="confirmed" data-id="' + e.id + '">确认</button>' : '') +
          (e.status !== 'cancelled' ? '<button class="btn btn-ghost btn-xs" data-act="enroll-st" data-st="cancelled" data-id="' + e.id + '">取消</button>' : '') +
          '<button class="btn btn-danger btn-xs" data-act="del" data-t="enrollments" data-id="' + e.id + '">删除</button></div></td></tr>';
      }), '没有匹配的报名'));
  }

  // ================= 课程管理 =================
  function courses() {
    var q = f('courses', 'q', ''), ct = f('courses', 'category', ''), st = f('courses', 'status', '');
    var list = Store.all('courses').filter(function (c) { return (!ct || c.category === ct) && (!st || c.status === st) && match(q, [c.title, c.teacher, c.place]); });
    return panel('课程管理', '时间一律按北京时间填写;「自动」课程到点会自己变成进行中、已结束', '<button class="btn btn-sm" id="add-course">+ 新增课程</button>',
      toolbar('courses', { search: '搜索课程、老师、地点…', selects: [['category', [['', '全部类别']].concat(Courses.CATS)], ['status', STATUS_OPTS(['published', 'draft'])]] }) +
      table(['编号', '课程', '类别 / 方式', '上课时间', '报名 / 名额', '进度', '状态', '操作'], list.map(function (c) {
        return '<tr><td class="mut">' + c.id + '</td><td><b>' + esc(c.title) + '</b>' + (c.is_sample === 'yes' ? ' <span class="tag tag-mut">示例</span>' : '') + '<br><span class="small mut">' + esc(c.teacher) + '</span></td><td class="nowrap">' + esc(Courses.catName(c)) + '<br><span class="small mut">' + Courses.modeName(c) + '</span></td><td class="small">' + esc(Courses.when(c)) +
          '</td><td>' + Courses.enrolled(c) + ' / ' + (esc(c.quota) || '不限') + '</td><td class="nowrap">' + Courses.phaseTag(c) + '</td><td>' + UI.badge(c.status) + '</td><td><div class="ops"><button class="btn btn-ghost btn-xs" data-act="edit-course" data-id="' + c.id + '">编辑</button>' +
          '<button class="btn btn-ghost btn-xs" data-act="st" data-t="courses" data-st="' + (c.status === 'published' ? 'draft' : 'published') + '" data-id="' + c.id + '">' + (c.status === 'published' ? '下架' : '发布') + '</button><button class="btn btn-danger btn-xs" data-act="del-course" data-id="' + c.id + '">删除</button></div></td></tr>';
      }), '没有匹配的课程'));
  }
  function courseForm(c) {
    var isNew = !c; c = c || { category: 'coding', mode: 'online', phase: 'auto', status: 'draft', is_sample: 'no', cover: 'coding' };
    var inp = function (label, name, extra) { return '<div class="field"><span>' + label + '</span><input name="' + name + '" value="' + esc(c[name]) + '" ' + (extra || '') + '></div>'; };
    var sel = function (label, name, opts) { return '<div class="field"><span>' + label + '</span><select name="' + name + '">' + UI.options(opts, c[name]) + '</select></div>'; };
    var m = UI.modal(isNew ? '新增课程' : '编辑课程 · ' + c.title, '<form>' + inp('课程名称 <em>*</em>', 'title', 'maxlength="60"') +
      '<div class="grid3">' + sel('类别', 'category', Courses.CATS) + sel('方式', 'mode', [['online', '线上'], ['offline', '线下']]) + inp('老师', 'teacher') + '</div>' +
      '<div class="grid3">' + sel('进度', 'phase', [['auto', '自动(按上课时间)'], ['anytime', '随时可学'], ['planned', '筹备中'], ['ended', '已结束']]) + inp('开始(北京时间)', 'start_at', 'placeholder="2026-12-26 20:30"') + inp('结束(北京时间)', 'end_at', 'placeholder="2026-12-26 21:30"') + '</div>' +
      '<div class="grid3">' + inp('地点 / 参加方式', 'place') + inp('费用(元,空 = 不显示)', 'price', 'type="number" min="0"') + inp('名额(空 = 不限)', 'quota', 'type="number" min="1"') + '</div>' +
      '<div class="grid3">' + sel('手绘封面', 'cover', Courses.COVERS) + inp('适合年龄', 'age_range') + sel('标记为示例', 'is_sample', [['no', '否'], ['yes', '是']]) + '</div>' +
      '<div class="field"><span>简介 <em>*</em></span><textarea name="summary" style="min-height:70px">' + esc(c.summary) + '</textarea></div>' +
      '<div class="field"><span>内容(每行一条)</span><textarea name="outline">' + esc(c.outline) + '</textarea></div>' +
      '<div class="grid2">' + inp('站内学习页面(可空)', 'link', 'placeholder="如:book-charlotte.html"') + inp('按钮文字', 'link_text') + '</div>' + sel('状态', 'status', [['published', '已发布'], ['draft', '草稿']]) +
      '<div class="form-actions"><button class="btn" type="submit">保存课程</button></div></form>', { wide: true });
    m.body.querySelector('form').onsubmit = function (e) {
      e.preventDefault(); var d = UI.form(e.target);
      if (!d.title || !d.summary) return UI.toast('请填写课程名称和简介', 'bad');
      if (d.phase === 'auto') {
        var a = Courses.bj(d.start_at), z = Courses.bj(d.end_at);
        if (!a || !z) return UI.toast('请按 2026-12-26 20:30 的格式填写开始和结束时间', 'bad');
        if (z <= a) return UI.toast('结束时间要晚于开始时间', 'bad');
      }
      if (d.link && !Courses.safeLink(d.link)) return UI.toast('学习页面请填站内的 .html 文件名', 'bad');
      if (isNew) Store.insert('courses', d); else Store.update('courses', c.id, d);
      m.close(); UI.toast('课程已保存'); render();
    };
  }

  // ================= 课程报名 =================
  function cenrolls() {
    var q = f('cenrolls', 'q', ''), st = f('cenrolls', 'status', ''), cs = f('cenrolls', 'course', '');
    var list = Store.all('course_enrollments').filter(function (e) { return (!st || e.status === st) && (!cs || e.course_id === cs) && match(q, [e.student_name, e.contact, UI.userName(e.user_id)]); }).sort(desc);
    return panel('课程报名', '当前筛选 ' + list.length + ' 条。只包含本浏览器(或已连接的 CSV 文件夹)里的报名', '<button class="btn btn-ghost btn-sm" data-act="export" data-t="course_enrollments">导出 CSV</button>',
      toolbar('cenrolls', { search: '搜索参加人、联系方式…', selects: [['status', STATUS_OPTS(['pending', 'confirmed', 'cancelled'])], ['course', [['', '全部课程']].concat(Store.all('courses').map(function (c) { return [c.id, c.title]; }))]] }) +
      table(['编号', '用户', '课程', '参加人', '联系方式', '备注', '状态', '报名时间', '操作'], list.map(function (e) {
        var c = Store.get('courses', e.course_id), op = function (s, t) { return '<button class="btn btn-ghost btn-xs" data-act="st" data-t="course_enrollments" data-st="' + s + '" data-id="' + e.id + '">' + t + '</button>'; };
        return '<tr><td class="mut">' + e.id + '</td><td>' + esc(UI.userName(e.user_id)) + '</td><td>' + esc(c ? c.title : '(课程已删除)') + '</td><td>' + esc(e.student_name) + '</td><td>' + esc(e.contact) + '</td><td><div class="clip small">' + esc(e.note) + '</div></td><td>' + UI.badge(e.status) +
          '</td><td class="nowrap small">' + esc(e.created_at.slice(0, 16)) + '</td><td><div class="ops">' + (e.status !== 'confirmed' ? op('confirmed', '确认') : '') + (e.status !== 'cancelled' ? op('cancelled', '取消') : '') + '<button class="btn btn-danger btn-xs" data-act="del" data-t="course_enrollments" data-id="' + e.id + '">删除</button></div></td></tr>';
      }), '还没有课程报名'));
  }

  // ================= 定制需求 =================
  function customs() {
    var st = f('customs', 'status', '');
    var list = Store.all('custom_requests').filter(function (c) { return !st || c.status === st; }).sort(desc);
    return panel('定制需求', '查看用户提交的定制线路,回复方案与报价', '', toolbar('customs', { selects: [['status', STATUS_OPTS(['pending', 'quoted', 'accepted', 'closed'])]] }) +
      table(['编号', '用户', '目的地 / 主题', '天数 · 人数', '预算', '期望出发', '需求', '回复', '状态', '操作'], list.map(function (c) {
        return '<tr><td class="mut">' + c.id + '</td><td>' + esc(UI.userName(c.user_id)) + '<br><span class="small mut">' + esc(c.created_at.slice(0, 10)) + '</span></td><td><b>' + esc(c.destination) + '</b><br><span class="small mut">' + esc(UI.themeName(c.theme)) +
          '</span></td><td class="nowrap">' + esc(c.days) + ' 天 · ' + esc(c.people) + ' 人</td><td>' + esc(c.budget) + '</td><td class="nowrap">' + esc(c.start_date) + '</td><td><div class="clip small">' + esc(c.goals) +
          '</div></td><td><div class="clip small">' + (Number(c.quote_price) ? '<b>' + UI.money(c.quote_price) + '/人</b> ' : '') + esc(c.admin_reply) + '</div></td><td>' + UI.badge(c.status) +
          '</td><td><button class="btn btn-xs" data-act="reply" data-id="' + c.id + '">' + (c.admin_reply ? '修改回复' : '回复') + '</button></td></tr>';
      }), '暂无定制需求'));
  }
  function replyForm(c) {
    var m = UI.modal('回复定制需求 · ' + c.destination, '<div class="note-line" style="color:var(--text);margin:0 0 16px"><b>' + esc(UI.userName(c.user_id)) + '</b>:' + esc(c.days) + ' 天 · ' + esc(c.people) + ' 人 · ' + esc(c.budget) + '<br>' + UI.nl2br(c.goals) + '</div><form>' +
      '<div class="grid2"><div class="field"><span>状态</span><select name="status">' + UI.options([['pending', '待处理'], ['quoted', '已报价'], ['accepted', '已接受'], ['closed', '已关闭']], c.status === 'pending' ? 'quoted' : c.status) + '</select></div>' +
      '<div class="field"><span>报价(元/人)</span><input type="number" min="0" name="quote_price" value="' + esc(c.quote_price) + '"></div></div>' +
      '<div class="field"><span>回复内容 <em>*</em></span><textarea name="admin_reply" style="min-height:140px" placeholder="方案概要、行程亮点、费用包含…">' + esc(c.admin_reply) + '</textarea></div>' +
      '<div class="form-actions"><button class="btn" type="submit">发送回复</button></div></form>');
    m.body.querySelector('form').onsubmit = function (e) {
      e.preventDefault(); var d = UI.form(e.target);
      if (!d.admin_reply) return UI.toast('请填写回复内容', 'bad');
      Store.update('custom_requests', c.id, d); m.close(); UI.toast('已回复,用户可在用户中心查看'); render();
    };
  }

  // ================= 评论管理 =================
  function reviews() {
    var q = f('reviews', 'q', ''), st = f('reviews', 'status', '');
    var list = Store.all('reviews').filter(function (v) { return (!st || v.status === st) && match(q, [v.author_name, v.content, UI.routeTitle(v.route_id)]); }).sort(desc);
    var on = Store.setting('comment_review', 'off') === 'on';
    return panel('评论管理', '审核、隐藏或删除大众端的线路评论', '<button class="btn btn-ghost btn-sm" data-act="toggle-review-mode">新评论审核:' + (on ? '已开启' : '已关闭') + '</button>',
      toolbar('reviews', { search: '搜索评论内容、作者、线路…', selects: [['status', STATUS_OPTS(['visible', 'pending', 'hidden'])]] }) +
      table(['线路', '作者', '评分', '内容', '有用', '时间', '状态', '操作'], list.map(function (v) {
        return '<tr><td>' + esc(UI.routeTitle(v.route_id)) + '</td><td class="nowrap">' + esc(v.author_name) + '<br>' + (v.user_id ? '<span class="tag tag-info">会员</span>' : '<span class="tag tag-mut">访客</span>') + '</td><td class="nowrap">' + UI.stars(v.rating) +
          '</td><td><div class="clip">' + esc(v.content) + '</div></td><td>' + UI.likeCount('review', v.id) + '</td><td class="nowrap small">' + esc(v.created_at.slice(0, 16)) + '</td><td>' + UI.badge(v.status) + '</td><td><div class="ops">' +
          (v.status !== 'visible' ? '<button class="btn btn-xs" data-act="st" data-t="reviews" data-st="visible" data-id="' + v.id + '">' + (v.status === 'pending' ? '通过' : '显示') + '</button>' : '') +
          (v.status !== 'hidden' ? '<button class="btn btn-ghost btn-xs" data-act="st" data-t="reviews" data-st="hidden" data-id="' + v.id + '">隐藏</button>' : '') +
          '<button class="btn btn-danger btn-xs" data-act="del" data-t="reviews" data-id="' + v.id + '">删除</button></div></td></tr>';
      }), '没有匹配的评论'));
  }

  // ================= 感想管理 =================
  function journals() {
    var q = f('journals', 'q', ''), st = f('journals', 'status', '');
    var list = Store.all('journals').filter(function (j) { return (!st || j.status === st) && match(q, [j.title, j.content, UI.userName(j.user_id)]); }).sort(desc);
    return panel('感想管理', '用户发表的旅行感想;隐藏后首页不再展示', '', toolbar('journals', { search: '搜索标题、内容、作者…', selects: [['status', STATUS_OPTS(['visible', 'hidden'])]] }) +
      table(['标题', '作者', '关联线路', '内容', '公开', '获赞', '时间', '状态', '操作'], list.map(function (j) {
        return '<tr><td><b>' + esc(j.title) + '</b></td><td class="nowrap">' + esc(UI.userName(j.user_id)) + '</td><td>' + (j.route_id ? esc(UI.routeTitle(j.route_id)) : '—') + '</td><td><div class="clip small">' + esc(j.content) + '</div></td>' +
          '<td>' + (j.is_public === 'yes' ? '公开' : '私密') + '</td><td>' + UI.likeCount('journal', j.id) + '</td><td class="nowrap small">' + esc(j.created_at.slice(0, 16)) + '</td><td>' + UI.badge(j.status) + '</td><td><div class="ops">' +
          '<button class="btn btn-ghost btn-xs" data-act="st" data-t="journals" data-st="' + (j.status === 'hidden' ? 'visible' : 'hidden') + '" data-id="' + j.id + '">' + (j.status === 'hidden' ? '恢复' : '隐藏') + '</button>' +
          '<button class="btn btn-danger btn-xs" data-act="del" data-t="journals" data-id="' + j.id + '">删除</button></div></td></tr>';
      }), '暂无感想'));
  }

  // ================= 推荐资源 =================
  var RTYPES = [['book', '📖 图书'], ['movie', '🎬 电影'], ['music', '🎵 音乐'], ['person', '🌟 人物']];
  function recs() {
    var tp = f('recs', 'type', '');
    var list = Store.all('recommendations').filter(function (r) { return !tp || r.type === tp; });
    return panel('推荐资源库', '月度祝福会按用户本月接触的线路主题和兴趣,从这里挑选图书、电影、音乐、人物', '<button class="btn btn-sm" id="add-rec">+ 新增资源</button>',
      toolbar('recs', { selects: [['type', [['', '全部类型']].concat(RTYPES)]] }) +
      table(['类型', '名称', '作者 / 出处', '适用主题', '推荐语', '操作'], list.map(function (r) {
        return '<tr><td class="nowrap">' + esc((RTYPES.find(function (t) { return t[0] === r.type; }) || ['', r.type])[1]) + '</td><td><b>' + esc(r.title) + '</b></td><td>' + esc(r.creator) + '</td><td class="small">' +
          r.tags.split('|').map(function (t) { return t === 'general' ? '通用' : UI.themeName(t); }).join('、') + '</td><td><div class="clip small">' + esc(r.description) + '</div></td>' +
          '<td><div class="ops"><button class="btn btn-ghost btn-xs" data-act="edit-rec" data-id="' + r.id + '">编辑</button><button class="btn btn-danger btn-xs" data-act="del" data-t="recommendations" data-id="' + r.id + '">删除</button></div></td></tr>';
      })));
  }
  function recForm(r) {
    var isNew = !r; r = r || { type: 'book', tags: 'general' };
    var tags = r.tags.split('|'), all = [['general', '通用']].concat(Object.keys(UI.THEMES).map(function (k) { return [k, UI.THEMES[k].name]; }));
    var m = UI.modal(isNew ? '新增推荐资源' : '编辑推荐资源', '<form><div class="grid2"><div class="field"><span>类型</span><select name="type">' + UI.options(RTYPES, r.type) + '</select></div>' +
      '<div class="field"><span>名称 <em>*</em></span><input name="title" value="' + esc(r.title) + '" placeholder="如:《昆虫记》"></div></div>' +
      '<div class="field"><span>作者 / 出处</span><input name="creator" value="' + esc(r.creator) + '"></div>' +
      '<div class="field"><span>适用主题</span><div class="checks">' + all.map(function (t) { return '<label><input type="checkbox" name="tags" data-multi="1" value="' + t[0] + '"' + (tags.indexOf(t[0]) >= 0 ? ' checked' : '') + '> ' + t[1] + '</label>'; }).join('') + '</div></div>' +
      '<div class="field"><span>推荐语</span><textarea name="description">' + esc(r.description) + '</textarea></div><div class="form-actions"><button class="btn" type="submit">保存</button></div></form>');
    m.body.querySelector('form').onsubmit = function (e) {
      e.preventDefault(); var d = UI.form(e.target);
      if (!d.title) return UI.toast('请填写名称', 'bad');
      if (!d.tags) d.tags = 'general';
      if (isNew) Store.insert('recommendations', d); else Store.update('recommendations', r.id, d);
      m.close(); UI.toast('已保存'); render();
    };
  }

  // ================= 互动记录 =================
  function logRow(l) {
    var r = Store.get('routes', l.target);
    return '<tr><td class="nowrap small">' + esc(l.created_at) + '</td><td class="nowrap">' + esc(l.user_id ? UI.userName(l.user_id) : '访客') + '</td><td><span class="tag tag-info">' + esc(UI.ACTIONS[l.action] || l.action) +
      '</span></td><td class="small">' + esc(l.detail) + (r && String(l.detail).indexOf(r.title) < 0 ? ' · ' + esc(r.title) : '') + '</td></tr>';
  }
  function logs() {
    var uid = f('logs', 'user', ''), act = f('logs', 'action', '');
    var list = Store.all('logs').filter(function (l) { return (!uid || l.user_id === uid) && (!act || l.action === act); }).sort(desc);
    return panel('互动记录', '用户在平台上的全部动作(logs.csv),共 ' + list.length + ' 条' + (list.length > 300 ? ',显示最新 300 条' : ''), '<button class="btn btn-ghost btn-sm" data-act="export" data-t="logs">导出 CSV</button>',
      toolbar('logs', { selects: [['user', [['', '全部用户']].concat(Store.all('users').map(function (u) { return [u.id, u.name + '(' + u.username + ')']; }))], ['action', [['', '全部动作']].concat(Object.keys(UI.ACTIONS).map(function (k) { return [k, UI.ACTIONS[k]]; }))]] }) +
      table(['时间', '用户', '动作', '内容'], list.slice(0, 300).map(logRow)));
  }

  // ================= 数据与设置 =================
  function data() {
    var mode = Store.mode, offset = +Store.setting('clock_offset_days', '0') || 0;
    var modeHtml = mode === 'folder' ? '<span class="tag tag-ok">已连接 CSV 文件夹</span> 「' + esc(Store.folderName) + '」——每次修改都会直接写入该文件夹的 CSV 文件'
      : mode === 'paused' ? '<span class="tag tag-warn">文件夹待授权</span> 请点击「恢复文件夹同步」'
        : '<span class="tag tag-info">浏览器本地存储</span> 数据以 CSV 文本保存在本浏览器中;建议连接文件夹或定期导出';
    return panel('CSV 数据存储', modeHtml, '',
      '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:18px">' +
      (Store.canUseFolder ? (mode === 'folder' ? '<button class="btn btn-ghost" data-act="disconnect">断开文件夹</button>' : mode === 'paused' ? '<button class="btn" data-act="resume">恢复文件夹同步</button><button class="btn btn-ghost" data-act="connect">换一个文件夹</button>' : '<button class="btn" data-act="connect">📁 连接 CSV 数据文件夹</button>')
        : '<span class="small mut">当前浏览器不支持直接读写文件夹(请用 Chrome / Edge),可使用下方导入导出。</span>') +
      '<button class="btn btn-ghost" data-act="export-all">⬇ 备份全部数据(zip)</button><label class="btn btn-ghost" style="cursor:pointer">⬆ 导入 zip 或 CSV<input type="file" id="imp" accept=".zip,.csv" multiple hidden></label></div>' +
      table(['表(文件名)', '说明', '行数', '字段', ''], Object.keys(Store.SCHEMA).map(function (t) {
        return '<tr><td><b>' + t + '.csv</b></td><td>' + Store.TABLE_NAMES[t] + '</td><td>' + Store.all(t).length + '</td><td class="small mut"><div class="clip">' + Store.SCHEMA[t].join(', ') + '</div></td>' +
          '<td><div class="ops"><button class="btn btn-ghost btn-xs" data-act="view-csv" data-t="' + t + '">查看</button><button class="btn btn-ghost btn-xs" data-act="export" data-t="' + t + '">导出</button></div></td></tr>';
      }))) +
      panel('系统设置', '', '', '<form id="f-settings"><div class="grid3">' +
        '<div class="field"><span>网站名称</span><input name="site_name" value="' + esc(Store.setting('site_name', '行知研学')) + '"></div>' +
        '<div class="field"><span>新评论需审核</span><select name="comment_review">' + UI.options([['off', '关闭(直接显示)'], ['on', '开启(审核后显示)']], Store.setting('comment_review', 'off')) + '</select></div>' +
        '<div class="field"><span>演示:平台时间偏移(天)</span><input type="number" name="clock_offset_days" value="' + offset + '"></div></div>' +
        '<p class="small mut" style="margin-top:-6px">平台当前时间:<b>' + esc(Store.ts()) + '</b>。把时间往后调(如 +30 天),再用会员账号登录,就能看到新的月度祝福。</p>' +
        '<div class="form-actions"><button class="btn btn-ghost" type="button" data-act="clock" data-d="30">时间 +30 天</button><button class="btn btn-ghost" type="button" data-act="clock" data-d="0">恢复真实时间</button><button class="btn" type="submit">保存设置</button></div></form>') +
      panel('重置演示数据', '用 data/*.csv 中的初始数据覆盖当前全部数据(已连接文件夹时也会覆盖文件夹中的 CSV)', '', '<button class="btn btn-danger" data-act="reset">重置为演示数据</button>');
  }

  // ================= 渲染与事件 =================
  var VIEWS = { dash: dash, users: users, routes: routes, pricing: pricing, enrolls: enrolls, courses: courses, cenrolls: cenrolls, trips: function () { return TripCost.view(); }, customs: customs, reviews: reviews, journals: journals, recs: recs, logs: logs, data: data };
  function tab() { var t = location.hash.slice(1); return VIEWS[t] ? t : 'dash'; }
  function render() {
    var t = tab(), y = window.scrollY, active = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.f : null;
    main.innerHTML = VIEWS[t]();
    side(t);
    main.querySelectorAll('[data-f]').forEach(function (el) {
      var ev = el.tagName === 'INPUT' ? 'input' : 'change';
      el.addEventListener(ev, function () { setF(t, el.dataset.f, el.value); });
    });
    if (active) { var el = main.querySelector('[data-f="' + active + '"]'); if (el) { el.focus(); if (el.setSelectionRange) el.setSelectionRange(el.value.length, el.value.length); } }
    window.scrollTo(0, y);
    var b;
    if ((b = document.getElementById('add-user'))) b.onclick = function () { userForm(null); };
    if ((b = document.getElementById('add-route'))) b.onclick = function () { routeForm(null); };
    if ((b = document.getElementById('add-course'))) b.onclick = function () { courseForm(null); };
    if ((b = document.getElementById('add-rec'))) b.onclick = function () { recForm(null); };
    if ((b = document.getElementById('bulk-go'))) b.onclick = function () {
      var pct = Math.abs(+document.getElementById('bulk-pct').value || 0) * (+document.getElementById('bulk-dir').value), scope = document.getElementById('bulk-scope').value;
      if (!pct) return;
      var list = Store.all('routes').filter(function (r) { return scope === 'all' || r.status === 'published'; });
      if (!confirm('确定把 ' + list.length + ' 条线路的标准价' + (pct > 0 ? '上调' : '下调') + ' ' + Math.abs(pct) + '% 吗?')) return;
      list.forEach(function (r) { r.price = String(Math.round(r.price * (1 + pct / 100) / 100) * 100); });
      Store.save('routes'); UI.toast('已调整 ' + list.length + ' 条线路的价格'); render();
    };
    if ((b = document.getElementById('imp'))) b.onchange = async function () {
      var files = this.files;   // 不能用 b:后面的代码会把它换成别的元素
      try {
        var names = (await Store.unpack(files)).map(function (f) { return Store.tableOf(f.name); }).filter(Boolean);
        if (!names.length) throw new Error('没有可识别的 CSV(文件名需与表名一致,如 users.csv)');
        if (!confirm('导入会用文件里的内容替换现在的这些表:\n' + names.map(function (t) { return Store.TABLE_NAMES[t]; }).join('、') + '\n\n继续?')) return render();
        await Store.importFiles(files); UI.toast('已导入 ' + names.length + ' 张表');
      } catch (x) { UI.toast(x.message, 'bad'); }
      render();
    };
    if ((b = document.getElementById('f-settings'))) b.onsubmit = function (e) {
      e.preventDefault(); var d = UI.form(b);
      Store.setSetting('site_name', d.site_name || '行知研学'); Store.setSetting('comment_review', d.comment_review); Store.setSetting('clock_offset_days', +d.clock_offset_days || 0);
      UI.toast('设置已保存'); UI.header('admin'); render();
    };
  }

  main.addEventListener('click', async function (e) {
    var b = e.target.closest('[data-act]'); if (!b) return;
    var id = b.dataset.id, t = b.dataset.t, act = b.dataset.act;
    try {
      switch (act) {
        case 'edit-user': userForm(Store.get('users', id)); break;
        case 'pwd-user': {
          var u = Store.get('users', id), p = prompt('为「' + u.username + '」设置新密码(至少 6 位):', '123456');
          if (p === null) break; if (p.length < 6) throw new Error('密码至少 6 位');
          Auth.setPassword(id, p); UI.toast('密码已重置'); break;
        }
        case 'toggle-user': { var x = Store.get('users', id); Store.update('users', id, { status: x.status === 'disabled' ? 'active' : 'disabled' }); render(); break; }
        case 'del-user':
          if (!confirm('删除该用户?其报名、感想、祝福等记录会保留但显示为"已注销用户"。')) break;
          Store.remove('users', id); UI.toast('已删除'); render(); break;
        case 'edit-route': routeForm(Store.get('routes', id)); break;
        case 'toggle-route': { var r = Store.get('routes', id); Store.update('routes', id, { status: r.status === 'published' ? 'draft' : 'published' }); UI.toast(r.status === 'published' ? '已发布' : '已下架'); render(); break; }
        case 'del-route': {
          var n = count('enrollments', function (e) { return e.route_id === id && e.status !== 'cancelled'; });
          if (n) throw new Error('该线路还有 ' + n + ' 条有效报名,请先下架或处理报名');
          var inside = count('trip_families', function (x) { return x.route_id === id; }) + count('trip_items', function (x) { return x.route_id === id; });
          if (!confirm('确定删除这条线路?' + (inside ? '\n\n「研学成本」里为它录入的家庭、安排和费用也会一起删除。' : ''))) break;
          ['trip_families', 'trip_members', 'trip_items'].forEach(function (t) { Store.removeWhere(t, function (x) { return x.route_id === id; }); });
          Store.remove('routes', id); UI.toast('已删除'); render(); break;
        }
        case 'edit-course': courseForm(Store.get('courses', id)); break;
        case 'del-course': {
          var cn = count('course_enrollments', function (e) { return e.course_id === id && e.status !== 'cancelled'; });
          if (cn) throw new Error('该课程还有 ' + cn + ' 条有效报名,请先下架或处理报名');
          if (!confirm('确定删除这门课程?')) break;
          Store.remove('courses', id); UI.toast('已删除'); render(); break;
        }
        case 'save-price': {
          var row = main.querySelector('[data-row="' + id + '"]'), d = {};
          row.querySelectorAll('[data-k]').forEach(function (i) { d[i.dataset.k] = i.value.trim(); });
          if (d.price === '' || +d.price < 0) throw new Error('请填写标准价');
          if (d.discount_price && +d.discount_price >= +d.price) throw new Error('优惠价应低于标准价');
          Store.update('routes', id, d); UI.toast('价格已保存'); render(); break;
        }
        case 'enroll-st': Store.update('enrollments', id, { status: b.dataset.st }); UI.toast('已更新'); render(); break;
        case 'reply': replyForm(Store.get('custom_requests', id)); break;
        case 'st': Store.update(t, id, { status: b.dataset.st }); UI.toast('已更新'); render(); break;
        case 'del':
          if (!confirm('确定删除?此操作不可撤销。')) break;
          Store.remove(t, id);
          if (t === 'reviews' || t === 'journals') Store.removeWhere('likes', function (l) { return l.target_id === id; });
          UI.toast('已删除'); render(); break;
        case 'toggle-review-mode': Store.setSetting('comment_review', Store.setting('comment_review', 'off') === 'on' ? 'off' : 'on'); render(); break;
        case 'edit-rec': recForm(Store.get('recommendations', id)); break;
        case 'export': Store.exportTable(t); break;
        case 'export-all': Store.exportAll(); UI.toast('正在下载 ' + Object.keys(Store.SCHEMA).length + ' 个 CSV 文件'); break;
        case 'view-csv': UI.modal(t + '.csv', '<pre style="white-space:pre;overflow:auto;max-height:60vh;background:var(--bg);padding:14px;border-radius:10px;font-size:12px">' + esc(Store.csvText(t)) + '</pre>', { wide: true }); break;
        case 'connect': { var name = await Store.connectFolder(); UI.toast('已连接文件夹「' + name + '」'); render(); break; }
        case 'resume': if (await Store.resumeFolder()) { UI.toast('已恢复同步'); render(); } break;
        case 'disconnect': if (confirm('断开后数据仅保存在浏览器中(文件夹中的 CSV 保留)。继续?')) { await Store.disconnectFolder(); render(); } break;
        case 'clock': {
          var off = b.dataset.d === '0' ? 0 : (+Store.setting('clock_offset_days', '0') || 0) + (+b.dataset.d);
          Store.setSetting('clock_offset_days', off); UI.toast('平台时间:' + Store.ts()); render(); break;
        }
        case 'reset':
          if (!confirm('确定用演示数据覆盖当前全部数据吗?')) break;
          Store.resetDemo(); Auth.logout(); alert('已重置,请重新登录。'); location.href = 'login.html'; break;
      }
    } catch (x) { if (x && x.name !== 'AbortError') UI.toast(x.message || String(x), 'bad'); }
  });

  TripCost.init(main, render);
  window.addEventListener('hashchange', function () { render(); window.scrollTo(0, 0); });
  render();
})();
