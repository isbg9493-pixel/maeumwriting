import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { WRITING_TYPES, MOOD_CATEGORIES, CATEGORY_STYLES, INTENSITY_LABELS, addDays, parseYMD } from '../lib/constants.js';
import { ChangeView } from '../components/writingKit.jsx';
import { squash } from '../lib/diff.js';
import { studentReport } from '../lib/yearExport.js';
import { skillStats } from '../lib/level.js';

/* 선생님 대시보드의 두 화면 (2026-12-08 개편)
   ① MoodBoard  — "오늘 우리 반 마음": 반 전체를 이모지 격자로 한눈에, 먼저 살펴볼 친구, 칸을 누르면 가운데 창
   ② WritingBoard — "글 모아보기": 마음과 같은 학생 카드 격자. 카드마다 낸 글 종류 아이콘(🟧 댓글 기다림·🟦 댓글 완료),
      아이콘을 누르면 그 글이 가운데 창으로, '댓글 기다리는 글'을 차례로 넘기며 댓글
   댓글 칸(MoodCommentBox·WritingCommentBox)·학생 답글(StudentReplyView)은 teacher.jsx 의 것을 받아 쓴다(저장·읽음 처리 그대로) */

const MOODS = Object.values(MOOD_CATEGORIES);
const ATTN_CATS = ['red', 'blue'];   // 화남·슬픔 계열이 강하면 먼저 살펴볼 친구로

/* ── 공용: 화면 가운데 뜨는 창. 뒤를 누르거나 Esc 로 닫힘, ◀ ▶(← →)로 넘기기 ── */
function Drawer({ open, onClose, children, title, nav, wide }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (nav && e.key === 'ArrowLeft' && nav.prev) nav.prev();
      if (nav && e.key === 'ArrowRight' && nav.next) nav.next();
    };
    window.addEventListener('keydown', onKey);
    const ov = document.body.style.overflow; document.body.style.overflow = 'hidden';   // 뒤 화면이 같이 밀리지 않게
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = ov; };
  }, [open, nav && nav.prev, nav && nav.next]);
  if (!open) return null;
  // body 로 바로 띄운다: 탭 내용의 나타나기 효과(transform) 안에 있으면 fixed 창이 머리줄 밑에 깔리고 자리가 어긋나서
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-black/40 animate-fade-in" onClick={onClose}>
      <div className={`bg-white w-full ${wide ? 'max-w-2xl' : 'max-w-lg'} max-h-[90vh] rounded-3xl shadow-2xl flex flex-col overflow-hidden`} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 px-4 py-3 border-b border-gray-100 flex-shrink-0">
          <div className="flex-1 min-w-0 font-black text-gray-800 truncate">{title}</div>
          {nav && <>
            <button type="button" disabled={!nav.prev} onClick={nav.prev} className="px-3 py-2 rounded-xl bg-gray-100 font-bold text-sm text-gray-600 disabled:opacity-30">◀<span className="hidden sm:inline"> 이전</span></button>
            <button type="button" disabled={!nav.next} onClick={nav.next} className="px-3 py-2 rounded-xl bg-gray-100 font-bold text-sm text-gray-600 disabled:opacity-30"><span className="hidden sm:inline">다음 </span>▶</button>
          </>}
          <button type="button" onClick={onClose} aria-label="닫기" className="w-10 h-10 rounded-full hover:bg-gray-100 font-bold text-gray-500 text-xl">✕</button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">{children}</div>
      </div>
    </div>,
    document.body
  );
}

/* ── 고르기 줄(전체·계열별·아직): 막대 그래프 겸 필터 ── */
function Seg({ on, onClick, children, cls }) {
  return <button type="button" onClick={onClick} className={`px-3 py-2 rounded-full text-sm font-bold border-2 whitespace-nowrap transition-all ${on ? 'border-gray-800 bg-gray-800 text-white' : `bg-white border-gray-200 text-gray-600 hover:border-gray-300 ${cls || ''}`}`}>{children}</button>;
}

