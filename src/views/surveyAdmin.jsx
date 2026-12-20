/* 🆕 학급살이 되돌아보기 — 선생님 화면
 * 월별 열기·마감 · 반 전체 요약 · 🔎 결과 분석(교우관계 지도, 마감하면 바로 열림 — surveyInsight.jsx) · 학생별 달마다 비교 · 응답 원문 · 문항 고치기 · 응답 지우기
 * 친구 지목은 "확인되지 않은 의견"이라는 안내를 늘 함께 보여 준다 */
import { useState, useEffect, useMemo } from 'react';
import { DEFAULT_SURVEY, NONE, TONE, KINDS, hasKinds, kindGroup, qText, monthLabel, thisMonth } from '../lib/surveyTemplate.js';
import { SurveyInsight } from './surveyInsight.jsx';
import { buildShare, seal, randomId, randomCode } from '../lib/surveyShare.js';
import { getViewYear } from '../lib/api.js';
import { askConfirm } from '../lib/ask';

const avg = (arr) => { const v = arr.filter((x) => x > 0); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; };
const fmt = (n) => (n ? n.toFixed(1) : '-');

function Bar({ value, max, cls }) {
  return <div className="flex-1 h-3 bg-gray-100 rounded-full overflow-hidden"><div className={`h-full ${cls || 'bg-indigo-400'}`} style={{ width: (max ? value / max * 100 : 0) + '%' }}></div></div>;
}

function TemplateEditor({ callAPI, alertMsg }) {
  const [open, setOpen] = useState(false);
  const [intro, setIntro] = useState('');
  const [self, setSelf] = useState('');
  useEffect(() => {
    if (!open) return;
    callAPI('getSurveyTemplate', {}).then((t) => { const x = t || DEFAULT_SURVEY; setIntro(x.intro || ''); setSelf((x.self || []).join('\n')); });
  }, [open]);
  const save = async () => {
    const items = self.split('\n').map((l) => l.trim()).filter(Boolean);
    if (!items.length) return alertMsg('자기평가 문항을 하나 이상 적어주세요.');
    const res = await callAPI('saveSurveyTemplate', Object.assign({}, DEFAULT_SURVEY, { intro, self: items }));
    if (res) alertMsg('저장했어요. 다음에 여는 설문부터 적용돼요.');
  };
  return (
    <div className="rounded-2xl border border-gray-200 bg-white">
      <button type="button" onClick={() => setOpen(!open)} className="w-full text-left px-4 py-3 font-bold text-gray-600 flex justify-between"><span>✏️ 설문 문항 고치기</span><span>{open ? '▲' : '▾'}</span></button>
      {open && (
        <div className="px-4 pb-4 space-y-3">
          <label className="block text-sm font-bold text-gray-600">처음 안내 글<textarea value={intro} onChange={(e) => setIntro(e.target.value)} className="mt-1 w-full p-3 rounded-xl border h-40 text-sm" /></label>
          <label className="block text-sm font-bold text-gray-600">자기평가 문항 (한 줄에 하나, 1~5점 척도)<textarea value={self} onChange={(e) => setSelf(e.target.value)} className="mt-1 w-full p-3 rounded-xl border h-64 text-sm" /></label>
          <p className="text-xs text-gray-400">친구 돌아보기 문항(1-1 ~ 6-2)은 그대로예요. 이미 연 달의 설문은 바뀌지 않아요.</p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => { setIntro(DEFAULT_SURVEY.intro); setSelf(DEFAULT_SURVEY.self.join('\n')); }} className="px-4 py-2 rounded-xl text-sm font-bold text-gray-500 bg-gray-100">처음 문항으로</button>
            <button type="button" onClick={save} className="px-4 py-2 rounded-xl text-sm font-bold text-white bg-gray-800">저장</button>
          </div>
        </div>
      )}
    </div>
  );
}

