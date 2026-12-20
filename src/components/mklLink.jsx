/* 💰 MKL 연결 — 머리줄 단추(잔액 / 연결하기) + 체크보드 이름·비밀번호로 이 기기를 연결하는 창 */
import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { onMkl, hubRoster, hubHasPin, hubDeviceSid, linkHub, isEasyPin, testHubCode } from '../lib/mkl.js';
import { MKL_HUB_DEFAULT, MKL_REWARDS } from '../lib/constants.js';
import { askConfirm } from '../lib/ask';

export function MklChip({ studentName, alertMsg }) {
  const [st, setSt] = useState({ status: 'off' });
  const [open, setOpen] = useState(false);
  useEffect(() => onMkl(setSt), []);
  if (st.status === 'ok') {
    return (
      <button type="button" onClick={() => alertMsg(`💰 내 MKL ${st.balance} · 오늘 마음 쑥쑥 ${st.today}/${st.cap}\n상점은 우리반 체크보드 💰 MKL 탭에서!`)}
        className="flex items-center gap-1 text-sm font-bold bg-white px-3 py-2 rounded-xl shadow-md border border-emerald-200 text-emerald-700 whitespace-nowrap">
        💰 {st.balance}
      </button>
    );
  }
  if (st.status !== 'need') return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}
        className="flex items-center gap-1 text-xs sm:text-sm font-bold bg-amber-50 px-3 py-2 rounded-xl shadow-md border border-amber-300 text-amber-800 whitespace-nowrap animate-pulse">
        💰 MKL 연결
      </button>
      {open && <MklLinkModal studentName={studentName} onClose={() => setOpen(false)} alertMsg={alertMsg} />}
    </>
  );
}

function MklLinkModal({ studentName, onClose, alertMsg }) {
  const [list, setList] = useState(null);
  const [sel, setSel] = useState('');
  const [step, setStep] = useState('pick');   // pick → pin | new1 → new2
  const [pin, setPin] = useState('');
  const [pin1, setPin1] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const [ro, dev] = await Promise.all([hubRoster().catch(() => []), hubDeviceSid().catch(() => null)]);
      setList(ro);
      const byName = ro.find((x) => x.name === studentName);
      setSel((dev && ro.some((x) => x.sid === dev) ? dev : '') || (byName ? byName.sid : ''));
    })();
  }, []);

  const me = (list || []).find((x) => x.sid === sel);
  const next = async () => {
    if (!sel) return setMsg('내 이름을 골라 주세요.');
    setBusy(true);
    const has = await hubHasPin(sel);
    setBusy(false); setPin(''); setMsg('');
    setStep(has ? 'pin' : 'new1');
  };
  const submit = async () => {
    if (!/^\d{4}$/.test(pin)) return setMsg('숫자 4자리를 넣어 주세요.');
    if (step === 'new1') {
      if (isEasyPin(pin)) { setPin(''); return setMsg('1111, 1234처럼 쉬운 숫자는 안 돼요.'); }
      setPin1(pin); setPin(''); setMsg(''); return setStep('new2');
    }
    if (step === 'new2' && pin !== pin1) { setPin(''); setStep('new1'); return setMsg('처음과 달라요. 다시 정해요.'); }
    setBusy(true);
    const r = await linkHub(sel, pin, step === 'new2');
    setBusy(false);
    if (!r.ok) { setPin(''); if (step === 'new2') setStep('pin'); return setMsg(r.msg); }
    alertMsg('💰 MKL이 연결됐어요! 이제 마음 쑥쑥 활동으로 MKL을 모아요.', null, true);
    onClose();
  };

  const title = step === 'pick' ? '체크보드에서 내 이름을 골라요' : step === 'pin' ? '체크보드 비밀번호 4자리' : step === 'new1' ? '처음이에요! 체크보드 비밀번호 4자리를 정해요' : '한 번 더 똑같이 넣어 주세요';
  // 머리줄(header)은 backdrop-blur 때문에 fixed 창을 자기 안에 가둔다 → body 에 직접 그린다(portal)
  return createPortal(
    <div className="fixed inset-0 z-[99999] bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md p-6 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-between items-center mb-2">
          <h3 className="text-lg font-bold">💰 MKL 연결</h3>
          <button type="button" onClick={onClose} className="text-gray-400 font-bold text-xl">✕</button>
        </div>
        <p className="text-sm text-gray-500 mb-4">우리반 체크보드와 이 기기를 한 번 연결하면, 감정·어휘·독해·글쓰기를 마칠 때 MKL이 쌓여요.</p>
        <p className="font-bold mb-3">{title}</p>
        {list === null && <p className="text-gray-400 font-bold animate-pulse">명단을 불러오는 중…</p>}
        {list && step === 'pick' && (
          <div className="grid grid-cols-3 gap-2 max-h-[45vh] overflow-y-auto mb-4">
            {list.map((x) => (
              <button key={x.sid} type="button" onClick={() => setSel(x.sid)}
                className={`p-2 rounded-xl border-2 text-sm font-bold ${sel === x.sid ? 'border-emerald-500 bg-emerald-50' : 'border-gray-200 bg-white'}`}>
                <span className="text-gray-400 mr-1">{x.no}</span>{x.name}
              </button>
            ))}
          </div>
        )}
        {step !== 'pick' && (
          <div className="mb-4">
            <p className="text-sm text-gray-500 mb-2">{me ? `${me.no}번 ${me.name}` : ''}</p>
            <input type="password" inputMode="numeric" maxLength={4} value={pin} autoFocus
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))} onKeyDown={(e) => e.key === 'Enter' && submit()}
              className="w-full text-center text-2xl tracking-[0.5em] p-3 rounded-xl border-2 border-gray-200 font-bold" placeholder="••••" />
          </div>
        )}
        {msg && <p className="text-sm font-bold text-rose-500 mb-3">{msg}</p>}
        <div className="flex gap-2">
          {step !== 'pick' && <button type="button" onClick={() => { setStep('pick'); setPin(''); setMsg(''); }} className="flex-1 p-3 rounded-xl bg-gray-100 font-bold">← 이름 다시</button>}
          <button type="button" disabled={busy || !list} onClick={step === 'pick' ? next : submit}
            className="flex-1 p-3 rounded-xl bg-emerald-500 text-white font-bold disabled:opacity-50">{busy ? '확인 중…' : step === 'pick' ? '다음' : '연결하기'}</button>
        </div>
      </div>
    </div>,
    document.body
  );
}

