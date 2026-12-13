/* 마음 쑥쑥 글쓰기 — 원본 index.html에서 옮김 */
import { useState, useEffect, useRef, useMemo } from 'react';
import { THEMES, WRITING_TYPES, MOOD_CATEGORIES, CATEGORY_STYLES, INTENSITY_LABELS, fmtDate, parseYMD, addDays, formatDateTime } from '../lib/constants.js';
import { DateSelector } from '../components/common.jsx';
import { SentenceTip, ChangeView, SentenceHints } from '../components/writingKit.jsx';
import { splitSentences, splitParagraphs } from '../lib/sentence.js';
import { squash, latestText } from '../lib/diff.js';
import { PublishToggle } from './wall.jsx';

// 🆕 학생이 선생님의 글 댓글에 다는 답글
function WritingReplyBox({ writingId, initialReply, callAPI, onSaved }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(initialReply || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setText(initialReply || '');
    setEditing(false);
  }, [writingId, initialReply]);

  const hasReply = (initialReply || '').trim().length > 0;

  const handleSave = async () => {
    if (saving || !text.trim()) return;
    setSaving(true);
    const res = await callAPI('saveWritingReply', { writingId, reply: text.trim() });
    setSaving(false);
    if (res) {
      setEditing(false);
      onSaved(text.trim());
    }
  };

  if (!editing) {
    return hasReply ? (
      <div className="mt-3 p-3 rounded-xl bg-white border border-indigo-200">
        <p className="text-xs font-bold text-indigo-400 mb-1">💬 내가 남긴 답글</p>
        <p className="text-sm text-gray-700 whitespace-pre-wrap">{initialReply}</p>
        <button type="button" onClick={() => setEditing(true)} className="text-xs font-bold text-indigo-400 hover:underline mt-1">수정</button>
      </div>
    ) : (
      <button type="button" onClick={() => setEditing(true)} className="mt-3 text-sm font-bold text-indigo-500 hover:underline">💬 답글 남기기</button>
    );
  }

  return (
    <div className="mt-3 flex flex-col gap-2">
      <textarea
        value={text}
        onChange={e => setText(e.target.value)}
        placeholder="선생님께 하고 싶은 말을 적어봐"
        className="w-full p-3 text-sm rounded-xl border border-indigo-200 focus:outline-none focus:ring-2 focus:ring-indigo-300 resize-none h-16"
      />
      <div className="flex gap-2 justify-end">
        <button type="button" onClick={() => { setEditing(false); setText(initialReply || ''); }} className="text-xs font-bold text-gray-400 px-2">취소</button>
        <button type="button" disabled={saving || !text.trim()} onClick={handleSave} className={`text-xs font-bold px-3 py-1 rounded-lg text-white ${(saving || !text.trim()) ? 'bg-gray-400' : 'bg-indigo-500 hover:bg-indigo-600'}`}>
          {saving ? '저장중...' : '답글 저장'}
        </button>
      </div>
    </div>
  );
}

/* 🆕 다시 쓰기(2차 원고): 선생님 댓글을 받은 글을 내 손으로 한 번 더 고친다. 처음 낸 글은 그대로 남는다 */
function RewriteBox({ writing, rev, callAPI, th, onSaved }) {
  const base = (rev && rev.text) || writing.final || '';
  const key = 'ms_rev_' + writing.id;
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(() => { try { return localStorage.getItem(key) || base; } catch (e) { return base; } });
  const [saving, setSaving] = useState(false);
  useEffect(() => { try { if (open && text !== base) localStorage.setItem(key, text); } catch (e) {} }, [text, open]);
  const same = squash(text) === squash(base);
  const save = async () => {
    if (saving || same) return;
    setSaving(true);
    const res = await callAPI('saveRevision', { writingId: writing.id, text });
    setSaving(false);
    if (res && res.rev) { try { localStorage.removeItem(key); } catch (e) {} setOpen(false); onSaved(res.rev); }
  };
  if (!open) {
    return (
      <button type="button" data-rewrite onClick={() => setOpen(true)} className={`block mt-4 px-5 py-3 rounded-xl text-white font-bold shadow-md ${th.primary} ${th.primaryHover}`}>
        ✏️ 선생님 말씀을 떠올리며 {rev ? '한 번 더 ' : ''}다시 쓰기
      </button>
    );
  }
  return (
    <div className="mt-4 p-4 rounded-2xl bg-white border-2 border-emerald-200">
      <p className="text-sm font-bold text-emerald-700 mb-2">✏️ 다시 쓰기 — 선생님 댓글을 읽고 고치고 싶은 곳을 내 손으로 다듬어 봐. 처음 낸 글은 그대로 남아.</p>
      <textarea data-rewrite-text value={text} onChange={(e) => setText(e.target.value)} className={`w-full h-72 rounded-xl border-2 ${th.border} focus:outline-none resize-y paper`} />
      {splitParagraphs(text).map((p, i) => <SentenceHints key={i} text={p} />)}
      <div className="flex items-center justify-end gap-3 mt-3">
        {same && <span className="text-xs font-bold text-gray-400">아직 고친 곳이 없어</span>}
        <button type="button" onClick={() => setOpen(false)} className="text-sm font-bold text-gray-400 px-2">닫기 (쓰던 건 저장돼)</button>
        <button type="button" data-rewrite-save disabled={same || saving} onClick={save} className={`px-5 py-2.5 rounded-xl text-white font-bold ${same || saving ? 'bg-gray-400' : 'bg-emerald-500 hover:bg-emerald-600'}`}>{saving ? '내는 중...' : '✅ 다시 쓴 글 내기'}</button>
      </div>
    </div>
  );
}