/* 🔗 열람 링크: 분석 결과를 읽기 전용 쪽으로 내보낸다(상담 때 선생님 기기로 보여 주는 용도). 만들 때의 응답을 그대로 떠 둔 것 */
const dateIn = (ms) => { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
function SharePanel({ callAPI, alertMsg, surveys, allRes, month, months, students, open }) {
  const [list, setList] = useState(null);
  const [until, setUntil] = useState(dateIn(Date.now() + 7 * 86400000));
  const [busy, setBusy] = useState(false);
  const load = async () => { const l = await callAPI('listSurveyShares', {}); setList(l || []); };
  useEffect(() => { load(); }, []);
  const urlOf = (x) => location.origin + location.pathname + '?share=' + x.id + '#' + x.secret;
  const make = async () => {
    const exp = new Date(until + 'T23:59:59').getTime();
    if (!(exp > Date.now())) { alertMsg('기한을 오늘 이후로 골라 주세요.'); return; }
    if (exp > Date.now() + 60 * 86400000) { alertMsg('기한은 60일 안으로 정해 주세요.'); return; }
    setBusy(true);
    try {
      const i = months.indexOf(month), y = getViewYear();
      const { safe, full } = buildShare({ surveys, month, months: months.slice(Math.max(0, i - 3), i + 1), allRes, students: students || [], yearLabel: y + '학년도' });
      const id = randomId(16), secret = randomId(16), code = randomCode();
      const box = await seal(safe, code, secret);
      const ok = await callAPI('createSurveyShare', { id, code, secret, month, exp, label: y + '학년도 ' + monthLabel(month), box, full });
      if (ok) { alertMsg('열람 링크를 만들었어요.'); await load(); }
    } catch (e) { alertMsg('링크를 만들지 못했어요: ' + ((e && e.message) || e)); }
    setBusy(false);
  };
  const close = async (x) => { if (!await askConfirm('이 링크를 닫을까요? 닫으면 다시 열 수 없어요.')) return; if (await callAPI('closeSurveyShare', { id: x.id })) { alertMsg('링크를 닫았어요.'); load(); } };
  const copy = async (t) => { try { await navigator.clipboard.writeText(t); alertMsg('복사했어요.'); } catch (e) { alertMsg('복사하지 못했어요. 길게 눌러 복사해 주세요.'); } };
  const mine = (list || []).filter((x) => x.month === month);
  return (
    <div className="space-y-4" data-sharepanel>
      <div className="bg-white p-5 rounded-2xl shadow-sm space-y-3">
        <h3 className="text-lg">🔗 {monthLabel(month)} 분석 열람 링크</h3>
        <ul className="text-sm text-gray-600 list-disc pl-5 space-y-1">
          <li>첫 탭은 종합, 그 뒤로 학생마다 한 탭이에요. 링크 안에서 PDF로 내보낼 수 있어요.</li>
          <li>고른 친구 이름은 가려져 있고, 링크 안에서 선생님 비밀번호를 넣어야 보여요.</li>
          <li>한 링크에 반 전체 탭이 들어 있어요. <b>링크와 코드는 다른 사람에게 보내지 말고</b> 상담 때 선생님 기기로 보여 주세요.</li>
          <li>지금까지 받은 응답으로 만들어요.{open ? ' 아직 설문을 받는 중이라, 마감한 뒤 만드는 것이 좋아요.' : ''}</li>
        </ul>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-sm font-bold">언제까지 열어 둘까요
            <input type="date" value={until} min={dateIn(Date.now())} max={dateIn(Date.now() + 60 * 86400000)} onChange={(e) => setUntil(e.target.value)} className="block mt-1 p-2 rounded-lg border-2 border-gray-200 font-bold" /></label>
          <button type="button" data-make onClick={make} disabled={busy} className="px-4 py-2.5 rounded-lg text-sm font-bold text-white bg-indigo-500 hover:bg-indigo-600 disabled:opacity-40">{busy ? '만드는 중…' : '열람 링크 만들기'}</button>
        </div>
      </div>
      {list === null ? <p className="text-sm text-gray-500">불러오는 중…</p> : mine.length === 0 ? <p className="text-sm text-gray-500">이 달에 만든 링크가 없어요.</p> : mine.map((x) => (
        <div key={x.id} data-share-row className="bg-white p-4 rounded-2xl shadow-sm space-y-2">
          <p className="text-sm font-bold">{dateIn(x.made)}에 만듦 · {x.exp > Date.now() ? dateIn(x.exp) + '까지' : <span className="text-red-600">기한 지남</span>}</p>
          <input readOnly value={urlOf(x)} onFocus={(e) => e.target.select()} data-url className="w-full p-2 rounded-lg border text-xs bg-gray-50" aria-label="열람 링크" />
          <p className="text-sm">열람 코드 <b data-code className="text-xl tracking-widest ml-1">{x.code}</b></p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => copy(urlOf(x))} className="px-3 py-2 rounded-lg text-sm font-bold bg-gray-100">링크 복사</button>
            <a href={urlOf(x)} target="_blank" rel="noopener noreferrer" className="px-3 py-2 rounded-lg text-sm font-bold bg-gray-100">새 탭으로 열기</a>
            <button type="button" data-close onClick={() => close(x)} className="px-3 py-2 rounded-lg text-sm font-bold bg-red-50 text-red-700">링크 닫기</button>
          </div>
        </div>
      ))}
    </div>
  );
}