/* 선생님 설정: 체크보드(MKL 허브) 연결 코드 — years/{y}/config/mklHub */
export function MklSetting({ callAPI, alertMsg }) {
  const [cfg, setCfg] = useState(null);
  const [code, setCode] = useState('');
  const [state, setState] = useState('');
  const [links, setLinks] = useState([]);
  const loadLinks = () => callAPI('getMklLinks').then((l) => l && setLinks(l));
  useEffect(() => { loadLinks(); }, []);
  useEffect(() => { callAPI('getConfig').then((c) => { if (c) { setCfg(c); setCode(c.mklHub || MKL_HUB_DEFAULT); if (c.mklHub) testHubCode(c.mklHub).then(setState); } }); }, []);
  if (!cfg) return null;
  const save = async (v) => {
    if (v) {
      setState('확인 중…');
      const m = await testHubCode(v);
      setState(m);
      if (m.startsWith('❌')) return;
    }
    const r = await callAPI('saveConfig', { mklHub: v || null });
    if (r) { setCfg(r); if (!v) setState(''); alertMsg(v ? '체크보드(MKL)와 연결했어요' : 'MKL 연결을 껐어요'); }
  };
  return (
    <div className="p-5 rounded-2xl bg-amber-50 border border-amber-200 mb-8">
      <p className="font-bold text-amber-900 mb-2">💰 MKL 학급 은행 연결 (우리반 체크보드)</p>
      <div className="flex gap-2 flex-wrap">
        <input value={code} onChange={(e) => setCode(e.target.value.trim())} className="flex-1 min-w-[240px] p-2 rounded-lg border-2 border-amber-200 font-mono text-sm" placeholder="체크보드 연결 코드 (apiKey.projectId.region)" />
        <button type="button" onClick={() => save(code)} className="px-4 py-2 rounded-lg bg-amber-500 text-white font-bold">연결 저장</button>
        {cfg.mklHub && <button type="button" onClick={() => save('')} className="px-4 py-2 rounded-lg bg-white border-2 border-amber-200 font-bold">끄기</button>}
      </div>
      <p className="text-sm mt-2 font-bold text-amber-900">{cfg.mklHub ? '🟢 연결됨' : '⚪ 꺼짐'} {state && `— ${state}`}</p>
      {links.length > 0 && (
        <details className="mt-3">
          <summary className="text-sm font-bold text-amber-900 cursor-pointer">연결한 학생 {links.length}명 보기</summary>
          <div className="flex flex-wrap gap-2 mt-2">
            {links.map((l) => (
              <span key={l.sid} className="text-xs bg-white border border-amber-200 rounded-lg px-2 py-1 font-bold">
                {l.name} ↔ 체크보드 {String(l.hub).replace(/^s0?/, '')}번
                <button type="button" className="ml-2 text-rose-500" onClick={async () => { if (!await askConfirm(`${l.name}의 MKL 연결을 풀까요? (학생이 다시 연결해야 해요)`)) return; await callAPI('clearMklLink', { sid: l.sid }); loadLinks(); }}>풀기</button>
              </span>
            ))}
          </div>
        </details>
      )}
      <p className="text-xs text-amber-800 mt-2">학생은 머리줄의 "💰 MKL 연결"을 눌러 체크보드 이름·비밀번호로 한 번 연결해요. 감정 {MKL_REWARDS.mood} · 어휘 {MKL_REWARDS.vocab} · 독해 {MKL_REWARDS.reading} · 글 제출 {MKL_REWARDS.writing} MKL (하루 상한은 체크보드 💰 MKL → 앱 상한 '마음 쑥쑥'). 감정·글 내용은 체크보드로 보내지 않고, 적립 기록(활동 이름)만 남아요.</p>
    </div>
  );
}
