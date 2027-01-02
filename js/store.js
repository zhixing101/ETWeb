/**
 * js/store.js — 数据层:所有数据都是 CSV 表
 *
 *  保存方式(自动选择):
 *   1. 浏览器存储(默认):每张表的 CSV 文本存在 localStorage 的 "edu.csv.<表名>"
 *   2. CSV 文件夹(Chrome / Edge):在管理后台「数据与设置」连接一个文件夹后,
 *      每次修改都会直接写入该文件夹的 <表名>.csv;下次打开页面自动从文件夹读取
 *  首次打开时,数据来自 js/seed.js(由 data/*.csv 生成的演示数据)
 *  任何时候都可以导出 / 导入 .csv 文件(Excel 可直接打开)
 */
(function () {
  var SCHEMA = {
    users: ['id', 'username', 'password_hash', 'salt', 'role', 'status', 'name', 'gender', 'birthday', 'phone', 'email', 'school', 'grade', 'guardian', 'guardian_phone', 'interests', 'bio', 'registered_at', 'last_login', 'login_count'],
    routes: ['id', 'title', 'theme', 'destination', 'days', 'start_date', 'price', 'discount_price', 'discount_note', 'quota', 'age_range', 'summary', 'highlights', 'itinerary', 'status', 'created_at'],
    enrollments: ['id', 'user_id', 'route_id', 'traveler_name', 'traveler_count', 'contact_phone', 'unit_price', 'amount', 'note', 'status', 'created_at'],
    courses: ['id', 'title', 'category', 'mode', 'teacher', 'start_at', 'end_at', 'place', 'age_range', 'price', 'quota', 'cover', 'summary', 'outline', 'link', 'link_text', 'phase', 'is_sample', 'status', 'created_at'],
    course_enrollments: ['id', 'user_id', 'course_id', 'student_name', 'contact', 'note', 'status', 'created_at'],
    custom_requests: ['id', 'user_id', 'destination', 'theme', 'days', 'people', 'budget', 'start_date', 'goals', 'status', 'quote_price', 'admin_reply', 'created_at'],
    reviews: ['id', 'route_id', 'user_id', 'author_name', 'rating', 'content', 'status', 'created_at'],
    journals: ['id', 'user_id', 'route_id', 'title', 'content', 'is_public', 'status', 'created_at'],
    likes: ['id', 'target_type', 'target_id', 'actor', 'created_at'],
    logs: ['id', 'user_id', 'action', 'target', 'detail', 'created_at'],
    greetings: ['id', 'user_id', 'month_no', 'period_start', 'period_end', 'blessing', 'stats_json', 'story_json', 'recs_json', 'is_read', 'created_at'],
    recommendations: ['id', 'type', 'title', 'creator', 'tags', 'description'],
    // 以下三张表是内部资料(姓名、年龄、联系人、成本),只留在管理员自己的浏览器或文件夹里,不要放进 data/ 或 seed.js
    trip_families: ['id', 'route_id', 'name', 'contact', 'phone', 'note', 'created_at'],
    trip_members: ['id', 'route_id', 'family_id', 'kind', 'name', 'age', 'note', 'created_at'],   // kind: adult | child | leader(领队不属于任何家庭)
    trip_items: ['id', 'route_id', 'category', 'day', 'day_end', 'time_start', 'time_end', 'title', 'vendor', 'flight_no', 'from_place', 'to_place', 'address', 'meal', 'status', 'contact', 'contact_phone',
      'currency', 'calc', 'price_adult', 'price_child', 'with_leader', 'unit_price', 'qty', 'amount', 'split', 'families', 'weights', 'is_public', 'public_note', 'note', 'created_at', 'plan_key'],   // plan_key 对应 trip-plan.js 里的 key
    settings: ['key', 'value', 'note']
  };
  var TABLE_NAMES = {
    users: '用户', routes: '旅行线路', enrollments: '报名', courses: '研学课程', course_enrollments: '课程报名', custom_requests: '定制需求', reviews: '评论',
    journals: '旅行感想', likes: '点赞', logs: '互动记录', greetings: '月度祝福', recommendations: '推荐资源', trip_families: '研学家庭(内部)', trip_members: '研学成员(内部)', trip_items: '研学安排与成本(内部)', settings: '系统设置'
  };
  var PREFIX = { users: 'U', routes: 'R', enrollments: 'E', courses: 'K', course_enrollments: 'S', custom_requests: 'C', reviews: 'V', journals: 'J', likes: 'L', logs: 'G', greetings: 'M', recommendations: 'B', trip_families: 'F', trip_members: 'P', trip_items: 'I' };
  var LS = 'edu.csv.';
  var db = {}, dir = null, mode = 'local', writing = {};

  // ---------- IndexedDB:只用来记住"已连接的文件夹"句柄 ----------
  function idb(op, key, val) {
    return new Promise(function (res, rej) {
      if (!window.indexedDB) return res(null);
      var r = indexedDB.open('edu-travel', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('kv'); };
      r.onerror = function () { rej(r.error); };
      r.onsuccess = function () {
        var tx = r.result.transaction('kv', op === 'get' ? 'readonly' : 'readwrite'), s = tx.objectStore('kv');
        var q = op === 'get' ? s.get(key) : op === 'set' ? s.put(val, key) : s.delete(key);
        q.onsuccess = function () { res(q.result); }; q.onerror = function () { rej(q.error); };
      };
    });
  }

  function csvOf(t) { return CSV.stringify(db[t], SCHEMA[t]); }
  function setFromText(t, text) { db[t] = CSV.toObjects(text, SCHEMA[t]); }

  async function writeFile(t) {
    if (!dir) return;
    var fh = await dir.getFileHandle(t + '.csv', { create: true });
    var w = await fh.createWritable();
    await w.write('﻿' + csvOf(t));   // 带 BOM,Excel 打开中文不乱码
    await w.close();
  }
  function queueWrite(t) {   // 同一张表的写入排队执行,避免并发写坏文件
    writing[t] = (writing[t] || Promise.resolve()).then(function () { return writeFile(t); }).catch(function (e) {
      console.error(e); mode = 'paused'; emit();
    });
    return writing[t];
  }

  async function loadFromFolder() {
    for (var t in SCHEMA) {
      try {
        var fh = await dir.getFileHandle(t + '.csv');
        setFromText(t, await (await fh.getFile()).text());
        localStorage.setItem(LS + t, csvOf(t));
      } catch (e) { await writeFile(t); }   // 文件夹里没有这张表:用当前数据创建
    }
  }

  var listeners = [];
  function emit() { listeners.forEach(function (f) { try { f(mode); } catch (e) { console.error(e); } }); }

  var Store = {
    SCHEMA: SCHEMA, TABLE_NAMES: TABLE_NAMES,
    get mode() { return mode; },              // local | folder | paused
    get folderName() { return dir ? dir.name : ''; },
    canUseFolder: !!window.showDirectoryPicker,
    onMode: function (f) { listeners.push(f); },

    async init() {
      var seed = window.SEED || {};
      for (var t in SCHEMA) {
        var text = localStorage.getItem(LS + t);
        if (text === null) { text = seed[t] || SCHEMA[t].join(',') + '\r\n'; localStorage.setItem(LS + t, text); }
        setFromText(t, text);
      }
      try {
        dir = await idb('get', 'dir');
        if (dir) {
          var p = await dir.queryPermission({ mode: 'readwrite' });
          if (p === 'granted') { await loadFromFolder(); mode = 'folder'; } else mode = 'paused';
        }
      } catch (e) { console.warn(e); }
      if (mode !== 'paused' && localStorage.getItem('edu.seedver') !== '2') {   // 老访客的浏览器里是旧数据:把新线路补进去,只做一次
        if (!Store.get('routes', 'R101')) CSV.toObjects(seed.routes || '', SCHEMA.routes).forEach(function (r) { if (r.id === 'R101') Store.insert('routes', r); });
        localStorage.setItem('edu.seedver', '2');
      }
      if (mode !== 'paused' && localStorage.getItem('edu.seedver4') !== '1') {   // 网络课(K1)补上三次课的介绍,只做一次
        var k1 = CSV.toObjects(seed.courses || '', SCHEMA.courses).filter(function (r) { return r.id === 'K1'; })[0];
        if (k1 && Store.get('courses', 'K1')) Store.update('courses', 'K1', { summary: k1.summary, outline: k1.outline, link: k1.link, link_text: k1.link_text });
        localStorage.setItem('edu.seedver4', '1');
      }
      if (mode !== 'paused' && localStorage.getItem('edu.seedver5') !== '1') {   // 老访客的浏览器里补上 IP 地址课(K8),只做一次
        var k8 = CSV.toObjects(seed.courses || '', SCHEMA.courses).filter(function (r) { return r.id === 'K8'; })[0];
        if (k8 && !Store.get('courses', 'K8')) Store.insert('courses', k8);
        localStorage.setItem('edu.seedver5', '1');
      }
      if (mode !== 'paused') Store.applyConfirmed();
      emit();
    },

    // ---------- 已确认的行程(js/trip-confirmed.js) ----------
    /** 网站上的确认版带着出发日期、价格和名额:每个版本在每个浏览器里只写入一次 */
    applyConfirmed: function () {
      var pub = window.TRIP_CONFIRMED || {};
      Object.keys(pub).forEach(function (id) {
        var key = 'trip_applied_' + id;
        if (pub[id].published_at <= Store.setting(key, '')) return;
        Store.update('routes', id, pub[id].route || {});
        Store.setSetting(key, pub[id].published_at, '已写入的行程确认版');
      });
    },
    /** 这条线路当前显示的确认版:网站文件和本机刚确认的版本,取较新的;local = 只有本机能看到 */
    confirmedTrip: function (id) {
      var site = (window.TRIP_CONFIRMED || {})[id] || null, mine = null;
      try { mine = JSON.parse(Store.setting('trip_live_' + id, '') || 'null'); } catch (e) { console.warn(e); }
      var local = !!mine && (!site || mine.published_at > site.published_at);
      return { data: local ? mine : site, local: local };
    },

    // ---------- 增删改查 ----------
    all: function (t) { return db[t]; },
    get: function (t, id) { return db[t].find(function (r) { return r.id === id; }) || null; },
    find: function (t, fn) { return db[t].filter(fn); },
    nextId: function (t) {
      var max = 0;
      db[t].forEach(function (r) { var n = parseInt(String(r.id).replace(/\D/g, ''), 10); if (n > max) max = n; });
      return PREFIX[t] + (max + 1);
    },
    insert: function (t, row) {
      var o = {};
      SCHEMA[t].forEach(function (c) { o[c] = row[c] === undefined ? '' : String(row[c]); });
      if (!o.id && PREFIX[t]) o.id = Store.nextId(t);
      if (SCHEMA[t].indexOf('created_at') >= 0 && !o.created_at) o.created_at = Store.ts();
      db[t].push(o); Store.save(t); return o;
    },
    update: function (t, id, patch) {
      var r = Store.get(t, id); if (!r) return null;
      for (var k in patch) if (SCHEMA[t].indexOf(k) >= 0) r[k] = patch[k] === undefined || patch[k] === null ? '' : String(patch[k]);
      Store.save(t); return r;
    },
    remove: function (t, id) { db[t] = db[t].filter(function (r) { return r.id !== id; }); Store.save(t); },
    removeWhere: function (t, fn) { db[t] = db[t].filter(function (r) { return !fn(r); }); Store.save(t); },
    save: function (t) {
      localStorage.setItem(LS + t, csvOf(t));
      if (mode === 'folder') queueWrite(t);
    },

    // ---------- 设置 / 时间 / 记录 ----------
    setting: function (k, def) { var r = db.settings.find(function (x) { return x.key === k; }); return r ? r.value : def; },
    setSetting: function (k, v, note) {
      var r = db.settings.find(function (x) { return x.key === k; });
      if (r) r.value = String(v); else db.settings.push({ key: k, value: String(v), note: note || '' });
      Store.save('settings');
    },
    /** 平台当前时间(管理端可设置"模拟日期偏移",用来演示每月祝福) */
    now: function () { return new Date(Date.now() + (parseFloat(Store.setting('clock_offset_days', '0')) || 0) * 864e5); },
    ts: function (d) {
      d = d || Store.now();
      var p = function (n) { return (n < 10 ? '0' : '') + n; };
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
    },
    parseTs: function (s) {
      var m = String(s || '').match(/(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
      return m ? new Date(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)) : null;
    },
    /** 互动记录:用户在平台上的每个动作都记一行 logs.csv */
    log: function (userId, action, target, detail) {
      return Store.insert('logs', { user_id: userId || '', action: action, target: target || '', detail: detail || '' });
    },

    // ---------- CSV 文件夹 ----------
    async connectFolder() {
      if (!window.showDirectoryPicker) throw new Error('当前浏览器不支持直接读写文件夹,请使用 Chrome 或 Edge;也可以用「导出 / 导入 CSV」。');
      var h = await window.showDirectoryPicker({ id: 'edu-travel-data', mode: 'readwrite' });
      var has = false;
      try { await h.getFileHandle('users.csv'); has = true; } catch (e) { }
      dir = h; await idb('set', 'dir', h);
      if (has && confirm('文件夹「' + h.name + '」里已有 CSV 数据。\n\n确定 = 读取文件夹中的数据\n取消 = 用当前数据覆盖文件夹中的 CSV')) {
        await loadFromFolder();
      } else {
        for (var t in SCHEMA) await writeFile(t);
      }
      mode = 'folder'; emit(); return h.name;
    },
    async resumeFolder() {
      if (!dir) return false;
      var p = await dir.requestPermission({ mode: 'readwrite' });
      if (p !== 'granted') return false;
      await loadFromFolder(); mode = 'folder'; emit(); return true;
    },
    async disconnectFolder() { await idb('del', 'dir'); dir = null; mode = 'local'; emit(); },

    // ---------- 导入 / 导出 / 重置 ----------
    csvText: csvOf,
    exportTable: function (t) {
      var blob = new Blob(['﻿' + csvOf(t)], { type: 'text/csv;charset=utf-8' });
      Store.download(blob, t + '.csv');
    },
    /** 全部表打成一个 zip,文件名以当前日期和时分秒结尾 */
    exportAll: function () {
      var files = {}; Object.keys(SCHEMA).forEach(function (t) { files[t + '.csv'] = '\ufeff' + csvOf(t); });
      Store.download(Zip.build(files), '行知研学数据备份-' + Zip.stamp() + '.zip');
    },
    download: function (blob, name) {
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
    },
    /** 选中的文件(zip 会拆开)→ [{ name, text }],name 只留文件名 */
    async unpack(files) {
      var out = [];
      for (var i = 0; i < files.length; i++) {
        if (!/\.zip$/i.test(files[i].name)) { out.push({ name: files[i].name, text: await files[i].text() }); continue; }
        var z = await Zip.read(files[i]);
        for (var n in z) if (!/(^|\/)(__MACOSX\/|\._)/.test(n)) out.push({ name: n.split('/').pop(), text: z[n] });
      }
      return out;
    },
    /** 文件名 → 表名("users (1).csv" 也认);不是我们的表返回空 */
    tableOf: function (name) { var t = name.replace(/\.csv$/i, '').replace(/\s*\(\d+\)$/, ''); return /\.csv$/i.test(name) && SCHEMA[t] ? t : ''; },
    async importFiles(files) {
      var done = [], list = await Store.unpack(files);
      list.forEach(function (f) {
        var t = Store.tableOf(f.name); if (!t) return;
        setFromText(t, f.text); Store.save(t); done.push(t);
      });
      return done;
    },
    resetDemo: function () {
      var seed = window.SEED || {};
      for (var t in SCHEMA) { setFromText(t, seed[t] || SCHEMA[t].join(',')); Store.save(t); }
    }
  };
  window.Store = Store;
})();
