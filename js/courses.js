/**
 * js/courses.js — 研学课程:列表 / 筛选 / 详情 / 报名(首页、courses.html、用户中心、后台共用)
 *  课程时间一律是北京时间(UTC+8),与访问者电脑的时区无关;
 *  访问者不在东八区时,会额外显示"你当地的时间"。
 */
(function () {
  var CATS = [['coding', '编程'], ['building', '建筑'], ['book', '图书'], ['movie', '电影'], ['music', '音乐'], ['person', '人物']];
  var COVERS = [['network', '网络'], ['coding', '编程'], ['building', '建筑'], ['book', '图书'], ['movie', '电影'], ['music', '音乐'], ['person', '人物']];
  var PHASE = { open: ['可以报名', 'open'], full: ['名额已满', 'mut'], live: ['正在上课', 'live'], anytime: ['随时可学', 'any'], planned: ['筹备中', 'plan'], ended: ['已结束', 'mut'] };
  var RANK = { live: 0, open: 1, full: 2, anytime: 3, planned: 4, ended: 5 };
  var esc = UI.esc;

  function p2(n) { return (n < 10 ? '0' : '') + n; }
  /** "2026-12-26 20:30"(北京时间)→ 时间戳;格式不对返回 null */
  function bj(s) {
    var m = String(s || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2})/);
    return m ? Date.UTC(+m[1], m[2] - 1, +m[3], +m[4] - 8, +m[5]) : null;
  }
  function week(d) { return '周' + '日一二三四五六'[d]; }
  function enrolled(c) { return Store.find('course_enrollments', function (e) { return e.course_id === c.id && e.status !== 'cancelled'; }).length; }
  function phase(c) {
    if (c.phase !== 'auto') return PHASE[c.phase] ? c.phase : 'planned';
    var now = Store.now().getTime(), a = bj(c.start_at), z = bj(c.end_at);
    if (!a || !z) return 'planned';
    if (now >= z) return 'ended';
    if (now >= a) return 'live';
    return Number(c.quota) > 0 && enrolled(c) >= Number(c.quota) ? 'full' : 'open';
  }
  function when(c) {
    var a = bj(c.start_at), z = bj(c.end_at);
    if (!a) return { anytime: '随时', planned: '时间待定', ended: '已结束' }[phase(c)] || '时间待定';
    var d = new Date(a + 288e5), e = z ? new Date(z + 288e5) : null;   // +8 小时后按 UTC 读,就是北京时间
    return d.getUTCFullYear() + '年' + (d.getUTCMonth() + 1) + '月' + d.getUTCDate() + '日 ' + week(d.getUTCDay()) + ' ' + p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()) +
      (e ? '–' + p2(e.getUTCHours()) + ':' + p2(e.getUTCMinutes()) : '') + '(北京时间)';
  }
  function localWhen(c) {
    var a = bj(c.start_at); if (!a) return '';
    var d = new Date(a); if (d.getTimezoneOffset() === -480) return '';
    return '你当地的时间:' + (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + week(d.getDay()) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes());
  }
  function catName(c) { var x = CATS.find(function (k) { return k[0] === c.category; }); return x ? x[1] : '其他'; }
  function modeName(c) { return c.mode === 'offline' ? '线下' : '线上'; }
  function safeLink(s) { return /^[\w-]+\.html$/.test(s || '') ? s : ''; }
  function coverSrc(c) { return 'img/courses/' + (COVERS.some(function (k) { return k[0] === c.cover; }) ? c.cover : 'coding') + '.svg'; }
  function phaseTag(c) { var s = PHASE[phase(c)]; return '<span class="c-tag c-' + s[1] + '">' + s[0] + '</span>'; }
  function published() {
    return Store.find('courses', function (c) { return c.status === 'published'; }).sort(function (a, b) {
      return RANK[phase(a)] - RANK[phase(b)] || (bj(a.start_at) || 0) - (bj(b.start_at) || 0);
    });
  }
  function mine(c) {
    var u = Auth.current();
    return u ? Store.find('course_enrollments', function (e) { return e.course_id === c.id && e.user_id === u.id && e.status !== 'cancelled'; })[0] : null;
  }
  function btnText(c) {
    var ph = phase(c);
    if (safeLink(c.link)) return c.link_text || '打开';
    if (ph === 'open') return mine(c) ? '已报名' : '去报名';
    return '看介绍';
  }
  function pic(c) { return '<div class="c-pic"><img src="' + coverSrc(c) + '" alt="手绘:' + esc(catName(c)) + '课" width="640" height="320" loading="lazy">' + phaseTag(c) + '</div>'; }

  function card(c) {
    return '<article class="card course" data-c="' + c.id + '">' + pic(c) + '<div class="card-bd"><h3><a href="courses.html#course=' + c.id + '">' + esc(c.title) + '</a></h3>' +
      '<div class="meta"><span>' + esc(catName(c)) + '</span><span>' + modeName(c) + '</span>' + (c.teacher ? '<span>' + esc(c.teacher) + '</span>' : '') + (c.is_sample === 'yes' ? '<span class="tag tag-mut">示例</span>' : '') + '</div>' +
      '<p>' + esc(c.summary) + '</p><div class="card-ft"><span class="small">' + esc(when(c)) + '</span><span class="btn btn-sm ' + (phase(c) === 'open' ? 'btn-accent' : 'btn-ghost') + '">' + esc(btnText(c)) + '</span></div></div></article>';
  }
  /** 最近一次可以报名的课:大号手绘报名标签 */
  function ticket(c) {
    var d = new Date(bj(c.start_at) + 288e5), loc = localWhen(c);
    return '<article class="ticket" data-c="' + c.id + '">' + pic(c) + '<div class="ticket-bd"><h3><a href="courses.html#course=' + c.id + '">' + esc(c.title) + '</a></h3>' +
      '<div class="ticket-day"><b>' + (d.getUTCMonth() + 1) + '月' + d.getUTCDate() + '日</b><span>' + week(d.getUTCDay()) + '<br>' + esc(c.start_at.slice(11, 16)) + '–' + esc(c.end_at.slice(11, 16)) + '</span></div>' +
      '<p class="small mut">北京时间 · ' + modeName(c) + '参加' + (loc ? '<br>' + esc(loc) : '') + '</p><span class="btn btn-accent">' + esc(btnText(c)) + '</span></div></article>';
  }
  function bind(box, redraw) {
    box.querySelectorAll('[data-c]').forEach(function (el) {
      el.onclick = function (e) { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); open(el.dataset.c, redraw); };
    });
  }

  // ---------- 详情与报名 ----------
  function open(id, redraw) {
    var c = Store.get('courses', id);
    if (!c || c.status !== 'published') return;
    var onPage = document.body.dataset.page === 'courses';
    if (onPage) history.replaceState(null, '', '#course=' + id);
    var m = UI.modal(c.title, '', { wide: true, onClose: function () { if (onPage) history.replaceState(null, '', location.pathname + location.search); if (redraw) redraw(); } });
    function row(k, v) { return v ? '<dt>' + k + '</dt><dd>' + v + '</dd>' : ''; }
    function draw() {
      var ph = phase(c), lines = String(c.outline || '').split('\n').filter(Boolean), link = safeLink(c.link), n = enrolled(c), loc = localWhen(c);
      m.body.innerHTML = '<div class="detail"><div>' + pic(c) + '<p style="margin:16px 0 0;font-size:16px">' + UI.nl2br(c.summary) + '</p>' +
        (lines.length ? '<h4>课程内容</h4><ol class="itin">' + lines.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ol>' : '') + '</div>' +
        '<aside><div class="side-box"><dl style="margin-top:0">' + row('时间', esc(when(c)) + (loc ? '<br><span class="small mut">' + esc(loc) + '</span>' : '')) + row('方式', modeName(c)) + row('地点', esc(c.place)) + row('类别', esc(catName(c))) + row('老师', esc(c.teacher)) +
        row('适合年龄', esc(c.age_range)) + row('费用', c.price === '' ? '' : Number(c.price) ? UI.money(c.price) : '免费') + row('名额', Number(c.quota) ? n + ' / ' + esc(c.quota) : '') + '</dl>' +
        (c.is_sample === 'yes' ? '<p class="note-line">这是示例课程,还没有正式安排。</p>' : '') +
        (link ? '<a class="btn btn-accent" style="width:100%" href="' + link + '">' + esc(c.link_text || '打开') + '</a>' : '') + '<div id="c-enroll"></div></div></aside></div>';
      enroll(ph, m.body.querySelector('#c-enroll'));
    }
    function enroll(ph, box) {
      if (safeLink(c.link) && ph === 'anytime') return;
      var note = { ended: '这门课已经结束。', planned: '筹备中,开放报名后会在这里更新。', live: '正在上课,报名已截止。', full: '名额已满。' }[ph];
      var e = mine(c), u = Auth.current();
      if (e) {
        box.innerHTML = '<p style="margin:0 0 8px"><b>已报名:' + esc(e.student_name) + '</b></p><p class="small mut" style="margin:0 0 12px">报名记录只保存在你这台设备的浏览器里,老师看不到。请把报名信息复制后发给老师。</p><button class="btn" style="width:100%" id="c-copy">复制报名信息</button>';
        box.querySelector('#c-copy').onclick = function () { copy(e); };
        return;
      }
      if (note) { box.innerHTML = '<p class="mut" style="margin:0">' + note + '</p>'; return; }
      if (!u) { box.innerHTML = '<a class="btn btn-accent" style="width:100%" href="login.html?next=' + encodeURIComponent('courses.html#course=' + c.id) + '">登录后报名</a>'; return; }
      if (u.role === 'admin') { box.innerHTML = '<p class="mut" style="margin:0">管理员账号不能报名,请使用会员账号。</p>'; return; }
      box.innerHTML = '<form><div class="field"><span>参加人姓名 <em>*</em></span><input name="student_name" maxlength="30" value="' + esc(u.name) + '"></div>' +
        '<div class="field"><span>联系方式 <em>*</em></span><input name="contact" maxlength="60" value="' + esc(u.guardian_phone || u.phone || u.email) + '" placeholder="手机、微信或邮箱"></div>' +
        '<div class="field"><span>想问老师的问题</span><textarea name="note" maxlength="300" style="min-height:64px"></textarea></div><button class="btn btn-accent" style="width:100%" type="submit">报名</button></form>';
      box.querySelector('form').onsubmit = function (ev) {
        ev.preventDefault(); var d = UI.form(ev.target);
        if (!d.student_name || !d.contact) return UI.toast('请填写姓名和联系方式', 'bad');
        if (phase(c) !== 'open') { UI.toast('报名已截止', 'bad'); return draw(); }
        Store.insert('course_enrollments', { user_id: u.id, course_id: c.id, student_name: d.student_name, contact: d.contact, note: d.note, status: 'pending' });
        Store.log(u.id, 'course_enroll', c.id, '报名了课程《' + c.title + '》');
        UI.toast('已报名,请把报名信息发给老师'); draw();
      };
    }
    draw();
  }
  /** 报名数据只在本机浏览器里,所以提供一段可以直接发给老师的文字 */
  function copy(e) {
    var c = Store.get('courses', e.course_id); if (!c) return;
    var t = '【课程报名】' + c.title + '\n时间:' + when(c) + '\n方式:' + modeName(c) + '\n参加人:' + e.student_name + '\n联系方式:' + e.contact + (e.note ? '\n问题:' + e.note : '');
    function manual() {
      var m = UI.modal('报名信息', '<p class="mut">请长按或全选后复制,发给老师。</p><textarea readonly style="min-height:170px"></textarea>'), a = m.body.querySelector('textarea');
      a.value = t; a.focus(); a.select();
    }
    if (!navigator.clipboard) return manual();
    navigator.clipboard.writeText(t).then(function () { UI.toast('已复制,可以粘贴发给老师'); }, manual);
  }

  // ---------- 首页:报名标签 + 两门课 ----------
  function home(box) {
    if (!box) return;
    var list = published(), first = list.find(function (c) { return phase(c) === 'open'; }), rest = list.filter(function (c) { return c !== first; }).slice(0, 3);
    box.innerHTML = (first ? ticket(first) : '') + '<div class="cards">' + rest.map(card).join('') + '</div>';
    bind(box, function () { home(box); });
  }
  // ---------- courses.html ----------
  function page() {
    var st = { cat: '', mode: '', ph: '' };
    var F = { cat: [['', '全部']].concat(CATS), mode: [['', '线上和线下'], ['online', '线上'], ['offline', '线下']], ph: [['', '全部进度'], ['open', '可以报名'], ['anytime', '随时可学'], ['planned', '筹备中'], ['ended', '已结束']] };
    var top = document.getElementById('course-top'), box = document.getElementById('course-list');
    function draw() {
      var all = published(), first = all.find(function (c) { return phase(c) === 'open'; });
      top.innerHTML = first ? ticket(first) : ''; bind(top, draw);
      Object.keys(F).forEach(function (k) {
        var el = document.getElementById('f-' + k);
        el.innerHTML = F[k].map(function (o) { return '<button class="chip' + (st[k] === o[0] ? ' on' : '') + '" aria-pressed="' + (st[k] === o[0]) + '" data-v="' + o[0] + '">' + o[1] + '</button>'; }).join('');
        el.querySelectorAll('button').forEach(function (b) { b.onclick = function () { st[k] = b.dataset.v; draw(); }; });
      });
      var plain = !st.cat && !st.mode && !st.ph;   // 没有筛选时,顶部标签里的那门课不再重复列出
      var list = all.filter(function (c) { if (plain && c === first) return false; var ph = phase(c); return (!st.cat || c.category === st.cat) && (!st.mode || c.mode === st.mode) && (!st.ph || ph === st.ph); });
      box.innerHTML = list.length ? '<div class="cards">' + list.map(card).join('') + '</div>' : UI.empty('没有符合条件的课程,换个筛选试试'); bind(box, draw);
    }
    function fromHash() { var m = location.hash.match(/^#course=(\w+)/); if (m && !document.querySelector('.modal')) open(m[1], draw); }
    draw(); fromHash(); window.addEventListener('hashchange', fromHash);
  }

  window.Courses = { CATS: CATS, COVERS: COVERS, bj: bj, phase: phase, phaseTag: phaseTag, when: when, catName: catName, modeName: modeName, enrolled: enrolled, safeLink: safeLink, copy: copy, home: home, page: page };
})();