/* ============================== ① 마음 ============================== */
export function MoodBoard({ students, logs, allLogs, date, openId, setOpenId, CommentBox, ReplyView, callAPI, th, setData, onReplySeen }) {
  const [cat, setCat] = useState('all');   // all | red | yellow | blue | green | missing
  const logOf = (sid) => logs.find((l) => String(l?.userId) === String(sid));
  const counts = MOODS.reduce((a, c) => { a[c.id] = logs.filter((l) => l?.category === c.id).length; return a; }, {});
  const missingN = students.filter((s) => !logOf(s.id)).length;
  const total = Math.max(1, students.length);

  // 먼저 살펴볼 친구: 화남·슬픔 계열 강도 4 이상 / 새 답글
  const attn = students.map((s) => ({ s, l: logOf(s.id) })).filter(({ l }) => l && ((ATTN_CATS.includes(l.category) && Number(l.intensity) >= 4) || (l.studentReply && l.studentReply.trim() && !l.replySeen)));

  /* 🆕 흐름으로 살펴볼 친구 (2026-12-11): 하루만 보면 놓치는 것
     ① 최근 3번 연속 화남·슬픔 계열  ② 이 날까지 평일 5일 넘게 기록이 없음(전에는 남기던 학생) */
  const flow = students.map((s) => {
    const mine = (allLogs || []).filter((l) => String(l?.userId) === String(s.id) && l.date <= date).sort((a, b) => (a.date < b.date ? 1 : -1));
    if (!mine.length) return null;
    const gap = Math.round((parseYMD(date) - parseYMD(mine[0].date)) / 86400000);
    if (mine.length >= 3 && gap <= 4 && mine.slice(0, 3).every((l) => ATTN_CATS.includes(l.category))) return { s, kind: 'streak', icons: mine.slice(0, 3).reverse().map((l) => MOOD_CATEGORIES[l.category]?.icon).join('') };
    if (gap >= 7 && gap <= 30) return { s, kind: 'quiet', gap };   // 방학처럼 모두가 쉰 긴 기간은 빼려고 30일까지만
    return null;
  }).filter(Boolean);

  const match = (s) => { const l = logOf(s.id); return cat === 'all' || (cat === 'missing' ? !l : l && l.category === cat); };
  const order = students;   // 명단 순서 그대로(자리 기억하기 쉽게)
  const idx = order.findIndex((s) => String(s.id) === String(openId));
  const step = (d) => { for (let i = idx + d; i >= 0 && i < order.length; i += d) if (match(order[i])) return () => setOpenId(order[i].id); return null; };

  const open = order[idx];
  const ol = open ? logOf(open.id) : null;
  const ocs = ol ? CATEGORY_STYLES[ol.category] || CATEGORY_STYLES.green : null;

  return (
    <div>
      {/* 한 줄 막대: 비율이 그대로 보이고, 아래 단추로 거르기 */}
      <div className="flex h-4 rounded-full overflow-hidden bg-gray-100 mb-3" aria-hidden="true">
        {MOODS.map((c) => counts[c.id] ? <div key={c.id} className={CATEGORY_STYLES[c.id].bar} style={{ width: (counts[c.id] / total * 100) + '%' }} /> : null)}
        {missingN ? <div className="bg-gray-300" style={{ width: (missingN / total * 100) + '%' }} /> : null}
      </div>
      <div className="flex gap-2 overflow-x-auto pb-2 -mx-1 px-1">
        <Seg on={cat === 'all'} onClick={() => setCat('all')}>전체 {students.length}</Seg>
        {MOODS.map((c) => <Seg key={c.id} on={cat === c.id} onClick={() => setCat(cat === c.id ? 'all' : c.id)}>{c.icon} {c.label.replace(' 계열', '')} {counts[c.id]}</Seg>)}
        <Seg on={cat === 'missing'} onClick={() => setCat(cat === 'missing' ? 'all' : 'missing')} cls="border-dashed">⬜ 아직 {missingN}</Seg>
      </div>

      {attn.length > 0 && (
        <div className="mt-3 p-3 rounded-2xl bg-amber-50 border border-amber-200 flex flex-wrap items-center gap-2">
          <span className="text-sm font-black text-amber-800 mr-1">⚠️ 먼저 살펴볼 친구</span>
          {attn.map(({ s, l }) => {
            const newReply = l.studentReply && l.studentReply.trim() && !l.replySeen;
            return (
              <button key={s.id} type="button" onClick={() => setOpenId(s.id)} className="px-3 py-1.5 rounded-full bg-white border border-amber-200 text-sm font-bold text-gray-700 hover:border-amber-400">
                {MOOD_CATEGORIES[l.category]?.icon} {s.name}{Number(l.intensity) >= 4 && ATTN_CATS.includes(l.category) ? ' ' + l.intensity : ''}{newReply ? ' 💬새 답글' : ''}
              </button>
            );
          })}
        </div>
      )}

      {flow.length > 0 && (
        <div data-flow className="mt-3 p-3 rounded-2xl bg-sky-50 border border-sky-200 flex flex-wrap items-center gap-2">
          <span className="text-sm font-black text-sky-800 mr-1">📈 흐름으로 살펴볼 친구</span>
          {flow.map((f) => (
            <button key={f.s.id} type="button" onClick={() => setOpenId(f.s.id)} className="px-3 py-1.5 rounded-full bg-white border border-sky-200 text-sm font-bold text-gray-700 hover:border-sky-400">
              {f.kind === 'streak' ? `${f.icons} ${f.s.name} · 3번 연속` : `⬜ ${f.s.name} · ${f.gap}일째 기록 없음`}
            </button>
          ))}
        </div>
      )}

      {/* 반 전체 격자 */}
      {students.length === 0 ? <p className="text-center text-gray-400 py-12 font-bold">아직 학생이 없어요.</p> : (
        <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-7 xl:grid-cols-8 gap-2 sm:gap-3 mt-4">
          {order.map((s) => {
            const l = logOf(s.id), cs = l ? CATEGORY_STYLES[l.category] || CATEGORY_STYLES.green : null;
            const dim = !match(s);
            const newReply = l && l.studentReply && l.studentReply.trim() && !l.replySeen;
            const hasCmt = l && l.comment && l.comment.trim();
            return (
              <button key={s.id} type="button" id={'mt-' + s.id} onClick={() => setOpenId(s.id)}
                className={`relative rounded-2xl p-2 sm:p-3 text-center border-2 transition-all hover:-translate-y-0.5 hover:shadow-md ${l ? `${cs.bg} ${cs.border}` : 'bg-gray-50 border-dashed border-gray-200'} ${dim ? 'opacity-25' : ''} ${String(openId) === String(s.id) ? 'ring-4 ring-gray-800/30' : ''}`}>
                <div className={`text-3xl sm:text-4xl leading-none ${l ? '' : 'grayscale opacity-40'}`}>{l ? MOOD_CATEGORIES[l.category]?.icon || '🙂' : '⬜'}</div>
                <div className="mt-1 font-black text-gray-800 text-sm sm:text-base truncate">{s.name}</div>
                <div className={`text-xs font-bold truncate ${l ? cs.text : 'text-gray-400'}`}>{l ? `${l.emotion || ''}${l.intensity ? ' · ' + l.intensity : ''}` : '아직'}</div>
                {(newReply || hasCmt) && <span className="absolute top-1 right-1.5 text-xs">{newReply ? '🔔' : '💬'}</span>}
              </button>
            );
          })}
        </div>
      )}
      <p className="text-xs font-bold text-gray-400 mt-3">칸을 누르면 이유·댓글을 볼 수 있어요. 🔔 새 답글 · 💬 댓글 남김 · 숫자 = 강도(1~5)</p>

      <Drawer open={!!open} onClose={() => setOpenId(null)} nav={{ prev: step(-1), next: step(1) }}
        title={open ? <span>{open.name} <span className="text-sm font-bold text-gray-400">{date}</span></span> : ''}>
        {open && (ol ? (
          <div id={'m-' + open.id} className="rounded-2xl">
            <div className={`p-4 rounded-2xl ${ocs.bg} border ${ocs.border} flex items-center gap-4`}>
              <span className="text-5xl">{MOOD_CATEGORIES[ol.category]?.icon}</span>
              <div className="flex-1">
                <p className={`text-xl font-black ${ocs.text}`}>{ol.emotion || '감정 없음'}</p>
                <p className="text-xs font-bold text-gray-500 mb-1">{MOOD_CATEGORIES[ol.category]?.label} · {INTENSITY_LABELS[(Number(ol.intensity) || 3) - 1] || ''}</p>
                <div className="flex gap-1">{[1, 2, 3, 4, 5].map((n) => <span key={n} className={`h-2 flex-1 rounded-full ${n <= Number(ol.intensity) ? ocs.bar : 'bg-white'}`} />)}</div>
              </div>
            </div>
            <p className="text-xs font-bold text-gray-400 mt-4 mb-1">왜 그런 마음이 들었나요?</p>
            <p className="text-base text-gray-800 bg-gray-50 p-4 rounded-xl border border-gray-100 whitespace-pre-wrap leading-relaxed">{ol.reason || '메모 없음'}</p>
            <div className="mt-3">
              <CommentBox studentId={open.id} date={date} initialComment={ol.comment || ''} callAPI={callAPI} th={th}
                onSaved={(c) => setData((prev) => ({ ...prev, moodLogs: (prev.moodLogs || []).map((l) => (String(l?.userId) === String(open.id) && l?.date === date) ? { ...l, comment: c } : l) }))} />
              <ReplyView key={open.id + date} reply={ol.studentReply || ''} seen={ol.replySeen} markAction="markMoodReplySeen" markPayload={{ userId: open.id, date }} callAPI={callAPI} onSeen={() => onReplySeen(open.id, date)} />
            </div>
          </div>
        ) : (
          <div id={'m-' + open.id} className="text-center py-12 text-gray-400">
            <div className="text-5xl mb-3 grayscale opacity-50">⬜</div>
            <p className="font-bold">{date} 에는 아직 감정을 남기지 않았어요.</p>
          </div>
        ))}
      </Drawer>
    </div>
  );
}

