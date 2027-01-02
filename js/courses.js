/**
 * js/courses.js — 研学课程:列表 / 筛选 / 详情 / 报名(首页、courses.html、course.html、用户中心、后台共用)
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
  function safeLink(s) { return /^[\w-]+(\/[\w-]+)*\.html$/.test(s || '') ? s : ''; }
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
    if (LESSONS[c.id]) return '看课件';
    if (ph === 'open') return mine(c) ? '已报名' : '去报名';
    return '看介绍';
  }
  function pic(c) { return '<div class="c-pic"><img src="' + coverSrc(c) + '" alt="手绘:' + esc(catName(c)) + '课" width="640" height="320" loading="lazy">' + phaseTag(c) + '</div>'; }

  function card(c) {
    return '<article class="card course" data-c="' + c.id + '">' + pic(c) + '<div class="card-bd"><h3><a href="course.html#id=' + c.id + '">' + esc(c.title) + '</a></h3>' +
      '<div class="meta"><span>' + esc(catName(c)) + '</span><span>' + modeName(c) + '</span>' + (c.teacher ? '<span>' + esc(c.teacher) + '</span>' : '') + (c.is_sample === 'yes' ? '<span class="tag tag-mut">示例</span>' : '') + '</div>' +
      '<p>' + esc(c.summary) + '</p><div class="card-ft"><span class="small">' + esc(when(c)) + '</span><span class="btn btn-sm ' + (phase(c) === 'open' ? 'btn-accent' : 'btn-ghost') + '">' + esc(btnText(c)) + '</span></div></div></article>';
  }
  /** 最近一次可以报名的课:大号手绘报名标签 */
  function ticket(c) {
    var d = new Date(bj(c.start_at) + 288e5), loc = localWhen(c);
    return '<article class="ticket" data-c="' + c.id + '">' + pic(c) + '<div class="ticket-bd"><h3><a href="course.html#id=' + c.id + '">' + esc(c.title) + '</a></h3>' +
      '<div class="ticket-day"><b>' + (d.getUTCMonth() + 1) + '月' + d.getUTCDate() + '日</b><span>' + week(d.getUTCDay()) + '<br>' + esc(c.start_at.slice(11, 16)) + '–' + esc(c.end_at.slice(11, 16)) + '</span></div>' +
      '<p class="small mut">北京时间 · ' + modeName(c) + '参加' + (loc ? '<br>' + esc(loc) : '') + '</p><span class="btn btn-accent">' + esc(btnText(c)) + '</span></div></article>';
  }
  function bind(box) {
    box.querySelectorAll('[data-c]').forEach(function (el) {
      el.onclick = function (e) { if (!e.target.closest('a')) location.href = 'course.html#id=' + el.dataset.c; };   // 点卡片任意位置都能进详情页
    });
  }

  // ---------- 详情页(course.html)与报名 ----------
  /** 有整套课件的课程:目录里要有 data.js(COURSES)和 lesson.html */
  var LESSONS = { K2: { dir: 'coding-term2/', h: '九次课', go: '看九次课', sub: '点开就能看课件,有字幕和语音讲解' }, K1: { dir: 'coding-term3/', h: '三次课(3-4 ~ 3-6)', go: '看三次课', sub: '过去 · 现在 · 未来,中日英三语讲解' },
    K8: { dir: 'coding-ip/', h: '三次课(3-7 ~ 3-9)', go: '看三次课', sub: '过去 · 现在 · 未来,中日英三语讲解' } };
  function detail(box) {
    var id = (location.hash.match(/id=(\w+)/) || [])[1], c = Store.get('courses', id);
    window.addEventListener('hashchange', function () { var n = (location.hash.match(/^#id=(\w+)/) || [])[1]; if (n && n !== id) location.reload(); });
    if (!c || c.status !== 'published') { box.innerHTML = UI.empty('没有找到这门课,可能已经下架') + '<p class="center"><a class="btn" href="courses.html">看全部课程</a></p>'; return; }
    document.title = c.title + ' · 行知研学';
    function row(k, v) { return v ? '<div><dt>' + k + '</dt><dd>' + v + '</dd></div>' : ''; }
    function draw() {
      var ph = phase(c), lines = String(c.outline || '').split('\n').filter(Boolean), link = safeLink(c.link), n = enrolled(c), loc = localWhen(c), dir = LESSONS[c.id] && LESSONS[c.id].dir, lcfg = LESSONS[c.id];
      box.innerHTML = '<p><a href="courses.html">← 研学课程</a></p><div class="course-top">' + pic(c) + '<div><h1>' + esc(c.title) + '</h1><p class="lead">' + UI.nl2br(c.summary) + '</p>' +
        (c.is_sample === 'yes' ? '<p class="note-line">这是示例课程,还没有正式安排。</p>' : '') + (link ? '<a class="btn btn-accent" href="' + link + '">' + esc(c.link_text || '打开') + '</a>' : '') + (dir ? '<button class="btn btn-accent" id="c-go">' + esc(lcfg.go) + '</button>' : '') + '</div></div>' +
        '<dl class="facts">' + row('时间', esc(when(c)) + (loc ? '<br><span class="small mut">' + esc(loc) + '</span>' : '')) + row('方式', modeName(c)) + row('地点', esc(c.place)) + row('类别', esc(catName(c))) + row('老师', esc(c.teacher)) +
        row('适合年龄', esc(c.age_range)) + row('费用', c.price === '' ? '' : Number(c.price) ? UI.money(c.price) : '免费') + row('名额', Number(c.quota) ? n + ' / ' + esc(c.quota) : '') + '</dl>' +
        (dir ? '<section id="lessons"></section>' : lines.length ? '<section><h2>课程内容</h2><ol class="itin">' + lines.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ol></section>' : '') +
        (link && ph === 'anytime' || dir && ph === 'ended' ? '' : '<section><h2>报名</h2><div class="side-box" id="c-enroll"></div></section>');
      var eb = box.querySelector('#c-enroll'); if (eb) enroll(ph, eb);
      if (dir) { lessons(box.querySelector('#lessons'), dir, lcfg); box.querySelector('#c-go').onclick = function () { box.querySelector('#lessons').scrollIntoView({ behavior: 'smooth' }); }; }
    }
    function enroll(ph, box) {
      var note = { ended: '这门课已经结束。', planned: '筹备中,开放报名后会在这里更新。', live: '正在上课,报名已截止。', full: '名额已满。' }[ph];
      var e = mine(c), u = Auth.current();
      if (e) {
        box.innerHTML = '<p style="margin:0 0 8px"><b>已报名:' + esc(e.student_name) + '</b></p><p class="small mut" style="margin:0 0 12px">报名记录只保存在你这台设备的浏览器里,老师看不到。请把报名信息复制后发给老师。</p><button class="btn" id="c-copy">复制报名信息</button>';
        box.querySelector('#c-copy').onclick = function () { copy(e); };
        return;
      }
      if (note) { box.innerHTML = '<p class="mut" style="margin:0">' + note + '</p>'; return; }
      if (!u) { box.innerHTML = '<a class="btn btn-accent" href="login.html?next=' + encodeURIComponent('course.html#id=' + c.id) + '">登录后报名</a>'; return; }
      if (u.role === 'admin') { box.innerHTML = '<p class="mut" style="margin:0">管理员账号不能报名,请使用会员账号。</p>'; return; }
      box.innerHTML = '<form><div class="grid2"><div class="field"><span>参加人姓名 <em>*</em></span><input name="student_name" maxlength="30" value="' + esc(u.name) + '"></div>' +
        '<div class="field"><span>联系方式 <em>*</em></span><input name="contact" maxlength="60" value="' + esc(u.guardian_phone || u.phone || u.email) + '" placeholder="手机、微信或邮箱"></div></div>' +
        '<div class="field"><span>想问老师的问题</span><textarea name="note" maxlength="300" style="min-height:64px"></textarea></div><button class="btn btn-accent" type="submit">报名</button></form>';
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
    UI.copy(t, '已复制,可以粘贴发给老师');
  }
  /** 整套课件的目录:每次课一张卡片,标题可切换中 / 日 / 英(课件页沿用同一个语言) */
  function lessons(box, dir, cfg) {
    var L = ['zh', 'ja', 'en'], lang = 'zh', NO = ['第 %d 次', '第%d回', 'Session %d'], PG = ['页', '枚', 'slides'];
    try { lang = localStorage.getItem('ts-lang') || 'zh'; } catch (e) { }
    if (L.indexOf(lang) < 0) lang = 'zh';
    function draw() {
      var k = L.indexOf(lang);
      try { localStorage.setItem('ts-lang', lang); } catch (e) { }
      box.innerHTML = '<div class="sec-hd"><div><h2>' + esc(cfg.h) + '</h2><p>' + esc(cfg.sub) + '</p></div><div class="chips" role="group" aria-label="语言">' +
        [['zh', '中文'], ['ja', '日本語'], ['en', 'English']].map(function (o) { return '<button class="chip' + (o[0] === lang ? ' on' : '') + '" aria-pressed="' + (o[0] === lang) + '" lang="' + o[0] + '" data-l="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div></div>' +
        '<div class="lessons" lang="' + lang + '">' + window.COURSES_T2.map(function (x) {
          return '<a class="lesson" href="' + dir + 'lesson.html?n=' + x.n + '"><span class="no">' + NO[k].replace('%d', x.n) + '</span><h3>' + esc(x.t[k]) + '</h3><p>' + esc(x.sub[k]) + '</p><ul>' + (x.share[lang] || []).map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul><small>' + x.slides.length + ' ' + PG[k] + '</small></a>';
        }).join('') + '</div>';
      box.querySelectorAll('[data-l]').forEach(function (b) { b.onclick = function () { lang = b.dataset.l; draw(); }; });
    }
    var s = document.createElement('script'); s.src = dir + 'data.js';
    s.onload = function () { window.COURSES_T2 = COURSES; draw(); };
    s.onerror = function () { box.innerHTML = UI.empty('课件没有加载出来,请刷新再试'); };
    document.head.appendChild(s);
  }

  // ---------- 首页:报名标签 + 两门课 ----------
  function home(box) {
    if (!box) return;
    var list = published(), first = list.find(function (c) { return phase(c) === 'open'; }), rest = list.filter(function (c) { return c !== first; }).slice(0, 3);
    box.innerHTML = (first ? ticket(first) : '') + '<div class="cards">' + rest.map(card).join('') + '</div>';
    bind(box);
  }
  // ---------- courses.html ----------
  function page() {
    var st = { cat: '', mode: '', ph: '' };
    var F = { cat: [['', '全部']].concat(CATS), mode: [['', '线上和线下'], ['online', '线上'], ['offline', '线下']], ph: [['', '全部进度'], ['open', '可以报名'], ['anytime', '随时可学'], ['planned', '筹备中'], ['ended', '已结束']] };
    var top = document.getElementById('course-top'), box = document.getElementById('course-list');
    function draw() {
      var all = published(), first = all.find(function (c) { return phase(c) === 'open'; });
      top.innerHTML = first ? ticket(first) : ''; bind(top);
      Object.keys(F).forEach(function (k) {
        var el = document.getElementById('f-' + k);
        el.innerHTML = F[k].map(function (o) { return '<button class="chip' + (st[k] === o[0] ? ' on' : '') + '" aria-pressed="' + (st[k] === o[0]) + '" data-v="' + o[0] + '">' + o[1] + '</button>'; }).join('');
        el.querySelectorAll('button').forEach(function (b) { b.onclick = function () { st[k] = b.dataset.v; draw(); }; });
      });
      var plain = !st.cat && !st.mode && !st.ph;   // 没有筛选时,顶部标签里的那门课不再重复列出
      var list = all.filter(function (c) { if (plain && c === first) return false; var ph = phase(c); return (!st.cat || c.category === st.cat) && (!st.mode || c.mode === st.mode) && (!st.ph || ph === st.ph); });
      box.innerHTML = list.length ? '<div class="cards">' + list.map(card).join('') + '</div>' : UI.empty('没有符合条件的课程,换个筛选试试'); bind(box);
    }
    var old = location.hash.match(/^#course=(\w+)/); if (old) return location.replace('course.html#id=' + old[1]);   // 旧链接
    draw();
  }

  window.Courses = { CATS: CATS, COVERS: COVERS, bj: bj, phase: phase, phaseTag: phaseTag, when: when, catName: catName, modeName: modeName, enrolled: enrolled, safeLink: safeLink, copy: copy, home: home, page: page, detail: detail };
})();