function SurveyAdmin({ callAPI, alertMsg, students }) {
  const [surveys, setSurveys] = useState(null);
  const [month, setMonth] = useState('');
  const [newMonth, setNewMonth] = useState(thisMonth());
  const [allRes, setAllRes] = useState({});
  const [view, setView] = useState('summary');
  const [sid, setSid] = useState('');

  const names = useMemo(() => { const m = {}; (students || []).forEach((s) => { m[s.id] = s.name; }); return m; }, [students]);
  const nm = (id) => (id === NONE ? '없음' : names[id] || '(지운 학생)');

  const load = async () => {
    const [sv, res] = await Promise.all([callAPI('getSurveys', {}), callAPI('getSurveyResponses', {})]);
    setSurveys(sv || {}); setAllRes(res || {});
    const months = Object.keys(sv || {}).sort();
    if (!month && months.length) setMonth(months[months.length - 1]);
  };
  useEffect(() => { load(); }, []);

  const months = Object.keys(surveys || {}).sort();
  const sv = (surveys || {})[month];
  const res = allRes[month] || {};
  const respondents = Object.keys(res);
  const missing = (students || []).filter((s) => !res[s.id]);

  const openNew = async () => {
    if (!/^\d{4}-\d{2}$/.test(newMonth)) return alertMsg('달은 2026-12처럼 적어주세요.');
    const t = (await callAPI('getSurveyTemplate', {})) || DEFAULT_SURVEY;
    const r = await callAPI('openSurvey', { month: newMonth, template: { title: t.title || DEFAULT_SURVEY.title, intro: t.intro, self: t.self, blocks: DEFAULT_SURVEY.blocks } });
    if (r) { alertMsg(monthLabel(newMonth) + ' 설문을 열었어요. 학생 메뉴에 바로 나타나요.'); setMonth(newMonth); load(); }
  };
  const toggle = async () => {
    const r = await callAPI(sv.open ? 'closeSurvey' : 'openSurvey', { month, template: sv });
    if (r) { alertMsg(sv.open ? '마감했어요. 결과 분석을 열었어요.' : '다시 열었어요.'); if (sv.open) setView('insight'); load(); }   // 마감하면 바로 분석 화면으로
  };
  const wipe = async () => {
    if (!await askConfirm(monthLabel(month) + ' 설문과 모든 응답을 지울까요? 되돌릴 수 없어요.')) return;
    if (!await askConfirm('정말 지울까요? 마지막 확인이에요.')) return;
    const r = await callAPI('deleteSurveyResponses', { month });
    if (r) { alertMsg('지웠어요.'); setMonth(''); load(); }
  };

  /* 반 전체 요약 */
  /* 고르기 문항 목록. 2-4 는 두 줄로 나눈다(어색·불편 / 친해지고 싶음) — 뜻이 반대라 한데 세면 안 된다. 나눈 줄은 key·kg·tag·title 을 따로 가진다 */
  const pickItems = useMemo(() => (sv ? sv.blocks || [] : DEFAULT_SURVEY.blocks).flatMap((b) => b.items.filter((i) => i.type === 'pick')).flatMap((it) => (hasKinds(it)
    ? [Object.assign({}, it, { key: it.id + ':unc', kg: 'unc', tone: 'care', tag: '어색·불편', title: '지금 사이가 어색하거나 불편하다고 고른 친구' }), Object.assign({}, it, { key: it.id + ':want', kg: 'want', tone: 'bond', tag: '친해지고 싶음', title: '아직 어색하지만 친해지고 싶다고 고른 친구' })]
    : [Object.assign({}, it, { key: it.id })])), [sv]);
  const inKind = (r, it, id) => !it.kg || kindGroup(((r || {})[it.id + 'k'] || {})[id]) === it.kg;   // 이 응답에서 그 친구를 이 줄(종류)로 골랐나
  const qLabel = (it) => it.id.replace('q', '').replace('_', '-') + (it.tag ? ' ' + it.tag : '');
  const counts = (m, it) => {
    const c = {};
    Object.values(allRes[m] || {}).forEach((r) => (r[it.id] || []).forEach((id) => { if (id !== NONE && inKind(r, it, id)) c[id] = (c[id] || 0) + 1; }));
    return c;
  };

  if (surveys === null) return <p className="text-gray-400 font-bold">불러오는 중...</p>;

  return (
    <div className="space-y-6">
      <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
        🔒 응답은 선생님만 볼 수 있어요. 친구 지목(특히 3-1, 6-1)은 <b>확인되지 않은 아이들의 의견</b>이에요. 상담·관찰로 확인하고, 학교폭력이 의심되면 학교 절차에 따라 주세요. 화면을 띄운 채 자리를 비우지 마세요.
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {months.length > 0 && (
          <select value={month} onChange={(e) => setMonth(e.target.value)} className="p-2 rounded-lg border-2 border-gray-200 font-bold">
            {months.map((m) => <option key={m} value={m}>{m} ({monthLabel(m)}){surveys[m].open ? ' · 진행 중' : ''}</option>)}
          </select>
        )}
        {sv && <span className={`text-xs font-bold px-2 py-1 rounded-full ${sv.open ? 'bg-green-100 text-green-700' : 'bg-gray-200 text-gray-600'}`}>{sv.open ? '학생 응답 받는 중' : '마감됨'}</span>}
        {sv && <span className="text-sm font-bold text-gray-600">응답 {respondents.length} / {(students || []).length}명</span>}
        {sv && <button type="button" onClick={toggle} className="px-3 py-2 rounded-lg text-sm font-bold bg-white border border-gray-200">{sv.open ? '⏹ 마감하기' : '▶ 다시 열기'}</button>}
        <span className="flex-1"></span>
        <input value={newMonth} onChange={(e) => setNewMonth(e.target.value)} className="w-28 p-2 rounded-lg border font-bold text-sm" />
        <button type="button" onClick={openNew} className="px-3 py-2 rounded-lg text-sm font-bold text-white bg-indigo-500 hover:bg-indigo-600">📋 이 달 설문 열기</button>
      </div>

      {!sv ? <p className="text-center text-gray-400 font-bold py-10">아직 연 설문이 없어요. 달을 적고 "이 달 설문 열기"를 눌러 주세요.</p> : (
        <>
          {missing.length > 0 && <p className="text-sm text-gray-500"><b>아직 안 낸 학생:</b> {missing.map((s) => s.name).join(', ')}</p>}
          <div className="flex gap-2 text-sm bg-gray-200 p-1 rounded-xl w-fit max-w-full overflow-x-auto whitespace-nowrap">
            {[['summary', '반 전체 요약'], ['insight', '🔎 결과 분석·관계 지도'], ['student', '학생별 비교'], ['raw', '응답 원문'], ['share', '🔗 열람 링크']].map(([k, l]) => (
              <button key={k} type="button" onClick={() => setView(k)} className={`px-4 py-2 rounded-lg font-bold ${view === k ? 'bg-white shadow-sm' : 'text-gray-500'}`}>{l}</button>
            ))}
          </div>

          {view === 'summary' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="p-5 rounded-2xl bg-gray-50 border border-gray-200">
                <h4 className="font-bold mb-1">🙋 자기평가 평균 ({monthLabel(month)})</h4>
                <p className="text-xs text-gray-400 mb-3">반 전체 평균 {fmt(avg(Object.values(res).map((r) => avg(r.self || []))))} / 5</p>
                <div className="space-y-2">
                  {(sv.self || []).map((q, i) => {
                    const a = avg(Object.values(res).map((r) => Number((r.self || [])[i]) || 0));
                    return <div key={i} className="flex flex-wrap sm:flex-nowrap items-center gap-x-2 gap-y-0.5 text-sm"><span className="w-full sm:w-64 sm:truncate text-gray-700 leading-snug" title={q}>{i + 1}. {q}</span><Bar value={a} max={5} cls={a < 3 ? 'bg-red-300' : 'bg-indigo-400'} /><span className="w-8 text-right font-bold">{fmt(a)}</span></div>;
                  })}
                </div>
              </div>
              <div className="space-y-4">
                {pickItems.map((it) => {
                  const c = counts(month, it); const list = Object.keys(c).sort((a, b) => c[b] - c[a]); const max = list.length ? c[list[0]] : 0;
                  const none = Object.values(res).filter((r) => (r[it.id] || []).indexOf(NONE) >= 0).length;
                  return (
                    <div key={it.key} className="p-4 rounded-2xl bg-white border border-gray-200">
                      <p className="text-sm font-bold mb-2"><span className={`text-xs px-2 py-0.5 rounded-full mr-1 ${TONE[it.tone].cls}`}>{it.tag ? '2-4 ' + it.tag : TONE[it.tone].label}</span>{it.title || it.text.split('?')[0].replace(/^\S+\s/, '') + '?'}</p>
                      {list.length === 0 ? <p className="text-xs text-gray-400">지목 없음{none ? ' (없음 ' + none + '명)' : ''}</p> : (
                        <div className="space-y-1">
                          {list.slice(0, 8).map((id) => <div key={id} className="flex items-center gap-2 text-sm"><span className="w-16 truncate font-bold">{nm(id)}</span><Bar value={c[id]} max={max} cls={it.tone === 'hard' ? 'bg-red-300' : it.tone === 'care' ? 'bg-amber-300' : 'bg-green-300'} /><span className="w-6 text-right">{c[id]}</span></div>)}
                          {none > 0 && <p className="text-xs text-gray-400">"없음" {none}명</p>}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {view === 'insight' && (() => { const pm = months[months.indexOf(month) - 1]; return <SurveyInsight sv={sv} res={res} prev={pm ? allRes[pm] || null : null} month={month} prevMonth={pm} students={students} />; })()}

          {view === 'share' && <SharePanel callAPI={callAPI} alertMsg={alertMsg} surveys={surveys} allRes={allRes} month={month} months={months} students={students} open={sv.open} />}

          {view === 'student' && (
            <div className="space-y-4">
              <select value={sid} onChange={(e) => setSid(e.target.value)} className="p-2 rounded-lg border-2 border-gray-200 font-bold">
                <option value="">학생을 골라 주세요</option>
                {(students || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              {sid && (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm bg-white rounded-2xl border border-gray-200">
                      <thead><tr className="bg-gray-50 text-gray-500">
                        <th className="p-2 text-left sticky left-0 bg-gray-50 whitespace-nowrap">달</th><th className="p-2 whitespace-nowrap">자기평가</th>
                        {pickItems.map((it) => <th key={it.key} className="p-2"><span className={`text-xs px-1.5 py-0.5 rounded whitespace-nowrap ${TONE[it.tone].cls}`}>{qLabel(it)}</span></th>)}
                      </tr></thead>
                      <tbody>
                        {months.map((m) => {
                          const mine = (allRes[m] || {})[sid];
                          return (
                            <tr key={m} className={`border-t ${m === month ? 'bg-indigo-50' : ''}`}>
                              <td className={`p-2 font-bold sticky left-0 whitespace-nowrap ${m === month ? 'bg-indigo-50' : 'bg-white'}`}>{monthLabel(m)}</td>
                              <td className="p-2 text-center">{mine ? fmt(avg(mine.self || [])) : <span className="text-gray-300">미응답</span>}</td>
                              {pickItems.map((it) => { const n = counts(m, it)[sid] || 0; return <td key={it.key} className={`p-2 text-center font-bold ${n && it.tone === 'hard' ? 'text-red-600' : n && it.tone === 'care' ? 'text-amber-600' : ''}`}>{n || '·'}</td>; })}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    <p className="text-xs text-gray-400 mt-1">숫자 = 그 달에 친구들이 이 학생을 고른 수. 1-1 존중 · 2-1 좋아짐 · 2-3 같이 놂 · 2-4 어색·불편 / 친해지고 싶음 · 3-1 힘들게 함 · 4-1 도움 필요 · 6-1 속상함 남음</p>
                  </div>
                  <div className="p-5 rounded-2xl bg-gray-50 border border-gray-200">
                    <h4 className="font-bold mb-3">🙋 자기평가 문항별 변화</h4>
                    <div className="overflow-x-auto"><table className="text-sm">
                      <thead><tr><th className="p-1 text-left sticky left-0 bg-gray-50">문항</th>{months.map((m) => <th key={m} className="p-1 px-2">{monthLabel(m)}</th>)}</tr></thead>
                      <tbody>{(sv.self || []).map((q, i) => <tr key={i} className="border-t border-gray-200"><td className="p-1 text-gray-600 max-w-[10rem] sm:max-w-xs truncate sticky left-0 bg-gray-50" title={q}>{i + 1}. {q}</td>{months.map((m) => { const v = (((allRes[m] || {})[sid] || {}).self || [])[i]; return <td key={m} className={`p-1 text-center font-bold ${v && v <= 2 ? 'text-red-500' : ''}`}>{v || '·'}</td>; })}</tr>)}</tbody>
                    </table></div>
                  </div>
                  <div className="p-5 rounded-2xl bg-white border border-gray-200">
                    <h4 className="font-bold mb-3">💬 {monthLabel(month)}에 친구들이 이 학생을 고르며 쓴 글</h4>
                    {pickItems.map((it) => {
                      const textId = (sv.blocks || []).flatMap((b) => b.items).find((x) => x.of === it.id);
                      const rows = Object.keys(res).filter((r) => (res[r][it.id] || []).indexOf(sid) >= 0 && inKind(res[r], it, sid));
                      if (!rows.length) return null;
                      return (
                        <div key={it.key} className="mb-3">
                          <p className="text-xs font-bold mb-1"><span className={`px-1.5 py-0.5 rounded ${TONE[it.tone].cls}`}>{it.tag ? qLabel(it) : qLabel(it) + ' ' + TONE[it.tone].label}</span> {rows.length}명</p>
                          {textId && rows.map((r) => <p key={r} className="text-sm text-gray-700 bg-gray-50 rounded-lg p-2 mb-1"><b className="text-gray-500">{nm(r)}{hasKinds(it) && KINDS[(res[r][it.id + 'k'] || {})[sid]] ? ' · ' + KINDS[res[r][it.id + 'k'][sid]].short : ''}:</b> {(res[r][it.id + 'r'] || {})[sid] || res[r][textId.id] || '(글 없음)'}</p>)}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {view === 'raw' && (
            <div className="space-y-3">
              {respondents.length === 0 && <p className="text-gray-400 font-bold">아직 응답이 없어요.</p>}
              {respondents.sort((a, b) => nm(a).localeCompare(nm(b), 'ko')).map((r) => (
                <details key={r} className="p-4 rounded-2xl bg-white border border-gray-200">
                  <summary className="font-bold cursor-pointer py-2 -my-2">{nm(r)} <span className="text-xs text-gray-400 font-normal">자기평가 {fmt(avg(res[r].self || []))} · {String(res[r].at || '').slice(0, 10)}</span></summary>
                  <div className="mt-3 space-y-2 text-sm">
                    {(sv.blocks || []).flatMap((b) => b.items).map((it) => (
                      <div key={it.id}><p className="text-gray-500 text-xs">{qText(it)}</p><p className="text-gray-800">{it.type === 'pick' ? (res[r][it.id] || []).map((id) => nm(id) + (hasKinds(it) && KINDS[(res[r][it.id + 'k'] || {})[id]] ? ' (' + KINDS[res[r][it.id + 'k'][id]].short + ')' : '')).join(', ') || '-' : (res[r][it.id] || '-')}</p></div>
                    ))}
                  </div>
                </details>
              ))}
            </div>
          )}

          <div className="flex justify-end"><button type="button" data-wipe onClick={wipe} className="tap text-xs font-bold text-red-500 hover:text-red-600 hover:underline">🗑 {monthLabel(month)} 설문·응답 지우기</button></div>
        </>
      )}

      <TemplateEditor callAPI={callAPI} alertMsg={alertMsg} />
    </div>
  );
}

export { SurveyAdmin };
