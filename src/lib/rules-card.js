/* rules-card.js — 🛡️ 보안 규칙 도우미 (자체개발앱 공용, 2026-12-13)
 *
 * 관리자 화면에서
 *   ① 지금 Firebase 에 게시된 규칙이 최신인지 확인하고 (규칙 파일의 _rv/{버전} 만 읽히게 해 둠 → 읽히면 최신)
 *   ② [📋 규칙 복사] — 이 사이트의 database.rules.json 을 그대로 복사
 *   ③ [🔥 Firebase 규칙 열기] — 이 앱 프로젝트의 Realtime Database 규칙 화면으로 바로
 * 예전 규칙이면 화면 위에 띠를 띄운다(닫을 수 있음).
 *
 * 쓰는 법 (앱마다 한 번):
 *   RulesCard.mount({
 *     ver: 'r20261213a',                  // database.rules.json 의 "_rv": {"$v": {".read": "$v === 'r20261213a'"}} 와 같게
 *     projectId: 'my-project',            // Firebase 프로젝트 ID
 *     dbURL: 'https://…firebasedatabase.app',  // (선택) 인스턴스 이름을 주소에서 읽음
 *     get: (path) => Promise,             // (선택) 앱이 쓰는 읽기 함수. 없으면 REST 로 읽음
 *     card: element,                      // (선택) 카드를 넣을 자리. 없으면 띠만
 *     rulesUrl: 'database.rules.json'     // (선택)
 *   })
 * 규칙을 바꿀 때: database.rules.json 의 _rv 값과 앱의 ver 를 **함께** 올린다.
 */
