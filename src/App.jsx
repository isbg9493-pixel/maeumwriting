/* 마음 쑥쑥 글쓰기 — 앱 뼈대 (원본 index.html의 App을 옮김)
 * 원본과 바뀐 점: 서버 호출(callAPI)이 lib/api.js를 거친다, 새로고침해도 로그인이 유지된다,
 * 선생님은 학년도를 골라 볼 수 있다. 화면 흐름(감정 → 어휘 → 독해 → 글쓰기)은 그대로다. */
import { useState, useEffect, useRef, useMemo } from 'react';
import { THEMES, WRITING_TYPES, fmtDate } from './lib/constants.js';
import { NotificationBell } from './components/common.jsx';
import { ForcePasswordChange, LoginView } from './views/auth.jsx';
import { MoodCheckIn, MoodDetailView } from './views/mood.jsx';
import { StudentMenu } from './views/student.jsx';
import { WritingDetailView, StudentWritingsBrowse } from './views/writing.jsx';
import { WritingArea } from './views/writingArea.jsx';
import { VocabStudy, ReadingStudy } from './views/study.jsx';
import { TeacherDashboard } from './views/teacher.jsx';
import { SurveyForm } from './views/survey.jsx';
import { WallView } from './views/wall.jsx';
import { runAction, setSession, clearSession, loadMeta, getViewYear, setViewYear, getMeta, notiKey } from './lib/api.js';
import { focusEl } from './lib/focus.js';
import { initMkl, award, stopMkl, postMood } from './lib/mkl.js';
import { MklChip } from './components/mklLink.jsx';
import { rulesBand } from './views/standalone.jsx';
import { needTeacherSetup, createTeacherPassword, TEACHER_MIN, applyPendingPin } from './lib/server.js';
import { CONFIG_OK, logout as fbLogout, watchAuth, whoAmI, fbGet } from './lib/firebase.js';
import { askConfirm } from './lib/ask';

/* ⏰ 자동 로그아웃 기준 — 시험할 때는 window.__msIdleMs 로 짧게 */
const idleLimit = (role) => (typeof window !== 'undefined' && window.__msIdleMs) || (role === 'teacher' ? 60 : 20) * 60000;
const markActive = (t) => { try { localStorage.setItem('ms_last_act', String(t)); } catch (e) {} };
const lastActive = () => { try { return Number(localStorage.getItem('ms_last_act')) || 0; } catch (e) { return 0; } };

