/* 마음 쑥쑥 글쓰기 — 원본 index.html에서 옮김 */
import { useState, useEffect, useRef, useMemo } from 'react';
import { runAction } from '../lib/api.js';
import { hubForLogin, hubLoginProof } from '../lib/mkl.js';
import { THEMES, WRITING_TYPES, MOOD_CATEGORIES, CATEGORY_STYLES, INTENSITY_LABELS, fmtDate, parseYMD, addDays, formatDateTime } from '../lib/constants.js';

// 🆕 선생님이 비밀번호를 초기화했을 때, 로그인 직후 반드시 거쳐야 하는 새 비밀번호 설정 화면
function ForcePasswordChange({ userId, callAPI, th, onDone }) {
  const [pw1, setPw1] = useState('');
  const [pw2, setPw2] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (pw1.trim().length < 4) return setError('비밀번호는 4자 이상으로 만들어줘.');
    if (pw1 !== pw2) return setError('두 비밀번호가 서로 달라. 다시 확인해줘.');
    if (pw1.trim() === '1234') return setError('기본 비밀번호(1234) 말고 새로운 비밀번호로 바꿔줘.');
    if (isSubmitting) return;
    setIsSubmitting(true);
    const res = await callAPI('changeStudentPassword', { userId, newPw: pw1.trim() });
    setIsSubmitting(false);
    if (res) onDone();
  };

  return (
    <div className={`max-w-md mx-auto mt-10 p-8 rounded-3xl shadow-xl ${th.card}`}>
      <h2 className="text-2xl font-bold mb-2">🔒 새 비밀번호를 만들어줘</h2>
      <p className="text-gray-500 mb-6">선생님이 비밀번호를 초기화했어. 계속하려면 새로운 비밀번호를 먼저 만들어야 해.</p>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <input type="password" placeholder="새 비밀번호" className={`p-4 rounded-xl border-2 ${th.border} focus:outline-none`} value={pw1} onChange={e => setPw1(e.target.value)} required />
        <input type="password" placeholder="새 비밀번호 확인" className={`p-4 rounded-xl border-2 ${th.border} focus:outline-none`} value={pw2} onChange={e => setPw2(e.target.value)} required />
        {error && <p className="text-sm text-red-500 font-bold bg-red-50 px-3 py-2 rounded-lg">{error}</p>}
        <button disabled={isSubmitting} type="submit" className={`mt-2 p-4 rounded-xl text-white font-bold text-lg shadow-md transition-colors ${isSubmitting ? 'bg-gray-400 cursor-not-allowed' : `${th.primary} ${th.primaryHover}`}`}>
          {isSubmitting ? '변경 중...' : '비밀번호 바꾸고 시작하기'}
        </button>
      </form>
    </div>
  );
}

// 🔢 체크보드 비밀번호로 로그인 — 아이디로 한 번 들어와 💰 MKL 연결을 해 둔 학생은 다음부터 '이름 + 4자리'로 들어온다
const LS = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };

