/* 🆕 학급살이 되돌아보기 — 학생 화면 (월말 설문)
 * - 이름 고르기 없음(로그인으로 앎), 친구 고르기에서 나는 빠짐, "없음"을 고르면 이유 쓰기는 안 해도 됨
 * - 제출하면 고칠 수 없음 → 마지막에 한 번 더 확인. 쓰는 중엔 기기에 자동 저장
 * - 응답은 선생님만 본다 (보안 규칙)
 * - 친구 고르기 문항마다 '없음·잘 모르겠음' 단추 · 2-4 는 고른 친구마다 어느 쪽인지(어색·불편 / 더 친해지고 싶음) 골라야 다음으로 (2026-12-12) */
import { useState, useEffect, useMemo } from 'react';
import { LIKERT, NONE, KINDS, KIND_PICK, WHY_HINT, noneOf, hasKinds, hasWhy, qText, blockTitle, monthLabel } from '../lib/surveyTemplate.js';
import { askConfirm } from '../lib/ask';

function store(key, val) {
  try {
    if (val === undefined) { const r = localStorage.getItem(key); return r ? JSON.parse(r) : null; }
    if (val === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(val));
  } catch (e) {}
  return null;
}

function PickGrid({ roster, value, onChange, noneLabel }) {
  const v = value || [];
  const toggle = (id) => {
    if (id === NONE) return onChange(v.indexOf(NONE) >= 0 ? [] : [NONE]);
    const base = v.filter((x) => x !== NONE);
    onChange(base.indexOf(id) >= 0 ? base.filter((x) => x !== id) : base.concat([id]));
  };
  return (
    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
      {roster.map((r) => {
        const on = v.indexOf(r.id) >= 0;
        return <button key={r.id} type="button" onClick={() => toggle(r.id)} className={`py-3 rounded-xl font-bold border-2 transition-all ${on ? 'bg-indigo-500 text-white border-indigo-500 shadow-md' : 'bg-white text-gray-700 border-gray-200 hover:border-indigo-300'}`}>{r.name}</button>;
      })}
      {noneLabel && (
        <button type="button" onClick={() => toggle(NONE)} className={`col-span-3 sm:col-span-2 py-3 rounded-xl font-bold border-2 ${v.indexOf(NONE) >= 0 ? 'bg-gray-700 text-white border-gray-700' : 'bg-white text-gray-500 border-dashed border-gray-300'}`}>{noneLabel}</button>
      )}
    </div>
  );
}

/** 2-4: 고른 친구마다 '어색·불편' 인지 '더 친해지고 싶음' 인지(단추 둘 중 하나) + 그 친구를 고른 이유(2-5 를 친구별로 — 2026-12-12) */
function KindRows({ ids, nameOf, value, onChange, why, onWhy, whyLabel, kinds }) {   // kinds = false 면 단추 없이 이유만(6-1)
  const v = value || {}, w = why || {};
  if (!ids.length) return null;
  return (
    <div className="mt-3 space-y-2" data-kinds>
      <p className="text-sm font-bold text-gray-600">{kinds ? '고른 친구마다 어느 쪽인지 누르고, 이유를 써 줘.' : '고른 친구마다 따로 써 줘.'}</p>
      {ids.map((id) => (
        <div key={id} className="p-3 rounded-xl bg-gray-50 space-y-2" data-kind-row={id}>
          <b className="block">{nameOf(id)}</b>
          {kinds && <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {KIND_PICK.map((k) => (
              <button key={k} type="button" aria-pressed={v[id] === k} onClick={() => onChange(Object.assign({}, v, { [id]: k }))}
                className={`px-3 py-3 rounded-xl border-2 text-sm font-bold text-left ${v[id] === k ? 'bg-indigo-500 text-white border-indigo-500' : 'bg-white text-gray-700 border-gray-200 hover:border-indigo-300'}`}>{KINDS[k].icon} {KINDS[k].label}</button>
            ))}
          </div>}
          {kinds && <p className="text-sm font-bold text-gray-700" data-why-label>{KINDS[v[id]] ? KINDS[v[id]].why : '이유'}{!KINDS[v[id]] && <span className="font-normal text-gray-500"> — 먼저 위에서 어느 쪽인지 골라 줘</span>}</p>}
          <textarea value={w[id] || ''} onChange={(e) => onWhy(Object.assign({}, w, { [id]: e.target.value }))} aria-label={nameOf(id) + (kinds && KINDS[v[id]] ? ' ' + KINDS[v[id]].why : ' 이유')}
            placeholder={kinds ? (KINDS[v[id]] ? KINDS[v[id]].hint : '불편한 이유나 친해지고 싶은 이유를 써 줘') : nameOf(id) + '에게 ' + (whyLabel || '')}
            className="w-full p-3 rounded-xl border-2 border-gray-200 bg-white focus:outline-none focus:ring-4 focus:ring-indigo-100 min-h-[4.5rem] text-base leading-relaxed" />
        </div>
      ))}
    </div>
  );
}