(function () {
  var CSS = '.rc-band{position:sticky;top:0;z-index:9999;display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 14px;background:#fff4d6;border-bottom:2px solid #e0a106;color:#3d2a00;font:600 14px/1.4 system-ui,-apple-system,"Pretendard",sans-serif}' +
    '.rc-band b{font-weight:800}.rc-band .rc-sp{flex:1 1 160px}' +
    '.rc-btn{display:inline-flex;align-items:center;justify-content:center;min-height:40px;padding:6px 14px;border-radius:10px;border:1px solid rgba(0,0,0,.18);background:#fff;color:#222;font:700 14px system-ui,-apple-system,"Pretendard",sans-serif;text-decoration:none;cursor:pointer}' +
    '.rc-btn.rc-main{background:#1f6f4a;border-color:#1f6f4a;color:#fff}.rc-x{border:0;background:none;font-size:20px;line-height:1;cursor:pointer;color:#6b5200;padding:4px 8px}' +
    '.rc-card{border:1px solid rgba(0,0,0,.12);border-radius:14px;padding:16px;margin:12px 0;background:#fff;color:#1d2621;font:15px/1.55 system-ui,-apple-system,"Pretendard",sans-serif}' +
    '.rc-card h3{margin:0 0 6px;font-size:16px}.rc-row{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}' +
    '.rc-pill{display:inline-block;margin-left:6px;padding:2px 10px;border-radius:99px;font-size:12px;font-weight:800;background:#eee;color:#555;vertical-align:middle}' +
    '.rc-pill.ok{background:#e3f4e8;color:#15803d}.rc-pill.old{background:#fff1d6;color:#9a6200}.rc-hint{margin:6px 0 0;font-size:13px;color:#5b6658}.rc-hint ol{margin:6px 0 0 18px;padding:0}' +
    '@media (prefers-color-scheme:dark){.rc-card{background:#1f2227;color:#eee;border-color:#333}.rc-hint{color:#aab}.rc-btn{background:#2a2d33;color:#eee;border-color:#444}}';
  function css() { if (document.getElementById('rc-css')) return; var s = document.createElement('style'); s.id = 'rc-css'; s.textContent = CSS; document.head.appendChild(s); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function inst(o) {
    var m = String(o.dbURL || '').match(/^https:\/\/([^.]+)\./);
    return m ? m[1] : (o.projectId ? o.projectId + '-default-rtdb' : '');
  }
  function consoleUrl(o) {
    if (!o.projectId) return 'https://console.firebase.google.com/';
    return 'https://console.firebase.google.com/project/' + encodeURIComponent(o.projectId) + '/database/' + encodeURIComponent(inst(o)) + '/rules';
  }
  function toast(msg) {
    var t = document.createElement('div');
    t.textContent = msg;
    t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:10000;background:#1d2621;color:#fff;padding:10px 16px;border-radius:10px;font:600 14px system-ui,sans-serif;max-width:90vw;text-align:center';
    document.body.appendChild(t); setTimeout(function () { t.remove(); }, 4500);
  }
  /** 규칙 글 복사 (클립보드가 막힌 기기는 글 상자를 띄움) */
  function copyRules(o) {
    return fetch((o.rulesUrl || 'database.rules.json') + '?t=' + Date.now(), { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error(r.status); return r.text();
    }).then(function (txt) {
      JSON.parse(txt);
      return navigator.clipboard.writeText(txt).then(function () {
        toast('✅ 규칙을 복사했어요. [Firebase 규칙 열기] → 모두 지우고 붙여넣기 → [게시]');
      }, function () {
        var bg = document.createElement('div');
        bg.style.cssText = 'position:fixed;inset:0;z-index:10001;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:16px';
        bg.innerHTML = '<div class="rc-card" style="max-width:720px;width:100%"><h3>규칙 복사</h3><p class="rc-hint">아래 글을 모두 선택해서 복사해 주세요.</p><textarea readonly style="width:100%;height:50vh;font:12px ui-monospace,monospace">' + esc(txt) + '</textarea><div class="rc-row"><button class="rc-btn rc-main">닫기</button></div></div>';
        bg.querySelector('button').onclick = function () { bg.remove(); };
        document.body.appendChild(bg);
        var ta = bg.querySelector('textarea'); ta.focus(); ta.select();
      });
    }).catch(function (e) { toast('규칙 파일을 읽지 못했어요 (' + (e.message || e) + ')'); });
  }
  /** 게시된 규칙이 최신인가 → true / false / null(확인 못 함: 인터넷 등) */
  function check(o) {
    var path = '_rv/' + o.ver;
    var p = o.get ? Promise.resolve().then(function () { return o.get(path); })
      : fetch(String(o.dbURL || '').replace(/\/$/, '') + '/' + path + '.json').then(function (r) { if (r.status === 401 || r.status === 403) throw new Error('permission_denied'); if (!r.ok) throw new Error('net ' + r.status); return null; });
    return p.then(function () { return true; }, function (e) {
      return /permission|denied|401|403/i.test(String((e && (e.code || e.message)) || e)) ? false : null;
    });
  }
  function buttons(o) {
    return '<button type="button" class="rc-btn rc-main" data-rc="copy">📋 ① 규칙 복사</button>' +
      '<a class="rc-btn" target="_blank" rel="noopener" href="' + esc(consoleUrl(o)) + '">🔥 ② Firebase 규칙 열기 ↗</a>';
  }
  function bindBtns(root, o) {
    root.querySelectorAll('[data-rc="copy"]').forEach(function (b) { b.onclick = function () { copyRules(o); }; });
  }
  function band(o) {
    if (document.getElementById('rc-band')) return;
    try { if (sessionStorage.getItem('rc_hide_' + o.ver)) return; } catch (e) {}
    var d = document.createElement('div');
    d.id = 'rc-band'; d.className = 'rc-band';
    d.innerHTML = '<span class="rc-sp">⚠️ <b>보안 규칙이 바뀌었어요.</b> Firebase 에 새 규칙을 게시해야 새 기능이 저장돼요.</span>' + buttons(o) +
      '<button type="button" class="rc-x" aria-label="닫기" title="이번엔 닫기">×</button>';
    d.querySelector('.rc-x').onclick = function () { d.remove(); try { sessionStorage.setItem('rc_hide_' + o.ver, '1'); } catch (e) {} };
    bindBtns(d, o);
    document.body.insertBefore(d, document.body.firstChild);
  }
  function cardHtml(o) {
    return '<div class="rc-card" data-rc-card><h3>🛡️ 보안 규칙 <span class="rc-pill" data-rc-pill>확인 중…</span></h3>' +
      '<div class="rc-hint">앱을 고치면서 규칙이 바뀌면 Firebase 에 다시 게시해야 해요(앱이 직접 게시할 수는 없어요).' +
      '<ol><li>[📋 ① 규칙 복사]</li><li>[🔥 ② Firebase 규칙 열기] → 규칙 칸의 글을 <b>모두 지우고</b> 붙여넣기</li><li>오른쪽 위 <b>[게시]</b> → 이 화면 새로고침</li></ol></div>' +
      '<div class="rc-row">' + buttons(o) + '<button type="button" class="rc-btn" data-rc="again">🔄 다시 확인</button></div>' +
      '<p class="rc-hint">규칙 버전 ' + esc(o.ver) + '</p></div>';
  }
  function mount(o) {
    css();
    var card = o.card || null;
    if (card) { card.innerHTML = cardHtml(o); bindBtns(card, o); }
    function run() {
      var pill = card && card.querySelector('[data-rc-pill]');
      if (pill) { pill.textContent = '확인 중…'; pill.className = 'rc-pill'; }
      return check(o).then(function (ok) {
        if (pill) { pill.textContent = ok ? '✅ 최신 규칙' : ok === false ? '⚠️ 다시 게시 필요' : '확인 못 함'; pill.className = 'rc-pill' + (ok ? ' ok' : ok === false ? ' old' : ''); }
        if (ok === false && o.band !== false) band(o);
        if (ok) { var b = document.getElementById('rc-band'); if (b) b.remove(); }
        return ok;
      });
    }
    if (card) { var a = card.querySelector('[data-rc="again"]'); if (a) a.onclick = run; }
    return run();
  }
  window.RulesCard = { mount: mount, check: check, copyRules: copyRules, consoleUrl: consoleUrl };
})();
