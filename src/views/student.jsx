/* 마음 쑥쑥 글쓰기 — 원본 index.html에서 옮김 */
import { useState, useEffect, useRef, useMemo } from 'react';
import { THEMES, WRITING_TYPES, MOOD_CATEGORIES, CATEGORY_STYLES, INTENSITY_LABELS, fmtDate, parseYMD, addDays, formatDateTime, weeklyType } from '../lib/constants.js';
import { MoodReplyBox } from './mood.jsx';
import { Garden, callName } from '../components/garden.jsx';

/* 글 종류마다 제 색 (아이콘 칸) — 여섯 장이 모두 같은 색이면 글자를 읽어야만 구분됐다 */
const TYPE_TINT = { geulttong: 'bg-yellow-100', diary: 'bg-sky-100', letter: 'bg-pink-100', explanatory: 'bg-teal-100', persuasive: 'bg-orange-100', bookReport: 'bg-purple-100' };
const WEEK = ['일', '월', '화', '수', '목', '금', '토'];

function StudentMenu({ userId, today, callAPI, alertMsg, onSelect, onViewWriting, onBrowsePast, onOpenVocab, onOpenReading, th, moodComment, moodCommentSeen, moodStudentReply, moodCommentAt, onMoodCommentSeen, onMoodReplySaved, onNotifications, onOpenMoodComment, onOpenMoodDetail, onOpenSurvey, onOpenWall , classCfg, teacherSettings , studentName }) {
  const [openSurveys, setOpenSurveys] = useState([]);
  useEffect(() => { callAPI('getMyOpenSurveys', { userId }).then(res => { if (res) setOpenSurveys(res); }); }, []);
  const [pastMoodComments, setPastMoodComments] = useState([]);
  useEffect(() => { callAPI('getMyMoodComments', { userId }).then(res => { if (res) setPastMoodComments(res.filter(m => m.date !== today)); }); }, []);
  const [myWritings, setMyWritings] = useState([]);
  const [wLoaded, setWLoaded] = useState(false);   // 내 글을 다 받았는지 (📌 의무 글 자동 열기는 받은 뒤에만)
  /* 🆕 담벼락: 내 공개 글에 친구가 단 댓글 → 알림 */
  const [wallNotis, setWallNotis] = useState([]);
  useEffect(() => {
    Promise.all([callAPI('getWall'), callAPI('getWallSeen')]).then(([posts, seen]) => {
      const out = [];
      (posts || []).filter(p => p.sid === userId).forEach(p => (p.comments || []).filter(c => c.sid !== userId).forEach(c => out.push({ ...c, wid: p.id, seen: !!seen && String(c.at) <= String(seen) })));
      setWallNotis(out);
    });
  }, []);
  const totalTypesCount = Object.keys(WRITING_TYPES).length;
  const [vocabDone, setVocabDone] = useState(false);
  const [readingDone, setReadingDone] = useState(false);
  const notifiedRef = useRef(false);
  const seenMarkedRef = useRef(false);
  
  useEffect(() => {
    callAPI('getStudentWritings', { userId }).then(res => {
      if (res) {
        setMyWritings(res); setWLoaded(true);
        if (!notifiedRef.current) {
          const unreadWritings = res.filter(w => w.teacherComment && w.teacherComment.trim() && !w.commentSeen);
          const unreadMood = !!(moodComment && moodComment.trim() && !moodCommentSeen);

          if (unreadWritings.length > 0 || unreadMood) {
            const parts = [];
            if (unreadMood) parts.push('오늘 감정');
            if (unreadWritings.length === 1) {
              parts.push(`[${WRITING_TYPES[unreadWritings[0].type]?.title || '글'}]`);
            } else if (unreadWritings.length > 1) {
              parts.push(`글 ${unreadWritings.length}개`);
            }
            const msg = `💌 선생님이 ${parts.join(', ')}에 댓글을 남겼어!`;

            let clickHandler = null;
            if (unreadWritings.length === 1 && !unreadMood) {
              const target = unreadWritings[0];
              clickHandler = () => onViewWriting(target);
            } else if (unreadWritings.length >= 1) {
              clickHandler = () => onBrowsePast();
            }

            alertMsg(msg, clickHandler);
          }
          notifiedRef.current = true;
        }
      }
    });
    callAPI('getVocabStatus', { userId, date: today }).then(res => {
      if (res) setVocabDone(!!res.completed);
    });
    callAPI('getReadingStatus', { userId, date: today }).then(res => {
      if (res) setReadingDone(!!res.completed);
    });
  }, []);

  useEffect(() => {
    if (moodComment && moodComment.trim() && !moodCommentSeen && !seenMarkedRef.current) {
      seenMarkedRef.current = true;
      callAPI('markMoodCommentSeen', { userId, date: today }).then(() => onMoodCommentSeen && onMoodCommentSeen());
    }
  }, [moodComment, moodCommentSeen]);

  // 🆕 우측 상단 알림 패널용 목록 계산 (선생님 댓글 모아보기)
  useEffect(() => {
    if (!onNotifications) return;
    const items = [];
    if (moodComment && moodComment.trim()) {
      items.push({
        key: 'mood-' + today,
        label: '💌 오늘 감정 댓글',
        preview: moodComment,
        at: formatDateTime(moodCommentAt) || today,
        seen: moodCommentSeen,
        sortKey: moodCommentAt || today,
        onClick: () => onOpenMoodComment && onOpenMoodComment()
      });
    }
    /* 🆕 지난 감정 댓글도 알림 내역에 남긴다 (지워야 사라짐) */
    pastMoodComments.forEach(m => {
      items.push({
        key: 'mood-' + m.date,
        label: '💌 ' + m.date.slice(5).replace('-', '/') + ' 감정 댓글',
        preview: m.comment,
        at: formatDateTime(m.commentAt) || m.date,
        seen: m.commentSeen,
        sortKey: m.commentAt || m.date,
        onClick: () => onOpenMoodDetail && onOpenMoodDetail(m.date)
      });
    });
    myWritings.filter(w => w.teacherComment && w.teacherComment.trim()).forEach(w => {
      items.push({
        key: 'writing-' + w.id,
        label: `💬 [${WRITING_TYPES[w.type]?.title || '글'}] 댓글`,
        preview: w.teacherComment,
        at: formatDateTime(w.commentAt) || w.date,
        seen: w.commentSeen,
        sortKey: w.commentAt || w.date,
        onClick: () => onViewWriting(w)
      });
    });
    wallNotis.forEach(c => {
      items.push({
        key: 'wall-' + c.id,
        label: `🧱 담벼락 댓글 · ${c.name}`,
        preview: c.text,
        at: formatDateTime(c.at),
        seen: c.seen,
        sortKey: c.at || '',
        onClick: () => onOpenWall && onOpenWall(c.wid)
      });
    });
    items.sort((a, b) => (b.sortKey || '').localeCompare(a.sortKey || ''));
    onNotifications(items.slice(0, 60));
  }, [myWritings, moodComment, moodCommentSeen, moodStudentReply, pastMoodComments, wallNotis]);

  const todayMap = useMemo(() => {
    const map = {};
    myWritings.filter(w => w.date === today).forEach(w => { map[w.type] = w; });
    return map;
  }, [myWritings, today]);

  const doneCount = Object.keys(todayMap).length;
  const isAllDone = doneCount >= totalTypesCount;

  /* 🆕 오늘 할 일 (2026-12-11): 메뉴 맨 위 한 줄. 어휘·독해 강제가 꺼져 있어도 안 한 것이 한눈에 보인다 */
  /* 📌 요일별 의무 제출(2026-12-20, 기본 월 일기·금 독서 감상문)이 선생님이 정한 '오늘의 글'보다 먼저 */
  const mustType = classCfg ? weeklyType(classCfg, today) : '';
  const todayType = mustType || (classCfg && classCfg.todayType && WRITING_TYPES[classCfg.todayType] ? classCfg.todayType : '');
  const featured = todayType ? WRITING_TYPES[todayType] : null;
  const featuredDone = featured ? todayMap[featured.id] : null;
  const openType = (type) => { const d = todayMap[type.id]; d ? onViewWriting(d) : onSelect(type.id); };
  const todo = [
    { id: 'mood', icon: '😊', label: '마음', done: true, go: () => onOpenMoodDetail && onOpenMoodDetail(today) },
    { id: 'vocab', icon: '🔤', label: '어휘', done: vocabDone, go: onOpenVocab },
    { id: 'reading', icon: '📖', label: '독해', done: readingDone, go: onOpenReading },
    { id: 'writing', icon: mustType ? '📌' : '✍️', label: featured ? featured.title : '글 한 편', done: featured ? !!featuredDone : doneCount > 0,
      go: () => (featured ? openType(featured) : (document.getElementById('writing-types') || {}).scrollIntoView && document.getElementById('writing-types').scrollIntoView({ behavior: 'smooth' })) }
  ];
  const left = todo.filter((t) => !t.done).length;
  /* 📌 의무 글 날: 아직 안 냈으면 하루 한 번(이 기기) 그 글쓰기를 바로 연다 — 뒤로 가면 메뉴로 나올 수 있음. 선생님 설정 weeklyForce 로 끔 */
  useEffect(() => {
    if (!mustType || !wLoaded || todayMap[mustType] || (classCfg && classCfg.weeklyForce === false)) return;
    const k = 'ms_must_' + userId + '_' + today;
    try { if (localStorage.getItem(k)) return; localStorage.setItem(k, '1'); } catch (e) { return; }
    alertMsg('📌 오늘은 [' + WRITING_TYPES[mustType].title + '] 꼭 내는 날이에요! 먼저 써 볼까요?', null, true);
    onSelect(mustType);
  }, [mustType, wLoaded, todayMap]);
  const rest = Object.values(WRITING_TYPES).filter((t) => !featured || t.id !== featured.id);

  return (
    <div className="mt-4 animate-fade-in">
      {/* 인사 + 창가 화분(오늘 할 일) — 이 화면의 주인공 */}
      <div id="today-todo" className="rounded-3xl shadow-md mb-6 bg-white overflow-hidden">
        <div className="flex items-end justify-between gap-3 px-5 pt-5 sm:px-7 sm:pt-6">
          <div>
            <p className="text-sm font-bold text-gray-500">{(() => { const d = parseYMD(today); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${WEEK[d.getDay()]}요일`; })()}</p>
            <h2 className="text-2xl sm:text-3xl leading-tight mt-0.5">{callName(studentName)} {left ? '오늘 화분에 꽃을 피워 볼까?' : '오늘 꽃이 다 피었어!'}</h2>
          </div>
          <span className={`flex-shrink-0 text-sm font-bold px-3 py-1.5 rounded-full ${left ? 'bg-gray-100 text-gray-600' : 'bg-emerald-100 text-emerald-700'}`}>{left ? `${left}개 남았어` : '모두 끝! 🎉'}</span>
        </div>
        <Garden todo={todo} />
      </div>

      {moodComment && moodComment.trim().length > 0 && (
        <div id="mood-comment-card" className="p-6 rounded-3xl shadow-md mb-6 bg-indigo-50 border-2 border-indigo-200 animate-fade-in-up transition-shadow">
          <p className="text-sm font-bold text-indigo-500 mb-1">💌 선생님이 네 마음에 댓글을 남겼어!</p>
          <p className="text-lg font-bold text-indigo-900 whitespace-pre-wrap">{moodComment}</p>
          <MoodReplyBox
            userId={userId}
            date={today}
            initialReply={moodStudentReply}
            callAPI={callAPI}
            onSaved={(reply) => onMoodReplySaved && onMoodReplySaved(reply)}
          />
        </div>
      )}

      {openSurveys.map(sv => (
        <button key={sv.month} type="button" onClick={() => onOpenSurvey && onOpenSurvey(sv)} className="w-full text-left p-6 rounded-3xl shadow-md mb-6 bg-white border-2 border-indigo-300 hover:-translate-y-1 hover:shadow-xl transition-all flex items-center gap-4">
          <span className="text-4xl">📋</span>
          <span className="flex-1">
            <span className="block text-xl font-bold">{Number(sv.month.split('-')[1])}월 {sv.title || '학급살이 되돌아보기'}</span>
            <span className="block text-sm font-bold text-indigo-500">이번 달을 돌아보는 설문이 열렸어! 눌러서 시작해 줘 →</span>
          </span>
        </button>
      ))}

      {/* 🆕 오늘의 글: 선생님이 정한 종류를 크게 */}
      {featured && (
        <button type="button" id="today-writing" onClick={() => openType(featured)}
          className={`w-full text-left p-6 rounded-3xl shadow-lg mb-6 border-2 transition-all hover:-translate-y-1 hover:shadow-xl ${featuredDone ? 'bg-gray-50 border-gray-200' : `bg-white ${th.borderActive}`}`}>
          <span className="flex items-center gap-4">
            <span className={`w-16 h-16 flex-shrink-0 rounded-2xl flex items-center justify-center text-4xl ${featuredDone ? 'bg-gray-200' : (TYPE_TINT[featured.id] || th.bgLight)}`}>{featuredDone ? '✅' : featured.icon}</span>
            <span className="flex-1 min-w-0">
              <span className={`block text-sm font-bold ${mustType && !featuredDone ? 'text-rose-600' : 'text-gray-500'}`}>{mustType ? `📌 ${['일', '월', '화', '수', '목', '금', '토'][parseYMD(today).getDay()]}요일은 꼭 내는 날` : '오늘의 글'}</span>
              <span className="block text-2xl font-bold">{featured.title}</span>
              {featured.id === 'geulttong' && teacherSettings && teacherSettings.topic && !featuredDone && <span className="block text-base font-bold text-gray-700 mt-1 line-clamp-2">"{teacherSettings.topic}"</span>}
              <span className={`block text-sm font-bold mt-1 ${featuredDone ? 'text-blue-600' : 'text-gray-500'}`}>{featuredDone ? '제출 완료! 눌러서 다시 보기' : '눌러서 쓰러 가기 →'}</span>
            </span>
          </span>
        </button>
      )}

      <div id="writing-types" className={`p-6 rounded-3xl shadow-md mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white bg-opacity-60 backdrop-blur-md`}>
        <div>
          <h2 className="text-2xl font-bold">{featured ? '다른 글도 써 볼까?' : '어떤 글을 써볼까?'}</h2>
          <p className="text-gray-600 mt-1">원하는 종류의 글을 하루에 한 번씩 쓸 수 있어! 이미 쓴 글은 눌러서 다시 볼 수 있어.</p>
          {isAllDone && <p className="text-sm font-bold text-blue-600 mt-2">오늘 쓸 수 있는 모든 글쓰기를 완료했어! 정말 대단해! 🏆</p>}
        </div>
        <div className="flex items-center gap-3">
          <button type="button" onClick={onBrowsePast} className="px-4 py-2 rounded-xl bg-white border border-gray-200 shadow-sm font-bold text-sm text-gray-600 hover:bg-gray-50 flex items-center gap-1 whitespace-nowrap">
            🗂️ 내 글 서랍
          </button>
          <div className={`w-16 h-16 flex-shrink-0 rounded-full flex items-center justify-center text-2xl font-bold text-white shadow-lg ${isAllDone ? 'bg-gray-400' : th.primary}`}>
            {doneCount}/{totalTypesCount}
          </div>
        </div>
      </div>

      <div className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6`}>
        {rest.map(type => {
          const doneWriting = todayMap[type.id];
          const isThisTypeDone = !!doneWriting;
          const hasComment = isThisTypeDone && doneWriting.teacherComment && doneWriting.teacherComment.trim().length > 0;
          const small = !!featured;   // 오늘의 글이 있으면 나머지는 작게

          return (
            <button
              key={type.id}
              onClick={() => openType(type)}
              className={`${small ? 'p-4 flex items-center gap-3' : 'p-6'} rounded-3xl shadow-md text-left transition-all ${isThisTypeDone ? 'bg-gray-50 hover:bg-gray-100 cursor-pointer border border-gray-200' : `${th.card} hover:-translate-y-1 hover:shadow-xl cursor-pointer`}`}
            >
              <div className={`${small ? 'w-11 h-11 text-2xl flex-shrink-0' : 'w-14 h-14 mb-4 text-3xl'} rounded-2xl flex items-center justify-center ${isThisTypeDone ? 'bg-gray-200' : (TYPE_TINT[type.id] || th.bgLight)}`}>
                {isThisTypeDone ? '✅' : type.icon}
              </div>
              <div className="min-w-0">
                <h3 className={`${small ? 'text-lg' : 'text-xl mb-2'} font-bold pointer-events-none flex items-center gap-2`}>
                  {type.title}
                  {hasComment && <span className="text-xs font-bold bg-indigo-100 text-indigo-600 px-2 py-0.5 rounded-full">💬 댓글있음</span>}
                </h3>
                {isThisTypeDone ? <p className="text-sm text-blue-600 font-bold pointer-events-none">✅ 제출 완료! 눌러서 다시 보기</p> : (!small && <p className="text-sm text-gray-500 line-clamp-2 pointer-events-none">{type.tip}</p>)}
              </div>
            </button>
          )
        })}
      </div>

      <button type="button" onClick={() => onOpenWall && onOpenWall(null)} className="w-full text-left p-5 rounded-3xl shadow-md mb-6 bg-white border-2 border-emerald-200 hover:-translate-y-1 hover:shadow-xl transition-all flex items-center gap-4">
        <span className="text-4xl">🧱</span>
        <span className="flex-1">
          <span className="block text-xl font-bold">우리 반 담벼락</span>
          <span className="block text-sm font-bold text-emerald-600">친구들이 공개한 글을 읽고 따뜻한 댓글을 달아 봐 →</span>
        </span>
        {wallNotis.some(c => !c.seen) && <span className="text-xs font-bold bg-red-500 text-white px-2 py-1 rounded-full">새 댓글</span>}
      </button>
    </div>
  );
}

export { StudentMenu };
