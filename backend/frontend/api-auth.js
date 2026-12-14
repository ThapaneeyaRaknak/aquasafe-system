/*
 * AquaSafe api-auth.js — ใส่หนึ่งบรรทัดใน <head> ของแต่ละหน้า (ก่อนสคริปต์อื่น):
 *   index.html : <script src="/api-auth.js" data-app="hq"></script>
 *   field.html : <script src="/api-auth.js" data-app="field"></script>
 *   sos.html   : <script src="/api-auth.js" data-app="citizen"></script>
 *
 * ทำสามอย่าง โดยไม่ต้องแก้โค้ดเดิมในหน้าเหล่านั้น:
 *  1) แนบ Authorization: Bearer <token> ให้ทุกคำขอไปยัง /api/ ของเราเอง
 *  2) เก็บ token ตอน login/register และเก็บรหัสติดตามเคส (track_token) ของประชาชน
 *  3) หน้า HQ: แสดงหน้าล็อกอินทับ ถ้ายังไม่ล็อกอินหรือ token หมดอายุ
 */
(function () {
  'use strict';
  var script = document.currentScript;
  var MODE = (script && script.getAttribute('data-app')) || 'field';
  var TOKEN_KEY = 'aquasafe_token';
  var TRACK_KEY = 'aquasafe_track_token';
  var nativeFetch = window.fetch.bind(window);
  var API = location.origin.indexOf('http') === 0 ? '/api' : 'http://localhost:3000/api';

  function get(store, key) { try { return store.getItem(key); } catch (e) { return null; } }
  function set(store, key, v) { try { store.setItem(key, v); } catch (e) {} }
  function del(store, key) { try { store.removeItem(key); } catch (e) {} }

  function toUrl(input) {
    try { return new URL(typeof input === 'string' ? input : input.url, location.href); } catch (e) { return null; }
  }
  function isOurApi(u) {
    return !!u && u.pathname.indexOf('/api/') === 0 &&
      (u.origin === location.origin || u.hostname === 'localhost' || u.hostname === '127.0.0.1');
  }

  window.fetch = function (input, init) {
    var u = toUrl(input);
    if (!isOurApi(u)) return nativeFetch(input, init);

    var method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
    var headers = new Headers((init && init.headers) || (typeof Request !== 'undefined' && input instanceof Request ? input.headers : undefined));
    var token = get(sessionStorage, TOKEN_KEY);
    if (token && !headers.has('Authorization')) headers.set('Authorization', 'Bearer ' + token);
    if (u.pathname.indexOf('/api/sos/track/') === 0) {
      var tt = get(localStorage, TRACK_KEY);
      if (tt) headers.set('X-Track-Token', tt);
    }

    return nativeFetch(input, Object.assign({}, init || {}, { headers: headers })).then(function (res) {
      try { afterResponse(u, method, res); } catch (e) {}
      return res;
    });
  };

  function afterResponse(u, method, res) {
    var p = u.pathname;
    if (res.ok && method === 'POST' && (p === '/api/auth/login' || p === '/api/auth/register')) {
      res.clone().json().then(function (d) { if (d && d.token) set(sessionStorage, TOKEN_KEY, d.token); }).catch(function () {});
    }
    if (res.ok && method === 'POST' && p === '/api/sos') {
      res.clone().json().then(function (d) {
        var t = d && d.data && d.data.track_token;
        if (t) set(localStorage, TRACK_KEY, t);
      }).catch(function () {});
    }
    if (method === 'POST' && p === '/api/field/offline') del(sessionStorage, TOKEN_KEY); // ออกจากระบบ/ออกเวร
    if (res.status === 401 && p.indexOf('/api/auth/') !== 0) onUnauthorized();
  }

  function onUnauthorized() {
    if (MODE === 'citizen') return;
    var had = !!get(sessionStorage, TOKEN_KEY);
    del(sessionStorage, TOKEN_KEY);
    if (MODE === 'hq') { showLogin(had ? 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่' : ''); return; }
    if (MODE === 'field' && had && !window.__aqReloading) {
      window.__aqReloading = true;
      del(sessionStorage, 'aquasafe_field_user');
      location.reload();
    }
  }

  // ------------------------------------------------------------ หน้าล็อกอินของศูนย์ใหญ่
  var COMMAND = ['hq', 'area_lead'];

  function el(tag, css, text) {
    var n = document.createElement(tag);
    if (css) n.style.cssText = css;
    if (text) n.textContent = text;
    return n;
  }

  function showLogin(message) {
    if (MODE !== 'hq') return;
    if (!document.body) { document.addEventListener('DOMContentLoaded', function () { showLogin(message); }); return; }
    var old = document.getElementById('aq-login');
    if (old) { var m = old.querySelector('[data-msg]'); if (m && message) m.textContent = message; return; }

    var wrap = el('div', 'position:fixed;inset:0;z-index:99999;background:#09090B;display:flex;align-items:center;justify-content:center;padding:16px;font-family:Inter,"IBM Plex Sans Thai",sans-serif;');
    wrap.id = 'aq-login';
    var card = el('form', 'width:100%;max-width:360px;background:#18181B;border:1px solid #27272A;border-radius:14px;padding:28px;color:#FAFAFA;');
    card.appendChild(el('div', 'font-size:11px;letter-spacing:.12em;color:#A1A1AA;margin-bottom:6px;', 'AQUASAFE · COMMAND HQ'));
    card.appendChild(el('div', 'font-size:20px;font-weight:600;margin-bottom:20px;', 'เข้าสู่ระบบศูนย์บัญชาการ'));

    var inputCss = 'width:100%;box-sizing:border-box;background:#09090B;border:1px solid #3F3F46;border-radius:8px;color:#FAFAFA;padding:10px 12px;font-size:14px;margin-bottom:12px;outline:none;';
    var phone = el('input', inputCss); phone.type = 'tel'; phone.placeholder = 'เบอร์โทรศัพท์'; phone.autocomplete = 'username'; phone.required = true;
    var pass = el('input', inputCss); pass.type = 'password'; pass.placeholder = 'รหัสผ่าน'; pass.autocomplete = 'current-password'; pass.required = true;
    var msg = el('div', 'min-height:18px;font-size:12px;color:#F87171;margin-bottom:10px;', message || ''); msg.setAttribute('data-msg', '1');
    var btn = el('button', 'width:100%;background:#FAFAFA;color:#09090B;border:0;border-radius:8px;padding:10px;font-size:14px;font-weight:600;cursor:pointer;', 'เข้าสู่ระบบ');
    btn.type = 'submit';
    card.appendChild(phone); card.appendChild(pass); card.appendChild(msg); card.appendChild(btn);
    wrap.appendChild(card);
    document.body.appendChild(wrap);
    phone.focus();

    card.addEventListener('submit', function (ev) {
      ev.preventDefault();
      btn.disabled = true; msg.textContent = '';
      window.fetch(API + '/auth/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone_number: phone.value.trim(), pin: pass.value }),
      }).then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
        .then(function (x) {
          if (!x.ok) throw new Error((x.d && x.d.error) || 'เข้าสู่ระบบไม่สำเร็จ');
          if (!x.d.user || COMMAND.indexOf(x.d.user.access_level) < 0) {
            del(sessionStorage, TOKEN_KEY);
            throw new Error('บัญชีนี้ไม่มีสิทธิ์เข้าหน้าศูนย์บัญชาการ');
          }
          location.reload();
        })
        .catch(function (e) { msg.textContent = e.message; btn.disabled = false; pass.value = ''; });
    });
  }

  function showSessionChip(user) {
    var chip = el('div', 'position:fixed;left:12px;bottom:12px;z-index:1000;background:#18181B;color:#E4E4E7;border-radius:999px;padding:6px 8px 6px 12px;font-size:11px;display:flex;gap:8px;align-items:center;box-shadow:0 2px 8px rgba(0,0,0,.25);font-family:Inter,"IBM Plex Sans Thai",sans-serif;');
    chip.appendChild(el('span', '', user.full_name));
    var out = el('button', 'background:#3F3F46;color:#FAFAFA;border:0;border-radius:999px;padding:3px 10px;font-size:11px;cursor:pointer;', 'ออกจากระบบ');
    out.addEventListener('click', function () { del(sessionStorage, TOKEN_KEY); location.reload(); });
    chip.appendChild(out);
    document.body.appendChild(chip);
  }

  if (MODE === 'hq') {
    var boot = function () {
      if (!get(sessionStorage, TOKEN_KEY)) { showLogin(''); return; }
      window.fetch(API + '/auth/me').then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
        if (!d || !d.user) return; // 401 จะถูกจัดการใน afterResponse แล้ว
        if (COMMAND.indexOf(d.user.access_level) < 0) { del(sessionStorage, TOKEN_KEY); showLogin('บัญชีนี้ไม่มีสิทธิ์เข้าหน้าศูนย์บัญชาการ'); return; }
        showSessionChip(d.user);
      }).catch(function () {});
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  }
})();
