/* 마음 쑥쑥 글쓰기 — 원본 index.html에서 옮김 */
import { useState, useEffect, useRef, useMemo } from 'react';
import { AiStatus, JoinSetting, TopicDbSetting, ImportOld, RulesBox } from './standalone.jsx';
import { THEMES, WRITING_TYPES, MOOD_CATEGORIES, CATEGORY_STYLES, INTENSITY_LABELS, fmtDate, parseYMD, addDays, formatDateTime } from '../lib/constants.js';
import { DateSelector } from '../components/common.jsx';
import { loadMeta, saveMeta, runAction } from '../lib/api.js';
import { buildYearZip, downloadBlob } from '../lib/yearExport.js';
import { focusEl } from '../lib/focus.js';
import { TopicMaker } from './topicMaker.jsx';
import { SurveyAdmin } from './surveyAdmin.jsx';
import { StudyAdmin, GradeSetting, FlowSetting } from './studyAdmin.jsx';
import { WallView } from './wall.jsx';
import { MklSetting } from '../components/mklLink.jsx';
import { PresetChips } from '../components/presets.jsx';
import { MoodBoard, WritingBoard } from './teacherBoards.jsx';
import { askConfirm } from '../lib/ask';

/* 🆕 학년도 관리: 새 학년도 만들기, 학생 로그인 학년도 정하기 (Firebase 판에서 추가) */
function YearManager({ viewYear, onChangeYear, alertMsg }) {
  const [meta, setMeta] = useState(null);
  const now = new Date();
  const [newYear, setNewYear] = useState(String(now.getMonth() >= 10 ? now.getFullYear() + 1 : now.getFullYear()));
  const [busy, setBusy] = useState(false);
  const [exported, setExported] = useState({});   // 이번에 내보낸 학년도 (지우기 전 확인용)
  useEffect(() => { loadMeta().then(setMeta); }, []);
  if (!meta) return <p className="text-gray-400 font-bold mb-8">불러오는 중...</p>;
  const years = Object.keys(meta.years || {}).sort().reverse();

  const createYear = async () => {
    const y = String(newYear).trim();
    if (!/^20\d\d$/.test(y)) return alertMsg('학년도는 2027처럼 네 자리 숫자로 넣어주세요.');
    if (meta.years && meta.years[y]) return alertMsg(y + '학년도는 이미 있어요.');
    setBusy(true);
    const next = { ...meta, years: { ...(meta.years || {}), [y]: { label: y + '학년도', createdAt: new Date().toISOString() } } };
    if (!next.currentYear) next.currentYear = y;
    await saveMeta(next); setMeta(next); setBusy(false);
    if (!viewYear) onChangeYear(y);
    alertMsg(y + '학년도를 만들었어요.' + (next.currentYear === y ? '' : ' 학생들이 쓰게 하려면 "학생 로그인 학년도로 지정"을 눌러주세요.'));
  };
  // 📦 학년도 기록 내보내기(ZIP) — 학생별 HTML + 목록 + 선생님용 전체 백업
  const exportYear = async (y) => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await buildYearZip(y);
      downloadBlob(r.blob, r.fileName);
      setExported((e) => ({ ...e, [y]: true }));
      alertMsg(`📦 ${y}학년도 기록을 내려받았어요. (학생 ${r.students}명 · 글 ${r.writings}편 · 감정 기록 ${r.moods}번)`, null, true);
    } catch (e) { alertMsg('내보내지 못했어요: ' + e.message, null, true); }
    setBusy(false);
  };
  // 🗑️ 지난 학년도 지우기 — 내보내기 확인 + 글자 그대로 입력해야 지운다(되살릴 수 없음)
  const purgeYear = async (y) => {
    if (busy) return;
    if (!exported[y] && !await askConfirm(y + '학년도 기록을 지금 아직 내보내지 않았어요.\n지우면 되살릴 수 없어요. 먼저 [📦 내보내기]를 하는 게 좋아요.\n\n그래도 계속할까요?')) return;
    const typed = prompt('정말 지우려면 "' + y + ' 지우기"라고 그대로 써 주세요.\n\n지워지는 것: 이 학년도의 학생 계정·글·감정·설문·담벼락·어휘·독해 기록 전부\n남는 것: 글똥누기 주제 뱅크·보관함, 다른 학년도');
    if (typed == null) return;
    if (typed.trim() !== y + ' 지우기') return alertMsg('글자가 달라서 지우지 않았어요.', null, true);
    setBusy(true);
    try {
      await runAction('purgeYear', { year: y });
      const m = await loadMeta(); setMeta({ ...m });
      if (viewYear === y && m.currentYear) onChangeYear(m.currentYear);
      alertMsg('🗑️ ' + y + '학년도 기록을 모두 지웠어요.', null, true);
    } catch (e) { alertMsg('지우지 못했어요: ' + e.message + '', null, true); }
    setBusy(false);
  };
  const makeCurrent = async (y) => {
    if (!await askConfirm(y + '학년도를 학생 로그인 학년도로 바꿀까요?\n\n학생들은 이제 ' + y + '학년도에 새로 가입·로그인하게 되고, 이전 학년도 기록은 선생님만 볼 수 있어요.')) return;
    const next = { ...meta, currentYear: y };
    await saveMeta(next); setMeta(next);
    alertMsg('이제 학생들은 ' + y + '학년도로 로그인해요.');
  };

  return (
    <div className="p-6 rounded-2xl bg-emerald-50 border border-emerald-200 mb-8 space-y-4">
      <div className="space-y-2">
        {years.length === 0 && <p className="text-sm text-gray-500 font-bold">아직 만든 학년도가 없어요.</p>}
        {years.map(y => (
          <div key={y} className="flex flex-wrap items-center justify-between gap-2 p-3 bg-white rounded-xl border border-emerald-100">
            <div className="flex items-center gap-2">
              <span className="font-bold text-gray-800">{y}학년도</span>
              {meta.currentYear === y && <span className="text-xs font-bold bg-emerald-500 text-white px-2 py-0.5 rounded-full">학생 로그인 중</span>}
              {viewYear === y && <span className="text-xs font-bold bg-gray-200 text-gray-600 px-2 py-0.5 rounded-full">지금 보는 중</span>}
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 [&>button]:whitespace-nowrap">
              {viewYear !== y && <button type="button" onClick={() => onChangeYear(y)} className="tap text-xs font-bold text-gray-500 hover:underline">이 학년도 보기</button>}
              {meta.currentYear !== y && <button type="button" onClick={() => makeCurrent(y)} className="tap text-xs font-bold text-emerald-600 hover:underline">학생 로그인 학년도로 지정</button>}
              <button type="button" disabled={busy} onClick={() => exportYear(y)} className="tap text-xs font-bold text-sky-600 hover:underline">📦 내보내기</button>
              {meta.currentYear !== y && <button type="button" disabled={busy} onClick={() => purgeYear(y)} className="tap text-xs font-bold text-red-500 hover:underline">🗑️ 지우기</button>}
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2 items-center pt-2 border-t border-emerald-100">
        <input value={newYear} onChange={e => setNewYear(e.target.value)} inputMode="numeric" className="w-28 p-2 rounded-lg border font-bold" />
        <span className="text-sm font-bold text-gray-600">학년도</span>
        <button type="button" disabled={busy} onClick={createYear} className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm">➕ 새 학년도 만들기</button>
      </div>
      <p className="text-xs text-gray-500">학년도마다 학생 명단·감정·글·어휘·독해가 따로 쌓여요. 주제 뱅크는 모든 학년도가 함께 써요.</p>
      <p className="text-xs text-gray-500">🔒 학년이 끝나면 <b>📦 내보내기</b>(학생별 글·감정 기록 파일 + 선생님용 전체 백업)를 받아 두고, 정한 보관 기간이 지나면 <b>🗑️ 지우기</b>로 서버에서 없애 주세요. 학생이 로그인 중인 학년도는 지울 수 없어요.</p>
    </div>
  );
}

function MoodCommentBox({ studentId, date, initialComment, callAPI, onSaved, th }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(initialComment || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setText(initialComment || '');
    setEditing(false);
  }, [studentId, date, initialComment]);

  const hasComment = (initialComment || '').trim().length > 0;

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    const res = await callAPI('saveMoodComment', { userId: studentId, date, comment: text.trim() });
    setSaving(false);
    if (res) {
      setEditing(false);
      onSaved(text.trim());
    }
  };

  if (!editing) {
    return hasComment ? (
      <div className="mt-2 p-3 rounded-lg bg-indigo-50 border border-indigo-100 flex justify-between items-start gap-2">
        <p className="text-xs text-indigo-800 flex-1 leading-relaxed"><span className="font-bold">💬 남긴 댓글:</span> {initialComment}</p>
        <button type="button" onClick={() => setEditing(true)} className="tap text-xs font-bold text-indigo-400 hover:text-indigo-600 hover:underline flex-shrink-0">수정</button>
      </div>
    ) : (
      <button type="button" onClick={() => setEditing(true)} className="mt-2 text-xs font-bold text-gray-400 hover:text-gray-600 hover:underline">+ 댓글 달기 (선택)</button>
    );
  }

  return (
    <div className="mt-2 flex flex-col gap-2">
      <textarea
        value={text}
        onChange={e => setText(e.target.value)}
        placeholder="이 학생에게만 보이는 따뜻한 댓글을 남겨보세요"
        className="w-full p-2 text-xs rounded-lg border border-indigo-200 focus:outline-none focus:ring-2 focus:ring-indigo-300 resize-none h-16"
      />
      <PresetChips kind="mood" text={text} onPick={(p) => setText((t) => (t.trim() ? t.replace(/\s+$/, '') + ' ' + p : p))} />
      <div className="flex gap-2 justify-end">
        <button type="button" onClick={() => { setEditing(false); setText(initialComment || ''); }} className="text-xs font-bold text-gray-400 px-2">취소</button>
        <button type="button" disabled={saving} onClick={handleSave} className={`text-xs font-bold px-3 py-1 rounded-lg text-white ${saving ? 'bg-gray-400' : 'bg-indigo-500 hover:bg-indigo-600'}`}>
          {saving ? '저장중...' : '저장'}
        </button>
      </div>
    </div>
  );
}

