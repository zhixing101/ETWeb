/**
 * js/login.js — 登录 / 注册页
 */
(async function () {
  await Store.init();
  var fl = document.getElementById('f-login'), fr = document.getElementById('f-reg');
  var tl = document.getElementById('tab-login'), tr = document.getElementById('tab-reg');
  var next = new URLSearchParams(location.search).get('next');

  function show(reg) {
    fl.classList.toggle('hidden', reg); fr.classList.toggle('hidden', !reg);
    tl.classList.toggle('on', !reg); tr.classList.toggle('on', reg);
  }
  tl.onclick = function () { show(false); history.replaceState(null, '', location.search); };
  tr.onclick = function () { show(true); history.replaceState(null, '', location.search + '#register'); };
  show(location.hash === '#register');

  function go(u) {
    var safe = next && /^[\w.-]+\.html(#[\w=-]*)?$/.test(next) ? next : null;   // 只允许站内页面
    location.href = safe || (u.role === 'admin' ? 'admin.html' : 'user.html');
  }
  var cur = Auth.current();
  if (cur && !next) go(cur);

  fl.querySelectorAll('[data-u]').forEach(function (b) {
    b.onclick = function () { fl.username.value = b.dataset.u; fl.password.value = b.dataset.p; };
  });
  fl.onsubmit = function (e) {
    e.preventDefault();
    try { go(Auth.login(fl.username.value, fl.password.value, fl.remember.checked)); }
    catch (err) { document.getElementById('err-login').textContent = err.message; }
  };
  fr.onsubmit = function (e) {
    e.preventDefault();
    var d = UI.form(fr), err = document.getElementById('err-reg');
    if (d.password !== d.password2) { err.textContent = '两次输入的密码不一致'; return; }
    try { var u = Auth.register(d); UI.toast('注册成功,欢迎加入!'); setTimeout(function () { go(u); }, 500); }
    catch (x) { err.textContent = x.message; }
  };
})();