/* ============================== ② 글 ============================== */
const TYPES = Object.values(WRITING_TYPES);
const byDateDesc = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
const hasCmt = (w) => !!(w?.teacherComment && w.teacherComment.trim());
const newReply = (w) => !!(w?.studentReply && w.studentReply.trim() && !w.replySeen);
const newRev = (w) => !!(w?.rev && w.revSeen === false);   // 🌱 다시 쓴 글을 아직 안 봄

/* 글 하나: 최종본이 먼저, 초안·AI 피드백은 접어 둠 */
function WritingCard({ w, th, teacherSettings, showDate, CommentBox, ReplyView, callAPI, onSaved, onReplySeen }) {
  const t = WRITING_TYPES[w?.type] || { icon: '📝', title: '글' };
  const fresh = newRev(w);
  // 다시 쓴 글은 카드를 열어 본 것으로 읽음 처리 (배지는 이 창을 닫을 때까지 남겨 둔다)
  useEffect(() => { if (fresh && callAPI) callAPI('markRevSeen', { writingId: w.id }); }, [w.id]);
  const edited = w.originalDraft && w.final && squash(w.originalDraft) !== squash(w.final);
  return (
    <div id={'w-' + w.id} className="bg-white rounded-2xl p-4 border border-gray-200 shadow-sm flex flex-col gap-3">
      <div className="flex items-center gap-2 flex-wrap">
        <span className={`text-sm font-bold text-white px-3 py-1.5 rounded-full ${th.primary}`}>{t.icon} {t.title}</span>
        {showDate && <span className="text-xs font-bold bg-gray-100 text-gray-500 px-2.5 py-1 rounded-full">{w.date}</span>}
        {hasCmt(w) ? <span className="text-xs font-bold bg-indigo-100 text-indigo-600 px-2.5 py-1 rounded-full">💬 댓글 완료</span> : <span className="text-xs font-bold bg-orange-100 text-orange-600 px-2.5 py-1 rounded-full">댓글 기다림</span>}
        {w.isPublic && <span className="text-xs font-bold bg-emerald-100 text-emerald-700 px-2.5 py-1 rounded-full">🌏 담벼락</span>}
        {w.rev && <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${fresh ? 'bg-emerald-500 text-white' : 'bg-emerald-100 text-emerald-700'}`}>🌱 다시 쓴 글{w.rev.n > 1 ? ' ' + w.rev.n + '번째' : ''}{fresh ? ' · 새 글' : ''}</span>}
      </div>
      {w.type === 'geulttong' && (
        <p className="text-sm font-bold text-yellow-900 bg-yellow-50 border border-yellow-200 rounded-xl px-3 py-2">💡 {w.topic || teacherSettings?.topic || '주제 없음'}</p>
      )}
      {w.rev ? (
        <div data-rev-card>
          <p className="text-xs font-bold text-emerald-700 mb-1">🌱 댓글을 받고 다시 쓴 글 — 처음 낸 글과 달라진 곳에 색</p>
          <ChangeView before={w.final} after={w.rev.text} className="text-[15px] text-gray-900 bg-emerald-50/60 border border-emerald-200 p-4 rounded-xl" />
          <details className="mt-2 rounded-xl bg-gray-50 border border-gray-100">
            <summary className="cursor-pointer select-none px-3 py-2 text-sm font-bold text-gray-500">📄 처음 낸 글 보기</summary>
            <div className="px-3 pb-3 text-sm text-gray-700 whitespace-pre-wrap leading-relaxed">{w.final}</div>
          </details>
        </div>
      ) : (
        <div className="text-[15px] text-gray-900 bg-blue-50/60 border border-blue-100 p-4 rounded-xl whitespace-pre-wrap leading-relaxed">{w.final || w.originalDraft || '내용 없음'}</div>
      )}
      {(w.originalDraft || (w.feedback && typeof w.feedback === 'object')) && (
        <details className="group rounded-xl bg-gray-50 border border-gray-100">
          <summary className="cursor-pointer select-none px-3 py-2 text-sm font-bold text-gray-500">📑 초안 · ✨ AI 피드백 자세히 <span className="group-open:hidden">▾</span><span className="hidden group-open:inline">▴</span></summary>
          <div className="px-3 pb-3 space-y-3">
            {w.feedback && typeof w.feedback === 'object' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                <div className="bg-white p-3 rounded-lg border border-purple-100"><b className="text-green-700 text-xs block mb-1">👍 칭찬할 점</b>{w.feedback.strengths || ''}</div>
                <div className="bg-white p-3 rounded-lg border border-purple-100"><b className="text-orange-700 text-xs block mb-1">💡 보완할 점</b>{w.feedback.weaknesses || ''}</div>
                {w.feedback.sentenceTip && w.feedback.sentenceTip.quote && <p className="sm:col-span-2 text-xs text-gray-600">✏️ AI가 고른 문장: "{w.feedback.sentenceTip.quote}" → {w.feedback.sentenceTip.question}</p>}
              </div>
            )}
            {edited && <div><p className="text-xs font-bold text-gray-400 mb-1">AI 피드백 뒤 고친 곳 (초안 → 낸 글)</p><ChangeView before={w.originalDraft} after={w.final} className="text-sm text-gray-700 bg-white p-3 rounded-lg border border-gray-200" /></div>}
            {w.originalDraft && <div><p className="text-xs font-bold text-gray-400 mb-1">제출 초안</p><div className="text-sm text-gray-600 bg-white p-3 rounded-lg border border-gray-200 whitespace-pre-wrap leading-relaxed">{w.originalDraft}</div></div>}
          </div>
        </details>
      )}
      <div className="pt-2 border-t border-gray-100">
        <CommentBox writingId={w.id} initialComment={w.teacherComment || ''} callAPI={callAPI} onSaved={(c) => onSaved(w.id, c)} />
        <ReplyView key={w.id} reply={w.studentReply || ''} seen={w.replySeen} markAction="markWritingReplySeen" markPayload={{ writingId: w.id }} callAPI={callAPI} onSeen={() => onReplySeen(w.id)} />
      </div>
    </div>
  );
}

export function WritingBoard({ students, allWritings, allMoods, viewYear, date, today, open, setOpen, th, teacherSettings, CommentBox, ReplyView, callAPI, onCommentSaved, onReplySeen }) {
  // 기간: 'day' = 위에서 고른 날짜 / '3'·'7' = 최근 n일 / 'week' = 이번 주 / 'custom'
  const [span, setSpan] = useState('day');
  const [from, setFrom] = useState(addDays(today, -6));
  const [to, setTo] = useState(today);
  const [type, setType] = useState('');          // '' = 모든 종류
  const [typeOpen, setTypeOpen] = useState(false); // 종류 고르기 펼침
  const [who, setWho] = useState('all');         // all | missing | wait(댓글 기다림)

  // 알림에서 넘어오면 기간을 넓혀 그 글이 보이게
  useEffect(() => { if (open && open.wide) { setSpan('custom'); setFrom(open.wide); setTo(today); setType(''); setWho('all'); } }, [open && open.wide]);

  let a = date, b = date;
  if (span === '3' || span === '7') { a = addDays(today, -(Number(span) - 1)); b = today; }
  else if (span === 'week') { const dow = parseYMD(today).getDay(); a = addDays(today, dow === 0 ? -6 : 1 - dow); b = addDays(a, 6); }
  else if (span === 'custom') { a = from; b = to; }
  const multi = a !== b;

  const ws = allWritings.filter((w) => w?.date >= a && w?.date <= b && (!type || w.type === type));
  const of = (sid, tid) => ws.filter((w) => String(w.userId) === String(sid) && (!tid || w.type === tid)).sort(byDateDesc);
  // 열 = 이 기간에 제출이 있는 종류만(한눈에), 종류를 골랐으면 그 하나
  const cols = type ? TYPES.filter((t) => t.id === type) : TYPES.filter((t) => ws.some((w) => w.type === t.id));
  const doneIds = new Set(ws.map((w) => String(w.userId)));
  const waitList = students.flatMap((s) => of(s.id).filter((w) => !hasCmt(w)).reverse());   // 학생 순서 → 날짜 순
  const rows = students.filter((s) => (who === 'all' || (who === 'missing' ? !doneIds.has(String(s.id)) : of(s.id).some((w) => !hasCmt(w)))) && (!type || who === 'missing' || of(s.id).length > 0));

  // 열린 창: {sid, tid?} 학생(그 종류) / {queue:true, i} 댓글 기다리는 글 차례로 / {wid} 글 하나
  const qi = open && open.queue ? Math.min(open.i || 0, Math.max(0, waitList.length - 1)) : 0;
  let shown = [], title = '', nav = null;
  if (open && open.queue) {
    const w = waitList[qi];
    shown = w ? [w] : [];
    const s = w && students.find((x) => String(x.id) === String(w.userId));
    title = waitList.length ? <span>💬 <span className="hidden sm:inline">댓글 기다림 </span><span className="text-sm text-gray-400">{qi + 1}/{waitList.length}</span>{s ? ' · ' + s.name : ''}</span> : '💬 댓글 기다리는 글';
    nav = { prev: qi > 0 ? () => setOpen({ queue: true, i: qi - 1 }) : null, next: qi < waitList.length - 1 ? () => setOpen({ queue: true, i: qi + 1 }) : null };
  } else if (open && open.byType) {
    // 📚 이 종류 모아 읽기: 고른 종류의 글을 학생 순서대로 한 편씩
    const list = students.flatMap((x) => of(x.id, type).slice().reverse());
    const i = Math.min(open.i || 0, Math.max(0, list.length - 1)), w = list[i];
    shown = w ? [w] : [];
    const s = w && students.find((x) => String(x.id) === String(w.userId)), t = WRITING_TYPES[type] || {};
    title = <span>{t.icon} <span className="hidden sm:inline">{t.title} </span><span className="text-sm text-gray-400">{list.length ? (i + 1) + '/' + list.length : ''}</span>{s ? ' · ' + s.name : ''}</span>;
    nav = { prev: i > 0 ? () => setOpen({ byType: true, i: i - 1 }) : null, next: i < list.length - 1 ? () => setOpen({ byType: true, i: i + 1 }) : null };
  } else if (open && open.sid != null) {
    const s = students.find((x) => String(x.id) === String(open.sid));
    const all = allWritings.filter((w) => String(w.userId) === String(open.sid));
    shown = open.wid ? all.filter((w) => w.id === open.wid).concat(of(open.sid, open.tid).filter((w) => w.id !== open.wid)) : of(open.sid, open.tid);
    const t = open.tid && WRITING_TYPES[open.tid];
    title = <span>{s ? s.name : '학생'}{t ? ` · ${t.icon} ${t.title}` : ' 학생의 글'} <span className="text-sm text-gray-400">{shown.length}편</span></span>;
    const i = rows.findIndex((x) => String(x.id) === String(open.sid));
    nav = { prev: i > 0 ? () => setOpen({ sid: rows[i - 1].id, tid: open.tid }) : null, next: i >= 0 && i < rows.length - 1 ? () => setOpen({ sid: rows[i + 1].id, tid: open.tid }) : null };
  }

  /* 🆕 학생 한 명 요약(새 창 → 인쇄·PDF): 여러 날을 보고 있으면 그 기간, 하루만 보고 있으면 학년도 전체 */
  const openReport = async (sid) => {
    const s = students.find((x) => String(x.id) === String(sid)); if (!s) return;
    const win = window.open('', '_blank');
    const from = multi ? a : '0000-00-00', to = multi ? b : today;
    const mine = allWritings.filter((w) => String(w.userId) === String(sid) && w.date >= from && w.date <= to);
    const moods = (allMoods || []).filter((m) => String(m.userId) === String(sid) && m.date >= from && m.date <= to);
    const quiz = ((await callAPI('getAllQuiz')) || {})[sid] || {};
    const quizDays = Object.keys(quiz).filter((d) => d >= from && d <= to).map((d) => ({ date: d,
      vocab: quiz[d].vocab ? { score: Number(quiz[d].vocab.score) || 0, total: Number(quiz[d].vocab.total) || 5 } : null,
      reading: quiz[d].reading ? { score: Number(quiz[d].reading.score) || 0, total: Number(quiz[d].reading.total) || 5 } : null }));
    const firstDate = [].concat(mine.map((w) => w.date), moods.map((m) => m.date)).sort()[0] || to;
    const html = studentReport({ y: viewYear || '', name: s.name, from: multi ? a : firstDate, to, writings: mine, moods, skills: skillStats(quiz, multi ? a : null), quizDays });
    if (win) { win.document.open(); win.document.write(html); win.document.close(); }
    else { const url = URL.createObjectURL(new Blob([html], { type: 'text/html' })); const l = document.createElement('a'); l.href = url; l.download = s.name + ' 요약.html'; l.click(); }
  };

  const card = (w) => <WritingCard key={w.id} w={w} th={th} teacherSettings={teacherSettings} showDate={multi || (open && open.wid)} CommentBox={CommentBox} ReplyView={ReplyView} callAPI={callAPI} onSaved={onCommentSaved} onReplySeen={onReplySeen} />;
  const sel = 'p-2 rounded-xl border-2 border-gray-200 font-bold text-gray-700 bg-white text-sm focus:outline-none';

  const tcount = (tid) => new Set(allWritings.filter((w) => w?.date >= a && w?.date <= b && w.type === tid).map((w) => String(w.userId))).size;
  const allDoneN = new Set(allWritings.filter((w) => w?.date >= a && w?.date <= b).map((w) => String(w.userId))).size;
  const typesHere = TYPES.filter((t) => tcount(t.id) > 0 || t.id === type);
  return (
    <div>
      {/* 한 줄 도구: 기간 · 보기 · 댓글 기다리는 글 */}
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="기간" value={span} onChange={(e) => setSpan(e.target.value)} className={sel}>
          <option value="day">📅 {date === today ? '오늘' : date}</option>
          <option value="3">최근 3일</option>
          <option value="7">최근 7일</option>
          <option value="week">이번 주(월~일)</option>
          <option value="custom">기간 직접 고르기</option>
        </select>
        {span === 'custom' && <span className="flex items-center gap-1">
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={sel} />
          <span className="text-gray-400 font-bold">~</span>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={sel} />
        </span>}
        <div className="flex gap-1 text-sm bg-gray-100 p-1 rounded-xl">
          {[['all', '전체'], ['missing', '안 낸 학생'], ['wait', '댓글 전']].map(([k, l]) => (
            <button key={k} type="button" onClick={() => setWho(k)} className={`px-3 py-1.5 rounded-lg font-bold whitespace-nowrap ${who === k ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500'}`}>{l}</button>
          ))}
        </div>
        <button type="button" disabled={!waitList.length} onClick={() => setOpen({ queue: true, i: 0 })}
          className={`sm:ml-auto px-4 py-2 rounded-xl font-black text-sm whitespace-nowrap ${waitList.length ? 'bg-orange-500 text-white shadow hover:bg-orange-600' : 'bg-gray-100 text-gray-400'}`}>
          💬 댓글 기다리는 글 {waitList.length} ▶
        </button>
      </div>

      {/* 제출 비율 막대 + 종류 거르기 (마음 화면과 같은 모양) */}
      <p className="text-sm font-bold text-gray-500 mt-4 mb-2">
        {multi ? `${a} ~ ${b}` : a}{type ? ` · ${WRITING_TYPES[type]?.icon} ${WRITING_TYPES[type]?.title}` : ''} · 제출 <b className="text-blue-600 text-lg">{doneIds.size}</b>/{students.length}명 · 글 {ws.length}편
      </p>
      <div className="flex h-4 rounded-full overflow-hidden bg-gray-200 mb-3" aria-hidden="true">
        <div className="bg-blue-400" style={{ width: (doneIds.size / Math.max(1, students.length) * 100) + '%' }} />
      </div>
      {/* 종류: [모든 종류 ▾] 를 누르면 안에서 세부 종류를 고름 (0편인 종류도 고를 수 있음) */}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setTypeOpen(!typeOpen)} aria-expanded={typeOpen}
          className={`px-4 py-2 rounded-full text-sm font-black border-2 whitespace-nowrap ${type ? 'border-gray-800 bg-gray-800 text-white' : 'bg-white border-gray-300 text-gray-700 hover:border-gray-400'}`}>
          {type ? `${WRITING_TYPES[type]?.icon} ${WRITING_TYPES[type]?.title} ${tcount(type)}/${students.length}` : '📚 모든 종류'} {typeOpen ? '▴' : '▾'}
        </button>
        {type && <button type="button" onClick={() => setType('')} className="px-3 py-2 rounded-full text-sm font-bold text-gray-500 bg-gray-100 hover:bg-gray-200">✕ 모든 종류로</button>}
        {type && <button type="button" disabled={!tcount(type)} onClick={() => setOpen({ byType: true, i: 0 })}
          className={`px-4 py-2 rounded-full text-sm font-black whitespace-nowrap ${tcount(type) ? `${th.primary} text-white shadow` : 'bg-gray-100 text-gray-400'}`}>📖 이 종류 글 모아 읽기 ▶</button>}
        {!type && !typeOpen && typesHere.map((t) => <span key={t.id} className="text-sm font-bold text-gray-500 whitespace-nowrap">{t.icon} {tcount(t.id)}</span>)}
      </div>
      {typeOpen && (
        <div className="mt-2 p-2 rounded-2xl bg-gray-50 border border-gray-200 grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
          <button type="button" onClick={() => { setType(''); setTypeOpen(false); }}
            className={`px-3 py-2 rounded-xl text-sm font-bold border-2 text-left whitespace-nowrap ${!type ? 'border-gray-800 bg-white' : 'border-transparent bg-white hover:border-gray-300'}`}>📚 모든 종류<span className="block text-xs text-gray-400">{allDoneN}/{students.length}명</span></button>
          {TYPES.map((t) => {
            const n = tcount(t.id);
            return (
              <button key={t.id} type="button" onClick={() => { setType(t.id); setTypeOpen(false); }}
                className={`px-3 py-2 rounded-xl text-sm font-bold border-2 text-left whitespace-nowrap ${type === t.id ? 'border-gray-800 bg-white' : 'border-transparent bg-white hover:border-gray-300'} ${n ? 'text-gray-800' : 'text-gray-400'}`}>
                {t.icon} {t.title}<span className="block text-xs text-gray-400">{n}/{students.length}명</span>
              </button>
            );
          })}
        </div>
      )}
      {!typesHere.length && !type && <p className="text-sm font-bold text-gray-400 mt-2">{multi ? '이 기간에' : '이날'} 낸 글이 아직 없어요.</p>}

      {/* 학생 카드 격자: 카드마다 낸 글 종류를 아이콘으로 */}
      {students.length === 0 ? <p className="text-center text-gray-400 py-12 font-bold">아직 학생이 없어요.</p> : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2 sm:gap-3 mt-3">
          {students.map((s) => {
            const mine = of(s.id), dim = !rows.some((x) => String(x.id) === String(s.id));
            const tids = TYPES.filter((t) => mine.some((w) => w.type === t.id));
            const wait = mine.filter((w) => !hasCmt(w)).length, bell = mine.some(newReply);
            return (
              <div key={s.id} id={'wt-' + s.id}
                className={`relative rounded-2xl p-3 border-2 transition-all ${mine.length ? (wait ? 'bg-orange-50/60 border-orange-200' : 'bg-indigo-50/60 border-indigo-200') : 'bg-gray-50 border-dashed border-gray-200'} ${dim ? 'opacity-25' : ''}`}>
                <button type="button" onClick={() => setOpen({ sid: s.id })} className="w-full text-left py-1.5 -my-1.5">
                  <span className={`font-black text-base ${mine.length ? 'text-gray-800' : 'text-gray-400'}`}>{s.name}</span>
                  <span className="ml-1 text-xs font-bold text-gray-400">{mine.length ? mine.length + '편' : '아직'}</span>
                  {bell && <span className="absolute top-2 right-2 text-sm">🔔</span>}
                  {mine.some(newRev) && <span className={`absolute top-2 ${bell ? 'right-7' : 'right-2'} text-sm`} title="다시 쓴 글이 왔어요">🌱</span>}
                </button>
                <div className="flex flex-wrap gap-1.5 mt-2 min-h-[40px]">
                  {tids.map((t) => {
                    const c = mine.filter((w) => w.type === t.id), cw = c.some((w) => !hasCmt(w));
                    return (
                      <button key={t.id} type="button" title={t.title + (cw ? ' · 댓글 기다림' : ' · 댓글 완료')} aria-label={s.name + ' ' + t.title}
                        onClick={() => setOpen({ sid: s.id, tid: t.id })}
                        className={`relative w-10 h-10 rounded-xl text-xl flex items-center justify-center border-2 hover:scale-110 transition-transform ${cw ? 'bg-white border-orange-300' : 'bg-white border-indigo-300'}`}>
                        {t.icon}
                        {c.length > 1 && <span className="absolute -bottom-1 -right-1 text-[10px] font-black bg-gray-700 text-white rounded-full w-4 h-4 flex items-center justify-center">{c.length}</span>}
                        {!cw && <span className="absolute -top-1 -right-1 text-[10px]">💬</span>}
                      </button>
                    );
                  })}
                  {!tids.length && <span className="text-2xl grayscale opacity-30">📝</span>}
                </div>
              </div>
            );
          })}
        </div>
      )}
      <p className="text-xs font-bold text-gray-400 mt-3">아이콘을 누르면 그 글이, 이름을 누르면 그 학생 글 전체가 떠요. 🟧 댓글 기다림 · 🟦💬 댓글 완료 · 🔔 새 답글 · 🌱 다시 쓴 글</p>

      <Drawer wide open={!!open} onClose={() => setOpen(null)} nav={nav} title={title}>
        {open && open.queue && !waitList.length && <div className="text-center py-16"><div className="text-5xl mb-3">🎉</div><p className="font-black text-gray-700">이 기간 글에 댓글을 모두 달았어요!</p></div>}
        {open && !open.queue && !open.byType && !shown.length && <p className="text-center text-gray-400 py-16 font-bold">{multi ? '이 기간에' : '이날'} 낸 글이 없어요.</p>}
        {open && open.sid != null && (
          <div className="flex justify-end mb-3">
            <button type="button" data-report onClick={() => openReport(open.sid)} className="text-sm font-bold px-3 py-2 rounded-xl bg-white border-2 border-gray-200 text-gray-600 hover:bg-gray-50">🖨️ 이 학생 요약 한 장 <span className="font-normal text-gray-400">({multi ? '보고 있는 기간' : '학년도 전체'})</span></button>
          </div>
        )}
        <div className="space-y-4">{shown.map(card)}</div>
        {open && open.queue && waitList.length > 0 && <p className="text-xs text-gray-400 font-bold mt-3 text-center">댓글을 저장하면 다음 글이 바로 나와요.<span className="hidden lg:inline"> (← → 키로도 넘겨요)</span></p>}
      </Drawer>
    </div>
  );
}