function HubLogin({ code, onHubAuth, onBack, th }) {
  const [list, setList] = useState(null);      // null = 불러오는 중, [] = 못 불러옴
  const [sel, setSel] = useState('');
  const [pin, setPin] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const pinRef = useRef(null);

  useEffect(() => {
    let alive = true;
    hubForLogin(code).then(({ roster, dev }) => {
      if (!alive) return;
      setList(roster);
      const last = LS('ms_hub_last');
      const pre = [dev, last].find((v) => v && roster.some((x) => x.sid === v));
      if (pre) setSel(pre);
    }).catch(() => { if (alive) { setList([]); setMsg('체크보드에 연결하지 못했어요. 아이디로 들어와 주세요.'); } });
    return () => { alive = false; };
  }, [code]);
  useEffect(() => { if (sel && pinRef.current) pinRef.current.focus(); }, [sel]);

  const me = (list || []).find((x) => x.sid === sel);
  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (!/^[0-9]{4}$/.test(pin)) return setMsg('숫자 4자리를 넣어 주세요.');
    setBusy(true); setMsg('');
    const r = await hubLoginProof(sel, pin).catch(() => ({ ok: false, msg: '체크보드에 연결하지 못했어요.' }));
    if (!r.ok) { setBusy(false); setPin(''); return setMsg(r.msg); }
    const err = await onHubAuth(sel, r.idToken, pin);
    setBusy(false);
    if (err) { setPin(''); return setMsg(err); }
    LS('ms_login_mode', 'pin'); LS('ms_hub_last', sel);
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-center font-bold text-gray-600">{me ? '체크보드 비밀번호 4자리를 넣어요' : '체크보드에서 쓰는 내 이름을 골라요'}</p>
      {list === null && <p className="text-center text-gray-400 py-6">명단을 불러오는 중…</p>}
      {list && list.length > 0 && !me && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-80 overflow-y-auto">
          {list.map((x) => (
            <button key={x.sid} type="button" onClick={() => { setSel(x.sid); setPin(''); setMsg(''); }}
              className={`flex items-center gap-2 p-3 rounded-xl border-2 ${th.border} bg-white font-bold text-left`}>
              <span className="inline-flex items-center justify-center min-w-[28px] h-7 rounded-lg bg-gray-100 text-sm">{x.no}</span>{x.name}
            </button>
          ))}
        </div>
      )}
      {me && (
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="flex items-center justify-between bg-gray-50 rounded-xl px-4 py-3">
            <span className="font-bold text-lg">{me.no}번 {me.name}</span>
            <button type="button" onClick={() => { setSel(''); setPin(''); setMsg(''); }} className="text-sm text-gray-500 underline">다른 이름</button>
          </div>
          <input ref={pinRef} type="password" inputMode="numeric" pattern="[0-9]*" maxLength={4} autoComplete="off" placeholder="••••"
            className={`w-full p-4 rounded-xl border-2 ${th.border} focus:outline-none text-center text-3xl tracking-[0.5em]`}
            value={pin} onChange={(e) => setPin(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))} />
          <button disabled={busy} type="submit" className={`p-4 rounded-xl text-white font-bold text-lg shadow-md transition-colors ${busy ? 'bg-gray-400 cursor-not-allowed' : `${th.primary} ${th.primaryHover}`}`}>
            {busy ? '확인하는 중…' : '들어가기'}
          </button>
        </form>
      )}
      {msg && <p className="text-sm text-red-500 font-bold bg-red-50 px-3 py-2 rounded-lg whitespace-pre-line">{msg}</p>}
      <p className="text-center text-gray-500 text-sm">처음이거나 MKL 연결을 아직 안 했다면{' '}
        <button type="button" onClick={onBack} className={`font-bold underline ${th.accent}`}>아이디로 들어가기</button></p>
    </div>
  );
}

