/* 앱 안 확인창 — 브라우저 기본 confirm() 대신 쓴다.
   아이패드 사파리의 기본 창은 위에 사이트 주소가 같이 떠서 학생이 놀라기 쉽다.
   사용: if (!(await askConfirm('지울까요?'))) return;   → true(확인) / false(취소) */
export function askConfirm(message, okLabel = '확인') {
  return new Promise((resolve) => {
    const back = document.createElement('div');
    back.setAttribute('role', 'dialog');
    back.setAttribute('aria-modal', 'true');
    back.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(17,24,39,.45);display:flex;align-items:center;justify-content:center;padding:20px;';
    const box = document.createElement('div');
    box.style.cssText = 'background:#fff;border-radius:20px;max-width:420px;width:100%;padding:24px 20px 16px;box-shadow:0 20px 50px rgba(0,0,0,.25);font-family:inherit;';
    const p = document.createElement('p');
    p.textContent = message;
    p.style.cssText = 'margin:0 0 20px;font-size:17px;line-height:1.6;color:#1f2937;white-space:pre-line;word-break:keep-all;';
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:10px;';
    const mk = (label, primary) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.style.cssText = 'flex:1;min-height:48px;border-radius:14px;font-size:17px;font-weight:700;border:0;cursor:pointer;' +
        (primary ? 'background:#0f766e;color:#fff;' : 'background:#f3f4f6;color:#374151;');
      return b;
    };
    const no = mk('취소', false);
    const yes = mk(okLabel, true);
    const done = (v) => { document.removeEventListener('keydown', onKey); back.remove(); resolve(v); };
    const onKey = (e) => { if (e.key === 'Escape') done(false); };
    no.onclick = () => done(false);
    yes.onclick = () => done(true);
    back.onclick = (e) => { if (e.target === back) done(false); };
    document.addEventListener('keydown', onKey);
    row.append(no, yes);
    box.append(p, row);
    back.append(box);
    document.body.append(back);
    yes.focus();
  });
}
