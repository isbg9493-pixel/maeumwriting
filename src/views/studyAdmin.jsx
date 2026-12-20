/* 🆕 선생님: 어휘·독해 현황 + 수준(상·중·하) 관리 + 문해력 5영역 + 학년 설정
 * - 오늘의 어휘·독해는 수준별로 하나씩 (필요한 수준만 학생이 열 때 만들어짐 → 토큰 아낌)
 * - 수준은 채점할 때마다 자동 계산 (lib/level.js). 선생님이 고르면 그게 우선
 * - 학생 화면에는 수준을 보여 주지 않는다 */
import { useState, useEffect, useMemo } from 'react';
import { addDays, fmtDate, parseYMD, WRITING_TYPES, weeklyMap } from '../lib/constants.js';
import { LEVELS, LEVEL_LABEL, LEVEL_STYLE, LITERACY_SKILLS, effLevel, skillStats } from '../lib/level.js';
import { Passage, SkillTag } from './study.jsx';
import { askConfirm } from '../lib/ask';

const pctOf = (ok, n) => (n ? Math.round((ok / n) * 100) : null);
const pctCls = (p) => (p == null ? 'text-gray-300' : p >= 80 ? 'text-blue-600' : p >= 50 ? 'text-gray-700' : 'text-amber-600');
const listOf = (v) => (Array.isArray(v) ? v : v ? Object.values(v) : []);

function LevelBadge({ lv }) {
  return <span className={`text-[11px] font-black px-2 py-0.5 rounded-full ${LEVEL_STYLE[lv] || 'bg-gray-100 text-gray-500'}`}>{LEVEL_LABEL[lv] || '-'}</span>;
}

