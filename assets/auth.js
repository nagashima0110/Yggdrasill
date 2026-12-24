// Web公開版のログインと閲覧記録。内容を隠すためではなく、誰が読んだかを記録するために使う
(function () {
  var url = document.currentScript.dataset.url, KEY = 'edu-token', root = document.documentElement;
  var page = location.pathname.split('/').pop().replace(/\.html$/, '') || 'index';
  var token = null;
  try { token = localStorage.getItem(KEY); } catch (e) { /* 保存できない設定のブラウザ */ }

  function save(value) {
    token = value;
    try { value ? localStorage.setItem(KEY, value) : localStorage.removeItem(KEY); } catch (e) { /* 同上 */ }
  }
  function send(data, keep) {
    return fetch(url, { method: 'POST', body: JSON.stringify(data), keepalive: !!keep }).then(function (r) { return r.json(); });
  }

  var style = document.createElement('style');
  style.textContent = 'html.locked body > :not(#login) { display:none !important; }' +
    '#login { max-width:26rem; margin:12vh auto; padding:0 1.25rem; } #login h1 { font-size:1.5rem; }' +
    '#login label { display:block; margin-top:.75rem; font-weight:700; }' +
    '#login input { width:100%; margin:.4rem 0 1rem; padding:.55rem .8rem; font:inherit; border:1px solid #7f8c99; border-radius:4px; }' +
    '#login button { width:100%; padding:.6rem; font:inherit; font-weight:700; color:#fff; background:#0b5c8a; border:0; border-radius:4px; cursor:pointer; }' +
    '#login button:disabled { opacity:.6; } #login .error { min-height:1.9em; margin:.75rem 0; color:#9a3b12; font-weight:700; } #login .note { color:#566373; font-size:.9rem; }' +
    '#logout { margin:1.25rem .75rem; padding:.25rem .9rem; font:inherit; color:#0b5c8a; background:#fff; border:1px solid #7f8c99; border-radius:4px; cursor:pointer; }';
  document.head.appendChild(style);
  if (!token) root.classList.add('locked');

  var MESSAGES = {
    not_found: 'IDまたはパスワードが違います。',
    busy: 'ログインが混み合っています。10分ほど待ってから、もう一度試してください。'
  };

  function showLogin() {
    root.classList.add('locked');
    if (document.getElementById('login')) return;
    var box = document.createElement('main');
    box.id = 'login';
    box.innerHTML = '<h1>Yggdrasill <span class="sub">-テストスキル教育サイト-</span></h1><p>IDとパスワードを入力してください。</p>' +
      '<form><label for="login-id">ID</label><input id="login-id" name="username" inputmode="numeric" autocomplete="username" maxlength="6" required>' +
      '<label for="login-password">パスワード</label><input id="login-password" name="password" type="password" autocomplete="current-password" required>' +
      '<button>ログイン</button><p class="error" role="alert"></p></form>' +
      '<p class="note">学習の状況を知るために、ID、氏名、日時、開いたページを記録します。次からは、このブラウザで30日間、入力を省けます。</p>';
    document.body.prepend(box);
    var input = box.querySelector('#login-id'), password = box.querySelector('#login-password'), button = box.querySelector('button'), error = box.querySelector('.error');
    input.focus();
    box.querySelector('form').addEventListener('submit', function (event) {
      event.preventDefault();
      button.disabled = true; button.textContent = '確認しています…'; error.textContent = '';
      send({ action: 'login', id: input.value, password: password.value, page: page }).then(function (result) {
        if (!result.ok) throw result;
        save(result.token);
        box.remove(); root.classList.remove('locked'); addLogout();
      }).catch(function (result) {
        error.textContent = MESSAGES[result.reason] || '通信できませんでした。もう一度試してください。';
      }).finally(function () { button.disabled = false; button.textContent = 'ログイン'; });
    });
  }

  function addLogout() {
    if (document.getElementById('logout')) return;
    var button = document.createElement('button');
    button.id = 'logout'; button.type = 'button'; button.textContent = 'ログアウト';
    button.addEventListener('click', function () { save(null); location.reload(); });
    document.getElementById('nav').appendChild(button);
  }

  document.addEventListener('DOMContentLoaded', function () {
    if (!token) return showLogin();
    addLogout();
    send({ action: 'view', token: token, page: page }, true).then(function (result) {
      if (result.reason === 'login_required') { save(null); document.getElementById('logout').remove(); showLogin(); }
    }).catch(function () { /* 記録できなくても、読むことは続けられる */ });
  });
})();
