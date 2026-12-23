/* global location, document, window, fetch, localStorage */
(function () {
  'use strict';

  /* 旧书签：根路径带 #/ 片段的，原样交给 Kotobit。放在最前，页面还没画出来就跳走 */
  function forward() {
    if (location.pathname !== '/' || !location.hash) return false;
    location.replace('/kotobit/' + location.search + location.hash);
    return true;
  }
  if (forward()) return;
  window.addEventListener('hashchange', forward);

  function start() {
    var box = document.getElementById('account');
    var name = document.getElementById('name');
    var logout = document.getElementById('logout');
    var fail = document.getElementById('fail');
    if (!box || !name || !logout || !fail) return;
    var leaving = false;
    var latest = 0;

    function say(text) {
      fail.textContent = text;
      fail.hidden = !text;
    }

    function load() {
      if (leaving) return;
      var turn = ++latest;
      fetch('/trgame/api/home', { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } })
        .then(function (res) {
          if (res.status === 401) {box.dataset.state='user';name.textContent='会话已过期';say('请先退出，再重新登录。');throw new Error('expired');}
          if (!res.ok) throw new Error('status ' + res.status);
          return res.json();
        })
        .then(function (home) {
          if (turn !== latest || leaving) return;
          var signedIn = !!home && home.loggedIn === true;
          name.textContent = signedIn ? String(home.name || '').trim() || '朋友' : '';
          say('');
          box.dataset.state = signedIn ? 'user' : 'guest';
        })
        .catch(function () {
          // 读不到状态时保留上次结果；首次就读不到，则给出登录入口
          if (turn === latest && box.dataset.state === 'loading') box.dataset.state = 'guest';
        });
    }

    logout.addEventListener('click', function () {
      if (leaving) return;
      leaving = true;
      logout.disabled = true;
      say('');
      fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' })
        .then(function (res) {
          // 401 说明登录早已失效，同样重载
          if (!res.ok && res.status !== 401) throw new Error('status ' + res.status);
          try {localStorage.setItem('trgame:signed-out',String(Date.now()));} catch { /* Cookie 已清除 */ }
          location.reload();
        })
        .catch(function () {
          leaving = false;
          logout.disabled = false;
          say('没能退出，请再试一次');
        });
    });

    load();
    // 在别的标签页登录或退出后，回来时跟着更新
    document.addEventListener('visibilitychange', function () { if (!document.hidden) load(); });
    window.addEventListener('pageshow', function (e) { if (e.persisted) load(); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