function WritingCommentBox({ writingId, initialComment, callAPI, onSaved }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(initialComment || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setText(initialComment || '');
    setEditing(false);
  }, [writingId, initialComment]);

  const hasComment = (initialComment || '').trim().length > 0;

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    const res = await callAPI('saveWritingComment', { writingId, comment: text.trim() });
    setSaving(false);
    if (res) {
      setEditing(false);
      onSaved(text.trim());
    }
  };

  if (!editing) {
    return hasComment ? (
      <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 flex justify-between items-start gap-3">
        <div>
          <p className="text-xs font-bold text-indigo-500 mb-1">💬 남긴 댓글</p>
          <p className="text-sm text-indigo-900 whitespace-pre-wrap">{initialComment}</p>
        </div>
        <button type="button" onClick={() => setEditing(true)} className="tap text-xs font-bold text-indigo-400 hover:text-indigo-600 hover:underline flex-shrink-0">수정</button>
      </div>
    ) : (
      <button type="button" onClick={() => setEditing(true)} className="text-sm font-bold text-gray-400 hover:text-gray-600 hover:underline">+ 이 글에 댓글 달기</button>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <textarea
        value={text}
        onChange={e => setText(e.target.value)}
        placeholder="학생에게 남길 댓글을 적어주세요 (학생 본인에게 열람 화면에 표시됩니다)"
        className="w-full p-3 text-sm rounded-xl border border-indigo-200 focus:outline-none focus:ring-2 focus:ring-indigo-300 resize-none h-20"
      />
      <PresetChips kind="writing" text={text} onPick={(p) => setText((t) => (t.trim() ? t.replace(/\s+$/, '') + ' ' + p : p))} />
      <div className="flex gap-2 justify-end">
        <button type="button" onClick={() => { setEditing(false); setText(initialComment || ''); }} className="text-xs font-bold text-gray-400 px-2">취소</button>
        <button type="button" disabled={saving} onClick={handleSave} className={`text-xs font-bold px-4 py-2 rounded-lg text-white ${saving ? 'bg-gray-400' : 'bg-indigo-500 hover:bg-indigo-600'}`}>
          {saving ? '저장중...' : '댓글 저장'}
        </button>
      </div>
    </div>
  );
}