function App() {
  const [currentUser, setCurrentUser] = useState(null);
  const [theme, setTheme] = useState('mint');
  const [view, setView] = useState('boot');
  const [viewYear, setViewYearState] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [alertText, setAlertText] = useState('');
  const [alertClickHandler, setAlertClickHandler] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  
  const [teacherSettings, setTeacherSettings] = useState({ topic: '', tips: '' });
  const [selectedWritingType, setSelectedWritingType] = useState(null);
  const [todayMoodComment, setTodayMoodComment] = useState('');
  const [todayMoodCommentSeen, setTodayMoodCommentSeen] = useState(true);
  const [todayMoodStudentReply, setTodayMoodStudentReply] = useState('');
  const [todayMoodCommentAt, setTodayMoodCommentAt] = useState('');
  const [viewingWriting, setViewingWriting] = useState(null);
  const [moodDetailDate, setMoodDetailDate] = useState(null);
  const [openSurvey, setOpenSurvey] = useState(null);
  const [wallFocus, setWallFocus] = useState(null);   // 🆕 담벼락 알림 → 그 글로
  const [notifications, setNotifications] = useState([]);
  const [hiddenNotis, setHiddenNotis] = useState([]);   // 🆕 지운 알림 (지워야 안 보임)
  const visibleNotis = notifications.filter(n => hiddenNotis.indexOf(notiKey(n.key)) < 0);
  const loadHidden = () => runAction('getHiddenNotis').then(setHiddenNotis).catch(() => {});
  const deleteNotis = (keys) => {
    setHiddenNotis(prev => prev.concat(keys.map(notiKey)));
    runAction('hideNotis', { keys }).catch(() => {});
  };
  /* 🆕 감정 댓글 알림 → 메뉴의 감정 댓글 카드로 이동해서 반짝 */
  const openMoodComment = () => {
    if (view !== 'studentMenu') goStudentMenu();
    focusEl('mood-comment-card');
  };
  const [classCfg, setClassCfg] = useState(null);       // 🆕 반 설정(config): 어휘·독해 강제 여부, 오늘의 글
  const classCfgRef = useRef(null);
  const [forcedStep, setForcedStep] = useState(false); // 🆕 감정체크 후 어휘→독해 강제 진행 모드
  
  const getLocalToday = () => fmtDate(new Date());
  const today = getLocalToday();
  const th = THEMES[theme] || THEMES['mint'];

  // 🆕 onClick을 함께 넘기면 토스트를 눌렀을 때 그 동작이 실행돼요
  /* 토스트. important면 4초 동안 다른 토스트가 덮어쓰지 못한다 (예: 설문 제출 직후 메뉴의 댓글 알림이 덮는 문제) */
  const toastLock = useRef(0);
  const toastTimer = useRef(0);
  const alertMsg = (msg, onClick, important) => {
    if (!important && Date.now() < toastLock.current) return;
    if (important) toastLock.current = Date.now() + 4000;
    setAlertText(msg);
    setAlertClickHandler(() => onClick || null);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => { setAlertText(''); setAlertClickHandler(null); }, 5000);
  };

  const handleAlertClick = () => {
    if (alertClickHandler) alertClickHandler();
    setAlertText('');
    setAlertClickHandler(null);
  };

  const callAPI = async (action, payload) => {
    setIsLoading(true);
    try {
      const res = await runAction(action, payload);
      if (res) mklAfter(action, payload || {});
      return res;
    } catch (e) {
      const errMsg = e.message ? e.message.toLowerCase() : "";
      const why = (String(e.message || '').match(/\((.*)\)\s*$/) || [])[1] || '';   // 선생님이 원인을 알 수 있게 (학생에겐 작게)
      if (errMsg.includes("ai_setup")) {
        alertMsg("🔧 AI 연결 설정이 아직 안 끝났어요. 선생님께 말씀드려요." + (why ? "\n(원인: " + why + ")" : ""), null, true);
      } else if (errMsg.includes("ai_busy") || errMsg.includes("high demand") || errMsg.includes("quota exceeded") || errMsg.includes("429") || errMsg.includes("503") || errMsg.includes("rate limits")) {
        alertMsg("앗! 지금 AI 편집장님이 다른 친구들 글을 보느라 너무 바빠요! 1분만 기다렸다가 다시 눌러볼까요? ⏳" + (why ? "\n(원인: " + why + ")" : ""), null, true);
      } else if (/permission/i.test(e.message || '')) {
        alertMsg("권한이 없어요. 로그아웃했다가 다시 로그인해줘.");
      } else {
        alertMsg("통신 에러: " + e.message);
      }
      return null;
    } finally {
      setIsLoading(false);
    }
  };

  // 💰 활동을 마치면 MKL 적립 (체크보드와 연결된 학생만, 실패해도 조용히)
  const MKL_ACT = { saveMood: (p) => ['mood', p.date, '오늘 마음 기록'], submitVocabQuiz: (p) => ['vocab', p.date, '오늘의 어휘'], submitReadingQuiz: (p) => ['reading', p.date, '오늘의 독해'],
    saveWriting: (p) => ['writing', p.date + '_' + p.type, ((WRITING_TYPES[p.type] && WRITING_TYPES[p.type].title) || '글') + ' 제출'] };
  const mklAfter = (action, p) => {
    if (action === 'saveMood') postMood(p).catch(() => {});   // 💭 감정 출석 → 체크보드 출석부(선생님만 봄)
    if (!MKL_ACT[action]) return;
    const [kind, key, why] = MKL_ACT[action](p);
    award(kind, key, why).then((m) => { if (m) setTimeout(() => alertMsg(m), 1500); }).catch(() => {});
  };

  // 🆕 감정체크 등을 마친 뒤, 이미 알고 있는 어휘/독해 완료 여부로 다음 화면을 결정 (API 재호출 없음)
  // 🆕 선생님 설정 '어휘·독해 강제'(config/forceStudy)가 꺼져 있으면 바로 메뉴로 — 메뉴의 '오늘 할 일'이 안 한 것을 알려 준다
  const routeFromStatus = (vocabStatus, readingStatus, cfg) => {
    if (((cfg || classCfgRef.current) || {}).forceStudy === false) { goStudentMenu(); return; }
    if (!(vocabStatus && vocabStatus.completed)) {
      setForcedStep(true);
      setView('vocab');
      return;
    }
    if (!(readingStatus && readingStatus.completed)) {
      setForcedStep(true);
      setView('reading');
      return;
    }
    goStudentMenu();
  };

  // 🆕 로그인 직후 필요한 데이터를 받아와서 화면을 결정 (강제 비번 변경을 마친 뒤에도 재사용)
  const proceedAfterLogin = async (uid) => {
    loadHidden();
    /* 4자리로 실패하고 아이디로 들어온 경우: 4자리 열쇠(필요하면 MKL 연결까지) 만든 뒤에 MKL 시작 */
    whoAmI().then(async (me) => {
      if (!me || me.role !== 'student') return;
      const r = await applyPendingPin(me.y, me.sid).catch(() => false);
      if (r) alertMsg(r === 'linked' ? '💰 체크보드와 연결했어요! 다음부터 체크보드 비밀번호 4자리로 들어올 수 있어요.' : '🔢 다음부터 체크보드 비밀번호 4자리로 들어올 수 있어요.', null, true);
      initMkl({ y: me.y, sid: me.sid });
    }).catch(() => {});
    // 기존엔 checkTodayStatus → getSettings → getVocabStatus → getReadingStatus로 최대 4번 왕복했는데,
    // 로그인 직후 필요한 데이터를 서버에서 한 번에 묶어서 받아옴 (왕복 1회)
    const bundle = await callAPI('getLoginBundle', { userId: uid, date: today });
    if (bundle) {
      if (bundle.settings) setTeacherSettings(bundle.settings);
      if (bundle.config) { classCfgRef.current = bundle.config; setClassCfg(bundle.config); }
      const status = bundle.status;

      if (status && status.hasMood) {
        setTodayMoodComment(status.moodComment || '');
        setTodayMoodCommentSeen(status.moodCommentSeen !== false);
        setTodayMoodStudentReply(status.moodStudentReply || '');
        setTodayMoodCommentAt(status.moodCommentAt || '');
        routeFromStatus(bundle.vocabStatus, bundle.readingStatus, bundle.config);
      } else {
        setTodayMoodComment('');
        setTodayMoodCommentSeen(true);
        setTodayMoodStudentReply('');
        setView('mood');
      }
    }
  };

  /* 독립판: 로그인은 server.js 가 기기를 묶어(bind) 끝낸 상태 → 누구인지 다시 읽어 세션에 둔다 */
  const enter = async (res) => {
    if (!res) return null;
    const me = await whoAmI().catch(() => null);
    if (!me) { alertMsg('로그인 연결에 실패했어. 다시 해 줘.'); return null; }
    setSession(me);
    return res.user;
  };
  const enterTeacher = async () => {
    rulesBand();   // 🛡️ 규칙이 옛것이면 화면 위에 띠
    await loadMeta();
    setViewYearState(getViewYear());
    loadHidden();
    setView('teacherDash');
  };

  /* 새로고침해도 로그인 유지 */
  useEffect(() => {
    if (!CONFIG_OK) { setView('noconfig'); return; }
    const off = watchAuth(async (u) => {
      off();
      if (!u) { setView('login'); return; }
      try {
        const me = await whoAmI();
        if (!me) { await fbLogout(); setView('login'); return; }
        // 마지막으로 쓴 뒤 너무 오래 지났으면(기기를 그대로 두고 간 경우) 이어서 들어가지 않고 로그아웃
        const la = lastActive();
        if (la && Date.now() - la > idleLimit(me.role)) {
          stopMkl(); await fbLogout(); clearSession(); setView('login');
          alertMsg('⏰ 오래 쓰지 않아서 자동으로 로그아웃했어요. 다시 로그인해 주세요.', null, true);
          return;
        }
        setSession(me);
        if (me.role === 'teacher') { setCurrentUser({ id: 'teacher', role: 'teacher', name: '선생님' }); await enterTeacher(); return; }
        const prof = (await fbGet('years/' + me.y + '/students/' + me.sid)) || {};
        setCurrentUser({ id: me.sid, role: 'student', name: prof.name || '' });
        if (prof.mustChange) { setView('forcePasswordChange'); return; }
        await proceedAfterLogin(me.sid);
      } catch (e) { await fbLogout(); setView('login'); }
    });
  }, []);

  /** 🔢 체크보드 비밀번호로 로그인 → '' (성공) | 오류 글 (로그인 화면이 그 자리에 보여 줌) */
  const handleHubAuth = async (hubSid, idToken, pin) => {
    let out;
    setIsLoading(true);
    try { out = await runAction('loginHub', { hubSid, pin }); }   // 독립판: 체크보드가 4자리를 확인한 뒤, 같은 4자리 열쇠로 이 앱에 묶는다
    catch (e) { return e.message || '로그인하지 못했어요.'; }
    finally { setIsLoading(false); }
    const res = await enter(out);
    if (!res) return '로그인 연결에 실패했어요.';
    setCurrentUser(res);
    if (res.mustChangePassword) { setView('forcePasswordChange'); return ''; }
    await proceedAfterLogin(res.id);
    return '';
  };
  const handleAuth = async (id, pw, isLogin, isTeacher, name) => {
    if (isTeacher) {
      /* 독립판: 아직 선생님 비밀번호가 없는 새 반이면 지금 넣은 것으로 만든다 (setup 다음 첫 단계) */
      try {
        if (await needTeacherSetup()) {
          if (!await askConfirm('처음 쓰는 반이에요.\n방금 넣은 것을 선생님 비밀번호로 만들까요? (' + TEACHER_MIN + '자 이상)\n\n이 비밀번호는 다른 기기에서 선생님으로 들어올 때 써요.')) return;
          await createTeacherPassword(pw.trim());
          const me = await whoAmI(); setSession(me);
          setCurrentUser({ id: 'teacher', role: 'teacher', name: '선생님' });
          alertMsg('🔑 선생님 비밀번호를 만들었어요. 이제 학년도를 만들어 주세요(설정 → 학년도 관리).', null, true);
          await enterTeacher(); return;
        }
      } catch (e) { alertMsg(e.message); return; }
      const res = await enter(await callAPI('login', { id: 'teacher', pw: pw.trim(), isTeacher: true }));
      if (res) { setCurrentUser(res); await enterTeacher(); }
      return;
    }

    if (isLogin) {
      const res = await enter(await callAPI('login', { id: id.trim(), pw: pw.trim(), isTeacher: false }));
      if (res) {
        setCurrentUser(res);
        // 🆕 선생님이 비밀번호를 초기화한 계정이면, 다른 화면으로 못 가고 바로 비번 변경 화면으로
        if (res.mustChangePassword) {
          setView('forcePasswordChange');
          return;
        }
        await proceedAfterLogin(res.id);
      }
    } else {
      const res = await enter(await callAPI('register', { id: id.trim(), pw: pw.trim(), name: name.trim() }));
      if (res) {
        setCurrentUser(res);
        const setRes = await callAPI('getSettings', {});
        if (setRes) setTeacherSettings(setRes);
        alertMsg("가입 성공! 환영해!");
        setView('mood');
      }
    }

  };

  const logout = async () => { stopMkl(); await fbLogout(); clearSession(); setCurrentUser(null); setNotifications([]); setHiddenNotis([]); setView('login'); };

  /* ⏰ 오래 가만히 두면 자동 로그아웃 (공유 아이패드에 로그인이 남아 남이 내 글을 보는 일 막기)
   * 학생 20분 · 선생님 60분. 1분 전에 안내. 화면이 꺼졌다 켜지거나 새로 열 때도 마지막 사용 시각(ms_last_act)으로 확인.
   * 쓰던 글은 기기에 자동 저장(ms_draft_…)돼 있어서 다시 들어오면 이어 쓸 수 있다. */
  const loggedIn = !!currentUser && !['login', 'boot', 'noconfig'].includes(view);
  useEffect(() => {
    if (!loggedIn) return;
    const limit = idleLimit(currentUser.role);
    let last = Date.now(), warned = false, saved = 0;
    markActive(last);
    const poke = () => {
      last = Date.now(); warned = false;
      if (last - saved > 30000) { saved = last; markActive(last); }
    };
    const tick = () => {
      const idle = Date.now() - Math.max(last, lastActive());
      if (idle >= limit) {
        logout().then(() => alertMsg('⏰ 오래 쓰지 않아서 자동으로 로그아웃했어요. 쓰던 글은 이 기기에 남아 있어요.', null, true));
      } else if (!warned && idle >= limit - Math.min(60000, limit / 4)) {
        warned = true;
        alertMsg('⏰ 곧 자동으로 로그아웃돼요. 계속 쓰려면 화면을 눌러 주세요.', null, true);
      }
    };
    const evs = ['pointerdown', 'keydown', 'touchstart', 'wheel', 'scroll'];
    evs.forEach((e) => window.addEventListener(e, poke, { passive: true, capture: true }));
    const onVis = () => { if (document.visibilityState === 'visible') tick(); };
    document.addEventListener('visibilitychange', onVis);
    const t = setInterval(tick, Math.min(15000, limit / 6));
    return () => { evs.forEach((e) => window.removeEventListener(e, poke, { capture: true })); document.removeEventListener('visibilitychange', onVis); clearInterval(t); };
  }, [loggedIn, currentUser && currentUser.role]);
  const changeViewYear = (y) => { setViewYear(y); setViewYearState(String(y)); setNotifications([]); loadHidden(); };

  const goStudentMenu = async () => {
     setForcedStep(false);
     setView('studentMenu');
     const setRes = await callAPI('getSettings', {});
     if (setRes) setTeacherSettings(setRes);
     runAction('getConfig').then((c) => { if (c) { classCfgRef.current = c; setClassCfg(c); } }).catch(() => {});
  };

  // 🆕 감정체크 완료 후: 오늘 어휘 → 독해가 안 끝났으면 순서대로 강제 이동, 다 됐으면 학생 메뉴로
  // 어휘/독해 완료 여부를 한 번의 요청으로 같이 받아옴 (왕복 2회 → 1회)
  const routeAfterMood = async (uid) => {
    const bundle = await callAPI('getVocabReadingStatus', { userId: uid, date: today });
    routeFromStatus(bundle && bundle.vocabStatus, bundle && bundle.readingStatus);
  };

  // 🆕 강제 모드에서 어휘 학습을 마쳤을 때: 독해가 안 끝났으면 독해로, 끝났으면 메뉴로
  const handleVocabDone = async () => {
    const readingStatus = await callAPI('getReadingStatus', { userId: currentUser.id, date: today });
    if (readingStatus && readingStatus.completed) {
      goStudentMenu();
    } else {
      setView('reading');
    }
  };

  // 🆕 강제 모드에서 독해 학습까지 마쳤을 때: 학생 메뉴로
  const handleReadingDone = () => {
    goStudentMenu();
  };

  return (
    <div className={`min-h-screen transition-colors duration-500 ${th.bg} ${th.text} pb-20 relative`}>
      {/* 머리줄: 넓은 화면은 원본 그대로, 폰(sm 미만)에서는 제목을 줄이고 테마·로그아웃을 ☰ 메뉴로 */}
      <header className="relative z-50 px-3 py-3 sm:p-4 flex justify-between items-center gap-2 max-w-5xl mx-auto bg-white/70 backdrop-blur-md rounded-b-3xl shadow-sm border-b border-gray-200 mb-4 sm:mb-6">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <span className="text-xl sm:text-2xl">🌱</span>
          <h1 className="text-lg sm:text-2xl font-bold tracking-tight whitespace-nowrap">마음 쑥쑥 글쓰기</h1>
          {currentUser && currentUser.role === 'teacher' && viewYear && <span className="hidden sm:inline text-xs font-bold bg-white border border-gray-200 text-gray-500 px-2 py-1 rounded-full whitespace-nowrap">{viewYear}학년도</span>}
        </div>
        <div className="flex items-center gap-2 sm:gap-4 flex-shrink-0">
          <div className="hidden sm:flex gap-2 bg-white p-2 rounded-full shadow-md border border-gray-200">
            {Object.keys(THEMES).map(t => (
              <button key={t} type="button" aria-label={t + ' 테마'} onClick={() => setTheme(t)} className={`w-11 h-11 rounded-full border-2 ${theme === t ? 'border-gray-800 scale-110 shadow-inner' : 'border-transparent'} ${THEMES[t].btn} transition-all cursor-pointer hover:scale-110`} />
            ))}
          </div>
          {currentUser && currentUser.role === 'student' && <MklChip studentName={currentUser.name} alertMsg={alertMsg} />}
          {currentUser && <NotificationBell items={visibleNotis} th={th} onDelete={(k) => deleteNotis([k])} onClear={deleteNotis} />}
          {currentUser && (
            <button type="button" onClick={logout} className="hidden sm:flex items-center gap-1.5 text-sm font-bold bg-white px-5 py-2.5 rounded-xl shadow-md border border-gray-200 hover:bg-gray-100 transition-all text-gray-800 whitespace-nowrap">
              🏃 로그아웃
            </button>
          )}
          <div className="relative sm:hidden">
            <button type="button" aria-label="메뉴" onClick={() => setMenuOpen(!menuOpen)} className="w-10 h-10 rounded-full bg-white shadow-md border border-gray-200 flex items-center justify-center text-lg font-bold">☰</button>
            {menuOpen && (
              <>
                <div className="fixed inset-0 z-[9998]" onClick={() => setMenuOpen(false)}></div>
                <div className="absolute right-0 mt-2 w-56 bg-white rounded-2xl shadow-2xl border border-gray-200 z-[9999] p-3 space-y-3 animate-fade-in-up">
                  {currentUser && currentUser.role === 'teacher' && viewYear && <p className="text-xs font-bold text-gray-500">📚 {viewYear}학년도</p>}
                  <div>
                    <p className="text-xs font-bold text-gray-400 mb-2">화면 색</p>
                    <div className="flex gap-2">
                      {Object.keys(THEMES).map(t => (
                        <button key={t} type="button" aria-label={t + ' 테마'} onClick={() => { setTheme(t); setMenuOpen(false); }} className={`w-11 h-11 rounded-full border-2 ${theme === t ? 'border-gray-800' : 'border-transparent'} ${THEMES[t].btn}`} />
                      ))}
                    </div>
                  </div>
                  {currentUser && <button type="button" onClick={() => { setMenuOpen(false); logout(); }} className="w-full text-left text-sm font-bold px-3 py-2.5 rounded-xl bg-gray-50 hover:bg-gray-100 text-gray-800">🏃 로그아웃</button>}
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {alertText && (
        <div
          onClick={alertClickHandler ? handleAlertClick : undefined}
          className={`fixed z-[999999] bg-gray-900 text-white shadow-2xl flex items-center gap-2 animate-fade-in break-words
            left-3 right-3 bottom-4 px-4 py-3 rounded-2xl text-sm text-left
            sm:left-1/2 sm:right-auto sm:bottom-auto sm:top-24 sm:-translate-x-1/2 sm:px-6 sm:rounded-full sm:text-base sm:text-center sm:max-w-[90%] sm:w-max
            ${alertClickHandler ? 'cursor-pointer hover:bg-gray-800' : ''}`}
        >
          <span className="flex-1 sm:flex-none">🔔 {alertText}</span>
          {alertClickHandler && <span className="font-bold underline whitespace-nowrap ml-1 flex-shrink-0">보러가기 →</span>}
        </div>
      )}
      
      {isLoading && (
        <div className="fixed top-4 left-1/2 transform -translate-x-1/2 z-[999999] bg-white text-indigo-600 font-bold px-6 py-2 rounded-full shadow-lg border border-indigo-100 flex items-center gap-2 animate-bounce whitespace-nowrap text-sm sm:text-base">
          ⏳ 잠시만 기다려주세요...
        </div>
      )}

      <main className="max-w-5xl mx-auto px-3 py-2 sm:p-4 relative z-10">
        {view === 'boot' && <div className="max-w-md mx-auto mt-16 text-center text-gray-400 font-bold animate-pulse">불러오는 중... 🌱</div>}
        {view === 'noconfig' && <div className="max-w-md mx-auto mt-16 p-8 bg-white rounded-3xl shadow-xl text-center"><p className="text-xl font-bold mb-2">설정이 필요해요</p><p className="text-gray-500">선생님이 알려 준 우리 반 주소로 들어오거나, 설치 안내(setup.html)를 먼저 해 주세요.</p></div>}
        {view === 'login' && <LoginView onAuth={handleAuth} onHubAuth={handleHubAuth} th={th} />}
        {view === 'forcePasswordChange' && <ForcePasswordChange userId={currentUser.id} callAPI={callAPI} th={th} onDone={() => proceedAfterLogin(currentUser.id)} />}
        {view === 'mood' && <MoodCheckIn userId={currentUser.id} today={today} onComplete={async (data) => { await callAPI('saveMood', data); await routeAfterMood(currentUser.id); }} th={th} />}
        {view === 'studentMenu' && (
          <StudentMenu
            userId={currentUser.id}
            today={today}
            callAPI={callAPI}
            alertMsg={alertMsg}
            moodComment={todayMoodComment}
            moodCommentSeen={todayMoodCommentSeen}
            moodStudentReply={todayMoodStudentReply}
            moodCommentAt={todayMoodCommentAt}
            onMoodCommentSeen={() => setTodayMoodCommentSeen(true)}
            onMoodReplySaved={(reply) => setTodayMoodStudentReply(reply)}
            onSelect={(type) => { setSelectedWritingType(type); setView('writing'); }}
            onViewWriting={(writing) => { setViewingWriting(writing); setView('viewWriting'); }}
            onBrowsePast={() => setView('myWritingsBrowse')}
            onOpenVocab={() => { setForcedStep(false); setView('vocab'); }}
            onOpenReading={() => { setForcedStep(false); setView('reading'); }}
            onNotifications={setNotifications}
            onOpenMoodComment={openMoodComment}
            onOpenMoodDetail={(d) => { setMoodDetailDate(d); setView('moodDetail'); }}
            onOpenSurvey={(sv) => { setOpenSurvey(sv); setView('survey'); }}
            onOpenWall={(wid) => { setWallFocus(wid || null); setView('wall'); }}
            classCfg={classCfg}
            studentName={currentUser.name}
            teacherSettings={teacherSettings}
            th={th}
          />
        )}
        {view === 'writing' && <WritingArea type={selectedWritingType} userId={currentUser.id} today={today} teacherSettings={teacherSettings} callAPI={callAPI} onComplete={async (data) => { const res = await callAPI('saveWriting', data); if (res) { let pub = false; if (data.publish && res.data && res.data.id) pub = !!(await callAPI('publishWriting', { writingId: res.data.id })); goStudentMenu(); alertMsg(pub ? "멋진 글을 제출하고 담벼락에도 올렸어!" : "멋진 글을 제출했어! 내일 또 만나자!", null, true); } }} onBack={goStudentMenu} th={th} />}
        {view === 'viewWriting' && <WritingDetailView writing={viewingWriting} th={th} onBack={goStudentMenu} callAPI={callAPI} userId={currentUser.id} />}
        {view === 'wall' && <WallView key={wallFocus || 'wall'} role="student" userId={currentUser.id} callAPI={callAPI} th={th} onBack={goStudentMenu} focusWid={wallFocus} alertMsg={alertMsg} />}
        {view === 'survey' && openSurvey && <SurveyForm key={openSurvey.month} userId={currentUser.id} survey={openSurvey} callAPI={callAPI} th={th} onBack={goStudentMenu} onDone={() => { alertMsg('설문을 냈어! 솔직하게 답해 줘서 고마워.', null, true); goStudentMenu(); }} />}
        {view === 'moodDetail' && <MoodDetailView key={moodDetailDate} userId={currentUser.id} date={moodDetailDate} callAPI={callAPI} th={th} onBack={goStudentMenu} />}
        {view === 'myWritingsBrowse' && <StudentWritingsBrowse userId={currentUser.id} today={today} callAPI={callAPI} th={th} onBack={goStudentMenu} />}
        {view === 'vocab' && <VocabStudy userId={currentUser.id} today={today} callAPI={callAPI} th={th} onBack={goStudentMenu} mandatory={forcedStep} onContinue={handleVocabDone} />}
        {view === 'reading' && <ReadingStudy userId={currentUser.id} today={today} callAPI={callAPI} th={th} onBack={goStudentMenu} mandatory={forcedStep} onContinue={handleReadingDone} />}
        {view === 'teacherDash' && <TeacherDashboard key={viewYear || 'none'} viewYear={viewYear} onChangeYear={changeViewYear} getMeta={getMeta} callAPI={callAPI} teacherSettings={teacherSettings} setTeacherSettings={setTeacherSettings} today={today} th={th} alertMsg={alertMsg} onNotifications={setNotifications} />}
      </main>
    </div>
  );
}

export { App };