function LoginView({ onAuth, onHubAuth, th }) {
  const [isLogin, setIsLogin] = useState(true);
  // 체크보드 교사 화면의 바로가기(?teacher=1)로 왔으면 처음부터 '선생님' 탭 (이미 로그인돼 있으면 이 화면 없이 바로 관리 화면)
  const wantTeacher = typeof location !== 'undefined' && new URLSearchParams(location.search).get('teacher') === '1';
  const [isTeacher, setIsTeacher] = useState(wantTeacher);
  const [id, setId] = useState('');
  const [pw, setPw] = useState('');
  const [name, setName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hubCode, setHubCode] = useState('');   // 체크보드 연결 코드(선생님 설정). 있어야 '비밀번호 4자리' 단추가 보인다
  const [pinMode, setPinMode] = useState(false);

  useEffect(() => {
    runAction('hubCode').then((r) => {
      const c = (r && r.code) || '';
      setHubCode(c);
      if (c && LS('ms_login_mode') === 'pin' && !wantTeacher) setPinMode(true);   // 지난번에 4자리로 들어왔으면 바로 그 화면
    }).catch(() => {});
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    await onAuth(id, pw, isLogin, isTeacher, name);
    setIsSubmitting(false);
  };

  const showPin = !isTeacher && isLogin && pinMode && hubCode && onHubAuth;

  return (
    <div className={`max-w-md mx-auto mt-10 p-8 rounded-3xl shadow-xl ${th.card}`}>
      <div className="flex justify-center mb-8 gap-4">
        <button type="button" onClick={() => {setIsTeacher(false); setIsLogin(true);}} className={`pb-2 px-2 text-lg font-bold border-b-4 ${!isTeacher ? `${th.borderActive} ${th.accent}` : 'border-transparent text-gray-400'}`}>학생</button>
        <button type="button" onClick={() => {setIsTeacher(true); setIsLogin(true);}} className={`pb-2 px-2 text-lg font-bold border-b-4 ${isTeacher ? `${th.borderActive} ${th.accent}` : 'border-transparent text-gray-400'}`}>선생님</button>
      </div>

      {showPin ? (
        <HubLogin code={hubCode} onHubAuth={onHubAuth} th={th} onBack={() => { setPinMode(false); LS('ms_login_mode', 'id'); }} />
      ) : (
      <>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {!isTeacher && !isLogin && (
          <input type="text" placeholder="네 이름은 뭐야?" className={`p-4 rounded-xl border-2 ${th.border} focus:outline-none focus:ring-2 ${th.ringActive}`} value={name} onChange={e=>setName(e.target.value)} required />
        )}
        {!isTeacher && (
          <label className="flex flex-col gap-1"><span className="text-sm font-bold text-gray-700">아이디</span>
          <div className="relative">
            <span className={`absolute left-4 top-4 text-xl`} aria-hidden="true">👤</span>
            <input type="text" autoComplete="username" placeholder="아이디를 입력해줘" className={`w-full p-4 pl-12 rounded-xl border-2 ${th.border} focus:outline-none`} value={id} onChange={e=>setId(e.target.value)} required />
          </div>
          </label>
        )}
        <label className="flex flex-col gap-1"><span className="text-sm font-bold text-gray-700">비밀번호</span>
        <div className="relative">
          <span className={`absolute left-4 top-4 text-xl`} aria-hidden="true">🔑</span>
          <input type="password" placeholder={isTeacher ? "선생님 비밀번호 (기본: 1234)" : "비밀번호"} className={`w-full p-4 pl-12 rounded-xl border-2 ${th.border} focus:outline-none`} value={pw} onChange={e=>setPw(e.target.value)} required />
        </div>
        </label>
        <button disabled={isSubmitting} type="submit" className={`mt-4 p-4 rounded-xl text-white font-bold text-lg shadow-md transition-colors ${isSubmitting ? 'bg-gray-400 cursor-not-allowed' : `${th.primary} ${th.primaryHover}`}`}>
          {isSubmitting ? '잠시만요...' : (isTeacher ? '선생님 로그인' : (isLogin ? '로그인하기' : '가입하고 시작하기'))}
        </button>
      </form>

      {!isTeacher && isLogin && hubCode && onHubAuth && (
        <button type="button" onClick={() => setPinMode(true)}
          className="mt-4 w-full p-4 rounded-xl font-bold text-lg border-2 border-emerald-300 bg-emerald-50 text-emerald-800">
          ✅ 체크보드 비밀번호 4자리로 들어가기
        </button>
      )}

      {!isTeacher && (
        <p className="mt-6 text-center text-gray-500 font-medium">
          {isLogin ? "처음 왔니? " : "이미 가입했니? "}
          <button type="button" onClick={() => setIsLogin(!isLogin)} className={`font-bold underline ${th.accent}`}>{isLogin ? '회원가입하기' : '로그인하기'}</button>
        </p>
      )}
      </>
      )}
    </div>
  );
}

export { ForcePasswordChange, LoginView };
