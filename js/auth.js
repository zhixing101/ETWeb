/**
 * js/auth.js — 登录 / 注册 / 会话
 *  - 密码以 sha256(salt + ":" + 密码) 存在 users.csv,不保存明文
 *  - 会话:勾选"记住我"存 localStorage,否则存 sessionStorage(关闭浏览器即退出)
 *  注意:这是纯前端演示,数据在浏览器/本地文件中,不能当作真正的安全方案。
 */
(function () {
  var KEY = 'edu.session';
  function hash(salt, pwd) { return sha256Hex(salt + ':' + pwd); }
  function salt() {
    var a = new Uint8Array(8);
    (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach(function (_, i) { a[i] = Math.random() * 256; });
    return Array.prototype.map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
  }
  function byName(name) {
    name = String(name || '').trim().toLowerCase();
    return Store.all('users').find(function (u) { return u.username.toLowerCase() === name; }) || null;
  }

  var Auth = {
    hash: hash, salt: salt,
    current: function () {
      var id = sessionStorage.getItem(KEY) || localStorage.getItem(KEY);
      var u = id ? Store.get('users', id) : null;
      return u && u.status !== 'disabled' ? u : null;
    },
    login: function (username, pwd, remember) {
      var u = byName(username);
      if (!u) throw new Error('用户名不存在');
      if (u.status === 'disabled') throw new Error('该账号已被停用,请联系管理员');
      if (hash(u.salt, pwd) !== u.password_hash) throw new Error('密码错误');
      (remember ? localStorage : sessionStorage).setItem(KEY, u.id);
      Store.update('users', u.id, { last_login: Store.ts(), login_count: (+u.login_count || 0) + 1 });
      Store.log(u.id, 'login', '', '登录平台');
      return u;
    },
    register: function (d) {
      var name = String(d.username || '').trim();
      if (!/^[A-Za-z0-9_]{3,20}$/.test(name)) throw new Error('用户名需为 3–20 位字母、数字或下划线');
      if (byName(name)) throw new Error('该用户名已被注册');
      if (String(d.password || '').length < 6) throw new Error('密码至少 6 位');
      if (!String(d.name || '').trim()) throw new Error('请填写姓名');
      var s = salt();
      var u = Store.insert('users', {
        username: name, password_hash: hash(s, d.password), salt: s, role: 'user', status: 'active',
        name: d.name.trim(), phone: d.phone || '', email: d.email || '', school: d.school || '', grade: d.grade || '',
        registered_at: Store.ts(), last_login: Store.ts(), login_count: 1
      });
      Store.log(u.id, 'register', '', '注册成为平台会员');
      sessionStorage.setItem(KEY, u.id);
      return u;
    },
    logout: function () {
      var u = Auth.current();
      if (u) Store.log(u.id, 'logout', '', '退出登录');
      sessionStorage.removeItem(KEY); localStorage.removeItem(KEY);
    },
    changePassword: function (u, oldPwd, newPwd) {
      if (hash(u.salt, oldPwd) !== u.password_hash) throw new Error('原密码不正确');
      if (String(newPwd).length < 6) throw new Error('新密码至少 6 位');
      var s = salt();
      Store.update('users', u.id, { salt: s, password_hash: hash(s, newPwd) });
      Store.log(u.id, 'password', '', '修改了登录密码');
    },
    setPassword: function (id, pwd) {   // 管理员重置
      var s = salt();
      Store.update('users', id, { salt: s, password_hash: hash(s, pwd) });
    },
    /** 页面守卫:未登录跳转登录页;admin 页面要求管理员 */
    require: function (role) {
      var u = Auth.current();
      var page = location.pathname.split('/').pop() || 'index.html';
      if (!u) { location.replace('login.html?next=' + encodeURIComponent(page + location.hash)); return null; }
      if (role === 'admin' && u.role !== 'admin') { alert('需要管理员账号'); location.replace('index.html'); return null; }
      return u;
    }
  };
  window.Auth = Auth;
})();
