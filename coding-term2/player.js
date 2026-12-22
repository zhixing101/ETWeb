/**
 * course/player.js — 九次课讲解播放器:内容(标题/正文)、字幕、语音都随语言切换(中 / 日 / English)
 * 依赖:data.js(COURSES)。语音用浏览器自带的 Web Speech;没有对应语言语音时只显示字幕。
 */
const LL = ['zh', 'ja', 'en'], $ = id => document.getElementById(id);
const UI = {
  back: ['← 课程列表', '← 授業一覧', '← Sessions'], play: ['▶ 播放', '▶ 再生', '▶ Play'], pause: ['⏸ 暂停', '⏸ 一時停止', '⏸ Pause'], voice: ['语音', '音声', 'Voice'], rate: ['语速', '速度', 'Speed'], bgm: ['🎵 配乐', '🎵 BGM', '🎵 BGM'], subs: ['字幕', '字幕', 'Subtitles'], img: ['显示原课件图片(中文)', '元のスライド画像(中国語)', 'Show original slide image (Chinese)'],
  start: ['点「播放」开始 · 右上角可切换 中 / 日 / English', '「再生」を押して開始 · 右上で 中/日/English を切り替え', 'Press Play · switch 中 / 日 / English at the top right'],
  novoice: ['(本机没有该语言语音 · 将仅显示字幕)', '(この端末にこの言語の音声がありません · 字幕のみ)', '(no voice for this language on this device · subtitles only)'],
  tip: ['提示:本机浏览器没有中文语音,请换用 Chrome / Edge / Safari,或在系统设置里添加语音。', 'ヒント:この端末に日本語音声がありません。Chrome / Edge / Safari を使うか、システム設定で音声を追加してください。', 'Tip: no English voice found. Try Chrome / Edge / Safari or add a voice in system settings.']
};
let LANG = 'zh'; try { LANG = localStorage.getItem('ts-lang') || ''; } catch (e) {}
if (!LL.includes(LANG)) { const n = (navigator.language || 'zh').toLowerCase(); LANG = n.startsWith('ja') ? 'ja' : n.startsWith('en') ? 'en' : 'zh'; }
const P = a => a[LL.indexOf(LANG)];
const NUM = +(new URLSearchParams(location.search).get('n') || 1), C = COURSES.find(c => c.n === NUM) || COURSES[0], S = C.slides;
let cur = 0, playing = false, si = 0, token = 0, voices = [], timer = null;
const sentences = t => LANG === 'en' ? t.split(/(?<=[.!?])\s+/).filter(Boolean) : (t.match(/[^。!?!?]+[。!?!?]?/g) || [t]).map(s => s.trim()).filter(Boolean);
function body(sl) { return sl.b ? sl.b[LANG] : sentences(P(sl.nar)); }
function renderSlide(hi) {
  const sl = S[cur]; $('sec').textContent = P(sl.sec); $('st').textContent = P(sl.t);
  const ul = $('sb'); ul.innerHTML = ''; body(sl).forEach((x, i) => { const li = document.createElement('li'); li.textContent = x; if (hi === i && !sl.b) li.className = 'on'; ul.append(li); });
  $('im').src = sl.img || ''; $('limg').hidden = !sl.img; if (!sl.img) $('stage').classList.remove('img'); else $('stage').classList.toggle('img', $('imgon').checked);
  $('prog').firstElementChild.style.width = ((cur + 1) / S.length * 100) + '%';
  document.querySelectorAll('#thumbs button').forEach((b, k) => b.classList.toggle('on', k === cur));
}
function setSub(t) { $('sub').textContent = $('subon').checked ? t : ''; $('sub').style.visibility = $('subon').checked ? 'visible' : 'hidden'; }
function loadVoices() { voices = window.speechSynthesis ? speechSynthesis.getVoices() : []; fillVoices(); }
function fillVoices() {
  const sel = $('voice'), L = voices.filter(v => v.lang.toLowerCase().startsWith(LANG)); sel.innerHTML = '';
  if (!L.length) { sel.innerHTML = '<option value="">' + P(UI.novoice) + '</option>'; $('msg').textContent = P(UI.tip); return; }
  $('msg').textContent = ''; L.sort((a, b) => b.localService - a.localService).forEach(v => { const o = document.createElement('option'); o.value = v.name; o.textContent = v.name + ' (' + v.lang + ')'; sel.append(o); });
  let sv = null; try { sv = localStorage.getItem('voice_' + LANG); } catch (e) {} if (sv && [...sel.options].some(o => o.value === sv)) sel.value = sv;
}
const pickVoice = () => voices.find(v => v.name === $('voice').value) || null;
function stopSpeech() { token++; clearTimeout(timer); try { speechSynthesis.cancel(); } catch (e) {} }
function speakSlide() {
  const my = ++token, sl = S[cur], Sx = sentences(P(sl.nar));
  (function next() {
    if (my !== token || !playing) return;
    if (si >= Sx.length) { si = 0; timer = setTimeout(() => { if (my !== token || !playing) return; if (cur < S.length - 1) { cur++; renderSlide(-1); speakSlide(); } else { playing = false; $('play').textContent = P(UI.play); } }, 900); return; }
    const t = Sx[si]; setSub(t); renderSlide(si); const v = pickVoice();
    if (!v || !window.speechSynthesis) { const ms = Math.max(1500, (LANG === 'en' ? t.split(' ').length * 380 : t.length * 230) / Number($('rate').value)); timer = setTimeout(() => { if (my !== token) return; si++; next(); }, ms); return; }
    const u = new SpeechSynthesisUtterance(t); u.voice = v; u.lang = v.lang; u.rate = Number($('rate').value);
    u.onend = () => { if (my !== token) return; si++; next(); }; u.onerror = e => { if (my !== token) return; if (e.error === 'canceled' || e.error === 'interrupted') return; si++; next(); };
    window._u = u; speechSynthesis.speak(u);
  })();
}
function play() { playing = true; $('play').textContent = P(UI.pause); speakSlide(); if ($('bgm').checked) bgmStart(); }
function pause() { playing = false; $('play').textContent = P(UI.play); stopSpeech(); }
function go(i) { i = Math.max(0, Math.min(S.length - 1, i)); const was = playing; stopSpeech(); si = 0; cur = i; renderSlide(-1); setSub(''); if (was) { playing = true; speakSlide(); } }
$('play').onclick = () => playing ? pause() : play(); $('prev').onclick = () => go(cur - 1); $('next').onclick = () => go(cur + 1);
document.addEventListener('keydown', e => { if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return; if (e.key === ' ') { e.preventDefault(); $('play').click(); } if (e.key === 'ArrowRight') go(cur + 1); if (e.key === 'ArrowLeft') go(cur - 1); });
$('voice').onchange = () => { try { localStorage.setItem('voice_' + LANG, $('voice').value); } catch (e) {} if (playing) { stopSpeech(); speakSlide(); } };
$('rate').onchange = () => { if (playing) { stopSpeech(); speakSlide(); } };
$('subon').onchange = () => setSub($('sub').textContent); $('imgon').onchange = () => renderSlide(-1);
function applyLang() {
  document.documentElement.lang = LANG; document.title = P(C.t) + ' · ' + (LANG === 'en' ? "Mr. Jiang's Coding Class" : LANG === 'ja' ? '蒋先生のプログラミング教室' : '蒋老师的编程课');
  $('back').textContent = P(UI.back); $('ttl').textContent = '🐮 ' + (LANG === 'en' ? 'Session ' + C.n : LANG === 'ja' ? '第' + C.n + '回' : '第 ' + C.n + ' 次') + ' · ' + P(C.t);
  $('lv').textContent = P(UI.voice); $('lr').textContent = P(UI.rate); $('lb').textContent = P(UI.bgm); $('ls').textContent = P(UI.subs); $('lim').textContent = P(UI.img);
  $('play').textContent = playing ? P(UI.pause) : P(UI.play); document.querySelectorAll('.langs button').forEach(b => b.classList.toggle('on', b.dataset.l === LANG));
  renderSlide(-1); fillVoices();
}
document.querySelectorAll('.langs button').forEach(b => b.onclick = () => { LANG = b.dataset.l; try { localStorage.setItem('ts-lang', LANG); } catch (e) {} const was = playing; stopSpeech(); si = 0; applyLang(); if (was) { playing = true; speakSlide(); } else setSub(P(UI.start)); });
for (let i = 0; i < S.length; i++) { const b = document.createElement('button'); b.textContent = i + 1; b.onclick = () => go(i); $('thumbs').append(b); }
// ---- 配乐(WebAudio,与上周的播放器相同:五声音阶回声)----
let actx = null, bt = null, bstep = 0; const PENTA = [0, 2, 4, 7, 9], ruler = n => n === 0 ? [] : [...ruler(n - 1), n, ...ruler(n - 1)], SEQ = [3, 4, 3, 5, 4, 3, 4, 5].flatMap(ruler);
function btone(f, t, v, d) { const o = actx.createOscillator(), g = actx.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0005, t + d); o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + d + 0.02); }
function becho(f, t, v, n) { if (n === 0) return; btone(f, t, v, 0.5); becho(f, t + 0.21, v / 2, n - 1); }
function bgmStart() { if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); if (bt) return; let next = actx.currentTime + 0.1; bt = setInterval(() => { while (next < actx.currentTime + 0.6) { const base = 196 * (cur < S.length / 3 ? 1 : cur < S.length * 2 / 3 ? 1.122 : 1.26), i = SEQ[bstep % SEQ.length] - 1; becho(base * 2 ** (Math.floor(i / 5) + PENTA[i % 5] / 12), next, 0.035, 3); if (bstep % 8 === 0) btone(base / 2, next, 0.03, 1.2); next += 0.42; bstep++; } }, 200); }
function bgmStop() { clearInterval(bt); bt = null; }
$('bgm').onchange = () => { if ($('bgm').checked) { if (playing) bgmStart(); } else bgmStop(); };
if (window.speechSynthesis) { speechSynthesis.onvoiceschanged = loadVoices; loadVoices(); }
applyLang(); setSub(P(UI.start));
