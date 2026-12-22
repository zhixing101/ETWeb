/**
 * js/monthly.js — 每满一个月的祝福
 *  以用户注册时间为起点,每满 1 个月(注册日 + N 个月)自动生成一封月度祝福,写入 greetings.csv:
 *   - 祝福语(满月 / 一季 / 半年 / 周年等不同文案)
 *   - 本月与平台的互动统计(登录、报名、感想、评论、点赞、定制)
 *   - 成长往事(本月互动时间线)
 *   - 推荐图书 / 电影 / 音乐 / 人物(按本月接触的线路主题 + 个人兴趣,从 recommendations.csv 挑选)
 *  在用户登录后进入用户中心时检查并补发。
 */
(function () {
  var TYPES = [['book', '图书', '📖'], ['movie', '电影', '🎬'], ['music', '音乐', '🎵'], ['person', '人物', '🌟']];

  function addMonths(d, k) {
    var r = new Date(d.getTime()), day = r.getDate();
    r.setDate(1); r.setMonth(r.getMonth() + k);
    var last = new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate();
    r.setDate(Math.min(day, last));
    return r;
  }
  function completedMonths(u, now) {
    var reg = Store.parseTs(u.registered_at); if (!reg) return 0;
    var k = 0; while (k < 120 && addMonths(reg, k + 1) <= now) k++;
    return k;
  }

  function blessing(name, n) {
    var y = Math.floor(n / 12);
    if (n % 12 === 0) return '亲爱的' + name + ',今天是你加入平台 ' + y + ' 周年的纪念日!这一年,你用脚步丈量世界,用心灵记录成长。愿新的一年,继续在路上遇见更好的自己。';
    if (n === 1) return '亲爱的' + name + ',满月快乐!加入我们刚好一个月。每一段伟大的旅程,都始于第一步——谢谢你迈出了这一步。';
    if (n === 3) return '亲爱的' + name + ',我们已经同行一个季度啦!三个月里的每一次点击、每一段文字,都是你成长的足迹。';
    if (n === 6) return '亲爱的' + name + ',相伴半年,感谢有你!半年的时光里,你读过的书和走过的路,正悄悄塑造着你看世界的方式。';
    var lines = [
      '读万卷书,行万里路。愿你在下一个月,继续保持好奇,勇敢出发。',
      '世界是一本书,不旅行的人只读了其中一页。愿你翻开更多精彩的篇章。',
      '每一次出发,都是为了遇见更大的世界和更好的自己。',
      '保持热爱,奔赴山海。愿你的每一步都有收获。'
    ];
    return '亲爱的' + name + ',今天是你加入平台满 ' + n + ' 个月的日子!' + lines[n % lines.length];
  }

  function storyText(l) {
    var t = Store.get('routes', l.target), title = t ? '《' + t.title + '》' : '';
    switch (l.action) {
      case 'register': return '注册加入平台,开启教育旅行之旅';
      case 'enroll': return '报名了研学线路' + title;
      case 'enroll_cancel': return '调整了行程安排,取消了' + title + '的报名';
      case 'course_enroll': case 'course_cancel': return l.detail;
      case 'custom': return '提交了一份定制研学需求:' + (l.detail || '');
      case 'journal': return '写下旅行感想' + (l.detail ? '「' + l.detail + '」' : '');
      case 'comment': return '为线路' + title + '留下评论';
      case 'like': return (l.detail || '点赞了一条内容');
      case 'profile': return '完善了个人资料';
      default: return l.detail || UI.ACTIONS[l.action] || l.action;
    }
  }

  function pickRecs(u, themes, n) {
    var recs = Store.all('recommendations');
    return TYPES.map(function (tp, i) {
      var pool = [];
      themes.forEach(function (th) { recs.forEach(function (r) { if (r.type === tp[0] && r.tags.split('|').indexOf(th) >= 0 && pool.indexOf(r) < 0) pool.push(r); }); });
      if (!pool.length) pool = recs.filter(function (r) { return r.type === tp[0] && r.tags.split('|').indexOf('general') >= 0; });
      if (!pool.length) pool = recs.filter(function (r) { return r.type === tp[0]; });
      if (!pool.length) return null;
      var r = pool[(n - 1 + i) % pool.length];
      return { type: tp[0], title: r.title, creator: r.creator, description: r.description, tags: r.tags };
    }).filter(Boolean);
  }

  function build(u, n) {
    var reg = Store.parseTs(u.registered_at), start = addMonths(reg, n - 1), end = addMonths(reg, n);
    var s = Store.ts(start), e = Store.ts(end);
    var logs = Store.all('logs').filter(function (l) { return l.user_id === u.id && l.created_at >= s && l.created_at < e; })
      .sort(function (a, b) { return a.created_at < b.created_at ? -1 : 1; });
    var count = function (a) { return logs.filter(function (l) { return l.action === a; }).length; };
    var myIds = Store.all('journals').filter(function (j) { return j.user_id === u.id; }).map(function (j) { return j.id; });
    var stats = {
      days: UI.daysBetween(start, end), logins: count('login') + count('register'), enroll: count('enroll'), custom: count('custom'),
      journal: count('journal'), comment: count('comment'), like: count('like'),
      liked: Store.all('likes').filter(function (l) { return l.target_type === 'journal' && myIds.indexOf(l.target_id) >= 0 && l.created_at >= s && l.created_at < e; }).length
    };
    var story = logs.filter(function (l) { return ['login', 'logout', 'password', 'greeting'].indexOf(l.action) < 0; })
      .map(function (l) { return { date: l.created_at.slice(0, 10), text: storyText(l) }; });
    var active = stats.enroll + stats.custom + stats.journal + stats.comment + stats.like;
    story.push({
      date: Store.ts(end).slice(0, 10),
      text: active >= 5 ? '这是充实而活跃的一个月,你的好奇心就是最好的老师!'
        : active > 0 ? '这个月你迈出了探索的脚步,继续加油!'
          : '这个月你在静静积蓄力量。翻翻线路、读本好书,下一段旅程正在等你。'
    });
    // 主题:本月接触过的线路主题(按次数) + 个人兴趣
    var tc = {};
    logs.forEach(function (l) { var r = Store.get('routes', l.target); if (r) tc[r.theme] = (tc[r.theme] || 0) + 1; });
    var themes = Object.keys(tc).sort(function (a, b) { return tc[b] - tc[a]; });
    String(u.interests || '').split('|').filter(Boolean).forEach(function (t) { if (themes.indexOf(t) < 0) themes.push(t); });
    return {
      user_id: u.id, month_no: n, period_start: s, period_end: e, blessing: blessing(u.name || u.username, n),
      stats_json: JSON.stringify(stats), story_json: JSON.stringify(story), recs_json: JSON.stringify(pickRecs(u, themes, n)),
      is_read: 'no', created_at: Store.ts(end)
    };
  }

  var Monthly = {
    TYPES: TYPES, addMonths: addMonths, completedMonths: completedMonths,
    /** 补发所有已满月但尚未生成的祝福,返回新生成的列表 */
    sync: function (u) {
      if (!u || u.role === 'admin') return [];
      var n = completedMonths(u, Store.now()), made = [];
      for (var k = 1; k <= n; k++) {
        var has = Store.all('greetings').some(function (g) { return g.user_id === u.id && Number(g.month_no) === k; });
        if (!has) {
          var g = Store.insert('greetings', build(u, k)); made.push(g);
          Store.log(u.id, 'greeting', g.id, '收到第 ' + k + ' 个月的祝福');
        }
      }
      return made;
    },
    nextDate: function (u) {
      var reg = Store.parseTs(u.registered_at); if (!reg) return null;
      return addMonths(reg, completedMonths(u, Store.now()) + 1);
    },
    /** 祝福卡片 HTML */
    render: function (g) {
      var st = JSON.parse(g.stats_json || '{}'), story = JSON.parse(g.story_json || '[]'), recs = JSON.parse(g.recs_json || '[]');
      var label = Number(g.month_no) % 12 === 0 ? (g.month_no / 12) + ' 周年' : '第 ' + g.month_no + ' 个月';
      var cells = [['登录', st.logins], ['报名', st.enroll], ['旅行感想', st.journal], ['评论', st.comment], ['点赞', st.like], ['定制需求', st.custom], ['感想获赞', st.liked]];
      return '<article class="greet">' +
        '<header class="greet-hd"><span class="greet-no">' + UI.esc(label) + '</span><div><h3>月度祝福</h3><p>' + UI.date(g.period_start) + ' — ' + UI.date(g.period_end) + '</p></div></header>' +
        '<p class="greet-bless">' + UI.esc(g.blessing) + '</p>' +
        '<h4>📊 这个月,你和平台的互动</h4><div class="greet-stats">' +
        cells.map(function (c) { return '<div><b>' + (c[1] || 0) + '</b><span>' + c[0] + '</span></div>'; }).join('') + '</div>' +
        '<h4>🌱 成长往事</h4><ol class="timeline">' + story.map(function (s) { return '<li><time>' + UI.esc(s.date) + '</time><span>' + UI.esc(s.text) + '</span></li>'; }).join('') + '</ol>' +
        '<h4>🎁 为你推荐</h4><div class="recs">' + recs.map(function (r) {
          var tp = TYPES.find(function (t) { return t[0] === r.type; }) || ['', '', ''];
          return '<div class="rec"><span class="rec-type">' + tp[2] + ' ' + tp[1] + '</span><b>' + UI.esc(r.title) + '</b><small>' + UI.esc(r.creator) + '</small><p>' + UI.esc(r.description) + '</p></div>';
        }).join('') + '</div></article>';
    }
  };
  window.Monthly = Monthly;
})();
