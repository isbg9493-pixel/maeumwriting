/**
 * 독립판에서 새로 생긴 선생님 설정 (CLAUDE.md 1·10장)
 *  - 🚪 학생 가입 열기/닫기 (config/joinOpen)
 *  - 📚 글똥누기 주제 DB 넣기 (구글 시트에서 복사 → 붙여넣기 → shared/topicDb)
 *  - 📥 2026 기록 가져오기 (원본 Firebase JSON 내보내기 파일)
 *  - 🤖 AI 연결 상태
 */
import React, { useEffect, useRef, useState } from 'react';
import { AI_READY } from '../lib/ai.js';
import { CONFIG, fbGet } from '../lib/firebase.js';
import '../lib/rules-card.js';
import { inspectExport, importYear, alreadyImported } from '../lib/importOld.js';
import { askConfirm } from '../lib/ask';

const box = 'p-6 rounded-2xl border mb-8 space-y-3';
const btn = 'px-5 py-3 rounded-xl font-bold text-white disabled:opacity-50';

export function JoinSetting({ callAPI, alertMsg }) {
  const [open, setOpen] = useState(null);
  useEffect(() => { callAPI('getConfig', {}).then((c) => setOpen(c ? c.joinOpen !== false : true)); }, []);
  const toggle = async () => {
    const next = !open;
    await callAPI('saveConfig', { joinOpen: next });
    setOpen(next);
    alertMsg(next ? '🚪 학생 가입을 열었어요.' : '🔒 학생 가입을 닫았어요. 이미 가입한 학생은 그대로 로그인돼요.');
  };
  if (open === null) return null;
  return (
    <div className={box + ' bg-sky-50 border-sky-200'}>
      <p className="font-bold">🚪 학생 가입 {open ? '열림' : '닫힘'}</p>
      <p className="text-sm text-gray-600">반 학생들이 다 가입하면 닫아 두세요. 모르는 사람이 우리 반에 가입하는 것을 막아요.</p>
      <button type="button" onClick={toggle} className={btn + (open ? ' bg-sky-700' : ' bg-gray-700')}>{open ? '가입 닫기' : '가입 열기'}</button>
    </div>
  );
}

export function AiStatus() {
  const ok = AI_READY();
  return (
    <div className={box + (ok ? ' bg-green-50 border-green-200' : ' bg-amber-50 border-amber-300')}>
      <p className="font-bold">🤖 AI 연결 {ok ? '준비됨' : '설정이 아직 안 끝났어요'}</p>
      {!ok && <p className="text-sm text-gray-700">AI 피드백·오늘의 어휘·독해·주제 만들기에 필요해요. 설치 안내(setup.html)의 'AI 켜기' 단계에서 reCAPTCHA 사이트 키를 넣어 주세요. 나머지 기능은 지금도 그대로 쓸 수 있어요.</p>}
    </div>
  );
}

export function TopicDbSetting({ callAPI, alertMsg }) {
  const [n, setN] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { callAPI('getTopicDbCount', {}).then(setN); }, []);
  const save = async () => {
    if (!text.trim()) return alertMsg('붙여 넣은 주제가 없어요.');
    if (n && !await askConfirm('지금 들어 있는 주제 ' + n + '개를 새 목록으로 바꿀까요?')) return;
    setBusy(true);
    const r = await callAPI('importTopicDb', { text });
    setBusy(false);
    if (r) { setN(r.added); setText(''); alertMsg('📚 주제 ' + r.added + '개를 넣었어요.'); }
  };
  return (
    <div className={box + ' bg-yellow-50 border-yellow-200'}>
      <p className="font-bold">📚 글똥누기 주제 DB {n == null ? '' : '· ' + n + '개'}</p>
      <p className="text-sm text-gray-600">구글 시트에서 '번호'와 '일기 주제' 두 열을 골라 복사(⌘C)한 뒤 아래 칸에 붙여 넣으세요. 줄마다 주제 하나, 번호는 없어도 돼요. 'AI 주제 만들기'가 이 목록을 써요.</p>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} className="w-full p-3 rounded-xl border text-sm" placeholder={'1\t내가 투명 인간이 된다면?\n2\t오늘 급식에서 제일 맛있었던 것은?'} />
      <button type="button" disabled={busy} onClick={save} className={btn + ' bg-yellow-600'}>{busy ? '넣는 중…' : '주제 DB 넣기'}</button>
    </div>
  );
}