// 🆕 학생 답글을 보여주고, 처음 보이는 순간 읽음 처리하는 작은 컴포넌트 (선생님 화면용)
function StudentReplyView({ reply, seen, markAction, markPayload, callAPI, onSeen }) {
  const markedRef = useRef(false);
  useEffect(() => {
    if (reply && reply.trim() && !seen && !markedRef.current) {
      markedRef.current = true;
      callAPI(markAction, markPayload).then(res => { if (res) onSeen(); });
    }
  }, []);
  if (!reply || !reply.trim()) return null;
  return (
    <div className="mt-2 p-3 rounded-xl bg-indigo-50 border border-indigo-200">
      <p className="text-xs font-bold text-indigo-500 mb-1">💬 학생 답글</p>
      <p className="text-sm text-indigo-900 whitespace-pre-wrap">{reply}</p>
    </div>
  );
}

function TeacherDashboard({ viewYear, onChangeYear, getMeta, callAPI, teacherSettings, setTeacherSettings, today, th, alertMsg, onNotifications }) {
  const yearList = Object.keys((getMeta() && getMeta().years) || {}).sort().reverse();
  const [data, setData] = useState({ users: [], moodLogs: [], writings: [] });
  const [activeTab, setActiveTab] = useState('moods'); 
  const [selectedDate, setSelectedDate] = useState(today);
  const [newPassword, setNewPassword] = useState('');

  const [openW, setOpenW] = useState(null);       // 글 모아보기에서 열린 창 {sid, tid?, wid?} | {queue, i}
  const [moodOpen, setMoodOpen] = useState(null); // 마음 격자에서 열린 학생

  const [moodViewMode, setMoodViewMode] = useState('daily');
  const [statsStudentId, setStatsStudentId] = useState('all');
  const [statsRangeDays, setStatsRangeDays] = useState(30);

  const [wallFocus, setWallFocus] = useState(null);   // 🆕 담벼락 알림 → 그 글
  const [wallSeen, setWallSeen] = useState(null);

  const [topicBank, setTopicBank] = useState([]);
  const [bulkTopicsText, setBulkTopicsText] = useState('');
  const [newTopicText, setNewTopicText] = useState('');
  const [newTopicTips, setNewTopicTips] = useState('');
  const [editingTopicId, setEditingTopicId] = useState(null);
  const [editTopicText, setEditTopicText] = useState('');
  const [editTopicTips, setEditTopicTips] = useState('');

  const notifiedRepliesRef = useRef(false);

  /* 🆕 알림·토스트를 누르면 그 글/감정 카드로 바로 이동해서 반짝 */
  const goWriting = (w) => {
    setActiveTab('writings');
    setOpenW({ sid: w.userId, wid: w.id, wide: w.date && w.date < addDays(today, -30) ? w.date : addDays(today, -30) });
    focusEl('w-' + w.id);
  };
  const goMood = (l) => {
    setActiveTab('moods');
    setMoodViewMode('daily');
    setSelectedDate(l.date);
    setMoodOpen(l.userId);
    focusEl('m-' + l.userId);
  };

  useEffect(() => {
    callAPI('getTeacherData', { date: selectedDate }).then(res => {
      if (res) {
        setData(res);
        if (!notifiedRepliesRef.current) {
          const studentsMap = {};
          (res.users || []).forEach(u => { studentsMap[String(u.id)] = u.name; });

          const moodReplies = (res.moodLogs || []).filter(l => l.studentReply && l.studentReply.trim() && !l.replySeen);
          const writingReplies = (res.writings || []).filter(w => w.studentReply && w.studentReply.trim() && !w.replySeen);
          const totalCount = moodReplies.length + writingReplies.length;

          if (totalCount > 0) {
            let msg = '';
            let clickHandler = null;

            if (totalCount === 1 && writingReplies.length === 1) {
              const w = writingReplies[0];
              const name = studentsMap[String(w.userId)] || '학생';
              const typeName = WRITING_TYPES[w.type]?.title || '글';
              msg = `💬 ${name} 학생이 [${typeName}] 댓글에 답글을 남겼어요!`;
              clickHandler = () => goWriting(w);
            } else if (totalCount === 1 && moodReplies.length === 1) {
              const l = moodReplies[0];
              const name = studentsMap[String(l.userId)] || '학생';
              msg = `💬 ${name} 학생이 감정 댓글에 답글을 남겼어요! (${l.date})`;
              clickHandler = () => goMood(l);
            } else {
              const parts = [];
              if (moodReplies.length > 0) parts.push(`감정 답글 ${moodReplies.length}건`);
              if (writingReplies.length > 0) parts.push(`글 답글 ${writingReplies.length}건`);
              msg = `💬 학생들이 남긴 ${parts.join(', ')}이 있어요!`;
              if (writingReplies.length > 0) {
                const w = writingReplies[0];
                clickHandler = () => goWriting(w);
              } else {
                const l = moodReplies[0];
                clickHandler = () => goMood(l);
              }
            }

            alertMsg(msg, clickHandler);
          }
          notifiedRepliesRef.current = true;
        }
      }
    });
    callAPI('getSettings', {}).then(res => { if(res) setTeacherSettings(res); });
    setOpenW(null);
  }, [selectedDate]);

  useEffect(() => {
    callAPI('getTopicBank', {}).then(res => { if (res) setTopicBank(res); });
  }, []);

  // 🆕 우측 상단 알림 패널용 목록 계산 (학생 답글 모아보기)
  useEffect(() => {
    if (!onNotifications) return;
    const studentsMap = {};
    (data.users || []).forEach(u => { studentsMap[String(u.id)] = u.name; });

    const items = [];
    (data.moodLogs || []).filter(l => l.studentReply && l.studentReply.trim()).forEach(l => {
      items.push({
        key: 'moodreply-' + l.userId + '-' + l.date,
        label: `💬 ${studentsMap[String(l.userId)] || '학생'} · 감정 답글`,
        preview: l.studentReply,
        at: formatDateTime(l.replyAt) || l.date,
        seen: l.replySeen,
        sortKey: l.replyAt || l.date,
        onClick: () => goMood(l)
      });
    });
    (data.writings || []).filter(w => w.studentReply && w.studentReply.trim()).forEach(w => {
      items.push({
        key: 'writingreply-' + w.id,
        label: `💬 ${studentsMap[String(w.userId)] || '학생'} · [${WRITING_TYPES[w.type]?.title || '글'}] 답글`,
        preview: w.studentReply,
        at: formatDateTime(w.replyAt) || w.date,
        seen: w.replySeen,
        sortKey: w.replyAt || w.date,
        onClick: () => goWriting(w)
      });
    });
    /* 🆕 댓글을 받고 다시 쓴 글 */
    (data.writings || []).filter(w => w.rev).forEach(w => {
      items.push({
        key: 'rev-' + w.id + '-' + (w.rev.n || 1),
        label: `🌱 ${studentsMap[String(w.userId)] || '학생'} · [${WRITING_TYPES[w.type]?.title || '글'}] 다시 쓴 글`,
        preview: w.rev.text,
        at: formatDateTime(w.rev.at) || w.date,
        seen: w.revSeen !== false,
        sortKey: w.rev.at || w.date,
        onClick: () => goWriting(w)
      });
    });
    (data.wallComments || []).forEach(c => {
      items.push({
        key: 'wallc-' + c.id,
        label: `🧱 ${c.name} → ${c.postName || '친구'} 담벼락 글에 댓글`,
        preview: c.text,
        at: formatDateTime(c.at),
        seen: wallSeen == null ? true : (!!wallSeen && String(c.at) <= String(wallSeen)),
        sortKey: c.at || '',
        onClick: () => { setWallFocus(c.wid); setActiveTab('wall'); }
      });
    });
    items.sort((a, b) => (b.sortKey || '').localeCompare(a.sortKey || ''));
    onNotifications(items.slice(0, 60));
  }, [data, wallSeen]);
  useEffect(() => { callAPI('getWallSeen').then(v => setWallSeen(v || '')); }, []);
  useEffect(() => { if (activeTab === 'wall') setWallSeen(new Date().toISOString()); }, [activeTab]);
  // 📱 탭 줄이 화면보다 길다 — 고른 탭이 늘 보이게 옆으로 밀어 준다
  const tabsRef = useRef(null);
  useEffect(() => { const box = tabsRef.current, on = box && box.querySelector('[data-tab=on]'); if (on) box.scrollLeft = Math.max(0, on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2); }, [activeTab]);

  const writingDates = useMemo(() => {
    const set = new Set();
    (data?.writings || []).forEach(w => { if (w?.date) set.add(w.date); });
    return set;
  }, [data.writings]);

  const handleSettingsSave = async () => {
    await callAPI('updateSettings', teacherSettings);
    alertMsg("수동 변경사항이 저장되었습니다.");
  }

  const handlePasswordChange = async () => {
    if (!newPassword.trim()) return alertMsg("새로운 비밀번호를 입력해주세요.");
    await callAPI('changePassword', { newPw: newPassword });
    alertMsg("선생님 비밀번호가 안전하게 변경되었습니다!");
    setNewPassword('');
  }

  // 🆕 동의하지 않은 학생 등의 계정+전체 데이터 삭제
  const handleDeleteStudent = async (userId, name) => {
    if (!await askConfirm(`${name} 학생의 계정과 지금까지 쌓인 모든 데이터(감정 기록, 글, 어휘·독해 결과)를 영구 삭제할까요?\n\n이 작업은 되돌릴 수 없어요.`)) return;
    if (!await askConfirm(`정말 삭제할까요? 마지막 확인이에요.`)) return;
    const res = await callAPI('deleteStudentAccount', { userId });
    if (res) {
      alertMsg(`${name} 학생의 계정과 데이터를 삭제했어요.`);
      setData(prev => ({
        ...prev,
        users: (prev.users || []).filter(u => String(u?.id) !== String(userId)),
        moodLogs: (prev.moodLogs || []).filter(l => String(l?.userId) !== String(userId)),
        writings: (prev.writings || []).filter(w => String(w?.userId) !== String(userId))
      }));
    }
  };

  // 🆕 학생 이름 고치기 (명단·설문 친구 고르기·대시보드에 바로 반영)
  const handleRenameStudent = async (userId, name) => {
    const n = prompt('새 이름을 적어주세요.', name || '');
    if (n == null || !n.trim() || n.trim() === name) return;
    const res = await callAPI('renameStudent', { userId, name: n.trim() });
    if (res) {
      setData(prev => ({ ...prev, users: (prev.users || []).map(u => String(u.id) === String(userId) ? { ...u, name: res.name } : u) }));
      alertMsg('이름을 "' + res.name + '"(으)로 바꿨어요.');
    }
  };

  // 🆕 학생이 비밀번호를 잊어버렸을 때 기본값(1234)으로 초기화
  const handleResetStudentPassword = async (userId, name) => {
    if (!await askConfirm(`${name} 학생의 비밀번호를 기본값(1234)으로 초기화할까요?`)) return;
    const res = await callAPI('resetStudentPassword', { userId });
    if (res) alertMsg(`${name} 학생의 비밀번호를 1234로 초기화했어요. 학생한테 알려주고, 로그인 후 바꾸라고 안내해줘!`);
  };

  const handleWritingCommentSaved = (writingId, newComment) => {
    setData(prev => ({
      ...prev,
      writings: (prev.writings || []).map(w => String(w?.id) === String(writingId) ? { ...w, teacherComment: newComment } : w)
    }));
  };

  const markMoodReplySeenLocal = (userId, date) => {
    setData(prev => ({
      ...prev,
      moodLogs: (prev.moodLogs || []).map(l =>
        (String(l?.userId) === String(userId) && l?.date === date) ? { ...l, replySeen: true } : l
      )
    }));
  };

  const markWritingReplySeenLocal = (writingId) => {
    setData(prev => ({
      ...prev,
      writings: (prev.writings || []).map(w => String(w?.id) === String(writingId) ? { ...w, replySeen: true } : w)
    }));
  };

  const refreshTopicBank = async () => {
    const res = await callAPI('getTopicBank', {});
    if (res) setTopicBank(res);
  };

  const handleBulkAddTopics = async () => {
    if (!bulkTopicsText.trim()) return alertMsg("붙여넣을 주제를 입력해주세요.");
    const res = await callAPI('bulkAddTopics', { topicsText: bulkTopicsText });
    if (res) {
      alertMsg(`${res.added}개의 주제가 등록되었습니다!`);
      setBulkTopicsText('');
      refreshTopicBank();
    }
  };

  const handleAddSingleTopic = async () => {
    if (!newTopicText.trim()) return alertMsg("주제를 입력해주세요.");
    const res = await callAPI('addTopicBankItem', { topic: newTopicText.trim(), tips: newTopicTips.trim() });
    if (res) {
      setNewTopicText('');
      setNewTopicTips('');
      refreshTopicBank();
    }
  };

  const startEditTopic = (item) => {
    setEditingTopicId(item.id);
    setEditTopicText(item.topic);
    setEditTopicTips(item.tips);
  };

  const handleSaveEditTopic = async () => {
    const res = await callAPI('updateTopicBankItem', { id: editingTopicId, topic: editTopicText.trim(), tips: editTopicTips.trim() });
    if (res) {
      setEditingTopicId(null);
      refreshTopicBank();
    }
  };

  const handleDeleteTopic = async (id) => {
    if (!await askConfirm("이 주제를 삭제할까요?")) return;
    const res = await callAPI('deleteTopicBankItem', { id });
    if (res) refreshTopicBank();
  };

  const handleSelectBankTopic = (item) => {
    setTeacherSettings({ topic: item.topic, tips: item.tips || '' });
    alertMsg("오늘의 주제 칸에 채워졌어요! '수동으로 저장하기'를 눌러 확정해주세요.");
  };

  const students = (data?.users || []).filter(u => u?.role === 'student');
  const moodLogsToday = (data?.moodLogs || []).filter(l => l?.date === selectedDate);

  const statsStartDate = statsRangeDays >= 9999 ? null : addDays(today, -(statsRangeDays - 1));
  const statsFilteredLogs = (data?.moodLogs || []).filter(l => {
    if (!l?.category) return false;
    if (statsStudentId !== 'all' && String(l?.userId) !== String(statsStudentId)) return false;
    if (statsStartDate && l?.date < statsStartDate) return false;
    return true;
  });
  const totalStatsCount = statsFilteredLogs.length;
  const categoryCounts = Object.values(MOOD_CATEGORIES).reduce((acc, c) => {
    acc[c.id] = statsFilteredLogs.filter(l => l.category === c.id).length;
    return acc;
  }, {});
  const weekdayLabelsKo = ['일', '월', '화', '수', '목', '금', '토'];
  const weekdayCategoryCounts = weekdayLabelsKo.map((label, idx) => {
    const dayLogs = statsFilteredLogs.filter(l => {
      try { return parseYMD(l.date).getDay() === idx; } catch (e) { return false; }
    });
    const byCategory = Object.values(MOOD_CATEGORIES).reduce((acc, c) => {
      acc[c.id] = dayLogs.filter(l => l.category === c.id).length;
      return acc;
    }, {});
    return { label, total: dayLogs.length, byCategory };
  });
  const maxWeekdayTotal = Math.max(1, ...weekdayCategoryCounts.map(w => w.total));

  return (
    <div className="animate-fade-in">
      <div className="flex flex-col lg:flex-row lg:justify-between lg:items-start mb-6 gap-4">
        <div className="flex flex-col gap-2">
          <h2 className="text-2xl sm:text-3xl font-bold text-gray-800">👩‍🏫 선생님 대시보드</h2>
          {yearList.length > 0 && (
            <label className="flex items-center gap-2 text-sm font-bold text-gray-500">📚 학년도
              <select value={viewYear || ''} onChange={e => onChangeYear(e.target.value)} className="p-2 rounded-lg border-2 border-gray-200 font-bold text-gray-700 focus:outline-none bg-white">
                {yearList.map(y => <option key={y} value={y}>{y}학년도{getMeta().currentYear === y ? ' (현재)' : ''}</option>)}
              </select>
            </label>
          )}
          {!viewYear && <p className="text-sm font-bold text-red-500">아직 학년도가 없어요. "선생님 설정" 탭에서 학년도를 먼저 만들어주세요.</p>}
        </div>
        {/* 📱 날짜와 상관없는 탭(담벼락·설문·설정)에서는 폰에서 날짜 고르기를 접어 화면을 아낀다 */}
        <div className={['wall', 'survey', 'settings'].indexOf(activeTab) >= 0 ? 'hidden sm:block' : ''}><DateSelector selectedDate={selectedDate} onSelectDate={setSelectedDate} writingDates={writingDates} th={th} /></div>
      </div>
      
      <div ref={tabsRef} data-tabs className="tab-strip flex gap-1 sm:gap-2 mb-4 sm:mb-6 border-b-2 border-gray-200 pb-2 overflow-x-auto -mx-3 px-3 sm:mx-0 sm:px-0">
        <button onClick={()=>setActiveTab('moods')} data-tab={activeTab==='moods' ? 'on' : undefined} className={`px-3 sm:px-4 py-2.5 sm:py-2 font-bold rounded-t-xl transition-colors whitespace-nowrap flex-shrink-0 text-sm sm:text-base ${activeTab==='moods'?`${th.primary} text-white`:'text-gray-500 hover:bg-gray-100'}`}>😊 마음</button>
        <button onClick={()=>setActiveTab('writings')} data-tab={activeTab==='writings' ? 'on' : undefined} className={`px-3 sm:px-4 py-2.5 sm:py-2 font-bold rounded-t-xl transition-colors whitespace-nowrap flex-shrink-0 text-sm sm:text-base ${activeTab==='writings'?`${th.primary} text-white`:'text-gray-500 hover:bg-gray-100'}`}>📝 글 모아보기</button>
        <button onClick={()=>setActiveTab('vocabReading')} data-tab={activeTab==='vocabReading' ? 'on' : undefined} className={`px-3 sm:px-4 py-2.5 sm:py-2 font-bold rounded-t-xl transition-colors whitespace-nowrap flex-shrink-0 text-sm sm:text-base ${activeTab==='vocabReading'?`${th.primary} text-white`:'text-gray-500 hover:bg-gray-100'}`}>어휘·독해·수준</button>
        <button onClick={()=>{ setWallFocus(null); setActiveTab('wall'); }} data-tab={activeTab==='wall' ? 'on' : undefined} className={`px-3 sm:px-4 py-2.5 sm:py-2 font-bold rounded-t-xl transition-colors whitespace-nowrap flex-shrink-0 text-sm sm:text-base ${activeTab==='wall'?`${th.primary} text-white`:'text-gray-500 hover:bg-gray-100'}`}>담벼락</button>
        <button onClick={()=>setActiveTab('survey')} data-tab={activeTab==='survey' ? 'on' : undefined} className={`px-3 sm:px-4 py-2.5 sm:py-2 font-bold rounded-t-xl transition-colors whitespace-nowrap flex-shrink-0 text-sm sm:text-base ${activeTab==='survey'?`${th.primary} text-white`:'text-gray-500 hover:bg-gray-100'}`}>학급살이 설문</button>
        <button onClick={()=>setActiveTab('settings')} data-tab={activeTab==='settings' ? 'on' : undefined} className={`px-3 sm:px-4 py-2.5 sm:py-2 font-bold rounded-t-xl transition-colors whitespace-nowrap flex-shrink-0 text-sm sm:text-base ${activeTab==='settings'?`${th.primary} text-white`:'text-gray-500 hover:bg-gray-100'}`}>선생님 설정</button>
      </div>

      <div className={`p-3 sm:p-6 rounded-3xl shadow-lg bg-white`}>
        
        {activeTab === 'moods' && (
          <div className="animate-fade-in">
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 mb-6">
              <h3 className="text-xl font-bold flex items-center gap-2">😊 우리 반 마음 <span className="text-sm font-bold text-gray-400">{moodViewMode === 'daily' ? selectedDate : ''}</span></h3>
              <div className="flex gap-2 text-sm bg-gray-200 p-1 rounded-xl w-full sm:w-auto">
                <button onClick={() => setMoodViewMode('daily')} className={`flex-1 sm:flex-none px-4 py-2 rounded-lg font-bold transition-all ${moodViewMode === 'daily' ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}>📅 이날 한눈에</button>
                <button onClick={() => setMoodViewMode('stats')} className={`flex-1 sm:flex-none px-4 py-2 rounded-lg font-bold transition-all ${moodViewMode === 'stats' ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}>📊 감정 통계</button>
              </div>
            </div>

            {moodViewMode === 'daily' ? (
              <MoodBoard students={students} logs={moodLogsToday} allLogs={data?.moodLogs || []} date={selectedDate} openId={moodOpen} setOpenId={setMoodOpen}
                CommentBox={MoodCommentBox} ReplyView={StudentReplyView} callAPI={callAPI} th={th} setData={setData} onReplySeen={markMoodReplySeenLocal} />
            ) : (
              <div className="animate-fade-in space-y-6">
                <div className="flex flex-wrap gap-3 items-center bg-gray-50 p-4 rounded-2xl border border-gray-200">
                  <select value={statsStudentId} onChange={e => setStatsStudentId(e.target.value)} className="p-2 rounded-lg border-2 border-gray-200 font-bold text-gray-700 focus:outline-none">
                    <option value="all">전체 학생</option>
                    {students.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                  <div className="flex gap-2 text-sm bg-white p-1 rounded-xl border border-gray-200">
                    <button onClick={() => setStatsRangeDays(7)} className={`px-3 py-1.5 rounded-lg font-bold transition-all ${statsRangeDays === 7 ? 'bg-gray-800 text-white' : 'text-gray-500 hover:bg-gray-100'}`}>최근 7일</button>
                    <button onClick={() => setStatsRangeDays(30)} className={`px-3 py-1.5 rounded-lg font-bold transition-all ${statsRangeDays === 30 ? 'bg-gray-800 text-white' : 'text-gray-500 hover:bg-gray-100'}`}>최근 30일</button>
                    <button onClick={() => setStatsRangeDays(9999)} className={`px-3 py-1.5 rounded-lg font-bold transition-all ${statsRangeDays === 9999 ? 'bg-gray-800 text-white' : 'text-gray-500 hover:bg-gray-100'}`}>전체 기간</button>
                  </div>
                  <span className="text-xs font-bold text-gray-400 ml-auto">총 {totalStatsCount}건 기록됨</span>
                </div>

                {totalStatsCount === 0 ? (
                  <p className="text-center text-gray-400 py-12 font-bold">이 조건에는 기록된 감정이 없어요.</p>
                ) : (
                  <>
                    <div className="p-6 rounded-3xl bg-gray-50 border border-gray-200">
                      <h4 className="font-bold text-gray-800 mb-4">🎨 계열별 빈도</h4>
                      <div className="space-y-3">
                        {Object.values(MOOD_CATEGORIES).map(c => {
                          const count = categoryCounts[c.id] || 0;
                          const pct = totalStatsCount > 0 ? Math.round((count / totalStatsCount) * 100) : 0;
                          return (
                            <div key={c.id}>
                              <div className="flex justify-between text-sm font-bold text-gray-600 mb-1">
                                <span>{c.icon} {c.label}</span>
                                <span>{count}건 ({pct}%)</span>
                              </div>
                              <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden">
                                <div className={`h-full ${CATEGORY_STYLES[c.id].bar} transition-all`} style={{ width: `${pct}%` }}></div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="p-6 rounded-3xl bg-gray-50 border border-gray-200">
                      <h4 className="font-bold text-gray-800 mb-4">📆 요일별 빈도</h4>
                      <div className="space-y-3">
                        {weekdayCategoryCounts.map(w => (
                          <div key={w.label} className="flex items-center gap-3">
                            <span className="w-6 text-sm font-bold text-gray-500">{w.label}</span>
                            <div className="flex-1 flex bg-gray-200 rounded-full h-5 overflow-hidden">
                              {Object.values(MOOD_CATEGORIES).map(c => {
                                const cnt = w.byCategory[c.id] || 0;
                                if (cnt === 0) return null;
                                const widthPct = maxWeekdayTotal > 0 ? (cnt / maxWeekdayTotal) * 100 : 0;
                                return <div key={c.id} className={CATEGORY_STYLES[c.id].bar} style={{ width: `${widthPct}%` }} title={`${c.label} ${cnt}건`}></div>;
                              })}
                            </div>
                            <span className="w-10 text-xs font-bold text-gray-400 text-right">{w.total}건</span>
                          </div>
                        ))}
                      </div>
                      <div className="flex flex-wrap gap-3 mt-4 pt-4 border-t border-gray-200">
                        {Object.values(MOOD_CATEGORIES).map(c => (
                          <span key={c.id} className="flex items-center gap-1 text-xs font-bold text-gray-500">
                            <span className={`w-3 h-3 rounded-full ${CATEGORY_STYLES[c.id].bar}`}></span> {c.label}
                          </span>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {activeTab === 'writings' && (
          <div className="animate-fade-in">
            <WritingBoard students={students} allWritings={data?.writings || []} allMoods={data?.moodLogs || []} viewYear={viewYear} date={selectedDate} today={today} open={openW} setOpen={setOpenW}
              th={th} teacherSettings={teacherSettings} CommentBox={WritingCommentBox} ReplyView={StudentReplyView} callAPI={callAPI}
              onCommentSaved={handleWritingCommentSaved} onReplySeen={markWritingReplySeenLocal} />
          </div>
        )}

        {activeTab === 'survey' && <SurveyAdmin callAPI={callAPI} alertMsg={alertMsg} students={students} />}

        {activeTab === 'vocabReading' && <StudyAdmin callAPI={callAPI} alertMsg={alertMsg} students={students} selectedDate={selectedDate} />}

        {activeTab === 'wall' && <WallView key={wallFocus || 'wall'} role="teacher" userId="teacher" callAPI={callAPI} th={th} focusWid={wallFocus} alertMsg={alertMsg} />}

        {activeTab === 'settings' && (
          <div>
            <h3 className="text-xl font-bold mb-4">🧩 우리 반 연결</h3>
            <RulesBox />
            <AiStatus />
            <JoinSetting callAPI={callAPI} alertMsg={alertMsg} />
            <TopicDbSetting callAPI={callAPI} alertMsg={alertMsg} />
            <ImportOld alertMsg={alertMsg} onDone={(y) => onChangeYear(y)} />

            <h3 className="text-xl font-bold mb-4">🎒 학년 설정</h3>
            <GradeSetting callAPI={callAPI} alertMsg={alertMsg} />
            <FlowSetting callAPI={callAPI} alertMsg={alertMsg} />
            <MklSetting callAPI={callAPI} alertMsg={alertMsg} />

            <h3 className="text-xl font-bold mb-4">📚 학년도 관리</h3>
            <YearManager viewYear={viewYear} onChangeYear={onChangeYear} alertMsg={alertMsg} />

            <h3 className="text-xl font-bold mb-4">🎲 글똥누기 주제 만들기 (AI)</h3>
            <TopicMaker callAPI={callAPI} alertMsg={alertMsg} setTeacherSettings={setTeacherSettings} />

            <h3 className="text-xl font-bold mb-4">💡 글똥누기 주제 설정</h3>
            <div className="p-6 rounded-2xl bg-yellow-50 border border-yellow-200 mb-8">
              <label className="block text-sm font-bold text-yellow-800 mb-2">오늘의 주제</label>
              <textarea className="w-full p-4 rounded-xl border focus:outline-none focus:ring-4 focus:ring-yellow-400 mb-4 font-bold text-lg resize-none" value={teacherSettings?.topic || ''} onChange={e=>setTeacherSettings({...teacherSettings, topic: e.target.value})} />
              
              <label className="block text-sm font-bold text-yellow-800 mb-2">작성 팁</label>
              <textarea className="w-full p-4 rounded-xl border focus:outline-none focus:ring-4 focus:ring-yellow-400 h-28 resize-none" value={teacherSettings?.tips || ''} onChange={e=>setTeacherSettings({...teacherSettings, tips: e.target.value})} />

              <div className="mt-6 flex justify-end gap-3">
                <button onClick={handleSettingsSave} className="px-6 py-3 rounded-xl bg-gray-600 hover:bg-gray-700 transition-colors text-white font-bold">수동으로 저장하기</button>
              </div>
            </div>

            <h3 className="text-xl font-bold mb-4">📚 주제 뱅크에서 오늘의 주제 고르기</h3>
            <div className="p-6 rounded-2xl bg-blue-50 border border-blue-200 mb-8">
              {topicBank.length === 0 ? (
                <p className="text-center text-gray-400 py-6 font-bold">등록된 주제가 없어요. 아래에서 먼저 추가해주세요!</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-80 overflow-y-auto pr-1 custom-scrollbar">
                  {topicBank.map(item => (
                    <button
                      key={item.id}
                      onClick={() => handleSelectBankTopic(item)}
                      className="text-left p-4 bg-white rounded-xl border border-blue-100 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all"
                    >
                      <p className="font-bold text-gray-800 mb-1 whitespace-pre-wrap">{item.topic}</p>
                      {item.tips && <p className="text-xs text-gray-500 line-clamp-2 whitespace-pre-wrap">💡 {item.tips}</p>}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <h3 className="text-xl font-bold mb-4">🗂️ 주제 뱅크 관리</h3>
            <div className="p-6 rounded-2xl bg-gray-50 border border-gray-200 mb-8 space-y-6">
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-2">📋 여러 주제 한 번에 등록 (한 줄에 하나씩, "주제 | 팁" 형식 가능)</label>
                <textarea
                  value={bulkTopicsText}
                  onChange={e => setBulkTopicsText(e.target.value)}
                  placeholder={"예시)\n오늘 가장 기억에 남는 순간은? | 그 순간의 느낌을 자세히 떠올려봐\n내가 좋아하는 계절과 그 이유\n친구에게 고마웠던 일 | 어떤 상황이었는지 구체적으로 적어봐"}
                  className="w-full p-4 rounded-xl border focus:outline-none focus:ring-4 focus:ring-blue-300 h-32 resize-none font-medium"
                />
                <div className="mt-2 flex justify-end">
                  <button onClick={handleBulkAddTopics} className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold">📥 일괄 추가하기</button>
                </div>
              </div>

              <div className="pt-4 border-t border-gray-200">
                <label className="block text-sm font-bold text-gray-700 mb-2">➕ 주제 하나씩 추가</label>
                <input
                  type="text"
                  value={newTopicText}
                  onChange={e => setNewTopicText(e.target.value)}
                  placeholder="주제를 입력하세요"
                  className="w-full p-3 rounded-xl border mb-2 focus:outline-none focus:ring-2 focus:ring-blue-300"
                />
                <textarea
                  value={newTopicTips}
                  onChange={e => setNewTopicTips(e.target.value)}
                  placeholder="작성 팁 (선택, 비워둬도 됩니다)"
                  className="w-full p-3 rounded-xl border mb-2 h-16 resize-none focus:outline-none focus:ring-2 focus:ring-blue-300"
                />
                <div className="flex justify-end">
                  <button onClick={handleAddSingleTopic} className="px-6 py-2 rounded-xl bg-gray-700 hover:bg-gray-800 text-white font-bold text-sm">추가</button>
                </div>
              </div>

              <div className="pt-4 border-t border-gray-200">
                <p className="text-sm font-bold text-gray-700 mb-2">📃 등록된 주제 목록 ({topicBank.length}개)</p>
                <div className="space-y-2 max-h-96 overflow-y-auto pr-1 custom-scrollbar">
                  {topicBank.map(item => (
                    <div key={item.id} className="p-4 bg-white rounded-xl border border-gray-200">
                      {editingTopicId === item.id ? (
                        <div className="flex flex-col gap-2">
                          <input type="text" value={editTopicText} onChange={e => setEditTopicText(e.target.value)} className="w-full p-2 rounded-lg border font-bold" />
                          <textarea value={editTopicTips} onChange={e => setEditTopicTips(e.target.value)} placeholder="작성 팁" className="w-full p-2 rounded-lg border h-16 resize-none text-sm" />
                          <div className="flex justify-end gap-2">
                            <button onClick={() => setEditingTopicId(null)} className="text-xs font-bold text-gray-400 px-3 py-1">취소</button>
                            <button onClick={handleSaveEditTopic} className="text-xs font-bold text-white bg-blue-500 hover:bg-blue-600 px-4 py-1 rounded-lg">저장</button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex justify-between items-start gap-3">
                          <div className="flex-1">
                            <p className="font-bold text-gray-800 whitespace-pre-wrap">{item.topic}</p>
                            {item.tips && <p className="text-xs text-gray-500 mt-1 whitespace-pre-wrap">💡 {item.tips}</p>}
                          </div>
                          <div className="flex gap-2 flex-shrink-0">
                            <button onClick={() => startEditTopic(item)} className="tap text-xs font-bold text-gray-400 hover:text-gray-700 hover:underline">수정</button>
                            <button onClick={() => handleDeleteTopic(item.id)} className="tap text-xs font-bold text-red-400 hover:text-red-600 hover:underline">삭제</button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <h3 className="text-xl font-bold mb-4">👥 학생 계정 관리</h3>
            <div className="p-6 rounded-2xl bg-red-50 border border-red-200 mb-8">
              <p className="text-sm text-gray-600 mb-4">개인정보 수집·이용에 <span className="font-bold">동의하지 않은 학생</span>의 계정과 그동안 쌓인 모든 데이터(감정 기록, 글, 어휘·독해 결과)를 삭제할 수 있어요. <span className="font-bold text-red-600">삭제하면 되돌릴 수 없어요.</span></p>
              {students.length === 0 ? (
                <p className="text-center text-gray-400 py-4 text-sm font-bold">등록된 학생이 없어요.</p>
              ) : (
                <div className="space-y-2 max-h-[26rem] sm:max-h-72 overflow-y-auto pr-1 custom-scrollbar">
                  {students.map(s => (
                    <div key={s?.id || Math.random()} className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 p-3 bg-white rounded-xl border border-gray-200">
                      <span className="font-bold text-gray-700">{s?.name || '이름없음'} <span className="text-xs text-gray-500 font-normal">({s?.id})</span></span>
                      <div className="flex flex-wrap items-center gap-2 sm:gap-3 [&>button]:whitespace-nowrap">
                        <button type="button" onClick={() => handleRenameStudent(s?.id, s?.name)} className="tap text-xs font-bold text-gray-500 hover:text-gray-800 hover:underline">이름 수정</button>
                        <button type="button" onClick={() => handleResetStudentPassword(s?.id, s?.name)} className="tap text-xs font-bold text-blue-500 hover:text-blue-700 hover:underline">비밀번호 초기화</button>
                        <button type="button" onClick={() => handleDeleteStudent(s?.id, s?.name)} className="tap text-xs font-bold text-red-500 hover:text-red-700 hover:underline">계정·데이터 삭제</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <h3 className="text-xl font-bold mb-4">🔒 선생님 비밀번호 변경</h3>
            <div className="p-6 rounded-2xl bg-gray-50 border border-gray-200">
              <label className="block text-sm font-bold text-gray-800 mb-2">새로운 비밀번호 입력</label>
              <div className="flex flex-col sm:flex-row gap-3">
                <input type="text" placeholder="새로운 비밀번호를 입력해주세요" value={newPassword} onChange={e=>setNewPassword(e.target.value)} className="sm:flex-1 min-w-0 w-full p-3 rounded-xl border focus:outline-none focus:ring-2 focus:ring-gray-400" />
                <button onClick={handlePasswordChange} className="px-6 py-3 rounded-xl bg-gray-800 text-white font-bold hover:bg-gray-900 whitespace-nowrap flex-shrink-0">비밀번호 변경</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export { MoodCommentBox, WritingCommentBox, StudentReplyView, TeacherDashboard };
