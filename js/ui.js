/**
 * js/ui.js — 公共界面组件(页头、弹窗、提示)与业务小工具(主题、价格、点赞、统计)
 */
(function () {
  var ICON = {
    history: '<path d="M8 40h32M10 40V22m7 18V22m7 18V22m7 18V22m7 18V22M6 22h36L24 10z"/>',
    nature: '<path d="M24 42V26M24 26c-8 0-12-6-12-12 6 0 12 4 12 12zm0 0c8 0 12-6 12-12-6 0-12 4-12 12zM14 42h20"/>',
    tech: '<path d="M24 6c6 5 8 12 8 20l-8 8-8-8c0-8 2-15 8-20zM16 26l-6 6v6l8-4M32 26l6 6v6l-8-4"/><circle cx="24" cy="18" r="3"/>',
    art: '<path d="M24 8a16 16 0 1 0 0 32c3 0 4-2 3-4-1-3 1-5 4-5h4a5 5 0 0 0 5-5c0-10-7-18-16-18z"/><circle cx="16" cy="22" r="2"/><circle cx="22" cy="15" r="2"/><circle cx="31" cy="17" r="2"/>',
    overseas: '<circle cx="24" cy="24" r="16"/><path d="M8 24h32M24 8c5 5 7 10 7 16s-2 11-7 16c-5-5-7-10-7-16s2-11 7-16z"/>'
  };
  var THEMES = {
    history: { name: '历史人文', c1: '#7a3b1d', c2: '#c9783f' },
    nature: { name: '自然科考', c1: '#1f5d3a', c2: '#5fae6e' },
    tech: { name: '科技创新', c1: '#173f78', c2: '#4b8fd6' },
    art: { name: '艺术美育', c1: '#6b2a5e', c2: '#c46aa6' },
    overseas: { name: '国际游学', c1: '#8a4a12', c2: '#e3a23c' }
  };
  var STATUS = {
    pending: ['待处理', 'warn'], confirmed: ['已确认', 'ok'], cancelled: ['已取消', 'mut'], quoted: ['已报价', 'info'],
    accepted: ['已接受', 'ok'], closed: ['已关闭', 'mut'], visible: ['显示中', 'ok'], hidden: ['已隐藏', 'mut'],
    published: ['已发布', 'ok'], draft: ['草稿', 'mut'], active: ['正常', 'ok'], disabled: ['已停用', 'bad']
  };
  var ACTIONS = {
    register: '注册', login: '登录', logout: '退出', profile: '更新资料', password: '修改密码', enroll: '报名线路',
    enroll_cancel: '取消报名', course_enroll: '报名课程', course_cancel: '取消课程报名', custom: '提交定制', journal: '发表感想', comment: '发表评论', like: '点赞', greeting: '收到月度祝福'
  };

  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function nl2br(s) { return esc(s).replace(/\n/g, '<br>'); }

  var UI = {
    THEMES: THEMES, STATUS: STATUS, ACTIONS: ACTIONS, esc: esc, nl2br: nl2br,
    money: function (n) { n = Number(n) || 0; return '¥' + n.toLocaleString('zh-CN'); },
    date: function (s) { return String(s || '').slice(0, 10); },
    cnDate: function (s) { var d = Store.parseTs(s); return d ? d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日' : ''; },
    themeName: function (k) { return (THEMES[k] || { name: k || '其他' }).name; },
    badge: function (st) { var s = STATUS[st] || [st, 'mut']; return '<span class="tag tag-' + s[1] + '">' + esc(s[0]) + '</span>'; },
    stars: function (n) { n = Math.round(Number(n) || 0); return '<span class="stars" aria-label="' + n + ' 星">' + '★★★★★'.slice(0, n) + '<i>' + '★★★★★'.slice(n) + '</i></span>'; },
    icon: function (theme, size) {
      return '<svg viewBox="0 0 48 48" width="' + (size || 48) + '" height="' + (size || 48) + '" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICON[theme] || ICON.overseas) + '</svg>';
    },
    /** 线路封面:主题渐变 + 线条图标 + 目的地(无需图片文件) */
    cover: function (r, cls) {
      var t = THEMES[r.theme] || THEMES.overseas, trip = (window.TRIPS || {})[r.id];
      if (trip) return '<div class="cover cover-pic ' + (cls || '') + '"><img src="' + trip.cover + '" alt="手绘:' + esc(r.title) + '" width="640" height="320"><span class="cover-dest">' + esc(r.destination) + '</span></div>';
      return '<div class="cover ' + (cls || '') + '" style="--c1:' + t.c1 + ';--c2:' + t.c2 + '">' + UI.icon(r.theme, 64) +
        '<span class="cover-dest">' + esc(r.destination) + '</span><span class="cover-theme">' + esc(t.name) + '</span></div>';
    },
    price: function (r) { return Number(r.discount_price) > 0 ? Number(r.discount_price) : Number(r.price) || 0; },
    priceHtml: function (r) {
      var p = UI.price(r);
      if (r.price === '') return '<span class="price price-tbd">费用待公布</span>';
      return '<span class="price">' + UI.money(p) + '<small>/人</small></span>' + (Number(r.discount_price) > 0 && Number(r.discount_price) < Number(r.price) ? ' <s class="price-old">' + UI.money(r.price) + '</s>' : '');
    },

    // ---------- 页头 ----------
    header: function (active) {
      var u = Auth.current(), el = document.getElementById('site-header');
      if (!el) return;
      var site = Store.setting('site_name', '行知研学');
      var nav = [['index.html#routes', '研学线路', 'routes'], ['courses.html', '研学课程', 'courses'], ['index.html#journals', '旅行感想', 'journals']];
      if (u) nav.push(['user.html', '用户中心', 'user']);
      if (u && u.role === 'admin') nav.push(['admin.html', '管理后台', 'admin']);
      el.innerHTML = '<div class="hd wrap"><a class="brand" href="index.html"><span class="brand-mark">' + UI.icon('history', 26) + '</span><span><b>' + esc(site) +
        '</b><small>教育旅行 · 读万卷书 行万里路</small></span></a><nav class="hd-nav">' +
        nav.map(function (n) { return '<a href="' + n[0] + '"' + (n[2] === active ? ' class="on"' : '') + '>' + n[1] + '</a>'; }).join('') +
        '</nav><div class="hd-user">' + (u
          ? '<span class="hd-name">' + esc(u.name || u.username) + (u.role === 'admin' ? ' <em>管理员</em>' : '') + '</span><button class="btn btn-ghost btn-sm" id="hd-logout">退出</button>'
          : '<a class="btn btn-ghost btn-sm" href="login.html">登录</a><a class="btn btn-sm" href="login.html#register">注册</a>') +
        '</div></div><div id="data-banner"></div>';
      var lo = document.getElementById('hd-logout');
      if (lo) lo.onclick = function () { Auth.logout(); location.href = 'index.html'; };
      UI.dataBanner();
      Store.onMode(UI.dataBanner);
    },
    /** 已连接 CSV 文件夹但浏览器需要重新授权时,显示一键恢复横幅 */
    dataBanner: function () {
      var b = document.getElementById('data-banner'); if (!b) return;
      if (Store.mode !== 'paused') { b.innerHTML = ''; return; }
      b.innerHTML = '<div class="banner wrap">📁 已连接 CSV 数据文件夹,浏览器需要你再次授权才能读写。 <button class="btn btn-sm" id="resume-folder">恢复文件夹同步</button></div>';
      document.getElementById('resume-folder').onclick = async function () {
        try { if (await Store.resumeFolder()) { UI.toast('已从 CSV 文件夹重新加载数据'); setTimeout(function () { location.reload(); }, 500); } }
        catch (e) { UI.toast(e.message, 'bad'); }
      };
    },

    // ---------- 提示 / 弹窗 ----------
    toast: function (msg, type) {
      var box = document.getElementById('toasts');
      if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
      var t = document.createElement('div'); t.className = 'toast ' + (type || 'ok'); t.textContent = msg;
      box.appendChild(t); setTimeout(function () { t.classList.add('out'); setTimeout(function () { t.remove(); }, 300); }, 2600);
    },
    modal: function (title, body, opts) {
      opts = opts || {};
      var m = document.createElement('div'); m.className = 'modal';
      m.innerHTML = '<div class="modal-box ' + (opts.wide ? 'wide' : '') + '" role="dialog" aria-modal="true"><div class="modal-hd"><h3>' + esc(title) +
        '</h3><button class="modal-x" aria-label="关闭">✕</button></div><div class="modal-bd">' + body + '</div></div>';
      document.body.appendChild(m); document.body.classList.add('noscroll');
      function close() { m.remove(); if (!document.querySelector('.modal')) document.body.classList.remove('noscroll'); if (opts.onClose) opts.onClose(); document.removeEventListener('keydown', key); }
      function key(e) { if (e.key === 'Escape') close(); }
      m.querySelector('.modal-x').onclick = close;
      m.addEventListener('mousedown', function (e) { if (e.target === m) close(); });
      document.addEventListener('keydown', key);
      return { el: m, body: m.querySelector('.modal-bd'), close: close };
    },
    /** 复制一段文字;浏览器不允许自动复制时,弹出文字让用户自己选 */
    copy: function (text, msg) {
      function manual() {
        var a = document.createElement('textarea'); a.value = text; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select();
        var ok = false; try { ok = document.execCommand('copy'); } catch (e) { }
        a.remove(); if (ok) return UI.toast(msg);
        var m = UI.modal('复制文字', '<p class="mut">请长按或全选后复制。</p><textarea readonly style="min-height:220px"></textarea>'), t = m.body.querySelector('textarea');
        t.value = text; t.focus(); t.select();
      }
      if (!navigator.clipboard) return manual();
      navigator.clipboard.writeText(text).then(function () { UI.toast(msg); }, manual);
    },
    form: function (f) {
      var o = {};
      Array.prototype.forEach.call(f.elements, function (e) {
        if (!e.name) return;
        if (e.type === 'checkbox') { if (e.dataset.multi) { o[e.name] = o[e.name] || []; if (e.checked) o[e.name].push(e.value); } else o[e.name] = e.checked ? 'yes' : 'no'; }
        else if (e.type === 'radio') { if (e.checked) o[e.name] = e.value; }
        else o[e.name] = e.value.trim();
      });
      for (var k in o) if (Array.isArray(o[k])) o[k] = o[k].join('|');
      return o;
    },
    options: function (pairs, cur) {
      return pairs.map(function (p) { return '<option value="' + esc(p[0]) + '"' + (String(p[0]) === String(cur) ? ' selected' : '') + '>' + esc(p[1]) + '</option>'; }).join('');
    },
    themeOptions: function (cur, withAll) {
      var p = Object.keys(THEMES).map(function (k) { return [k, THEMES[k].name]; });
      if (withAll) p.unshift(['', '全部主题']);
      return UI.options(p, cur);
    },
    empty: function (msg) { return '<div class="empty">' + esc(msg || '暂无数据') + '</div>'; },

    // ---------- 社交:点赞 / 统计 ----------
    visitorId: function () {
      var v = localStorage.getItem('edu.visitor');
      if (!v) { v = 'visitor-' + Math.random().toString(36).slice(2, 10); localStorage.setItem('edu.visitor', v); }
      return v;
    },
    actor: function () { var u = Auth.current(); return u ? u.id : UI.visitorId(); },
    likeCount: function (type, id) { return Store.all('likes').filter(function (l) { return l.target_type === type && l.target_id === id; }).length; },
    liked: function (type, id) { var a = UI.actor(); return Store.all('likes').some(function (l) { return l.target_type === type && l.target_id === id && l.actor === a; }); },
    toggleLike: function (type, id, label) {
      var a = UI.actor(), u = Auth.current();
      var ex = Store.all('likes').find(function (l) { return l.target_type === type && l.target_id === id && l.actor === a; });
      if (ex) { Store.remove('likes', ex.id); return false; }
      Store.insert('likes', { target_type: type, target_id: id, actor: a });
      if (u) Store.log(u.id, 'like', id, '点赞了' + (label || ''));
      return true;
    },
    routeStats: function (r) {
      var rv = Store.all('reviews').filter(function (v) { return v.route_id === r.id && v.status === 'visible'; });
      var rated = rv.filter(function (v) { return Number(v.rating) > 0; });
      var enrolled = Store.all('enrollments').filter(function (e) { return e.route_id === r.id && e.status !== 'cancelled'; })
        .reduce(function (s, e) { return s + (Number(e.traveler_count) || 1); }, 0);
      return {
        reviews: rv.length, likes: UI.likeCount('route', r.id), enrolled: enrolled,
        left: r.quota === '' ? 99 : Math.max(0, (Number(r.quota) || 0) - enrolled),   // 名额留空 = 待公布,先不限制
        rating: rated.length ? rated.reduce(function (s, v) { return s + Number(v.rating); }, 0) / rated.length : 0
      };
    },
    userName: function (id) { var u = Store.get('users', id); return u ? (u.name || u.username) : '已注销用户'; },
    routeTitle: function (id) { var r = Store.get('routes', id); return r ? r.title : '(线路已删除)'; },
    daysBetween: function (a, b) { return Math.floor((b - a) / 864e5); }
  };
  window.UI = UI;
})();