export function ImportOld({ alertMsg, onDone }) {
  const [root, setRoot] = useState(null);
  const [list, setList] = useState([]);
  const [step, setStep] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const pick = async (e) => {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    try { const j = JSON.parse(await f.text()); setList(inspectExport(j)); setRoot(j); setResult(null); }
    catch (err) { alertMsg('파일을 읽지 못했어요: ' + err.message, null, true); }
  };
  const go = async (y) => {
    const again = await alreadyImported(y).catch(() => false);
    if (again) {
      if (!await askConfirm(y + '학년도는 이미 옮겨 둔 적이 있어요.\n이 파일로 다시 옮길까요? (이 앱에 있는 ' + y + '학년도 기록을 지우고 파일 내용으로 바꿔요. 예전 앱 원본은 그대로)')) return;
    } else if (!await askConfirm(y + '학년도 기록을 이 앱으로 옮길까요? 원본은 그대로 남아요.')) return;
    setBusy(true);
    try { const r = await importYear(root, y, setStep, again); setResult(Object.assign({ y }, r)); onDone && onDone(y); }
    catch (err) { alertMsg('옮기지 못했어요: ' + err.message, null, true); }
    setBusy(false); setStep('');
  };
  const rows = ['students', 'writings', 'moods', 'surveys', 'quiz'];
  const label = { students: '학생', writings: '글', moods: '감정 기록', surveys: '설문 응답', quiz: '어휘·독해 결과' };
  return (
    <div className={box + ' bg-violet-50 border-violet-200'}>
      <p className="font-bold">📥 예전 앱(GAS판) 기록 가져오기</p>
      <p className="text-sm text-gray-600">예전 Firebase 콘솔 → Realtime Database → ⋮ → <b>JSON 내보내기</b>로 받은 파일을 고르세요. 학생 비밀번호도 그대로 옮겨져요. 원본은 지우지 않아요. 예전 앱을 더 쓴 뒤에는 새로 받은 파일로 <b>다시 옮기면</b> 최신으로 바뀌어요.</p>
      <input type="file" accept=".json,application/json" onChange={pick} className="block text-sm" />
      {list.map((x) => (
        <div key={x.y} className="flex flex-wrap items-center gap-3 bg-white rounded-xl p-3 border">
          <b>{x.y}학년도</b><span className="text-sm text-gray-600">학생 {x.students} · 글 {x.writings} · 감정 {x.moods} · 설문 {x.surveys}</span>
          <button type="button" disabled={busy} onClick={() => go(x.y)} className={btn + ' bg-violet-700 ml-auto'}>옮기기</button>
        </div>
      ))}
      {step && <p className="text-sm font-bold text-violet-800">{step}</p>}
      {result && (
        <table className="w-full text-sm bg-white rounded-xl overflow-hidden">
          <thead><tr className="bg-violet-100"><th className="p-2 text-left">{result.y}학년도</th><th className="p-2">원본</th><th className="p-2">옮긴 것</th><th className="p-2"></th></tr></thead>
          <tbody>{rows.map((k) => (
            <tr key={k} className="border-t"><td className="p-2">{label[k]}</td><td className="p-2 text-center">{result.before[k]}</td><td className="p-2 text-center">{result.after[k]}</td><td className="p-2 text-center">{result.before[k] === result.after[k] ? '✅' : '⚠️'}</td></tr>
          ))}<tr className="border-t"><td className="p-2">로그인 계정</td><td className="p-2 text-center" colSpan={2}>{result.accounts}</td><td className="p-2 text-center">✅</td></tr></tbody>
        </table>
      )}
    </div>
  );
}

/* 🛡️ 보안 규칙: 게시된 규칙이 최신인지 + 복사 + Firebase 콘솔 바로가기 (lib/rules-card.js)
   규칙을 바꾸면 tools/build-rules.mjs 의 RULES_VER 와 아래 값을 함께 올린다 */
export const RULES_VER = 'r20261213a';
const rcOpts = (card) => ({ ver: RULES_VER, projectId: (CONFIG.firebase || {}).projectId, dbURL: (CONFIG.firebase || {}).databaseURL, card, get: (p) => fbGet(p) });
export function rulesBand() { try { if (window.RulesCard) window.RulesCard.mount(rcOpts(null)); } catch (e) {} }
export function RulesBox() {
  const ref = useRef(null);
  useEffect(() => { if (ref.current && window.RulesCard) window.RulesCard.mount(rcOpts(ref.current)); }, []);
  return <div ref={ref} className="mb-8" />;
}