function WritingDetailView({ writing, th, onBack, callAPI, userId }) {
  const [commentSeenLocal, setCommentSeenLocal] = useState(writing ? writing.commentSeen : true);
  const [replyLocal, setReplyLocal] = useState(writing ? writing.studentReply : '');
  const [rev, setRev] = useState(writing ? writing.rev : null);
  const seenMarkedRef = useRef(false);

  useEffect(() => {
    if (writing && writing.teacherComment && writing.teacherComment.trim() && !writing.commentSeen && !seenMarkedRef.current) {
      seenMarkedRef.current = true;
      callAPI('markWritingCommentSeen', { writingId: writing.id }).then(() => setCommentSeenLocal(true));
    }
  }, []);

  if (!writing) {
    return (
      <div className="max-w-3xl mx-auto mt-10 text-center">
        <p className="text-gray-400 font-bold">글을 찾을 수 없어요.</p>
        <button onClick={onBack} className="mt-4 text-gray-500 font-bold hover:underline">← 뒤로 가기</button>
      </div>
    );
  }
  const typeInfo = WRITING_TYPES[writing.type] || { icon: '📝', title: '기본 글쓰기' };
  const hasComment = writing.teacherComment && writing.teacherComment.trim().length > 0;

  return (
    <div className="animate-fade-in-up max-w-4xl mx-auto">
      <button onClick={onBack} className="back-btn">← 뒤로 가기</button>
      <div className={`p-4 sm:p-6 md:p-8 rounded-3xl shadow-xl ${th.card} mb-6 border-t-8 ${th.border}`}>
        <div className="flex items-center gap-3 mb-2">
          <div className={`p-3 rounded-xl text-3xl ${th.bgLight}`}>{typeInfo.icon}</div>
          <div>
            <h2 className="text-3xl font-bold">{typeInfo.title}</h2>
            <p className="text-sm text-gray-400 font-bold">{writing.date} 제출{rev ? ` · 다시 쓴 글 ${rev.n}번째` : ''}</p>
          </div>
        </div>

        {writing.type === 'geulttong' && writing.topic && (
          <div className="mt-4 p-4 bg-yellow-50 rounded-xl border border-yellow-200">
            <p className="text-xs text-yellow-800 font-bold mb-1">작성 당시 주제</p>
            <p className="text-base font-bold text-gray-900 whitespace-pre-wrap">{writing.topic}</p>
          </div>
        )}

        {hasComment && (
          <div className="mt-6 p-5 rounded-2xl bg-indigo-50 border-2 border-indigo-200 animate-fade-in-up">
            <p className="text-sm font-bold text-indigo-500 mb-1">💌 선생님이 이 글에 댓글을 남겼어!</p>
            <p className="text-lg font-bold text-indigo-900 whitespace-pre-wrap">{writing.teacherComment}</p>
            <WritingReplyBox
              writingId={writing.id}
              initialReply={replyLocal}
              callAPI={callAPI}
              onSaved={(reply) => setReplyLocal(reply)}
            />
            <RewriteBox writing={writing} rev={rev} callAPI={callAPI} th={th} onSaved={(r) => { setRev(r); writing.rev = r; }} />
          </div>
        )}

        {rev && (
          <div className="mt-6" data-rev-view>
            <p className="text-sm font-bold text-emerald-700 mb-2">🌱 다시 쓴 글 <span className="text-gray-400 font-normal">(처음 낸 글과 달라진 곳에 색을 칠했어)</span></p>
            <ChangeView before={writing.final} after={rev.text} className="border border-emerald-200 rounded-2xl paper" />
          </div>
        )}

        {writing.final && <PublishToggle writingId={writing.id} userId={userId || writing.userId} callAPI={callAPI} th={th} />}

        {writing.feedback && (
          <div className="mt-6 p-5 rounded-2xl bg-purple-50 border border-purple-100">
            <h3 className="font-bold text-purple-900 mb-3">✨ AI 편집장의 피드백</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="bg-white p-3 rounded-xl"><p className="text-xs font-bold text-green-700 mb-1">좋았던 점</p><p className="text-sm text-gray-800">{writing.feedback.strengths}</p></div>
              <div className="bg-white p-3 rounded-xl"><p className="text-xs font-bold text-orange-700 mb-1">아쉬운 점</p><p className="text-sm text-gray-800">{writing.feedback.weaknesses}</p></div>
            </div>
            {writing.feedback.sentenceTip && <div className="mt-3"><SentenceTip tip={writing.feedback.sentenceTip} /></div>}
          </div>
        )}

        <div className="mt-6 grid grid-cols-1 xl:grid-cols-2 gap-4">
          <div>
            <p className="text-sm font-bold text-gray-500 mb-2">📑 처음 쓴 초안</p>
            <div className="text-sm text-gray-600 bg-gray-50 p-5 rounded-2xl whitespace-pre-wrap border border-gray-200 leading-relaxed min-h-[8rem]">{writing.originalDraft || '내용 없음'}</div>
          </div>
          <div>
            <p className="text-sm font-bold text-blue-700 mb-2">✅ 최종 제출본</p>
            <div className="border border-gray-200 rounded-2xl whitespace-pre-wrap min-h-[8rem] paper">{writing.final || '내용 없음'}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* 🆕 내 글 서랍 — 내가 얼마나 자랐는지 (2026-12-11)
 * 남과 견주지 않는다: 내 글 수, 종류, 글 길이(문장 수)의 흐름, 다시 쓴 글, 내 마음 달력만 보여 준다 */
function GrowthPanel({ myWritings, userId, callAPI, th }) {
  const [moods, setMoods] = useState([]);
  useEffect(() => { callAPI('getMyMoods', { userId, limit: 35 }).then((m) => { if (m) setMoods(m); }); }, []);
  const sorted = useMemo(() => myWritings.slice().sort((a, b) => String(a.at || a.date).localeCompare(String(b.at || b.date))), [myWritings]);
  if (!sorted.length) return null;
  const long = sorted.filter((w) => w.type !== 'geulttong');           // 글똥누기는 생각 꺼내기라 길이 비교에서 뺀다
  const lens = long.slice(-12).map((w) => ({ n: splitSentences(latestText(w)).length, d: w.date, t: WRITING_TYPES[w.type] }));
  const max = Math.max(1, ...lens.map((x) => x.n));
  const avg = (arr) => (arr.length ? Math.round((arr.reduce((a, x) => a + x.n, 0) / arr.length) * 10) / 10 : 0);
  const all = long.map((w) => ({ n: splitSentences(latestText(w)).length }));
  const first = avg(all.slice(0, 3)), last = avg(all.slice(-3));
  const byType = Object.values(WRITING_TYPES).map((t) => ({ t, n: sorted.filter((w) => w.type === t.id).length })).filter((x) => x.n > 0);
  const revised = sorted.filter((w) => w.rev).length;
  const days = new Set(sorted.map((w) => w.date)).size;
  const moodDays = moods.slice().sort((a, b) => a.date.localeCompare(b.date)).slice(-28);
  return (
    <div id="growth" className="bg-white rounded-3xl shadow-md p-5 sm:p-6 mb-6">
      <h3 className="text-xl font-bold mb-4">🌱 내가 자란 흔적</h3>
      <div className="grid grid-cols-3 gap-3 mb-5 text-center">
        <div className={`rounded-2xl p-3 ${th.bgLight}`}><p className="text-3xl font-black" data-stat="count">{sorted.length}</p><p className="text-xs font-bold text-gray-500">지금까지 쓴 글</p></div>
        <div className={`rounded-2xl p-3 ${th.bgLight}`}><p className="text-3xl font-black">{days}</p><p className="text-xs font-bold text-gray-500">글을 쓴 날</p></div>
        <div className={`rounded-2xl p-3 ${th.bgLight}`}><p className="text-3xl font-black" data-stat="rev">{revised}</p><p className="text-xs font-bold text-gray-500">다시 쓴 글</p></div>
      </div>
      <div className="flex flex-wrap gap-2 mb-5">
        {byType.map(({ t, n }) => <span key={t.id} className="text-sm font-bold px-3 py-1.5 rounded-full bg-gray-100 text-gray-700">{t.icon} {t.title} {n}편</span>)}
      </div>
      {lens.length >= 2 && (
        <div className="mb-5">
          <p className="text-sm font-bold text-gray-600 mb-2">📏 글 길이 (문장 수) — 최근 {lens.length}편</p>
          <div className="flex items-end gap-1.5 h-28" role="img" aria-label="최근 글의 문장 수 막대">
            {lens.map((x, i) => (
              <div key={i} className="flex-1 max-w-[56px] flex flex-col items-center justify-end h-full" title={`${x.d} ${x.t ? x.t.title : ''} ${x.n}문장`}>
                <span className="text-[11px] font-bold text-gray-500">{x.n}</span>
                <div className={`w-full rounded-t-lg ${th.primary}`} style={{ height: Math.max(6, (x.n / max) * 80) + '%' }}></div>
                <span className="text-[10px] text-gray-400 mt-0.5">{x.d.slice(5).replace('-', '/')}</span>
              </div>
            ))}
          </div>
          {all.length >= 6 && <p className="text-sm text-gray-600 mt-2">처음 3편은 평균 <b>{first}문장</b>, 요즘 3편은 평균 <b>{last}문장</b>이야.{last > first ? ' 글이 점점 자세해지고 있어!' : ''}</p>}
        </div>
      )}
      {moodDays.length > 0 && (
        <div>
          <p className="text-sm font-bold text-gray-600 mb-2">😊 내 마음 달력 — 최근 {moodDays.length}번</p>
          <div className="flex flex-wrap gap-1.5">
            {moodDays.map((m) => { const c = MOOD_CATEGORIES[m.category], cs = CATEGORY_STYLES[m.category]; return (
              <span key={m.date} title={`${m.date} ${m.emotion}`} className={`w-10 h-12 rounded-xl flex flex-col items-center justify-center border ${cs ? cs.bg + ' ' + cs.border : 'bg-gray-50 border-gray-200'}`}>
                <span className="text-lg leading-none">{c ? c.icon : '🙂'}</span>
                <span className="text-[10px] text-gray-500 font-bold">{m.date.slice(8)}일</span>
              </span>
            ); })}
          </div>
        </div>
      )}
    </div>
  );
}

function StudentWritingsBrowse({ userId, today, callAPI, th, onBack }) {
  const [myWritings, setMyWritings] = useState([]);
  const [selectedDate, setSelectedDate] = useState(today);
  const [viewingWriting, setViewingWriting] = useState(null);

  useEffect(() => {
    callAPI('getStudentWritings', { userId }).then(res => { if (res) setMyWritings(res); });
  }, []);

  const writingDates = useMemo(() => {
    const set = new Set();
    myWritings.forEach(w => { if (w?.date) set.add(w.date); });
    return set;
  }, [myWritings]);

  const dayWritings = myWritings.filter(w => w.date === selectedDate);

  if (viewingWriting) {
    return <WritingDetailView writing={viewingWriting} th={th} onBack={() => setViewingWriting(null)} callAPI={callAPI} userId={userId} />;
  }

  return (
    <div className="animate-fade-in max-w-4xl mx-auto">
      <button onClick={onBack} className="back-btn">← 메뉴로 돌아가기</button>
      <h2 className="text-2xl font-bold mb-4">🗂️ 내 글 서랍</h2>
      <GrowthPanel myWritings={myWritings} userId={userId} callAPI={callAPI} th={th} />
      <h3 className="text-lg font-bold mb-3">📂 날짜별로 다시 보기</h3>

      <div className="mb-6">
        <DateSelector selectedDate={selectedDate} onSelectDate={setSelectedDate} writingDates={writingDates} th={th} />
      </div>

      {dayWritings.length === 0 ? (
        <div className="bg-white rounded-3xl shadow-md p-10 text-center text-gray-400 font-bold">
          {selectedDate}에는 작성한 글이 없어요.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {dayWritings.map(w => {
            const typeInfo = WRITING_TYPES[w.type] || { icon: '📝', title: '기본 글쓰기' };
            const hasComment = w.teacherComment && w.teacherComment.trim().length > 0;
            return (
              <button key={w.id} onClick={() => setViewingWriting(w)} className="p-5 rounded-2xl bg-white shadow-md border border-gray-100 text-left hover:-translate-y-1 hover:shadow-lg transition-all">
                <div className="flex items-center justify-between mb-2">
                  <span className={`text-sm font-bold text-white px-3 py-1 rounded-full ${th.primary}`}>{typeInfo.icon} {typeInfo.title}</span>
                  <span className="flex gap-1">{w.rev && <span className="text-xs font-bold bg-emerald-100 text-emerald-700 px-2 py-1 rounded-full">🌱 다시 씀</span>}{hasComment && <span className="text-xs font-bold bg-indigo-100 text-indigo-600 px-2 py-1 rounded-full">💬 댓글있음</span>}</span>
                </div>
                <p className="text-sm text-gray-500 line-clamp-2">{latestText(w) || w.originalDraft || '내용 없음'}</p>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export { WritingReplyBox, WritingDetailView, StudentWritingsBrowse };
