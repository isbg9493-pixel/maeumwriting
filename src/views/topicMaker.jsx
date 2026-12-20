/* 🆕 글똥누기 주제 만들기 (2026-12)
 * - 주제 DB 시트에서 뽑아 다듬거나(DB), DB 분위기를 참고해 새로 만든다(AI). 비계(팁·생각 질문·시작 도움·낱말)도 함께
 * - 만든 건 모두 보관함(shared/topicArchive)에 자동 저장 → 나중에 골라 쓰기. 모든 학년도 공용
 * - 미리 보고 "오늘의 주제로 정하기"를 눌러야 학생 화면에 나간다 */
import { useState, useEffect, useMemo } from 'react';
import { askConfirm } from '../lib/ask';

function TopicCard({ t, children, compact }) {
  return (
    <div className="p-5 rounded-2xl bg-white border-2 border-yellow-200 space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
        <span className={`px-2 py-0.5 rounded-full ${t.source === 'db' ? 'bg-blue-100 text-blue-700' : 'bg-purple-100 text-purple-700'}`}>{t.source === 'db' ? '📚 주제 DB' + (t.dbNo ? ' #' + t.dbNo : '') : '✨ 새로 만든 주제'}</span>
        {t.keyword && <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">#{t.keyword}</span>}
        {t.useCount > 0 && <span className="px-2 py-0.5 rounded-full bg-green-100 text-green-700">{t.useCount}번 씀</span>}
      </div>
      <p className="text-lg font-bold text-gray-900">"{t.topic}"</p>
      {t.source === 'db' && t.dbTopic && t.dbTopic !== t.topic && <p className="text-xs text-gray-400">DB 원문: {t.dbTopic}</p>}
      {!compact && (
        <>
          {t.tips && <p className="text-sm text-gray-700">💡 {t.tips}</p>}
          {t.questions && t.questions.length > 0 && (
            <div><p className="text-xs font-bold text-gray-500 mb-1">생각 질문</p><ul className="text-sm text-gray-700 space-y-0.5">{t.questions.map((q, i) => <li key={i}>• {q}</li>)}</ul></div>
          )}
          <div className="flex flex-wrap gap-4">
            {t.starters && t.starters.length > 0 && <div><p className="text-xs font-bold text-gray-500 mb-1">시작 도움</p><div className="flex gap-1.5 flex-wrap">{t.starters.map((x, i) => <span key={i} className="text-xs font-bold px-2 py-1 rounded-full bg-green-50 text-green-700 border border-green-200">{x}…</span>)}</div></div>}
            {t.words && t.words.length > 0 && <div><p className="text-xs font-bold text-gray-500 mb-1">써 보면 좋은 낱말</p><div className="flex gap-1.5 flex-wrap">{t.words.map((x, i) => <span key={i} className="text-xs font-bold px-2 py-1 rounded-full bg-sky-50 text-sky-700 border border-sky-200">{x}</span>)}</div></div>}
          </div>
        </>
      )}
      {children}
    </div>
  );
}

function TopicMaker({ callAPI, alertMsg, setTeacherSettings }) {
  const [keyword, setKeyword] = useState('');
  const [busy, setBusy] = useState('');
  const [latest, setLatest] = useState(null);
  const [lastMode, setLastMode] = useState('db');
  const [archive, setArchive] = useState([]);
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState(null);

  const refresh = () => callAPI('getTopicArchive', {}).then((r) => { if (r) setArchive(r); });
  useEffect(() => { refresh(); }, []);

  const make = async (mode) => {
    if (busy) return;
    setBusy(mode); setLastMode(mode);
    const exclude = archive.slice(0, 40).map((a) => a.dbNo).filter(Boolean);
    const res = await callAPI('generateTopic', { mode, keyword: keyword.trim(), exclude });
    setBusy('');
    if (res) { setLatest(res); refresh(); }
  };
  const use = async (t) => {
    const res = await callAPI('useArchivedTopic', { id: t.id });
    if (res) { setTeacherSettings(res); alertMsg('오늘의 글똥누기 주제로 정했어요! 학생 화면에 바로 나가요.'); refresh(); }
  };
  const del = async (t) => {
    if (!await askConfirm('보관함에서 이 주제를 지울까요?\n"' + t.topic + '"')) return;
    const res = await callAPI('deleteArchivedTopic', { id: t.id });
    if (res) { if (latest && latest.id === t.id) setLatest(null); refresh(); }
  };

  const shown = useMemo(() => archive.filter((a) => !q.trim() || (a.topic || '').indexOf(q.trim()) >= 0 || (a.keyword || '').indexOf(q.trim()) >= 0), [archive, q]);

  return (
    <div className="p-6 rounded-2xl bg-yellow-50 border border-yellow-200 mb-8 space-y-5">
      <div className="flex flex-wrap gap-2 items-center">
        <input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="반영할 낱말 (선택) 예: 크리스마스, 눈" className="flex-1 min-w-[12rem] p-3 rounded-xl border focus:outline-none focus:ring-2 focus:ring-yellow-300" />
        <button type="button" disabled={!!busy} onClick={() => make('db')} className={`px-4 py-3 rounded-xl font-bold text-white ${busy ? 'bg-gray-400' : 'bg-blue-500 hover:bg-blue-600'}`}>{busy === 'db' ? '뽑는 중...' : '📚 주제 DB에서 뽑기'}</button>
        <button type="button" disabled={!!busy} onClick={() => make('new')} className={`px-4 py-3 rounded-xl font-bold text-white ${busy ? 'bg-gray-400' : 'bg-purple-500 hover:bg-purple-600'}`}>{busy === 'new' ? '만드는 중...' : '✨ 새 주제 만들기'}</button>
      </div>
      <p className="text-xs text-gray-500">주제 DB 시트에서 뽑아 다듬거나, 시트 주제들의 분위기를 참고해 새로 만들어요. 생각 질문·시작 도움·낱말도 함께 만들어지고, <b>만든 건 모두 아래 보관함에 저장</b>돼요.</p>

      {latest && (
        <TopicCard t={latest}>
          <div className="flex flex-wrap gap-2 justify-end pt-1">
            <button type="button" disabled={!!busy} onClick={() => make(lastMode)} className="px-4 py-2 rounded-xl font-bold text-sm bg-white border border-gray-200 text-gray-600 hover:bg-gray-50">🔄 다시 만들기</button>
            <button type="button" onClick={() => use(latest)} className="px-4 py-2 rounded-xl font-bold text-sm text-white bg-green-500 hover:bg-green-600">✅ 오늘의 주제로 정하기</button>
          </div>
          <p className="text-xs text-gray-400 text-right">마음에 안 들면 그냥 두세요. 보관함에 남아 있어요.</p>
        </TopicCard>
      )}

      <div className="pt-2 border-t border-yellow-200">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <p className="font-bold text-gray-700">🗄️ 만든 주제 보관함 ({archive.length})</p>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="보관함 검색" className="p-2 rounded-lg border text-sm w-44" />
        </div>
        {shown.length === 0 ? <p className="text-center text-gray-400 text-sm font-bold py-4">{archive.length ? '검색 결과가 없어요.' : '아직 만든 주제가 없어요.'}</p> : (
          <div className="space-y-2 max-h-[28rem] overflow-y-auto pr-1">
            {shown.map((t) => (
              <div key={t.id}>
                {openId === t.id ? (
                  <TopicCard t={t}>
                    <div className="flex flex-wrap gap-2 justify-end">
                      <button type="button" onClick={() => setOpenId(null)} className="text-xs font-bold text-gray-400 px-2">접기</button>
                      <button type="button" onClick={() => del(t)} className="text-xs font-bold text-red-400 hover:text-red-600 px-2">삭제</button>
                      <button type="button" onClick={() => use(t)} className="px-3 py-1.5 rounded-lg font-bold text-xs text-white bg-green-500 hover:bg-green-600">✅ 오늘의 주제로</button>
                    </div>
                  </TopicCard>
                ) : (
                  <div className="flex items-center gap-3 p-3 bg-white rounded-xl border border-yellow-100">
                    <button type="button" onClick={() => setOpenId(t.id)} className="flex-1 min-w-0 text-left">
                      <p className="font-bold text-gray-800 truncate">{t.topic}</p>
                      <p className="text-xs text-gray-400">{t.source === 'db' ? '📚 DB' : '✨ 새 주제'}{t.keyword ? ' · #' + t.keyword : ''}{t.useCount ? ' · ' + t.useCount + '번 씀' : ''} · {String(t.createdAt || '').slice(0, 10)}</p>
                    </button>
                    <button type="button" onClick={() => use(t)} className="text-xs font-bold text-green-600 hover:underline flex-shrink-0">오늘의 주제로</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export { TopicMaker, TopicCard };
