/**
 * js/book.js — 图书导读页:切换语言、跟读高亮、点句跳转
 */
(async function () {
  await Store.init();
  UI.header('courses');
  var T = {
    zh: { title: '一起读《夏洛的网》', about: '作者 E. B. 怀特,美国作家,1952 年出版。这里是故事梗概,包含结局;想自己读到最后的同学,可以先读书再来听。', tip: '点任意一句,从那里开始听。', qt: '读完聊一聊',
      q: ['你有没有帮过一个朋友,却没有告诉他?', '如果要用一个词介绍你最好的朋友,你会选哪个词?', '为什么同样一只小猪,大家的看法会改变?', '朋友离开以后,我们可以怎样记住他?'], note: '朗读为 AI 合成声音。梗概为本站改写,不能代替原书。' },
    ja: { title: '『シャーロットのおくりもの』をよもう', about: '作者はアメリカの作家 E. B. ホワイト、1952年の作品です。ここでは結末までのあらすじを紹介します。', tip: '文をタップすると、そこから再生します。', qt: '話してみよう',
      q: ['友だちをこっそり助けたことはありますか?', '一番の友だちを一つの言葉で表すなら?', '同じ子ブタなのに、みんなの見方が変わったのはなぜ?', '友だちとお別れしたあと、どうやって思い出しますか?'], note: '朗読はAIによる合成音声です。あらすじは当サイトで書いたもので、原作の代わりにはなりません。' },
    en: { title: "Reading Charlotte's Web together", about: 'By the American writer E. B. White, published in 1952. This is a short summary and it gives away the ending.', tip: 'Tap any sentence to listen from there.', qt: 'Talk about it',
      q: ['Have you ever helped a friend without telling them?', 'Which one word would you pick to describe your best friend?', 'It was the same little pig all along. Why did people see him differently?', 'When a friend is gone, how can we remember them?'], note: 'The narration is an AI-generated voice. The summary was written for this site and is no substitute for the book.' }
  };
  var CODE = { zh: 'zh-CN', ja: 'ja', en: 'en' }, B = window.BOOK_AUDIO, lang = '', cur = -1;
  var au = document.getElementById('b-audio'), read = document.getElementById('b-read');
  function $(id) { return document.getElementById(id); }
  function mark() {
    var s = B[lang].start, i = -1;
    while (i + 1 < s.length && au.currentTime >= s[i + 1] - 0.05) i++;
    if (i === cur) return;
    cur = i;
    Array.prototype.forEach.call(read.children, function (li, k) { li.classList.toggle('on', k === i); });
    if (i >= 0 && !au.paused) read.children[i].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  function set(l) {
    if (l === lang) return;
    var keep = lang ? Math.max(cur, 0) : -1, playing = lang && !au.paused, t = T[l];
    lang = l; cur = -1;
    document.documentElement.lang = CODE[l];
    $('b-title').textContent = t.title; $('b-about').textContent = t.about; $('b-tip').textContent = t.tip; $('b-qt').textContent = t.qt; $('b-note').textContent = t.note;
    $('b-q').innerHTML = t.q.map(function (x) { return '<li>' + UI.esc(x) + '</li>'; }).join('');
    read.innerHTML = B[l].text.map(function (x, i) { return '<li><button data-i="' + i + '">' + UI.esc(x) + '</button></li>'; }).join('');
    document.querySelectorAll('[data-l]').forEach(function (b) { b.classList.toggle('on', b.dataset.l === l); b.setAttribute('aria-pressed', b.dataset.l === l); });
    source(l).then(function (src) {
      if (l !== lang) return;   // 加载期间又换了语言
      au.src = src;
      if (keep >= 0) au.addEventListener('loadedmetadata', function () { au.currentTime = B[l].start[keep]; if (playing) au.play().catch(function () { }); }, { once: true });   // 换语言时停在同一句
    });
  }
  /** 整段取回再播放:简单的本地服务器(如 python http.server)不支持拖动定位;file:// 打开时直接用文件 */
  var cache = {};
  function source(l) {
    if (location.protocol === 'file:') return Promise.resolve(B[l].src);
    return cache[l] = cache[l] || fetch(B[l].src).then(function (r) { if (!r.ok) throw 0; return r.blob(); }).then(URL.createObjectURL).catch(function () { return B[l].src; });
  }
  document.querySelectorAll('[data-l]').forEach(function (b) { b.onclick = function () { set(b.dataset.l); }; });
  read.onclick = function (e) { var b = e.target.closest('[data-i]'); if (b) { au.currentTime = B[lang].start[b.dataset.i]; au.play().catch(function () { }); } };
  au.addEventListener('timeupdate', mark); au.addEventListener('seeked', mark);
  set('zh');
})();