function Preview({ kind, lv, content, onClose }) {
  return (
    <div className="p-4 sm:p-5 rounded-2xl bg-white border-2 border-purple-200">
      <div className="flex items-center gap-2 mb-3">
        <p className="font-bold text-gray-800">{kind === 'vocab' ? '🔤 어휘' : '📖 독해'} 미리보기</p>
        <LevelBadge lv={lv} />
        {content && content.grade && <span className="text-xs text-gray-400 font-bold">{content.grade}학년 기준</span>}
        <button type="button" onClick={onClose} className="ml-auto text-sm font-bold text-gray-400 hover:text-gray-700">닫기 ✕</button>
      </div>
      {!content ? <p className="text-sm text-gray-400 font-bold animate-pulse">불러오는 중… (아직 안 만들어졌으면 지금 만들어요)</p> : kind === 'vocab' ? (
        <div className="space-y-3">
          {listOf(content.words).concat(listOf(content.review).map((r) => ({ ...r, isReview: true }))).map((w, i) => (
            <div key={i} className="p-3 rounded-xl bg-gray-50 text-sm">
              <p className="font-bold">{i + 1}. {w.word} <span className="font-normal text-gray-500">— {w.meaning}</span>{w.isReview && <span className="ml-2 text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">🔁 복습{w.from ? ' · ' + w.from.slice(5) + '에 배움' : ''}</span>}</p>
              <p className="text-gray-500 italic">"{w.example}"</p>
              <p className="mt-1 font-bold text-gray-700">Q. {w.quiz && w.quiz.question}</p>
              <p className="text-green-700">정답: {w.quiz && listOf(w.quiz.options)[w.quiz.answerIndex]}</p>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-gray-50">
            <p className="font-bold text-gray-800 mb-2">{content.title}</p>
            <Passage content={content} />
            <p className="text-[11px] text-gray-400 mt-2">{String(content.passage || '').replace(/\s/g, '').length}자 · {listOf(content.paragraphs).length || '?'}문단</p>
          </div>
          <div className="space-y-3">
            {listOf(content.questions).map((q, i) => (
              <div key={i} className="p-3 rounded-xl bg-gray-50 text-sm">
                <SkillTag skill={q.skill} />
                <p className="font-bold text-gray-800">{i + 1}. {q.question}</p>
                <ol className="list-decimal ml-5 text-gray-600">{listOf(q.options).map((o, j) => <li key={j} className={j === q.answerIndex ? 'text-green-700 font-bold' : ''}>{o}</li>)}</ol>
                <p className="text-xs text-gray-500 mt-1 bg-white p-2 rounded-lg">💡 {q.explanation}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** 다음 등교일 (토·일은 건너뜀) */
function nextSchoolDay(from) {
  let d = addDays(from, 1);
  while ([0, 6].indexOf(parseYMD(d).getDay()) >= 0) d = addDays(d, 1);
  return d;
}
function StudyAdmin({ callAPI, alertMsg, students, selectedDate: pickedDate }) {
  const today = fmtDate(new Date());
  const nextDay = nextSchoolDay(today);
  const [over, setOver] = useState('');            // 🆕 '다음 등교일' 자료를 볼 때만 그 날짜
  const selectedDate = over || pickedDate;
  useEffect(() => { setOver(''); }, [pickedDate]);
  const [prep, setPrep] = useState('');            // 미리 만드는 중 안내
  const [logs, setLogs] = useState({ vocab: [], reading: [] });
  const [made, setMade] = useState({ vocab: {}, reading: {} });
  const [levels, setLevels] = useState({});
  const [quiz, setQuiz] = useState({});
  const [busy, setBusy] = useState('');
  const [preview, setPreview] = useState(null);   // {kind, lv, content}
  const [range, setRange] = useState(30);

  const loadDay = () => {
    callAPI('getVocabLogsForDate', { date: selectedDate }).then((v) => v && setLogs((p) => ({ ...p, vocab: v })));
    callAPI('getReadingLogsForDate', { date: selectedDate }).then((v) => v && setLogs((p) => ({ ...p, reading: v })));
    callAPI('getDailyMade', { date: selectedDate }).then((v) => v && setMade(v));
  };
  useEffect(() => { loadDay(); setPreview(null); }, [selectedDate]);
  useEffect(() => {
    callAPI('getLevels').then((v) => v && setLevels(v));
    callAPI('getAllQuiz').then((v) => v && setQuiz(v));
  }, []);

  const since = addDays(selectedDate, -range);
  const rows = useMemo(() => students.map((s) => {
    const lv = levels[s.id] || {};
    return { s, lv, eff: effLevel(lv), skills: skillStats(quiz[s.id], since) };
  }), [students, levels, quiz, since]);
  const classSkill = useMemo(() => {
    const o = {}; LITERACY_SKILLS.forEach((k) => { o[k] = { ok: 0, n: 0 }; });
    rows.forEach((r) => LITERACY_SKILLS.forEach((k) => { o[k].ok += r.skills[k].ok; o[k].n += r.skills[k].n; }));
    return o;
  }, [rows]);
  const countBy = useMemo(() => { const c = { hi: 0, mid: 0, lo: 0 }; rows.forEach((r) => { c[r.eff] += 1; }); return c; }, [rows]);

  const openPreview = async (kind, lv) => {
    setPreview({ kind, lv, content: null });
    const c = await callAPI('getDailyFull', { kind, lv, date: selectedDate });
    if (c) { setPreview({ kind, lv, content: c }); setMade((m) => ({ ...m, [kind]: { ...m[kind], [lv]: true } })); } else setPreview(null);
  };
  const regen = async (kind) => {
    const done = logs[kind].length;
    const name = kind === 'vocab' ? '어휘' : '독해';
    if (!await askConfirm(done > 0 ? `이미 ${done}명이 이 날 ${name}를 마쳤어요. 다시 만들면 그 학생들 결과 화면과 새 문제가 달라요. 그래도 상·중·하 모두 지우고 다시 만들까요?` : `이 날 ${name}(상·중·하 모두)를 지울까요? 학생이 열 때 새로 만들어져요.`)) return;
    setBusy(kind);
    const r = await callAPI(kind === 'vocab' ? 'regenerateDailyVocab' : 'regenerateDailyReading', { date: selectedDate });
    setBusy('');
    if (r) { alertMsg(`${name}를 지웠어요. 학생이 열면 수준별로 새로 만들어져요.`); setPreview(null); loadDay(); }
  };
  /* 🆕 미리 만들기: 학생이 열기 전에 선생님이 먼저 만들어 확인한다 (학생들이 쓰는 수준 + 중) */
  const premake = async (date) => {
    if (prep) return;
    const lvs = LEVELS.filter((l) => l === 'mid' || countBy[l] > 0);
    const jobs = []; lvs.forEach((lv) => ['vocab', 'reading'].forEach((kind) => jobs.push({ kind, lv })));
    let ok = 0;
    for (let n = 0; n < jobs.length; n++) {
      setPrep(`${date.slice(5)} 자료 만드는 중… ${n + 1}/${jobs.length} (${jobs[n].kind === 'vocab' ? '어휘' : '독해'} ${LEVEL_LABEL[jobs[n].lv]})`);
      if (await callAPI('getDailyFull', { kind: jobs[n].kind, lv: jobs[n].lv, date })) ok++;
    }
    setPrep('');
    alertMsg(ok === jobs.length ? `${date.slice(5)} 어휘·독해를 미리 만들었어요. 수준 단추를 눌러 확인해 보세요.` : `${jobs.length}개 중 ${ok}개만 만들었어요. 다시 눌러 주세요.`);
    if (date !== pickedDate) setOver(date); else loadDay();
  };
  const setManual = async (sid, v) => {
    const r = await callAPI('setManualLevel', { userId: sid, level: v });
    if (r) setLevels((p) => ({ ...p, [sid]: { ...(p[sid] || {}), manual: v || undefined } }));
  };
  const recompute = async () => {
    setBusy('lv');
    const r = await callAPI('recomputeLevels', { userIds: students.map((s) => s.id) });
    setBusy('');
    if (r) { setLevels(r); alertMsg('최근 기록으로 자동 수준을 다시 계산했어요.'); }
  };

  const KindCard = ({ kind }) => {
    const L = logs[kind];
    const avg = L.length ? Math.round((L.reduce((a, l) => a + l.score, 0) / L.reduce((a, l) => a + (l.total || 1), 0)) * 100) : null;
    return (
      <div className="p-4 sm:p-5 rounded-3xl bg-gray-50 border border-gray-200">
        <div className="flex items-center gap-2 mb-3 flex-wrap">
          <h3 className="text-lg font-bold text-gray-800">{kind === 'vocab' ? '🔤 오늘의 어휘' : '📖 오늘의 독해'}</h3>
          <button type="button" disabled={busy === kind} onClick={() => regen(kind)} className={`ml-auto text-xs font-bold px-3 py-2 rounded-lg text-white ${busy === kind ? 'bg-gray-400' : 'bg-purple-500 hover:bg-purple-600'}`}>{busy === kind ? '지우는 중…' : '🔄 새로 만들기'}</button>
        </div>
        <div className="flex items-center gap-3 mb-3 p-3 bg-white rounded-xl border border-gray-100">
          <span className="text-2xl font-black text-blue-600">{L.length}</span>
          <span className="text-gray-400 font-bold">/ {students.length}명 완료</span>
          {avg != null && <span className="ml-auto text-sm font-bold text-gray-500">평균 정답률 {avg}%</span>}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-bold text-gray-500">미리보기</span>
          {LEVELS.map((lv) => (
            <button key={lv} type="button" onClick={() => openPreview(kind, lv)} className="text-xs font-bold px-3 py-1.5 rounded-lg bg-white border border-gray-200 hover:bg-gray-100 flex items-center gap-1">
              <LevelBadge lv={lv} /> {made[kind][lv] ? '✓ 만들어짐' : '아직'}
            </button>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="animate-fade-in space-y-6">
      <div className="flex items-center gap-2 flex-wrap" data-premake>
        <p className="text-sm font-bold text-gray-500">📅 {selectedDate} 기준이에요.{over ? ' (다음 등교일 자료를 보는 중)' : ' 위 날짜 선택기로 다른 날도 볼 수 있어요.'}</p>
        {over && <button type="button" onClick={() => setOver('')} className="text-xs font-bold px-3 py-1.5 rounded-lg bg-white border border-gray-200">← {pickedDate.slice(5)}로 돌아가기</button>}
        <span className="ml-auto flex gap-2 flex-wrap">
          <button type="button" disabled={!!prep} onClick={() => premake(selectedDate)} className="text-xs font-bold px-3 py-2 rounded-lg bg-white border-2 border-purple-200 text-purple-700 hover:bg-purple-50">⚡ 이 날 자료 모두 미리 만들기</button>
          {!over && <button type="button" data-premake-next disabled={!!prep} onClick={() => premake(nextDay)} className="text-xs font-bold px-3 py-2 rounded-lg text-white bg-purple-500 hover:bg-purple-600">🌙 다음 등교일({nextDay.slice(5)}) 미리 만들기</button>}
        </span>
      </div>
      {prep && <p className="text-sm font-bold text-purple-700 bg-purple-50 border border-purple-200 rounded-xl px-3 py-2 animate-pulse">{prep}</p>}
      <p className="text-xs text-gray-500 -mt-3">AI가 만든 자료는 학생이 보기 전에 한 번 훑어보는 것이 좋아요. 마음에 안 들면 [새로 만들기]로 바꿀 수 있어요.</p>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <KindCard kind="vocab" />
        <KindCard kind="reading" />
      </div>
      {preview && <Preview {...preview} onClose={() => setPreview(null)} />}
      {logs.reading.some((l) => l.summary) && (
        <details className="rounded-2xl bg-white border border-gray-200 p-4" data-summaries open>
          <summary className="font-bold text-gray-800 cursor-pointer select-none py-2 -my-2">✍️ 독해 한 문장 요약 <span className="text-xs text-gray-400 font-bold">{logs.reading.filter((l) => l.summary).length}명 · 채점하지 않아요</span></summary>
          <ul className="mt-3 space-y-1.5 text-sm">
            {students.map((s) => { const l = logs.reading.find((x) => x.userId === s.id); return l && l.summary ? <li key={s.id} className="flex gap-2"><b className="flex-shrink-0 w-16 truncate text-gray-600">{s.name}</b><span className="text-gray-800">{l.summary}</span></li> : null; })}
          </ul>
        </details>
      )}

      <div>
        <div className="flex items-center gap-2 flex-wrap mb-2">
          <h3 className="text-lg font-bold text-gray-800">📊 학생별 수준 · 문해력</h3>
          <span className="text-xs font-bold text-gray-500">상 {countBy.hi} · 중 {countBy.mid} · 하 {countBy.lo}</span>
          <select value={range} onChange={(e) => setRange(Number(e.target.value))} className="ml-auto text-xs font-bold p-2 rounded-lg border border-gray-200 bg-white">
            {[14, 30, 60, 365].map((d) => <option key={d} value={d}>문해력: 최근 {d === 365 ? '1년' : d + '일'}</option>)}
          </select>
          <button type="button" disabled={busy === 'lv'} onClick={recompute} className="text-xs font-bold px-3 py-2 rounded-lg bg-white border border-gray-200 hover:bg-gray-100">{busy === 'lv' ? '계산 중…' : '⟳ 자동 수준 다시 계산'}</button>
        </div>
        <p className="text-xs text-gray-500 mb-3">자동 수준 = 최근 어휘·독해 10번 정답률 (85% 이상 <b>상</b>, 55% 미만 <b>하</b>, 기록 4번 전까지는 <b>중</b>). 칸에서 직접 고르면 그 수준으로 고정돼요. 학생 화면에는 수준이 보이지 않아요.</p>
        <div className="overflow-x-auto -mx-3 px-3 sm:mx-0 sm:px-0">
          <table className="min-w-[760px] w-full text-sm border-separate border-spacing-0">
            <thead>
              <tr className="text-xs text-gray-500">
                <th className="sticky left-0 bg-white text-left p-2 border-b">이름</th>
                <th className="p-2 border-b text-left">수준</th>
                <th className="p-2 border-b">최근 정답률</th>
                <th className="p-2 border-b">오늘 어휘</th>
                <th className="p-2 border-b">오늘 독해</th>
                {LITERACY_SKILLS.map((k) => <th key={k} className="p-2 border-b whitespace-nowrap">{k}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ s, lv, eff, skills }) => {
                const v = logs.vocab.find((l) => l.userId === s.id), r = logs.reading.find((l) => l.userId === s.id);
                return (
                  <tr key={s.id} className="hover:bg-gray-50">
                    <td className="sticky left-0 bg-white p-2 border-b font-bold text-gray-700 whitespace-nowrap">{s.name}</td>
                    <td className="p-2 border-b whitespace-nowrap">
                      <LevelBadge lv={eff} />
                      <select value={lv.manual || ''} onChange={(e) => setManual(s.id, e.target.value)} className="ml-1 text-xs px-1 py-1.5 rounded border border-gray-200 bg-white">
                        <option value="">자동({LEVEL_LABEL[lv.auto || 'mid']})</option>
                        {LEVELS.map((x) => <option key={x} value={x}>{LEVEL_LABEL[x]} 고정</option>)}
                      </select>
                    </td>
                    <td className={`p-2 border-b text-center font-bold ${pctCls(lv.pct)}`}>{lv.pct == null ? '–' : lv.pct + '%'}<span className="text-[10px] text-gray-400 font-normal"> {lv.n ? `(${lv.n}회)` : ''}</span></td>
                    <td className="p-2 border-b text-center">{v ? <span>{v.score}/{v.total} {v.lv && <LevelBadge lv={v.lv} />}</span> : <span className="text-gray-300">–</span>}</td>
                    <td className="p-2 border-b text-center">{r ? <span>{r.score}/{r.total} {r.lv && <LevelBadge lv={r.lv} />}</span> : <span className="text-gray-300">–</span>}</td>
                    {LITERACY_SKILLS.map((k) => { const p = pctOf(skills[k].ok, skills[k].n); return <td key={k} className={`p-2 border-b text-center font-bold ${pctCls(p)}`} title={`${skills[k].ok}/${skills[k].n}`}>{p == null ? '–' : p + '%'}</td>; })}
                  </tr>
                );
              })}
              <tr className="bg-gray-50 font-bold">
                <td className="sticky left-0 bg-gray-50 p-2">반 전체</td>
                <td className="p-2" colSpan={4}></td>
                {LITERACY_SKILLS.map((k) => { const p = pctOf(classSkill[k].ok, classSkill[k].n); return <td key={k} className={`p-2 text-center ${pctCls(p)}`}>{p == null ? '–' : p + '%'}</td>; })}
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-[11px] text-gray-400 mt-2">문해력 5영역은 새 독해(5문항)부터 모여요. 예전 3문항 기록은 영역 구분이 없어서 빠져요.</p>
      </div>
    </div>
  );
}

/* 학년 설정 (선생님 설정 탭) */
function GradeSetting({ callAPI, alertMsg }) {
  const [cfg, setCfg] = useState(null);
  useEffect(() => { callAPI('getConfig').then((c) => c && setCfg(c)); }, []);
  if (!cfg) return null;
  const save = async (g) => {
    const r = await callAPI('saveConfig', { grade: g });
    if (r) { setCfg(r); alertMsg(`${g}학년에 맞춰 만들게요!`); }
  };
  return (
    <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 mb-8">
      <div className="flex items-center gap-3 flex-wrap">
        <span className="font-bold text-emerald-900">이 학년도 학생들은</span>
        <select value={cfg.grade} onChange={(e) => save(Number(e.target.value))} className="p-2 rounded-lg border-2 border-emerald-200 font-bold bg-white">
          {[1, 2, 3, 4, 5, 6].map((g) => <option key={g} value={g}>{g}학년</option>)}
        </select>
      </div>
      <p className="text-xs text-emerald-800 mt-2">오늘의 어휘·독해, AI 글 피드백, 글똥누기 주제 만들기가 이 학년 눈높이로 만들어져요. 이미 만들어진 오늘 자료는 그대로라서, 바로 바꾸려면 "어휘·독해 현황"에서 🔄 새로 만들기를 눌러 주세요.</p>
    </div>
  );
}

/* 🆕 오늘 할 일 설정 (2026-12-11): 어휘·독해를 마쳐야 메뉴로 가는 '강제'를 켜고 끄기 + 오늘의 글 정하기
 * config/forceStudy (없으면 켜짐 = 예전과 같음), config/todayType ('' = 정하지 않음) */
function FlowSetting({ callAPI, alertMsg }) {
  const [cfg, setCfg] = useState(null);
  useEffect(() => { callAPI('getConfig').then((c) => c && setCfg(c)); }, []);
  if (!cfg) return null;
  const save = async (patch, msg) => { const r = await callAPI('saveConfig', patch); if (r) { setCfg(r); alertMsg(msg); } };
  const on = cfg.forceStudy !== false;
  return (
    <div className="p-5 rounded-2xl bg-amber-50 border border-amber-200 mb-8" data-flow-setting>
      <p className="font-bold text-amber-900 mb-3">📋 오늘 할 일</p>
      <label className="flex items-start gap-3 cursor-pointer select-none">
        <input type="checkbox" data-force-study checked={on} onChange={(e) => save({ forceStudy: e.target.checked }, e.target.checked ? '어휘·독해를 마쳐야 메뉴로 가요.' : '어휘·독해는 메뉴에서 골라서 해요.')} className="w-5 h-5 mt-0.5" />
        <span>
          <span className="font-bold text-gray-800">어휘·독해를 마쳐야 글쓰기 메뉴로 가기 (강제)</span>
          <span className="block text-xs text-amber-800 mt-0.5">켜면 로그인 → 마음 → 어휘 → 독해 순서로 꼭 하고 나서 메뉴가 열려요. 끄면 마음만 하고 바로 메뉴로 가고, 메뉴 맨 위 '오늘 할 일'에 안 한 것이 표시돼요.</span>
        </span>
      </label>
      <div className="flex items-center gap-3 flex-wrap mt-4">
        <span className="font-bold text-gray-800">✍️ 오늘의 글</span>
        <select data-today-type value={cfg.todayType || ''} onChange={(e) => save({ todayType: e.target.value }, e.target.value ? '오늘의 글을 정했어요. 학생 메뉴에 크게 보여요.' : '오늘의 글을 정하지 않았어요.')} className="p-2 rounded-lg border-2 border-amber-200 font-bold bg-white">
          <option value="">정하지 않음 (자유롭게)</option>
          {Object.values(WRITING_TYPES).map((t) => <option key={t.id} value={t.id}>{t.icon} {t.title}</option>)}
        </select>
      </div>
      <p className="text-xs text-amber-800 mt-2">정하면 학생 메뉴 맨 위에 그 글이 크게 나오고, 다른 종류는 아래에 작게 나와요. 바꿀 때까지 그대로예요. 아래 📌 의무 제출 요일에는 그 요일의 글이 먼저 나와요.</p>

      {/* 📌 요일별 의무 제출 (2026-12-20): config/weekly = {mon:'diary', …}, 없으면 월 일기·금 독서 감상문 */}
      <div className="mt-5 pt-4 border-t border-amber-200" data-weekly>
        <p className="font-bold text-gray-800">📌 요일별 의무 제출</p>
        <p className="text-xs text-amber-800 mt-0.5 mb-3">그 요일에는 정한 글이 학생 메뉴 맨 위에 '꼭 내는 날'로 크게 나오고, 오늘 할 일 화분에도 그 글이 들어가요.</p>
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
          {[['mon', '월'], ['tue', '화'], ['wed', '수'], ['thu', '목'], ['fri', '금']].map(([k, nm]) => (
            <label key={k} className="flex sm:flex-col items-center gap-2 p-2 rounded-xl bg-white border-2 border-amber-200">
              <span className="font-bold w-10 sm:w-auto text-center">{nm}요일</span>
              <select data-weekly-day={k} value={weeklyMap(cfg)[k] || ''} className="flex-1 w-full p-1.5 rounded-lg border border-amber-200 font-bold bg-white text-sm"
                onChange={(e) => { const w = Object.assign({ mon: '', tue: '', wed: '', thu: '', fri: '' }, weeklyMap(cfg), { [k]: e.target.value }); save({ weekly: w }, e.target.value ? `${nm}요일은 [${WRITING_TYPES[e.target.value].title}] 의무 제출이에요.` : `${nm}요일 의무 제출을 뺐어요.`); }}>
                <option value="">없음</option>
                {Object.values(WRITING_TYPES).map((t) => <option key={t.id} value={t.id}>{t.icon} {t.title}</option>)}
              </select>
            </label>
          ))}
        </div>
        <label className="flex items-start gap-3 cursor-pointer select-none mt-3">
          <input type="checkbox" data-weekly-force checked={cfg.weeklyForce !== false} onChange={(e) => save({ weeklyForce: e.target.checked }, e.target.checked ? '의무 글 날에는 그 글쓰기부터 열려요.' : '의무 글은 메뉴에서 골라서 써요.')} className="w-5 h-5 mt-0.5" />
          <span>
            <span className="font-bold text-gray-800">그 날 아직 안 냈으면 메뉴 대신 그 글쓰기부터 열기</span>
            <span className="block text-xs text-amber-800 mt-0.5">하루에 한 번(기기마다) 바로 열어 줘요. 뒤로 가면 메뉴로 나올 수 있어요.</span>
          </span>
        </label>
        <button type="button" data-weekly-reset className="tap mt-2 text-xs font-bold text-amber-700 underline" onClick={() => save({ weekly: null }, '기본값(월 일기 · 금 독서 감상문)으로 돌렸어요.')}>기본값으로 (월 일기 · 금 독서 감상문)</button>
      </div>
    </div>
  );
}

export { StudyAdmin, GradeSetting, FlowSetting };
