/**
 * js/trip-cost.js — 后台「研学成本」:家庭与领队、分类安排与费用、三餐、按家庭分拆、导出 Word、确认后更新前端
 *  数据在 trip_families / trip_members / trip_items 三张表,都是内部资料,只存在管理员的浏览器(或已连接的文件夹)里。
 *  「行程总表」来自 trip-plan.js;按它更新清单时只新增和补空白,不改动已经填好的内容,家庭和成员完全不碰。
 *  前端只会拿到 snapshot() 挑出来的字段:已预约 + 勾选公开的安排;姓名、年龄、联系人、内部备注和费用不在里面。
 *  金额一律先算成人民币的"分"再分拆,各家相加一定等于总数。
 */
(function () {
  var esc = UI.esc, main, rerender, st = { rid: '', sub: 'sum' };

  // want:录入表单里出现的字段;places:起点终点的叫法;pub:默认是否公开
  var CATS = [
    { k: 'flight', icon: '✈️', name: '机票', title: '', vendor: '航空公司', from: '出发机场', to: '到达机场', t1: '起飞(当地时间)', t2: '到达(当地时间)', calc: 'each', split: 'person', pub: 'yes', want: 'flight_no' },
    { k: 'transfer', icon: '🚐', name: '接送与专车', title: '用途 <em>*</em>', ph: '如:接机、送机、第 2 天包车', vendor: '用车公司', from: '上车地点 / 车站', to: '下车地点 / 车站', t1: '出发时间', t2: '到达时间', calc: 'total', split: 'person', pub: 'yes' },
    { k: 'hotel', icon: '🏨', name: '酒店', title: '酒店名称 <em>*</em>', address: 1, end: '退房', day: '入住', calc: 'qty', split: 'weight', pub: 'yes', qty: '间夜数(间数 × 晚数)' },
    { k: 'guide', icon: '🧑‍🏫', name: '导游', title: '导游姓名 <em>*</em>', vendor: '所属公司', end: '最后一天', t1: '开始时间', t2: '结束时间', calc: 'qty', split: 'person', pub: 'no', qty: '天数' },
    { k: 'school', icon: '🏫', name: '参观学校', title: '学校名称 <em>*</em>', address: 1, t1: '开始时间', t2: '结束时间', calc: 'total', split: 'person', pub: 'yes' },
    { k: 'company', icon: '🏢', name: '参观企业', title: '企业名称 <em>*</em>', address: 1, t1: '开始时间', t2: '结束时间', calc: 'total', split: 'person', pub: 'yes' },
    { k: 'meal', icon: '🍱', name: '三餐', title: '餐厅 / 在哪里吃 <em>*</em>', address: 1, t1: '用餐时间', calc: 'each', split: 'person', pub: 'yes' },
    { k: 'ticket', icon: '🎫', name: '门票体验', title: '名称 <em>*</em>', address: 1, t1: '入场时间', t2: '结束时间', calc: 'each', split: 'person', pub: 'yes' },
    { k: 'other', icon: '📎', name: '其他', title: '名称 <em>*</em>', ph: '如:保险、签证、上网卡', vendor: '服务方', calc: 'total', split: 'person', pub: 'no' }
  ];
  var MEALS = [['breakfast', '早餐'], ['lunch', '午餐'], ['dinner', '晚餐']];
  var CALC = [['total', '一个总价'], ['each', '按人数(大人价 / 小孩价)'], ['qty', '单价 × 数量']];
  var SPLIT = [['person', '按人头平分'], ['family', '按家庭平分'], ['adult', '只按大人人数'], ['child', '只按小孩人数'], ['weight', '按各家份数(如房间数)']];
  var SUBS = [['sum', '费用汇总与分拆'], ['plan', '行程总表'], ['people', '家庭与领队'], ['items', '分类安排与费用'], ['meals', '每日三餐'], ['publish', '确认与发布']];

  function cat(k) { return CATS.find(function (c) { return c.k === k; }); }
  function nameOf(pairs, k) { return (pairs.find(function (p) { return p[0] === k; }) || ['', k])[1]; }
  function statusName(it) { return (it.category === 'meal' ? { todo: '未订餐', booked: '已订餐', none: '不用订餐' } : { todo: '未预约', booked: '已预约', none: '无需预约' })[it.status] || '未预约'; }
  function statusTag(it) { return '<span class="tag tag-' + (it.status === 'booked' ? 'ok' : it.status === 'none' ? 'mut' : 'warn') + '">' + statusName(it) + '</span>'; }
  function route() { return Store.get('routes', st.rid); }
  function mine(t) { return Store.find(t, function (x) { return x.route_id === st.rid; }); }
  function dayCount() { return Math.max(1, Number(route().days) || 1); }
  function dayName(n) {
    var d = Store.parseTs(route().start_date);
    if (d) d.setDate(d.getDate() + Number(n) - 1);
    return '第 ' + n + ' 天' + (d ? ' ' + (d.getMonth() + 1) + '/' + d.getDate() : '');
  }
  function dayOpts() { var o = [['', '未定']]; for (var i = 1; i <= dayCount(); i++) o.push([i, dayName(i)]); return o; }
  function days(it) { return !it.day ? '日期未定' : dayName(it.day) + (it.day_end && it.day_end !== it.day ? ' – ' + dayName(it.day_end) : ''); }
  function times(it) { return [it.time_start, it.time_end].filter(Boolean).join('–'); }
  function trail(it) { return it.from_place || it.to_place ? (it.from_place || '待定') + ' → ' + (it.to_place || '待定') : ''; }
  function titleOf(it) { return it.category === 'flight' ? [it.vendor, it.flight_no].filter(Boolean).join(' ') || '航班未定' : it.title; }
  function byTime(a, b) { return (Number(a.day) || 99) - (Number(b.day) || 99) || (a.time_start || '99').localeCompare(b.time_start || '99'); }
  function yuan(cents) { return '¥' + (cents / 100).toLocaleString('zh-CN', { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 }); }
  function orig(n, cur) { return (cur === 'JPY' ? '円 ' : '¥') + n.toLocaleString('zh-CN', { maximumFractionDigits: 2 }); }

  // ================= 计算 =================
  function rate() { return Number(Store.setting('trip_rate_' + st.rid, '')) || 0; }   // 100 日元 = 多少人民币
  function people() {
    var ms = mine('trip_members');
    var fams = mine('trip_families').map(function (f) {
      var own = ms.filter(function (m) { return m.family_id === f.id; });
      return { f: f, id: f.id, members: own, a: own.filter(function (m) { return m.kind === 'adult'; }).length, c: own.filter(function (m) { return m.kind === 'child'; }).length };
    });
    return { fams: fams, leaders: ms.filter(function (m) { return m.kind === 'leader'; }), n: fams.reduce(function (s, x) { return s + x.a + x.c; }, 0) };
  }
  function weightsOf(it) { var o = {}; String(it.weights || '').split('|').forEach(function (p) { var kv = p.split(':'); if (kv[1]) o[kv[0]] = Number(kv[1]) || 0; }); return o; }
  function scope(it, P) { var ids = it.families ? it.families.split('|') : null; return ids ? P.fams.filter(function (x) { return ids.indexOf(x.id) >= 0; }) : P.fams; }
  /**
   * 一条费用 → { orig 原币金额(null = 还没填), cents 人民币分(null = 没填或缺汇率), shares {家庭: 分}, left 没能分给任何家庭的分 }
   * 领队的费用由参加这一项的家庭按人头分担。
   */
  function cost(it, P) {
    var fs = scope(it, P), ws, total = null, pa = Number(it.price_adult) || 0, pc = Number(it.price_child) || 0;
    if (it.calc === 'each') {
      if (it.price_adult !== '' || it.price_child !== '') {
        var heads = fs.reduce(function (s, x) { return s + x.a + x.c; }, 0), lead = it.with_leader === 'yes' ? P.leaders.length * pa : 0;
        ws = fs.map(function (x) { return x.a * pa + x.c * pc + (heads ? lead * (x.a + x.c) / heads : 0); });
        total = lead + fs.reduce(function (s, x) { return s + x.a * pa + x.c * pc; }, 0);
      }
    } else {
      if (it.calc === 'qty') { if (it.unit_price !== '' && it.qty !== '') total = Number(it.unit_price) * Number(it.qty); }
      else if (it.amount !== '') total = Number(it.amount);
      var w = weightsOf(it);
      ws = fs.map(function (x) { return { person: x.a + x.c, family: 1, adult: x.a, child: x.c, weight: w[x.id] || 0 }[it.split]; });
    }
    var out = { orig: total, cents: null, shares: {}, left: 0 };
    if (total === null || (it.currency === 'JPY' && total && !rate())) return out;
    out.cents = Math.round((it.currency === 'JPY' ? total * rate() / 100 : total) * 100);
    var sum = ws.reduce(function (s, n) { return s + n; }, 0);
    if (!sum) { out.left = out.cents; return out; }
    var parts = fs.map(function (x, i) { var v = out.cents * ws[i] / sum; return { id: x.id, n: Math.floor(v), r: v - Math.floor(v) }; });   // 先取整,余下的分给小数最大的几家
    var rest = out.cents - parts.reduce(function (s, p) { return s + p.n; }, 0);
    parts.slice().sort(function (a, b) { return b.r - a.r; }).slice(0, rest).forEach(function (p) { p.n++; });
    parts.forEach(function (p) { out.shares[p.id] = p.n; });
    return out;
  }
  function summary() {
    var P = people(), items = mine('trip_items').sort(byTime), S = { P: P, items: items, total: 0, left: 0, unpriced: 0, norate: 0, todo: 0, cats: {}, fam: {} };
    P.fams.forEach(function (x) { S.fam[x.id] = { total: 0 }; });
    CATS.forEach(function (c) { S.cats[c.k] = { n: 0, ok: 0, cny: 0, jpy: 0, cents: 0 }; });
    items.forEach(function (it) {
      var c = cost(it, P), g = S.cats[it.category]; it = { it: it, c: c };
      g.n++; if (it.it.status === 'booked' || it.it.status === 'none') g.ok++; else S.todo++;
      if (c.orig === null) { S.unpriced++; return; }
      g[it.it.currency === 'JPY' ? 'jpy' : 'cny'] += c.orig;
      if (c.cents === null) { S.norate++; return; }
      g.cents += c.cents; S.total += c.cents; S.left += c.left;
      for (var id in c.shares) { S.fam[id].total += c.shares[id]; S.fam[id][it.it.category] = (S.fam[id][it.it.category] || 0) + c.shares[id]; }
    });
    return S;
  }

  // ================= 给前端的内容 =================
  function ready(it) { return it.is_public === 'yes' && !!it.day && (it.status === 'booked' || it.status === 'none'); }
  function snapshot() {
    var r = route(), keep = ['category', 'day', 'day_end', 'time_start', 'time_end', 'title', 'vendor', 'flight_no', 'from_place', 'to_place', 'address', 'meal', 'public_note'];
    var o = { published_at: '', route: {}, items: [] };
    ['start_date', 'days', 'price', 'discount_price', 'discount_note', 'quota'].forEach(function (k) { o.route[k] = r[k]; });
    o.items = mine('trip_items').filter(ready).sort(byTime).map(function (it) { var p = {}; keep.forEach(function (k) { if (it[k]) p[k] = it[k]; }); return p; });
    return o;
  }
  function liveState() {   // none 还没确认过 / changed 确认后又改了 / local 只在本机 / site 已经在网站上
    var L = Store.confirmedTrip(st.rid); if (!L.data) return 'none';
    var now = snapshot(), same = JSON.stringify([now.route, now.items]) === JSON.stringify([L.data.route, L.data.items]);
    return !same ? 'changed' : L.local ? 'local' : 'site';
  }

  // ================= 页面 =================
  function panel(title, sub, actions, body) {
    return '<div class="panel"><div class="panel-hd"><div><h2>' + title + '</h2>' + (sub ? '<p>' + sub + '</p>' : '') + '</div><div class="tc-acts">' + (actions || '') + '</div></div>' + body + '</div>';
  }
  function table(heads, rows, cls) { return '<div class="table-wrap"><table class="' + (cls || '') + '"><thead><tr>' + heads.map(function (h) { return h[0] === '#' ? '<th class="num">' + h.slice(1) + '</th>' : '<th>' + h + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table></div>'; }
  function btn(act, text, cls, data) { return '<button class="btn ' + (cls || 'btn-ghost btn-sm') + '" data-tc="' + act + '"' + Object.keys(data || {}).map(function (k) { return ' data-' + k + '="' + esc(data[k]) + '"'; }).join('') + '>' + text + '</button>'; }

  function view() {
    var rs = Store.all('routes');
    if (!rs.length) return UI.empty('还没有线路,请先在「线路管理」里新建');
    if (!route()) st.rid = (Store.get('routes', localStorage.getItem('edu.tc.route')) || Store.get('routes', 'R101') || rs[0]).id;
    if (st.sub === 'plan' && !plan()) st.sub = 'sum';
    var head = '<div class="tc-top"><select id="tc-route" aria-label="选择线路">' + UI.options(rs.map(function (r) { return [r.id, r.title]; }), st.rid) + '</select>' + btn('docx', '⬇ 导出 Word', 'btn-sm') + btn('backup', '⬇ 备份资料') + btn('restore', '⬆ 从备份恢复') +
      '<p class="small mut">家庭、联系人和费用只保存在这个浏览器里,换电脑、换浏览器或清缓存会丢。改完请点「备份资料」,会得到一个以日期时间结尾的 zip,存到自己的电脑,需要时用「从备份恢复」读回来。备份含个人信息,不要上传到网站仓库。</p></div>' +
      '<nav class="chips tc-nav" aria-label="研学成本">' + SUBS.filter(function (s) { return s[0] !== 'plan' || plan(); }).map(function (s) { return '<button class="chip' + (s[0] === st.sub ? ' on' : '') + '" data-tc="sub" data-k="' + s[0] + '">' + s[1] + '</button>'; }).join('') + '</nav>';
    return head + { sum: sumView, plan: planView, people: peopleView, items: itemsView, meals: mealsView, publish: publishView }[st.sub]();
  }

  function sumView() {
    var S = summary(), P = S.P, warn = [], used = CATS.filter(function (c) { return S.cats[c.k].n; });
    if (S.norate) warn.push(S.norate + ' 条日元费用还没有算进来,请先填汇率。');
    if (S.unpriced) warn.push(S.unpriced + ' 条安排还没有填费用。');
    if (S.left) warn.push('有 ' + yuan(S.left) + ' 没分到任何家庭,请检查这些条目的家庭、人数或份数。');
    var D = plan() && S.items.length ? planDiff() : null, todo = D ? D.add.length + D.fill.length + D.drop.length : 0;
    var kpi = [['家庭', P.fams.length + ' 家', '大人 ' + P.fams.reduce(function (s, x) { return s + x.a; }, 0) + ' · 小孩 ' + P.fams.reduce(function (s, x) { return s + x.c; }, 0) + ' · 领队 ' + P.leaders.length],
      ['总成本', yuan(S.total), '已折合人民币'], ['每人平均', P.n ? yuan(Math.round(S.total / P.n)) : '—', '不含领队的人数'], ['还没预约', S.todo + ' 条', '共 ' + S.items.length + ' 条安排']];
    return (todo ? '<div class="note-line tc-warn">细化行程里有 ' + todo + ' 处还没有更新到费用清单。' + btn('plan-diff', '看看要改什么', 'btn-sm') + '</div>' : '') + '<div class="kpis">' + kpi.map(function (k) { return '<div class="kpi"><span>' + k[0] + '</span><b>' + k[1] + '</b><small>' + k[2] + '</small></div>'; }).join('') + '</div>' +
      (warn.length ? '<div class="note-line tc-warn">' + warn.map(esc).join('<br>') + '</div>' : '') +
      panel('分类费用', '', '<form id="tc-rate" class="tc-rate"><label>100 日元 = <input name="rate" type="number" min="0" step="any" value="' + (rate() || '') + '" placeholder="填汇率"> 元人民币</label><button class="btn btn-sm">保存汇率</button></form>',
        used.length ? table(['类别', '已落实 / 条目', '#人民币', '#日元', '#折合人民币'], used.map(function (c) {
          var g = S.cats[c.k];
          return '<tr><td><button class="linkish" data-tc="goto" data-k="' + c.k + '">' + c.icon + ' ' + c.name + '</button></td><td>' + g.ok + ' / ' + g.n + '</td><td class="num">' + (g.cny ? orig(g.cny, 'CNY') : '—') + '</td><td class="num">' + (g.jpy ? orig(g.jpy, 'JPY') : '—') + '</td><td class="num">' + yuan(g.cents) + '</td></tr>';
        }).concat('<tr class="sum"><td>合计</td><td></td><td></td><td></td><td class="num">' + yuan(S.total) + '</td></tr>')) : startBox()) +
      panel('每个家庭分摊多少', '按每条费用选的分拆方式自动计算;领队的费用由各家按人头分担', '',
        P.fams.length ? table(['家庭', '人数'].concat(used.map(function (c) { return '#' + c.name; }), ['#合计', '#每人']), P.fams.map(function (x) {
          var f = S.fam[x.id], n = x.a + x.c;
          return '<tr><td><b>' + esc(x.f.name) + '</b></td><td class="nowrap">' + x.a + ' 大 ' + x.c + ' 小</td>' + used.map(function (c) { return '<td class="num">' + (f[c.k] ? yuan(f[c.k]) : '—') + '</td>'; }).join('') + '<td class="num"><b>' + yuan(f.total) + '</b></td><td class="num">' + (n ? yuan(Math.round(f.total / n)) : '—') + '</td></tr>';
        })) : UI.empty('还没有家庭,请到「家庭与领队」添加'));
  }
  function startBox() {
    var T = (window.TRIPS || {})[st.rid];
    if (plan()) return '<div class="empty">还没有录入任何安排。<br>可以先按细化行程生成一份清单(机票、用车、酒店、参观、门票、三餐),再逐条补上公司和费用。<br><br>' + btn('plan-diff', '按细化行程生成清单', 'btn-sm') + ' ' + btn('sub', '自己逐条录入', 'btn-ghost btn-sm', { k: 'items' }) + '</div>';
    return '<div class="empty">还没有录入任何安排。' + (T ? '<br>可以先按网站上的行程草稿生成一份清单(机票、接送、酒店、参观、三餐),再逐条补上公司、时间和费用。<br><br>' + btn('draft', '按行程草稿生成清单', 'btn-sm') + ' ' : '<br><br>') + btn('sub', '自己逐条录入', 'btn-ghost btn-sm', { k: 'items' }) + '</div>';
  }

  function peopleView() {
    var P = people();
    return panel('家庭', '一家一行:大人、小孩、年龄、联系方式', btn('family', '+ 添加家庭', 'btn-sm'), P.fams.length ? table(['家庭', '大人', '小孩(年龄)', '联系人', '备注', '操作'], P.fams.map(function (x) {
      var who = function (k) { return x.members.filter(function (m) { return m.kind === k; }).map(function (m) { return esc(m.name || '未填姓名') + (m.age !== '' ? '(' + esc(m.age) + ' 岁)' : '') + (m.note ? '<br><span class="small mut">' + esc(m.note) + '</span>' : ''); }).join('<br>') || '—'; };
      return '<tr><td><b>' + esc(x.f.name) + '</b><br><span class="small mut">' + x.a + ' 大 ' + x.c + ' 小</span></td><td>' + who('adult') + '</td><td>' + who('child') + '</td><td>' + esc(x.f.contact) + '<br>' + esc(x.f.phone) + '</td><td class="small">' + UI.nl2br(x.f.note) + '</td><td><div class="ops">' +
        btn('family', '编辑', 'btn-ghost btn-xs', { id: x.id }) + btn('del-family', '删除', 'btn-danger btn-xs', { id: x.id }) + '</div></td></tr>';
    })) : UI.empty('还没有家庭')) +
      panel('领队', '领队不算在任何家庭里;他们的机票等费用由各家分担', btn('leader', '+ 添加领队', 'btn-sm'), P.leaders.length ? table(['姓名', '年龄', '电话 / 备注', '操作'], P.leaders.map(function (m) {
        return '<tr><td><b>' + esc(m.name) + '</b></td><td>' + esc(m.age) + '</td><td>' + esc(m.note) + '</td><td><div class="ops">' + btn('leader', '编辑', 'btn-ghost btn-xs', { id: m.id }) + btn('del-leader', '删除', 'btn-danger btn-xs', { id: m.id }) + '</div></td></tr>';
      })) : UI.empty('还没有领队'));
  }

  function itemRow(it, P) {
    var c = cost(it, P), who = it.families ? scope(it, P).map(function (x) { return esc(x.f.name); }).join('、') || '没有家庭' : '全部家庭';
    return '<tr><td class="nowrap">' + days(it) + (it.category === 'meal' ? ' ' + nameOf(MEALS, it.meal) : '') + '<br><span class="small mut">' + esc(times(it)) + '</span></td><td><b>' + esc(titleOf(it)) + '</b>' + (it.category !== 'flight' && it.vendor ? '<br><span class="small">' + esc(it.vendor) + '</span>' : '') +
      [trail(it), it.address, it.note].filter(Boolean).map(function (s) { return '<br><span class="small mut">' + esc(s) + '</span>'; }).join('') + '</td><td>' + statusTag(it) + '<br><span class="small mut">' + (it.is_public === 'yes' ? '公开' : '不公开') + '</span></td><td class="small">' + esc(it.contact) + '<br>' + esc(it.contact_phone) + '</td>' +
      '<td class="num">' + (c.orig === null ? '<span class="mut">未填</span>' : orig(c.orig, it.currency) + (it.currency === 'JPY' && c.cents !== null ? '<br><span class="small mut">' + yuan(c.cents) + '</span>' : '')) + '</td>' +
      '<td class="small">' + who + '<br><span class="mut">' + (it.calc === 'each' ? '按各家人数' : nameOf(SPLIT, it.split)) + '</span></td><td><div class="ops">' + btn('item', '编辑', 'btn-ghost btn-xs', { id: it.id }) + btn('copy-item', '复制', 'btn-ghost btn-xs', { id: it.id }) + btn('del-item', '删除', 'btn-danger btn-xs', { id: it.id }) + '</div></td></tr>';
  }
  function itemsView() {
    var S = summary();
    return (S.items.length ? '' : '<div class="panel">' + startBox() + '</div>') + CATS.map(function (c) {
      var list = S.items.filter(function (i) { return i.category === c.k; });
      return '<div id="tc-' + c.k + '" class="tc-cat">' + panel(c.icon + ' ' + c.name, list.length ? list.length + ' 条,折合 ' + yuan(S.cats[c.k].cents) : '', btn('item', '+ 添加', 'btn-sm', { cat: c.k }),
        list.length ? table(['时间', '内容', '状态', '联系人', '#费用', '谁分摊', '操作'], list.map(function (i) { return itemRow(i, S.P); })) : '<p class="mut" style="margin:0">还没有录入</p>') + '</div>';
    }).join('');
  }
  function mealsView() {
    var P = people(), list = mine('trip_items').filter(function (i) { return i.category === 'meal'; }).sort(byTime), rows = [];
    function cell(d, m) {
      return '<td>' + list.filter(function (i) { return i.day === String(d) && i.meal === m; }).map(function (i) {
        var c = cost(i, P);
        return '<button class="tc-meal" data-tc="item" data-id="' + i.id + '"><b>' + esc(i.title) + '</b><span>' + esc(i.time_start) + ' ' + statusTag(i) + '</span><span class="mut">' + (c.orig === null ? '未填费用' : orig(c.orig, i.currency)) + '</span></button>';
      }).join('') + btn('item', '+ 添加', 'btn-ghost btn-xs', { cat: 'meal', day: d, meal: m }) + '</td>';
    }
    for (var d = 1; d <= dayCount(); d++) rows.push('<tr><td class="nowrap"><b>' + dayName(d) + '</b></td>' + MEALS.map(function (m) { return cell(d, m[0]); }).join('') + '</tr>');
    var lost = list.filter(function (i) { return !(Number(i.day) >= 1 && Number(i.day) <= dayCount()); });
    return panel('每日三餐', '点一餐可以修改:在哪里吃、是否订餐、费用', '', table(['日期', '早餐', '午餐', '晚餐'], rows, 'tc-meals')) + (lost.length ? panel('日期未定的用餐', '', '', table(['时间', '内容', '状态', '联系人', '#费用', '谁分摊', '操作'], lost.map(function (i) { return itemRow(i, P); }))) : '');
  }

  function publishView() {
    var s = snapshot(), state = liveState(), all = mine('trip_items'), r = route();
    var tag = { none: ['mut', '前端还是行程草稿'], changed: ['warn', '有改动还没确认'], local: ['warn', '已确认,但只有这台电脑能看到'], site: ['ok', '网站上已是最新'] }[state];
    var row = function (i) { return '<tr><td class="nowrap">' + days(i) + '<br><span class="small mut">' + esc(times(i)) + '</span></td><td>' + cat(i.category).icon + ' ' + cat(i.category).name + (i.meal ? ' · ' + nameOf(MEALS, i.meal) : '') + '</td><td><b>' + esc(titleOf(i)) + '</b>' + (i.category !== 'flight' && i.vendor ? '(' + esc(i.vendor) + ')' : '') + [trail(i), i.address, i.public_note].filter(Boolean).map(function (x) { return '<br><span class="small mut">' + esc(x) + '</span>'; }).join('') + '</td></tr>'; };
    var held = all.filter(function (i) { return i.is_public === 'yes' && !ready(i); });
    return panel('确认并更新前端', '<span class="tag tag-' + tag[0] + '">' + tag[1] + '</span>', '<a class="btn btn-ghost btn-sm" href="trip.html#id=' + st.rid + '" target="_blank">看前端页面</a>' + btn('publish', '确认并更新前端', 'btn-sm'),
      '<ol class="tc-steps"><li>核对下面的内容,点「确认并更新前端」。这台电脑上的线路页会马上更新。</li><li>' + btn('file', '下载 trip-confirmed.js', 'btn-ghost btn-xs') + ' 得到要放到网站上的文件。</li><li>打开 <a href="https://github.com/zhixing101/ETWeb/upload/main/js" target="_blank" rel="noopener">GitHub 上传页面</a>,把文件拖进去(文件名必须正好是 trip-confirmed.js),点 Commit changes。几分钟后所有访客都能看到。</li></ol>' +
      '<p class="mut small">不会公开:家庭和成员的姓名年龄、联系人、电话、内部备注、所有成本费用。</p>') +
      panel('将会公开的内容', '只包含已预约(或无需预约)、有日期、并且勾选了公开的安排', '', '<p>出发日期 <b>' + esc(r.start_date) + '</b>,' + esc(r.days) + ' 天;对外价格 <b>' + (r.price === '' ? '待公布' : UI.money(UI.price(r)) + ' / 人') + '</b>;名额 <b>' + (esc(r.quota) || '待公布') + '</b>。这几项在「<a href="#routes">线路管理</a>」修改。</p>' +
        (s.items.length ? table(['时间', '类别', '内容'], s.items.map(row)) : UI.empty('还没有可以公开的安排。把条目的状态改成「已预约」后会出现在这里'))) +
      (held.length ? panel('还没落实,不会公开', held.length + ' 条', '', table(['时间', '类别', '内容'], held.map(row))) : '');
  }

  // ================= 表单 =================
  function field(label, name, v, attrs) { return '<div class="field"><label><span>' + label + '</span><input name="' + name + '" value="' + esc(v) + '" ' + (attrs || '') + '></label></div>'; }
  function select(label, name, opts, v) { return '<div class="field"><label><span>' + label + '</span><select name="' + name + '">' + UI.options(opts, v) + '</select></label></div>'; }
  var NUM = 'type="number" min="0" step="any"';

  function familyForm(id) {
    var f = id ? Store.get('trip_families', id) : {}, ms = id ? mine('trip_members').filter(function (m) { return m.family_id === id; }) : [{ kind: 'adult' }, { kind: 'child' }];
    function row(m) {
      return '<div class="tc-member" data-id="' + esc(m.id) + '"><select aria-label="大人或小孩">' + UI.options([['adult', '大人'], ['child', '小孩']], m.kind) + '</select><input data-k="name" aria-label="姓名" placeholder="姓名" value="' + esc(m.name) + '"><input data-k="age" aria-label="年龄" type="number" min="0" max="120" placeholder="年龄" value="' + esc(m.age) + '">' +
        '<input data-k="note" aria-label="过敏、忌口等" placeholder="过敏、忌口等" value="' + esc(m.note) + '"><button type="button" class="btn btn-danger btn-xs" data-rm>删除</button></div>';
    }
    var m = UI.modal(id ? '编辑家庭' : '添加家庭', '<form><div class="grid3">' + field('家庭名称 <em>*</em>', 'name', f.name, 'placeholder="如:王家"') + field('联系人', 'contact', f.contact) + field('电话 / 微信', 'phone', f.phone) + '</div><div class="field"><span>家庭成员</span><div id="tc-ms">' + ms.map(row).join('') +
      '</div><button type="button" class="btn btn-ghost btn-xs" data-add="adult">+ 大人</button> <button type="button" class="btn btn-ghost btn-xs" data-add="child">+ 小孩</button></div><div class="field"><label><span>备注</span><textarea name="note">' + esc(f.note) + '</textarea></label></div><div class="form-actions"><button class="btn">保存</button></div></form>', { wide: true });
    var box = m.body.querySelector('#tc-ms');
    m.body.addEventListener('click', function (e) {
      if (e.target.dataset.add) { box.insertAdjacentHTML('beforeend', row({ kind: e.target.dataset.add })); box.lastChild.querySelector('input').focus(); }
      if ('rm' in e.target.dataset) e.target.parentNode.remove();
    });
    m.body.querySelector('form').onsubmit = function (e) {
      e.preventDefault(); var d = UI.form(e.target), rows = [].slice.call(box.children);
      if (!d.name) return UI.toast('请填写家庭名称', 'bad');
      if (!rows.length) return UI.toast('请至少添加一位成员', 'bad');
      d.route_id = st.rid;
      var fam = id ? Store.update('trip_families', id, d) : Store.insert('trip_families', d), kept = rows.map(function (x) { return x.dataset.id; });
      Store.removeWhere('trip_members', function (x) { return x.family_id === fam.id && kept.indexOf(x.id) < 0; });
      rows.forEach(function (x) {
        var v = { route_id: st.rid, family_id: fam.id, kind: x.querySelector('select').value };
        x.querySelectorAll('[data-k]').forEach(function (i) { v[i.dataset.k] = i.value.trim(); });
        if (x.dataset.id) Store.update('trip_members', x.dataset.id, v); else Store.insert('trip_members', v);
      });
      m.close(); UI.toast('已保存'); rerender();
    };
  }
  function leaderForm(id) {
    var l = id ? Store.get('trip_members', id) : {};
    var m = UI.modal(id ? '编辑领队' : '添加领队', '<form><div class="grid2">' + field('姓名 <em>*</em>', 'name', l.name) + field('年龄', 'age', l.age, 'type="number" min="0" max="120"') + '</div>' + field('电话 / 备注', 'note', l.note) + '<div class="form-actions"><button class="btn">保存</button></div></form>');
    m.body.querySelector('form').onsubmit = function (e) {
      e.preventDefault(); var d = UI.form(e.target);
      if (!d.name) return UI.toast('请填写姓名', 'bad');
      d.route_id = st.rid; d.kind = 'leader'; d.family_id = '';
      if (id) Store.update('trip_members', id, d); else Store.insert('trip_members', d);
      m.close(); UI.toast('已保存'); rerender();
    };
  }

  function itemForm(it) {
    var c = cat(it.category), P = people(), w = weightsOf(it), ids = it.families ? it.families.split('|') : null, meal = c.k === 'meal';
    var where = c.from ? '<div class="grid2">' + field(c.from, 'from_place', it.from_place) + field(c.to, 'to_place', it.to_place) + '</div>' : '';
    var when = [select(c.day || '哪一天', 'day', dayOpts(), it.day)];
    if (c.end) when.push(select(c.end, 'day_end', dayOpts(), it.day_end));
    if (meal) when.push(select('哪一餐', 'meal', MEALS, it.meal));
    if (c.t1) when.push(field(c.t1, 'time_start', it.time_start, 'type="time"'));
    if (c.t2) when.push(field(c.t2, 'time_end', it.time_end, 'type="time"'));
    var m = UI.modal((it.id ? '编辑' : '添加') + ' · ' + c.name, '<form class="tc-form"><div class="grid2">' + (c.title ? field(c.title, 'title', it.title, 'placeholder="' + (c.ph || '') + '"') : '') + (c.vendor ? field(c.vendor, 'vendor', it.vendor) : '') + (c.want ? field('航班号', 'flight_no', it.flight_no) : '') + '</div>' +
      where + (c.address ? field('位置 / 地址', 'address', it.address) : '') + '<div class="grid3">' + when.join('') + '</div>' +
      '<div class="grid3">' + select(meal ? '是否订餐' : '是否预约', 'status', meal ? [['todo', '未订餐'], ['booked', '已订餐'], ['none', '不用订餐']] : [['todo', '未预约'], ['booked', '已预约'], ['none', '无需预约']], it.status) + field('联系人', 'contact', it.contact) + field('联系电话 / 微信', 'contact_phone', it.contact_phone) + '</div>' +
      '<fieldset class="tc-money"><legend>费用与分拆</legend><div class="grid3">' + select('怎么算', 'calc', CALC, it.calc) + select('币种', 'currency', [['JPY', '日元'], ['CNY', '人民币']], it.currency) + '<div data-for="total">' + field('总价', 'amount', it.amount, NUM) + '</div></div>' +
      '<div data-for="each" class="grid3">' + field('大人单价', 'price_adult', it.price_adult, NUM) + field('小孩单价', 'price_child', it.price_child, NUM) + select('领队也要买', 'with_leader', [['yes', '是(按大人价,各家分担)'], ['no', '否']], it.with_leader) + '</div>' +
      '<div data-for="qty" class="grid3">' + field('单价', 'unit_price', it.unit_price, NUM) + field(c.qty || '数量', 'qty', it.qty, NUM) + '</div>' +
      '<div data-for="split">' + select('怎么分给各家', 'split', SPLIT, it.split) + '</div>' +
      (P.fams.length ? '<div class="field"><span>哪些家庭参加(全部勾选时,以后新加的家庭也自动算在内)</span><div class="checks">' + P.fams.map(function (x) {
        return '<label><input type="checkbox" data-fam="' + x.id + '"' + (!ids || ids.indexOf(x.id) >= 0 ? ' checked' : '') + '> ' + esc(x.f.name) + '<input type="number" min="0" step="any" class="tc-w" data-w="' + x.id + '" aria-label="' + esc(x.f.name) + '的份数" placeholder="份数" value="' + (w[x.id] || '') + '"></label>';
      }).join('') + '</div></div>' : '<p class="small mut">还没有录入家庭,费用会先记着,添加家庭后自动分拆。</p>') + '<p class="tc-calc" aria-live="polite"></p></fieldset>' +
      '<div class="grid2">' + select('确认后在前端公开', 'is_public', [['yes', '公开(不含费用和联系人)'], ['no', '不公开']], it.is_public) + field('给家长看的说明(会公开)', 'public_note', it.public_note) + '</div><div class="field"><label><span>内部备注(不公开)</span><textarea name="note" style="min-height:64px">' + esc(it.note) + '</textarea></label></div>' +
      '<div class="form-actions"><button class="btn">保存</button></div></form>', { wide: true });
    var form = m.body.querySelector('form');
    function read() {
      var d = {}; for (var k in it) d[k] = it[k];
      var v = UI.form(form); for (k in v) d[k] = v[k];
      var on = [].filter.call(form.querySelectorAll('[data-fam]'), function (b) { return b.checked; }).map(function (b) { return b.dataset.fam; });
      if (P.fams.length) d.families = on.length === P.fams.length ? '' : on.join('|') || 'none';
      d.weights = [].filter.call(form.querySelectorAll('[data-w]'), function (i) { return Number(i.value) > 0; }).map(function (i) { return i.dataset.w + ':' + i.value; }).join('|');
      return d;
    }
    function refresh() {
      var d = read(), r = cost(d, P);
      form.querySelectorAll('[data-for]').forEach(function (b) { b.classList.toggle('hidden', b.dataset.for === 'split' ? d.calc === 'each' : b.dataset.for !== d.calc); });
      form.querySelectorAll('[data-w]').forEach(function (i) { i.classList.toggle('hidden', d.calc === 'each' || d.split !== 'weight'); });
      form.querySelector('.tc-calc').textContent = r.orig === null ? '还没有填费用' : '合计 ' + orig(r.orig, d.currency) + (r.cents === null ? '(还没有填汇率,暂时不能折合和分拆)' : (d.currency === 'JPY' ? ' = ' + yuan(r.cents) : '') +
        (r.left ? ';还没分到家庭,请检查参加的家庭、人数或份数' : ';' + P.fams.filter(function (x) { return r.shares[x.id]; }).map(function (x) { return x.f.name + ' ' + yuan(r.shares[x.id]); }).join(',')));
    }
    form.addEventListener('input', refresh); refresh();
    form.onsubmit = function (e) {
      e.preventDefault(); var d = read();
      if (c.title && !d.title) return UI.toast('请填写名称', 'bad');
      if (c.k === 'flight' && !d.vendor && !d.flight_no && !d.from_place && !d.to_place) return UI.toast('请至少填写航空公司、航班号或机场', 'bad');
      if (d.day && d.day_end && Number(d.day_end) < Number(d.day)) return UI.toast('结束的日子不能早于开始', 'bad');
      if (it.id) Store.update('trip_items', it.id, d); else Store.insert('trip_items', d);
      m.close(); UI.toast('已保存'); rerender();
    };
  }
  function blank(k, more) {
    var c = cat(k), o = { route_id: st.rid, category: k, status: 'todo', currency: k === 'flight' ? 'CNY' : 'JPY', calc: c.calc, split: c.split, is_public: c.pub, with_leader: 'yes', meal: k === 'meal' ? 'lunch' : '' };
    Store.SCHEMA.trip_items.forEach(function (f) { if (o[f] === undefined) o[f] = ''; });
    for (var x in more) if (more[x]) o[x] = String(more[x]);
    return o;
  }

  /** 按 trip-data.js 的草稿生成清单:只搬草稿里已有的内容,都标成未预约、不填费用 */
  function fromDraft() {
    var T = TRIPS[st.rid], add = function (k, o) { Store.insert('trip_items', blank(k, o)); }, n = dayCount(), h = T.places[T.hotels[0][0]];
    var out = (T.facts.find(function (f) { return f[0] === '出发'; }) || [])[1];
    add('flight', { day: 1, from_place: out, note: '去程' }); add('flight', { day: n, to_place: out, note: '返程' });
    add('transfer', { day: 1, title: '接机', to_place: h.n }); add('transfer', { day: n, title: '送机', from_place: h.n });
    add('hotel', { day: 1, day_end: n, title: h.n, address: h.a, note: '来自行程草稿的首选' });
    add('guide', { day: 1, day_end: n, title: '导游待定' });
    T.days.forEach(function (d, i) {
      d.items.forEach(function (x) {
        if (x.slot !== 'company' && x.slot !== 'school') return;
        var t = x.t.match(/^(\d\d:\d\d)–(\d\d:\d\d)$/) || [];
        add(x.slot, { day: i + 1, time_start: t[1], time_end: t[2], title: x.slot === 'company' ? '参观企业待定' : '参观学校待定', note: x.x });
      });
      MEALS.forEach(function (m) {
        var e = d.eat.find(function (e) { return e[0].indexOf(m[1]) === 0; });
        if (e) add('meal', { day: i + 1, meal: m[0], title: T.places[e[1]].n, address: T.places[e[1]].a });
      });
    });
  }

  // ================= 细化行程 → 费用清单 =================
  function plan() { return (window.TRIP_PLAN || {})[st.rid] || null; }
  var MONEY = ['currency', 'calc', 'price_adult', 'price_child', 'with_leader'];
  function hasPrice(it) { return ['price_adult', 'price_child', 'unit_price', 'amount'].some(function (k) { return it[k] !== ''; }); }
  /** 对照细化行程和现有清单:add 要新增,fill 要补的空白,drop 可以去掉的草稿餐,keep 行程里不含但已经填过的餐,same 不用动 */
  function planDiff() {
    var items = mine('trip_items').sort(byTime), used = {}, D = { add: [], fill: [], drop: [], keep: [], same: [] };
    function pick(p, fn) { var x = items.find(function (i) { return !used[i.id] && fn(i); }); if (x) used[x.id] = p.key; return x; }
    var found = plan().items.map(function (p) { return pick(p, function (i) { return i.plan_key === p.key; }); });   // 先认已经对上号的,再认旧条目
    plan().items.forEach(function (p, n) {
      var it = found[n] || pick(p, function (i) {
        if (i.plan_key || i.category !== p.category) return false;
        if (p.category === 'hotel') return true;
        return i.day === String(p.day) && (p.category !== 'meal' || i.meal === p.meal) && (!p.match || p.match.test(i.title));
      });
      if (!it) { D.add.push({ p: p }); return; }
      var patch = {}, priced = hasPrice(it);
      ['day', 'day_end', 'time_start', 'time_end', 'title', 'from_place', 'to_place', 'note'].forEach(function (k) { if (p[k] && it[k] === '' && !(k === 'note' && it.plan_key)) patch[k] = String(p[k]); });
      if (it.time_start || it.time_end) { delete patch.time_start; delete patch.time_end; }   // 时间已经填过就整段不动
      if (it.day_end) delete patch.day_end;
      if (p.price_adult !== undefined && !priced) MONEY.forEach(function (k) { patch[k] = String(p[k]); });
      D[Object.keys(patch).length ? 'fill' : 'same'].push({ p: p, it: it, patch: patch });
    });
    var names = Object.keys(((window.TRIPS || {})[st.rid] || {}).places || {}).map(function (k) { return TRIPS[st.rid].places[k].n; });
    items.forEach(function (i) {
      if (i.category !== 'meal' || used[i.id] || !i.day) return;
      if (plan().items.some(function (p) { return p.category === 'meal' && String(p.day) === i.day && p.meal === i.meal; })) return;   // 同一餐分两处吃,留着
      var untouched = !hasPrice(i) && i.status === 'todo' && names.indexOf(i.title) >= 0 && !['contact', 'contact_phone', 'time_start', 'public_note', 'note', 'families'].some(function (k) { return i[k]; });
      D[untouched ? 'drop' : 'keep'].push({ it: i });
    });
    return D;
  }
  var LABEL = { day: '日期', day_end: '结束日期', time_start: '开始时间', time_end: '结束时间', title: '名称', from_place: '出发地', to_place: '目的地', note: '内部备注' };
  function labelOf(x) { var c = cat(x.category); return dayName(x.day) + ' · ' + c.icon + ' ' + c.name + (x.meal ? ' · ' + nameOf(MEALS, x.meal) : '') + ' · ' + (x.category === 'flight' ? x.vendor || x.flight_no ? titleOf(x) : x.note || '航班' : x.title); }
  function priceText(p) { return p.price_adult === undefined ? '' : p.price_adult ? '每人 ' + orig(p.price_adult, p.currency) : '不另收费'; }
  function planForm() {
    var D = planDiff(), P = people(), n = D.add.length + D.fill.length + D.drop.length;
    function group(title, sub, k, text) {
      return D[k].length ? '<fieldset class="tc-money"><legend>' + title + ' ' + D[k].length + ' 条</legend><p class="small mut">' + sub + '</p>' + D[k].map(function (x, i) { return '<label class="tc-pick">' + (text ? '<input type="checkbox" data-g="' + k + '" data-i="' + i + '" checked> ' : '') + '<span>' + esc(labelOf(x.it ? Object.assign({}, x.it, x.it.title ? {} : { title: x.p && x.p.title }) : Object.assign({ vendor: '', flight_no: '' }, x.p))) + (text && text(x) ? ' <span class="mut small">' + esc(text(x)) + '</span>' : '') + '</span></label>'; }).join('') + '</fieldset>' : '';
    }
    var m = UI.modal('按细化行程更新费用清单', '<div class="note-line">家庭和成员不会改动:' + P.fams.length + ' 个家庭,大人 ' + P.fams.reduce(function (s, x) { return s + x.a; }, 0) + ',小孩 ' + P.fams.reduce(function (s, x) { return s + x.c; }, 0) + ',领队 ' + P.leaders.length + '。已经填过的价格、时间、名称和联系人也不会改。</div>' +
      (n ? '' : '<p>清单已经和细化行程一致,不用更新。</p>') +
      group('新增', '行程里有、清单里还没有的安排。不想要的可以取消勾选。', 'add', function (x) { return priceText(x.p) || '费用待填'; }) +
      group('补上空白', '清单里已经有的安排,只补还空着的格子。', 'fill', function (x) { return Object.keys(x.patch).filter(function (k) { return LABEL[k]; }).map(function (k) { return LABEL[k]; }).concat(x.patch.price_adult === undefined ? [] : priceText(x.p)).join('、'); }) +
      group('去掉', '新行程里这几餐自理,而清单里只有草稿带来的餐厅名,没有填过别的内容。', 'drop', function () { return ' '; }) +
      group('保留,请你看一下', '新行程里这几餐自理,但你已经填过内容,所以没有动。不需要的话请自己删除。', 'keep') +
      (n ? '<div class="form-actions"><button class="btn" data-ok>先备份,再更新</button></div>' : ''), { wide: true });
    var ok = m.body.querySelector('[data-ok]');
    if (ok) ok.onclick = function () {
      var on = { add: [], fill: [], drop: [] };
      m.body.querySelectorAll('[data-g]:checked').forEach(function (b) { on[b.dataset.g].push(D[b.dataset.g][b.dataset.i]); });
      if (P.fams.length || P.leaders.length || mine('trip_items').length) backup();
      on.drop.forEach(function (x) { Store.remove('trip_items', x.it.id); });
      D.same.concat(on.fill).forEach(function (x) { Store.update('trip_items', x.it.id, Object.assign({ plan_key: x.p.key }, x.patch)); });
      on.add.forEach(function (x) { var o = blank(x.p.category); for (var k in x.p) if (o[k] !== undefined) o[k] = String(x.p[k]); o.plan_key = x.p.key; Store.insert('trip_items', o); });
      m.close(); UI.toast('已更新:新增 ' + on.add.length + ',补充 ' + on.fill.length + ',去掉 ' + on.drop.length); rerender();
    };
  }
  /** 行程总表的一天:文字来自 trip-plan.js,用车、餐食、住宿来自清单 */
  function planDay(d, i) {
    var n = i + 1, items = mine('trip_items').sort(byTime);
    return { n: n, d: d, cars: items.filter(function (x) { return x.category === 'transfer' && x.day === String(n); }),
      meals: MEALS.map(function (m) { return { name: m[0] === 'lunch' ? '中' : m[1][0], list: items.filter(function (x) { return x.category === 'meal' && x.day === String(n) && x.meal === m[0]; }) }; }),
      stay: items.filter(function (x) { return x.category === 'hotel' && x.day && Number(x.day) <= n && (Number(x.day_end) || Number(x.day) + 1) > n; }) };
  }
  function mealText(x) {
    if (x.calc !== 'each' || !hasPrice(x)) return x.title + (hasPrice(x) ? '' : '(未填费用)');
    var a = Number(x.price_adult) || 0, c = Number(x.price_child) || 0;
    return x.title + (a || c ? '(' + (a === c ? orig(a, x.currency) : '大人 ' + orig(a, x.currency) + ' / 小孩 ' + orig(c, x.currency)) + ')' : '');
  }
  function planView() {
    var D = planDiff(), n = D.add.length + D.fill.length + D.drop.length, P = people(), open = function (x, t) { return '<button class="linkish tc-open" data-tc="item" data-id="' + x.id + '">' + esc(t) + '</button>'; };
    return panel('行程总表', '用车、餐食和住宿直接读取费用清单,点一下就能改', (((window.TRIPS || {})[st.rid] || {}).play ? '<a class="btn btn-ghost btn-sm" target="_blank" href="trip-play.html#id=' + st.rid + '">▶ 模拟行程</a>' : '') + (n ? btn('plan-diff', '更新费用清单(' + n + ' 处)', 'btn-sm') : '<span class="tag tag-ok">费用清单已和行程一致</span>'),
      table(['日期', '主题', '时间与行程安排', '备用 / 弹性安排', '用车', '餐食', '住宿及说明'], plan().days.map(planDay).map(function (x) {
        return '<tr><td class="nowrap"><b>' + dayName(x.n).replace(' 天 ', ' 天</b><br><b>') + '</b></td><td>' + esc(x.d.theme) + '</td><td>' + x.d.lines.map(esc).join('<br>') + '</td><td>' + esc(x.d.backup) + x.d.check.map(function (c) { return '<p class="tc-check"><b>待确认</b> ' + esc(c) + '</p>'; }).join('') + '</td><td>' +
          (x.cars.map(function (c) { return open(c, c.title) + (hasPrice(c) ? '' : '<br><span class="small mut">费用未填</span>'); }).join('<br>') || '—') + '</td><td>' +
          x.meals.map(function (m) { return '<div>' + m.name + ':' + (m.list.map(function (i) { return open(i, '✓ ' + mealText(i)); }).join('、') || '×') + '</div>'; }).join('') + '</td><td>' + (x.stay.map(function (h) { return open(h, h.title); }).join('<br>') || esc(x.d.stay || '—')) + '</td></tr>';
      }), 'tc-plan') + '<p class="small mut" style="margin:12px 0 0">✓ 含在费用里,× 自理。团餐按 ' + (P.n + P.leaders.length) + ' 人(含领队)计算。</p>');
  }

  // ================= 备份与恢复 =================
  var TABLES = { families: 'trip_families', members: 'trip_members', items: 'trip_items' };
  function backup() {   // 三张表 + 汇率,打成一个 zip,文件名以当前日期和时分秒结尾
    var files = {};
    for (var k in TABLES) files[TABLES[k] + '.csv'] = '\ufeff' + Store.csvText(TABLES[k]);
    files['trip_rate.csv'] = '\ufeff' + CSV.stringify(Store.all('routes').map(function (r) { return { route_id: r.id, rate: Store.setting('trip_rate_' + r.id, '') }; }).filter(function (r) { return r.rate; }), ['route_id', 'rate']);
    save(Zip.build(files), '研学资料备份-' + Zip.stamp() + '.zip');
  }
  function count(o) {
    var by = function (k) { return o.members.filter(function (m) { return m.kind === k; }).length; };
    return o.families.length + ' 个家庭,大人 ' + by('adult') + ',小孩 ' + by('child') + ',领队 ' + by('leader') + ',安排 ' + o.items.length + ' 条';
  }
  /** 备份 zip、「数据与设置」导出的 zip 或 CSV、以前的 .json 备份 → 同一种结构 */
  async function readBackup(files) {
    var o = null, csv = {}, rates = {};
    (await Store.unpack(files)).forEach(function (f) {
      var t = Store.tableOf(f.name);
      if (/\.json$/i.test(f.name)) {
        try { o = JSON.parse(f.text.replace(/^\ufeff/, '')); } catch (e) { throw new Error('这个文件读不出来,可能没有下载完整'); }
        if (!o || o.kind !== 'etweb-trip-cost' || !Object.keys(TABLES).every(function (k) { return Array.isArray(o[k]); })) throw new Error('这不是研学资料的备份文件');
      } else if (/^trip_rate(\s*\(\d+\))?\.csv$/i.test(f.name)) CSV.toObjects(f.text).forEach(function (r) { rates[r.route_id] = r.rate; });
      else if (t) csv[t] = CSV.toObjects(f.text, Store.SCHEMA[t]);
    });
    if (!o) {
      var miss = Object.keys(TABLES).map(function (k) { return TABLES[k]; }).filter(function (t) { return !csv[t]; });
      if (miss.length) throw new Error('还缺 ' + miss.map(function (t) { return t + '.csv'; }).join('、') + ',请选备份的 zip,或把三个 CSV 一起选中');
      var ids = csv.trip_families.concat(csv.trip_members, csv.trip_items).map(function (r) { return r.route_id; }), rid = ids.indexOf(st.rid) >= 0 ? st.rid : ids[0];
      var set = (csv.settings || []).find(function (s) { return s.key === 'trip_rate_' + rid; });
      o = { route: { id: rid }, rate: set ? set.value : rates[rid] || '' };
      for (var k in TABLES) o[k] = csv[TABLES[k]].filter(function (r) { return r.route_id === rid; });
    }
    o.items = o.items.filter(function (x) { return x && cat(x.category); });
    if (!o.families.length && !o.members.length && !o.items.length) throw new Error('文件里没有家庭,也没有安排');
    return o;
  }
  /** 用备份替换这条线路的家庭、成员和安排。编号被别的线路占用时换新编号,并同步改掉引用 */
  function restore(o) {
    var rid = o.route && Store.get('routes', o.route.id) ? o.route.id : st.rid, map = {};
    st.rid = rid; localStorage.setItem('edu.tc.route', rid);
    var now = {}; for (var k in TABLES) now[k] = mine(TABLES[k]);
    var has = now.families.length + now.members.length + now.items.length;
    if (!confirm('恢复到「' + route().title + '」\n\n备份里:' + count(o) + (has ? '\n现在的:' + count(now) + '\n\n现在的内容会被备份替换。替换前会先自动下载一份现在的备份。' : '') + '\n\n继续?')) { rerender(); return; }
    if (has) backup();
    function put(t, r, more) {
      var row = Object.assign({}, r, { route_id: rid }, more), ok = /^[A-Z]\d+$/.test(r.id) && !Store.get(t, r.id);
      if (!ok) row.id = '';
      return Store.insert(t, row).id;
    }
    for (k in TABLES) Store.removeWhere(TABLES[k], function (x) { return x.route_id === rid; });
    o.families.forEach(function (f) { map[f.id] = put('trip_families', f); });
    o.members.forEach(function (m) { put('trip_members', m, { family_id: map[m.family_id] || '' }); });
    o.items.forEach(function (i) {
      put('trip_items', i, { families: String(i.families || '').split('|').map(function (x) { return map[x] || (x === 'none' ? x : ''); }).filter(Boolean).join('|') || (i.families ? 'none' : ''),
        weights: String(i.weights || '').split('|').map(function (x) { var kv = x.split(':'); return map[kv[0]] ? map[kv[0]] + ':' + kv[1] : ''; }).filter(Boolean).join('|') });
    });
    if (o.rate) Store.setSetting('trip_rate_' + rid, o.rate, '100 日元 = 多少人民币(研学成本)');
    UI.toast('已恢复:' + count(o)); rerender();
  }
  function pickBackup() {
    var f = document.createElement('input'); f.type = 'file'; f.multiple = true; f.accept = '.zip,.csv,.json';
    f.onchange = function () { readBackup(f.files).then(restore).catch(function (e) { UI.toast(e.message, 'bad'); }); };
    f.click();
  }

  // ================= 导出 =================
  var save = Store.download;
  function docBlocks() {
    var r = route(), S = summary(), P = S.P, used = CATS.filter(function (c) { return S.cats[c.k].n; }), B = [], no = 0;
    var h = function (t) { B.push({ h: 2, text: '一二三四五六七八九十'[no++] + '、' + t }); }, of = function (k) { return S.items.filter(function (i) { return i.category === k; }); };
    var money = function (i) { var c = cost(i, P); return c.orig === null ? '未填' : orig(c.orig, i.currency) + (i.currency === 'JPY' && c.cents !== null ? '\n' + yuan(c.cents) : ''); };
    var person = function (i) { return [i.contact, i.contact_phone].filter(Boolean).join('\n'); };
    B.push({ h: 1, text: r.title + ' · 安排与成本' });
    B.push({ p: '出发 ' + r.start_date + ',' + r.days + ' 天。' + P.fams.length + ' 个家庭 ' + P.n + ' 人,领队 ' + P.leaders.length + ' 人。总成本 ' + yuan(S.total) + (P.n ? ',平均每人 ' + yuan(Math.round(S.total / P.n)) : '') + '。' });
    B.push({ p: '内部资料,含个人信息和成本。' + (rate() ? '汇率:100 日元 = ' + rate() + ' 元人民币。' : '') + '导出时间:' + Store.ts(new Date()).slice(0, 16), mut: true });
    if (S.unpriced || S.norate || S.left) B.push({ p: '注意:' + [S.unpriced ? S.unpriced + ' 条还没填费用' : '', S.norate ? S.norate + ' 条日元费用缺汇率,没有算进总数' : '', S.left ? yuan(S.left) + ' 还没分到家庭' : ''].filter(Boolean).join(';') + '。', mut: true });
    if (plan()) {
      h('行程总表');
      B.push({ head: ['日期', '主题', '时间与行程安排', '备用 / 弹性安排', '用车', '餐食', '住宿及说明'], w: [1.3, 1.6, 5.2, 3.4, 1.5, 2.3, 1.7], rows: plan().days.map(planDay).map(function (x) {
        return [dayName(x.n), x.d.theme, x.d.lines.join('\n'), [x.d.backup].concat(x.d.check.map(function (c) { return '待确认:' + c; })).join('\n'), x.cars.map(function (c) { return c.title; }).join('\n') || '—', x.meals.map(function (m) { return m.name + ':' + (m.list.map(function (i) { return '✓ ' + mealText(i); }).join('、') || '×'); }).join('\n'), x.stay.map(function (s) { return s.title; }).join('\n') || x.d.stay || '—'];
      }) });
    }
    h('家庭与领队');
    var who = function (x, k) { return x.members.filter(function (m) { return m.kind === k; }).map(function (m) { return (m.name || '未填姓名') + (m.age !== '' ? '(' + m.age + ' 岁)' : '') + (m.note ? ' ' + m.note : ''); }).join('\n'); };
    B.push({ head: ['家庭', '大人', '小孩', '联系人', '备注'], w: [2, 3, 3, 3, 3], rows: P.fams.map(function (x) { return [x.f.name, who(x, 'adult'), who(x, 'child'), [x.f.contact, x.f.phone].filter(Boolean).join('\n'), x.f.note]; })
      .concat(P.leaders.length ? [['领队', P.leaders.map(function (m) { return m.name + (m.age !== '' ? '(' + m.age + ' 岁)' : '') + (m.note ? ' ' + m.note : ''); }).join('\n'), '', '', '']] : []) });
    h('交通');
    B.push({ head: ['日期', '类别', '公司 / 航班', '从哪里到哪里', '时间', '状态', '联系人', '费用', '备注'], w: [2, 1.4, 2.4, 3.4, 1.6, 1.2, 1.8, 1.7, 2], num: [7], rows: of('flight').concat(of('transfer')).sort(byTime).map(function (i) { return [days(i), i.category === 'flight' ? '机票' : i.title, i.category === 'flight' ? titleOf(i) : i.vendor, trail(i), times(i), statusName(i), person(i), money(i), i.note]; }) });
    h('酒店与导游');
    B.push({ head: ['日期', '类别', '名称', '位置', '状态', '联系人', '费用', '备注'], w: [2.4, 1, 2.8, 3.2, 1.2, 1.8, 1.7, 2], num: [6], rows: of('hotel').concat(of('guide')).map(function (i) { return [days(i), cat(i.category).name, i.title + (i.vendor ? '\n' + i.vendor : ''), i.address, statusName(i), person(i), money(i), i.note]; }) });
    h('参观学校与企业');
    B.push({ head: ['日期', '时间', '类别', '名称', '位置', '是否预约', '联系人', '费用', '备注'], w: [1.6, 1.6, 1.2, 2.6, 3.2, 1.3, 1.8, 1.7, 2], num: [7], rows: of('school').concat(of('company')).sort(byTime).map(function (i) { return [days(i), times(i), cat(i.category).name.slice(2), i.title, i.address, statusName(i), person(i), money(i), i.note]; }) });
    h('每日三餐');
    B.push({ head: ['日期', '餐次', '在哪里', '位置', '时间', '是否订餐', '联系人', '费用', '备注'], w: [1.6, 1, 2.8, 3.4, 1, 1.3, 1.8, 1.7, 2], num: [7], rows: MEALS.reduce(function (a, m, n) { return a.concat(of('meal').filter(function (i) { return i.meal === m[0]; }).map(function (i) { return { i: i, n: n }; })); }, []).sort(function (a, b) { return (Number(a.i.day) || 99) - (Number(b.i.day) || 99) || a.n - b.n; }).map(function (x) { var i = x.i; return [days(i), nameOf(MEALS, i.meal), i.title, i.address, i.time_start, statusName(i), person(i), money(i), i.note]; }) });
    var rest = of('ticket').concat(of('other'));
    if (rest.length) { h('门票与其他'); B.push({ head: ['日期', '类别', '名称', '位置 / 服务方', '时间', '状态', '联系人', '费用', '备注'], w: [1.6, 1.4, 2.6, 3, 1.6, 1.2, 1.8, 1.7, 2], num: [7], rows: rest.map(function (i) { return [days(i), cat(i.category).name, i.title, i.address || i.vendor, times(i), statusName(i), person(i), money(i), i.note]; }) }); }
    h('分类费用');
    B.push({ head: ['类别', '条目', '人民币', '日元', '折合人民币'], w: [3, 1, 2, 2, 2], num: [1, 2, 3, 4], total: true, rows: used.map(function (c) { var g = S.cats[c.k]; return [c.name, g.n, g.cny ? orig(g.cny, 'CNY') : '—', g.jpy ? orig(g.jpy, 'JPY') : '—', yuan(g.cents)]; }).concat([['合计', S.items.length, '', '', yuan(S.total)]]) });
    h('每个家庭分摊');
    B.push({ head: ['家庭', '人数'].concat(used.map(function (c) { return c.name; }), ['合计', '每人']), w: [1.6, 1.2].concat(used.map(function () { return 1.3; }), [1.5, 1.4]), num: used.map(function (c, i) { return i + 2; }).concat([used.length + 2, used.length + 3]), total: true,
      rows: P.fams.map(function (x) { var f = S.fam[x.id], n = x.a + x.c; return [x.f.name, x.a + ' 大 ' + x.c + ' 小'].concat(used.map(function (c) { return f[c.k] ? yuan(f[c.k]) : '—'; }), [yuan(f.total), n ? yuan(Math.round(f.total / n)) : '—']); })
        .concat([['合计', P.n + ' 人'].concat(used.map(function (c) { return yuan(P.fams.reduce(function (s, x) { return s + (S.fam[x.id][c.k] || 0); }, 0)); }), [yuan(S.total - S.left), ''])]) });
    return B.map(function (b) { return b.rows && !b.rows.length ? { p: '还没有录入。', mut: true } : b; });
  }
  function publishedFile() {   // 保留其他线路已经发布的内容
    var out = {}, ids = Object.keys(window.TRIP_CONFIRMED || {}).concat(Store.all('routes').map(function (r) { return r.id; }));
    ids.forEach(function (id) { var d = Store.confirmedTrip(id).data; if (d) out[id] = d; });
    return '/* 已确认、可以公开的研学行程。由后台「研学成本 → 确认与发布」生成,用下载的新文件整个替换即可,请勿手动修改。 */\nwindow.TRIP_CONFIRMED = ' + JSON.stringify(out, null, 1) + ';\n';
  }

  // ================= 事件 =================
  function act(b) {
    var d = b.dataset, it;
    switch (d.tc) {
      case 'sub': st.sub = d.k; rerender(); break;
      case 'goto': st.sub = d.k === 'meal' ? 'meals' : 'items'; rerender(); if (d.k !== 'meal') document.getElementById('tc-' + d.k).scrollIntoView(); break;
      case 'family': familyForm(d.id); break;
      case 'leader': leaderForm(d.id); break;
      case 'del-family':
        if (!confirm('删除这个家庭和它的成员?分摊会重新计算。')) break;
        Store.removeWhere('trip_members', function (m) { return m.family_id === d.id; });
        mine('trip_items').forEach(function (i) {   // 编号以后可能重用,所以把旧编号从条目里清掉
          if (i.families) i.families = i.families.split('|').filter(function (x) { return x !== d.id; }).join('|') || 'none';
          i.weights = i.weights.split('|').filter(function (x) { return x.split(':')[0] !== d.id; }).join('|');
        });
        Store.save('trip_items'); Store.remove('trip_families', d.id); rerender(); break;
      case 'del-leader': if (confirm('删除这位领队?')) { Store.remove('trip_members', d.id); rerender(); } break;
      case 'item': itemForm(d.id ? Store.get('trip_items', d.id) : blank(d.cat, { day: d.day, meal: d.meal })); break;
      case 'copy-item': it = Object.assign({}, Store.get('trip_items', d.id), { id: '', created_at: '', status: 'todo' }); itemForm(it); break;
      case 'del-item': if (confirm('确定删除这条安排?')) { Store.remove('trip_items', d.id); rerender(); } break;
      case 'draft': if (!mine('trip_items').length) { fromDraft(); st.sub = 'items'; UI.toast('已生成清单,请逐条补充'); rerender(); } break;
      case 'plan-diff': planForm(); break;
      case 'backup': backup(); UI.toast('已下载备份,请存到自己的电脑里'); break;
      case 'restore': pickBackup(); break;
      case 'docx': save(Docx.build(docBlocks()), '研学成本-' + route().title.replace(/[\\/:*?"<>|\s]+/g, '') + '-' + Store.ts(new Date()).slice(0, 10) + '.docx'); UI.toast('已导出 Word'); break;
      case 'publish':
        var s = snapshot();
        if (!confirm(s.items.length ? '确认把 ' + s.items.length + ' 条安排,以及出发日期、价格和名额更新到前端?' : '现在没有可以公开的安排,确认后前端会恢复成行程草稿。继续?')) break;
        s.published_at = new Date().toISOString();
        Store.setSetting('trip_live_' + st.rid, JSON.stringify(s), '已确认的公开行程'); Store.setSetting('trip_applied_' + st.rid, s.published_at, '已写入的行程确认版');
        UI.toast('这台电脑的前端已更新,请继续第 2、3 步'); rerender(); break;
      case 'file':
        if (liveState() === 'none' || liveState() === 'changed') { UI.toast('请先点「确认并更新前端」', 'bad'); break; }
        save(new Blob([publishedFile()], { type: 'text/javascript;charset=utf-8' }), 'trip-confirmed.js'); break;
    }
  }
  window.TripCost = {
    view: view,
    init: function (el, render) {
      main = el; rerender = render;
      main.addEventListener('click', function (e) { var b = e.target.closest('[data-tc]'); if (b) act(b); });
      main.addEventListener('change', function (e) { if (e.target.id === 'tc-route') { st.rid = e.target.value; localStorage.setItem('edu.tc.route', st.rid); rerender(); } });
      main.addEventListener('submit', function (e) {
        if (e.target.id !== 'tc-rate') return;
        e.preventDefault(); Store.setSetting('trip_rate_' + st.rid, e.target.rate.value, '100 日元 = 多少人民币(研学成本)'); UI.toast('汇率已保存'); rerender();
      });
    }
  };
})();