function SurveyForm({ userId, survey, callAPI, th, onDone, onBack }) {
  const key = 'ms_survey_' + userId + '_' + survey.month;
  const saved = useMemo(() => store(key), []);
  const [step, setStep] = useState((saved && saved.step) || 0);
  const [ans, setAns] = useState((saved && saved.ans) || {});
  const [roster, setRoster] = useState([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const self = survey.self || [];
  const blocks = survey.blocks || [];
  const total = blocks.length + 3;   // 안내 + 자기평가 + 블록들 + 확인

  useEffect(() => { callAPI('getRoster', {}).then((r) => { if (r) setRoster(r.filter((x) => x.id !== userId)); }); }, []);
  useEffect(() => { store(key, { step, ans }); }, [step, ans]);
  useEffect(() => { window.scrollTo(0, 0); setErr(''); }, [step]);

  const nameOf = (id) => (roster.find((r) => r.id === id) || {}).name || '';
  const set = (k, v) => setAns((a) => Object.assign({}, a, { [k]: v }));
  const itemOf = (id) => blocks.flatMap((b) => b.items).find((x) => x.id === id);
  const perFriend = (item) => item.type === 'text' && !!item.of && hasWhy(itemOf(item.of));   // 이 글 문항은 위 고르기에서 친구마다 쓴다(2-5, 6-2)
  const needText = (item) => {
    if (!item.of) return true;
    const p = ans[item.of] || [];
    return p.length > 0 && p.indexOf(NONE) < 0;
  };
  const checkStep = () => {
    if (step === 1) {
      const miss = self.findIndex((_, i) => !(ans.self && ans.self[i]));
      if (miss >= 0) return (miss + 1) + '번 문항에 답해 줘.';
    }
    if (step >= 2 && step < total - 1) {
      for (const it of blocks[step - 2].items) {
        if (it.type === 'pick' && !(ans[it.id] && ans[it.id].length)) return it.text.split('.')[0] + '번에서 친구를 골라 줘 (없으면 "' + noneOf(it) + '").';
        if (hasWhy(it)) {
          const k = ans[it.id + 'k'] || {}, r = ans[it.id + 'r'] || {}, picked = ans[it.id].filter((id) => id !== NONE);
          const miss = hasKinds(it) && picked.find((id) => KIND_PICK.indexOf(k[id]) < 0); if (miss) return it.text.split('.')[0] + '번에서 ' + nameOf(miss) + ' 옆의 단추를 하나 골라 줘.';
          const noWhy = picked.find((id) => String(r[id] || '').trim().length < 5); if (noWhy) return it.text.split('.')[0] + '번에서 ' + nameOf(noWhy) + ' 칸' + (hasKinds(it) ? '에 ' + KINDS[k[noWhy]].why + '를' : '을') + ' 조금 더 자세히 써 줘.';
        }
        if (perFriend(it)) continue;
        if (it.type === 'text' && needText(it) && String(ans[it.id] || '').trim().length < 5) return it.text.split('.')[0] + '번을 조금 더 자세히 써 줘.';
      }
    }
    return '';
  };
  const next = () => { const e = checkStep(); if (e) return setErr(e); setStep(step + 1); };
  const submit = async () => {
    if (busy) return;
    if (!await askConfirm('제출하면 다시 고칠 수 없어. 이대로 낼까?')) return;
    setBusy(true);
    const out = { self: self.map((_, i) => Number((ans.self || [])[i]) || 0) };
    blocks.forEach((b) => b.items.forEach((it) => {
      if (it.type === 'pick') {
        out[it.id] = ans[it.id] || [];
        if (hasWhy(it)) {   // 고른 친구 것만 남김: 어느 쪽인지(k, 2-4 만) + 이유(r)
          const k = {}, r = {};
          out[it.id].forEach((id) => { if (id === NONE) return; if (KIND_PICK.indexOf((ans[it.id + 'k'] || {})[id]) >= 0) k[id] = ans[it.id + 'k'][id]; const t = String((ans[it.id + 'r'] || {})[id] || '').trim().slice(0, 1000); if (t) r[id] = t; });
          if (hasKinds(it)) out[it.id + 'k'] = k;
          out[it.id + 'r'] = r;
        }
      }
      else if (perFriend(it)) { const r = ans[it.of + 'r'] || {}; out[it.id] = (ans[it.of] || []).filter((id) => id !== NONE && String(r[id] || '').trim()).map((id) => nameOf(id) + (KINDS[(ans[it.of + 'k'] || {})[id]] ? '(' + KINDS[ans[it.of + 'k'][id]].short + ')' : '') + ': ' + String(r[id]).trim()).join('\n').slice(0, 3000); }   // 예전 화면·백업과 맞게 한 덩어리 글로도 남김
      else out[it.id] = needText(it) ? String(ans[it.id] || '').trim().slice(0, 3000) : '';
    }));
    const res = await callAPI('submitSurvey', { userId, month: survey.month, answers: out });
    setBusy(false);
    if (res) { store(key, null); onDone(); }
  };

  return (
    <div className="animate-fade-in-up max-w-3xl mx-auto">
      <button onClick={onBack} className="text-gray-500 font-bold mb-4 hover:underline">← 메뉴로 (쓰던 건 저장돼)</button>
      <div className="p-4 sm:p-6 md:p-8 rounded-3xl shadow-xl bg-white border-t-8 border-indigo-300">
        <div className="flex items-center justify-between gap-3 mb-2 flex-wrap">
          <h2 className="text-2xl font-bold">📋 {monthLabel(survey.month)} {survey.title || '학급살이 되돌아보기'}</h2>
          <span className="text-sm font-bold text-gray-400">{step + 1} / {total}</span>
        </div>
        <div className="h-2 bg-gray-100 rounded-full mb-6 overflow-hidden"><div className="h-full bg-indigo-400 transition-all" style={{ width: ((step + 1) / total * 100) + '%' }}></div></div>

        {step === 0 && (
          <div className="space-y-4">
            <p className="whitespace-pre-wrap leading-relaxed text-gray-800 bg-indigo-50 p-5 rounded-2xl">{survey.intro}</p>
            <ul className="text-sm text-gray-600 space-y-1 bg-gray-50 p-4 rounded-xl">
              <li>🔒 이 설문은 <b>선생님만</b> 봐요. 친구들에게 보여 주지 않아요.</li>
              <li>🤝 친구를 고르는 질문은 <b>내가 보고 느낀 대로</b> 솔직하게 답해 줘. 선생님은 이것만 보고 판단하지 않고 꼭 직접 살펴봐요.</li>
              <li>✋ 한 번 제출하면 <b>고칠 수 없어요.</b> 천천히 생각하며 써 줘.</li>
            </ul>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <h3 className="text-xl font-bold">나 자신 돌아보기 (자기평가)</h3>
            <p className="text-gray-500 text-sm">이번 달 나의 학급에서의 생활 모습을 되돌아보고 스스로 평가해 봐요.</p>
            {self.map((q, i) => (
              <div key={i} className="p-4 rounded-2xl border-2 border-gray-100">
                <p className="font-bold text-gray-800 mb-3">{i + 1}. {q}</p>
                <div className="grid grid-cols-5 gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => {
                    const on = ans.self && ans.self[i] === n;
                    return <button key={n} type="button" onClick={() => { const a = (ans.self || []).slice(); a[i] = n; set('self', a); }} className={`py-2 rounded-xl border-2 font-bold flex flex-col items-center ${on ? 'bg-indigo-500 text-white border-indigo-500' : 'bg-white border-gray-200 text-gray-600'}`}><span className="text-lg">{n}</span><span className="text-[10px] leading-tight">{LIKERT[n - 1]}</span></button>;
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {step >= 2 && step < total - 1 && (
          <div className="space-y-6">
            <h3 className="text-xl font-bold">{blockTitle(blocks[step - 2])}</h3>
            {blocks[step - 2].items.filter((it) => !perFriend(it)).map((it) => (
              <div key={it.id}>
                <p className="font-bold text-gray-800 mb-3 leading-relaxed">{qText(it)}</p>
                {it.type === 'pick'
                  ? <><PickGrid roster={roster} value={ans[it.id]} onChange={(v) => set(it.id, v)} noneLabel={noneOf(it)} />
                      {hasWhy(it) && <KindRows kinds={hasKinds(it)} whyLabel={WHY_HINT[it.id] || ''} ids={(ans[it.id] || []).filter((id) => id !== NONE)} nameOf={nameOf} value={ans[it.id + 'k']} onChange={(v) => set(it.id + 'k', v)} why={ans[it.id + 'r']} onWhy={(v) => set(it.id + 'r', v)} />}</>
                  : needText(it)
                    ? <textarea value={ans[it.id] || ''} onChange={(e) => set(it.id, e.target.value)} placeholder="보거나 겪은 일을 자세히 써 줘" className="w-full p-4 rounded-xl border-2 border-gray-200 focus:outline-none focus:ring-4 focus:ring-indigo-100 min-h-[8rem] text-base leading-relaxed" />
                    : <p className="text-sm text-gray-400 bg-gray-50 rounded-xl p-3">위에서 "없음"을 골라서 이 질문은 건너뛰어도 돼.</p>}
              </div>
            ))}
          </div>
        )}

        {step === total - 1 && (
          <div className="space-y-4">
            <h3 className="text-xl font-bold">마지막으로 확인해 줘</h3>
            <p className="text-gray-600">제출하면 고칠 수 없어. 고칠 곳이 있으면 "이전"을 눌러 돌아가.</p>
            <div className="text-sm bg-gray-50 rounded-2xl p-4 space-y-2">
              <p>자기평가 평균: <b>{(self.reduce((s, _, i) => s + (Number((ans.self || [])[i]) || 0), 0) / (self.length || 1)).toFixed(1)}</b> / 5</p>
              {blocks.map((b) => b.items.filter((it) => it.type === 'pick').map((it) => (
                <p key={it.id}><span className="text-gray-500">{it.text.split('.')[0]}.</span> {(ans[it.id] || []).map((id) => (id === NONE ? noneOf(it) : nameOf(id) + (hasKinds(it) && KINDS[(ans[it.id + 'k'] || {})[id]] ? ' (' + KINDS[ans[it.id + 'k'][id]].short + ')' : ''))).join(', ') || '-'}</p>
              )))}
            </div>
          </div>
        )}

        {err && <p className="mt-4 text-sm font-bold text-red-500 bg-red-50 px-3 py-2 rounded-lg">{err}</p>}
        <div className="mt-8 flex justify-between gap-3">
          <button type="button" disabled={step === 0} onClick={() => setStep(step - 1)} className="px-6 py-3 rounded-xl font-bold bg-gray-100 text-gray-600 disabled:opacity-30">← 이전</button>
          {step < total - 1
            ? <button type="button" onClick={next} className={`px-8 py-3 rounded-xl font-bold text-white ${th.primary} ${th.primaryHover}`}>{step === 0 ? '시작하기' : '다음 →'}</button>
            : <button type="button" disabled={busy} onClick={submit} className="px-8 py-3 rounded-xl font-bold text-white bg-green-500 hover:bg-green-600">{busy ? '내는 중...' : '✅ 제출하기'}</button>}
        </div>
      </div>
    </div>
  );
}

export { SurveyForm };
