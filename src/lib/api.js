/**
 * 마음 쑥쑥 글쓰기 — 서버 대응층 (예전 GAS doPost의 자리)
 *
 * 화면 코드는 예전처럼 callAPI('액션', payload)만 부른다. 이 파일이 액션마다
 *   - Firebase에서 바로 읽고 쓰거나 (빠름: 감정·글·댓글·설정·주제뱅크)
 *   - GAS에 부탁한다 (비밀이 필요한 일: 로그인, AI, 오늘의 콘텐츠, 채점, 계정 관리)
 * 돌려주는 모양은 예전 GAS와 똑같다. 그래서 화면 코드는 거의 그대로다.
 *
 * 학년도: 학생은 로그인한 학년도(토큰의 y)만, 선생님은 고른 학년도(viewYear)를 본다.
 *
 * 데이터 구조는 CLAUDE.md 3장 참고.
 */
import { fbGet, fbSet, fbUpdate, fbRemove, newKey } from './firebase.js';
import * as SV from './server.js';
import { computeLevel, effLevel } from './level.js';

const S = { role: null, y: null, sid: null, viewYear: null, meta: null };
const WID2SID = {};   // 글 id → 학생 키 (선생님 화면의 댓글 저장용)

export function setSession(info) { S.role = info && info.role; S.y = info && info.y; S.sid = info && info.sid; }
export function clearSession() { S.role = S.y = S.sid = null; }
export function getViewYear() { return S.viewYear; }
export function setViewYear(y) { S.viewYear = String(y); }
export function getMeta() { return S.meta; }
const Y = () => (S.role === 'teacher' ? S.viewYear : S.y);
const P = (sub) => 'years/' + Y() + '/' + sub;

/** 아이디 → Firebase 키 (. # $ [ ] / % 는 키에 못 쓰므로 바꿔 적는다). GAS의 fbKey_와 같아야 한다 */
export const fbKey = SV.fbKey;
const nowIso = () => new Date().toISOString();
/** 알림 키 → Firebase 키 (점 등 못 쓰는 글자 치환) */
export const notiKey = (k) => String(k).replace(/[.#$\[\]\/]/g, '_');
const toList = (obj) => (obj ? Object.keys(obj).map((k) => obj[k]) : []);

/* ───────── 예전 GAS 일은 lib/server.js 가 브라우저에서 한다 ───────── */
const ME = () => ({ role: S.role, y: S.y, sid: S.sid });
const needTeacher = () => { if (S.role !== 'teacher') throw new Error('선생님만 할 수 있어요.'); };

/* ───────── 학년도 정보 ───────── */
export async function loadMeta() {
  S.meta = (await fbGet('meta')) || { currentYear: null, years: {} };
  if (!S.viewYear) S.viewYear = S.meta.currentYear;
  return S.meta;
}
export async function saveMeta(meta) { await fbSet('meta', meta); S.meta = meta; return meta; }

/* ───────── 모양 맞추기 (예전 mapWritingRow 등과 같은 결과) ───────── */
function mapWriting(id, sid, w) {
  WID2SID[id] = sid;
  return {
    id: String(id), userId: String(sid), date: w.date || '', type: w.type || '',
    originalDraft: w.originalDraft || '', final: w.final || '', feedback: w.feedback || null, topic: w.topic || '',
    teacherComment: w.teacherComment || '', commentSeen: !!w.commentSeen, studentReply: w.studentReply || '',
    replySeen: !!w.replySeen, commentAt: w.commentAt || '', replyAt: w.replyAt || '', at: w.at || '',
    rev: w.rev && w.rev.text ? { text: w.rev.text, at: w.rev.at || '', n: Number(w.rev.n) || 1 } : null, revSeen: w.revSeen !== false
  };
}
function mapMood(date, sid, m) {
  return {
    userId: String(sid), date, category: m.category || '', emotion: m.emotion || '', intensity: Number(m.intensity || 0),
    reason: m.reason || '', comment: m.comment || '', commentSeen: !!m.commentSeen, studentReply: m.studentReply || '',
    replySeen: !!m.replySeen, commentAt: m.commentAt || '', replyAt: m.replyAt || ''
  };
}
async function quizStatus(kind, sid, date) {
  const q = await fbGet(P('quiz/' + sid + '/' + date + '/' + kind));
  return q ? Object.assign({ completed: true }, q) : { completed: false };
}

/* 🆕 학생: 내 수준의 오늘 자료 */
async function dailyFor(kind, date) {
  const lv = S.role === 'student' ? await A.myLevel() : 'mid';
  const pub = await fbGet(P('daily/' + date + '/lv/' + lv + '/' + kind));
  const out = pub || (await SV.ensureDaily(Y(), date, kind, lv));
  return out ? Object.assign({}, out, { lv }) : out;
}
/** quizSummary: 예전엔 점수 숫자, 이제 {score,total,lv} */
function summaryList(m, oldTotal) {
  return Object.keys(m || {}).map((sid) => {
    const v = m[sid];
    return typeof v === 'object' && v ? { userId: sid, score: Number(v.score) || 0, total: Number(v.total) || oldTotal, lv: v.lv || '', summary: v.summary || '' } : { userId: sid, score: Number(v) || 0, total: oldTotal, lv: '' };
  });
}

/* ───────── 액션 ───────── */
const A = {
  /* 로그인·계정 (GAS) */
  login: (p) => (p.isTeacher ? SV.teacherLogin(String(p.pw || '')) : SV.studentLogin(p)),
  register: (p) => SV.register(p),
  hubCode: () => SV.hubCodeForLogin(),
  loginHub: (p) => SV.hubLogin(p),
  changeStudentPassword: (p) => SV.changeStudentPassword(ME(), p),
  changePassword: (p) => { needTeacher(); return SV.changeTeacherPassword(p.newPw); },
  resetStudentPassword: (p) => { needTeacher(); return SV.resetStudentPassword(Object.assign({ year: Y() }, p)); },
  deleteStudentAccount: (p) => { needTeacher(); return SV.deleteStudentAccount(Object.assign({ year: Y() }, p)); },
  purgeYear: (p) => { needTeacher(); return SV.purgeYear(p); },
  importTopicDb: ({ text }) => { needTeacher(); return SV.importTopicDb(text); },
  async getTopicDbCount() { const d = (await fbGet('shared/topicDb')) || {}; return Object.keys(d).length; },

  /* 감정 */
  async saveMood(p) {
    const path = P('moods/' + p.date + '/' + p.userId);
    if (await fbGet(path + '/category')) return p;
    await fbUpdate(path, { category: p.category || '', emotion: p.emotion || '', intensity: Number(p.intensity) || 0, reason: p.reason || '', at: nowIso() });
    await fbSet(P('moodIdx/' + p.userId + '/' + p.date), true).catch(() => {});
    return p;
  },
  async saveMoodComment({ userId, date, comment }) {
    await fbUpdate(P('moods/' + date + '/' + userId), { comment: comment || '', commentSeen: false, commentAt: nowIso() });
    return { success: true, userId, date, comment: comment || '' };
  },
  async saveMoodReply({ userId, date, reply }) {
    const path = P('moods/' + date + '/' + userId);
    const c = await fbGet(path + '/comment');
    if (!c || !String(c).trim()) throw new Error('선생님 댓글이 있어야 답글을 남길 수 있어요.');
    await fbUpdate(path, { studentReply: reply || '', replySeen: false, replyAt: nowIso() });
    return { success: true, reply: reply || '' };
  },
  /* 🆕 내 감정 기록 중 선생님 댓글이 달린 것 (알림 내역용). moodIdx = 내가 감정을 남긴 날짜 목록 */
  async getMyMoodComments({ userId }) {
    const dates = Object.keys((await fbGet(P('moodIdx/' + userId))) || {}).sort().reverse().slice(0, 120);
    const moods = await Promise.all(dates.map((d) => fbGet(P('moods/' + d + '/' + userId)).then((m) => (m ? mapMood(d, userId, m) : null))));
    return moods.filter((m) => m && m.comment && m.comment.trim());
  },
  /** 🆕 내 감정 달력용: 최근 n번의 내 감정 기록 (내 글 서랍) */
  async getMyMoods({ userId, limit }) {
    const dates = Object.keys((await fbGet(P('moodIdx/' + userId))) || {}).sort().reverse().slice(0, limit || 42);
    const moods = await Promise.all(dates.map((d) => fbGet(P('moods/' + d + '/' + userId)).then((m) => (m && m.category ? mapMood(d, userId, m) : null))));
    return moods.filter(Boolean);
  },
  async getMood({ userId, date }) {
    const m = await fbGet(P('moods/' + date + '/' + userId));
    return m ? mapMood(date, userId, m) : null;
  },
  async markMoodCommentSeen({ userId, date }) { await fbUpdate(P('moods/' + date + '/' + userId), { commentSeen: true }); return { success: true }; },
  async markMoodReplySeen({ userId, date }) { await fbUpdate(P('moods/' + date + '/' + userId), { replySeen: true }); return { success: true }; },

  /* 글 */
  async saveWriting(p) {
    const sid = p.userId;
    if (await fbGet(P('writeIdx/' + sid + '/' + p.date + '/' + p.type))) throw new Error('오늘은 이미 이 종류의 글을 제출했어요! 내일 다시 도전해볼까요? 😊');
    if (!String(p.final || '').trim()) throw new Error('글이 비어 있어요.');
    const id = newKey(P('writings/' + sid));
    const up = {};
    const base = 'writings/' + sid + '/' + id + '/';
    up[base + 'date'] = p.date; up[base + 'type'] = p.type;
    up[base + 'originalDraft'] = p.originalDraft || ''; up[base + 'final'] = p.final || '';
    up[base + 'topic'] = p.topic || ''; up[base + 'at'] = nowIso();
    if (p.feedback) up[base + 'feedback'] = p.feedback;
    up['writeIdx/' + sid + '/' + p.date + '/' + p.type] = id;
    await fbUpdate('years/' + Y(), up);
    WID2SID[id] = sid;
    return { success: true, data: { id } };
  },
  async saveWritingComment({ writingId, comment }) {
    const sid = WID2SID[writingId]; if (!sid) throw new Error('해당 글을 찾을 수 없습니다.');
    await fbUpdate(P('writings/' + sid + '/' + writingId), { teacherComment: comment || '', commentSeen: false, commentAt: nowIso() });
    return { success: true, writingId, comment: comment || '' };
  },
  async saveWritingReply({ writingId, reply }) {
    const path = P('writings/' + S.sid + '/' + writingId);
    const c = await fbGet(path + '/teacherComment');
    if (!c || !String(c).trim()) throw new Error('선생님 댓글이 있어야 답글을 남길 수 있어요.');
    await fbUpdate(path, { studentReply: reply || '', replySeen: false, replyAt: nowIso() });
    return { success: true, reply: reply || '' };
  },
  /** 🆕 다시 쓰기(2차 원고): 선생님 댓글을 받은 글만. 처음 낸 글(final)은 그대로 두고 rev 에 가장 새 원고를 둔다.
   *  담벼락에 공개한 글이면 담벼락 글도 새 원고로 바꾼다(규칙이 갱신을 막으므로 내렸다가 다시 올림) */
  async saveRevision({ writingId, text }) {
    const path = P('writings/' + S.sid + '/' + writingId);
    const w = await fbGet(path);
    if (!w) throw new Error('글을 찾을 수 없어요.');
    if (!w.teacherComment || !String(w.teacherComment).trim()) throw new Error('선생님 댓글을 받은 글만 다시 쓸 수 있어요.');
    const t = String(text || '').trim().slice(0, 10000);
    const before = (w.rev && w.rev.text) || w.final || '';
    if (t.replace(/\s+/g, '') === String(before).replace(/\s+/g, '')) throw new Error('고친 곳이 없어요. 문장을 다듬어 봐요.');
    const rev = { text: t, at: nowIso(), n: (Number(w.rev && w.rev.n) || 0) + 1 };
    await fbUpdate(path, { rev, revSeen: false });
    const wall = await fbGet(P('wall/' + writingId));
    if (wall && wall.sid === S.sid) {
      try { await fbRemove(P('wall/' + writingId)); await fbSet(P('wall/' + writingId), Object.assign({}, wall, { final: t })); } catch (e) {}
    }
    return { success: true, rev };
  },
  async markRevSeen({ writingId }) {
    const sid = WID2SID[writingId]; if (!sid) return { success: false };
    await fbUpdate(P('writings/' + sid + '/' + writingId), { revSeen: true }); return { success: true };
  },
  async markWritingCommentSeen({ writingId }) { await fbUpdate(P('writings/' + S.sid + '/' + writingId), { commentSeen: true }); return { success: true }; },
  async markWritingReplySeen({ writingId }) {
    const sid = WID2SID[writingId]; if (!sid) return { success: false };
    await fbUpdate(P('writings/' + sid + '/' + writingId), { replySeen: true }); return { success: true };
  },
  async getStudentWritings({ userId }) {
    const all = (await fbGet(P('writings/' + userId))) || {};
    return Object.keys(all).map((id) => mapWriting(id, userId, all[id]));
  },

  /* 오늘 상태 묶음 (예전과 같은 모양) */
  async checkTodayStatus({ userId, date }) {
    const m = await fbGet(P('moods/' + date + '/' + userId));
    const idx = (await fbGet(P('writeIdx/' + userId + '/' + date))) || {};
    const hasMood = !!(m && m.category);
    return {
      hasMood, hasWriting: Object.keys(idx).length > 0, todayWritings: Object.keys(idx),
      moodComment: hasMood ? (m.comment || '') : '', moodCommentSeen: hasMood && m.comment ? !!m.commentSeen : true,
      moodStudentReply: hasMood ? (m.studentReply || '') : '', moodCommentAt: hasMood ? (m.commentAt || '') : ''
    };
  },
  getVocabStatus: ({ userId, date }) => quizStatus('vocab', userId, date),
  getReadingStatus: ({ userId, date }) => quizStatus('reading', userId, date),
  async getVocabReadingStatus(p) {
    const [vocabStatus, readingStatus] = await Promise.all([A.getVocabStatus(p), A.getReadingStatus(p)]);
    return { vocabStatus, readingStatus };
  },
  async getLoginBundle(p) {
    const [status, settings, vocabStatus, readingStatus, config] = await Promise.all([A.checkTodayStatus(p), A.getSettings(), A.getVocabStatus(p), A.getReadingStatus(p), A.getConfig().catch(() => null)]);
    return { status, settings, vocabStatus, readingStatus, config };
  },

  /* 선생님 대시보드 */
  async getTeacherData() {
    const [students, moods, writings, wall, wallComments] = await Promise.all([fbGet(P('students')), fbGet(P('moods')), fbGet(P('writings')), fbGet(P('wall')), fbGet(P('wallComments'))]);
    const users = Object.keys(students || {}).map((sid) => ({ id: sid, role: 'student', name: (students[sid] && students[sid].name) || '' }));
    const moodLogs = [];
    Object.keys(moods || {}).forEach((date) => Object.keys(moods[date] || {}).forEach((sid) => { if (moods[date][sid].category) moodLogs.push(mapMood(date, sid, moods[date][sid])); }));
    const list = [];
    Object.keys(writings || {}).forEach((sid) => Object.keys(writings[sid] || {}).forEach((id) => list.push(Object.assign(mapWriting(id, sid, writings[sid][id]), { isPublic: !!(wall && wall[id]) }))));
    /* 담벼락 댓글 (선생님 알림용) */
    const wallCmts = [];
    Object.keys(wallComments || {}).forEach((wid) => Object.keys(wallComments[wid] || {}).forEach((cid) => {
      const c = wallComments[wid][cid]; if (c && c.sid !== 'teacher') wallCmts.push(Object.assign({ id: cid, wid, postName: (wall && wall[wid] && wall[wid].name) || '' }, c));
    }));
    /* 친구 고르기 명단(roster)을 학생 명단과 맞춰 둔다 (예전 학생·가입 직후 학생) */
    fbGet(P('roster')).then((ro) => {
      ro = ro || {}; const up = {};
      users.forEach((u) => { if (!ro[u.id] || ro[u.id].name !== u.name) up[u.id] = { name: u.name }; });
      Object.keys(ro).forEach((sid) => { if (!students || !students[sid]) up[sid] = null; });
      if (Object.keys(up).length) return fbUpdate(P('roster'), up);
    }).catch(() => {});
    /* 감정 날짜 목록(moodIdx)이 없는 예전 기록을 한 번 채워 둔다 (학생 알림 내역에서 지난 감정 댓글을 찾을 수 있게) */
    fbGet(P('moodIdx')).then((idx) => {
      idx = idx || {}; const up = {};
      moodLogs.forEach((m) => { if (!(idx[m.userId] && idx[m.userId][m.date])) up[m.userId + '/' + m.date] = true; });
      if (Object.keys(up).length) return fbUpdate(P('moodIdx'), up);
    }).catch(() => {});
    return { users, moodLogs, writings: list, wallComments: wallCmts };
  },
  async getSettings() {
    const s = await fbGet(P('settings'));
    if (!s || s.topic == null) return { topic: '오늘 점심시간에 뭐했어?', tips: '솔직하게 적어봐!' };
    return { topic: s.topic, tips: s.tips || '', questions: toList(s.questions), starters: toList(s.starters), words: toList(s.words), archiveId: s.archiveId || '' };
  },
  /** 손으로 고친 주제 저장. 주제 글자가 바뀌면 AI 비계(질문·시작 도움·낱말)는 내용이 안 맞으므로 지운다 */
  async updateSettings(p) {
    const prev = (await fbGet(P('settings'))) || {};
    const same = prev.topic === p.topic;
    const next = { topic: p.topic || '', tips: p.tips || '' };
    if (same) ['questions', 'starters', 'words', 'archiveId'].forEach((k) => { if (prev[k] != null) next[k] = prev[k]; });
    await fbSet(P('settings'), next);
    return p;
  },

  /* 🆕 글똥누기 주제 만들기 (GAS가 주제 DB 시트 + Gemini로 만든다) → 만든 건 모두 보관함에 */
  async generateTopic(p) {
    needTeacher();
    const t = await SV.generateTopic(p, Y());
    const id = newKey('shared/topicArchive');
    const item = Object.assign({}, t, { createdAt: nowIso(), useCount: 0 });
    await fbSet('shared/topicArchive/' + id, item);
    return Object.assign({ id }, item);
  },
  async getTopicArchive() {
    const a = (await fbGet('shared/topicArchive')) || {};
    return Object.keys(a).map((id) => Object.assign({ id }, a[id], { questions: toList(a[id].questions), starters: toList(a[id].starters), words: toList(a[id].words) }))
      .sort((x, y) => String(y.createdAt || '').localeCompare(String(x.createdAt || '')));
  },
  async useArchivedTopic({ id }) {
    const t = await fbGet('shared/topicArchive/' + id);
    if (!t) throw new Error('보관함에서 주제를 찾을 수 없어요.');
    const settings = { topic: t.topic || '', tips: t.tips || '', questions: t.questions || [], starters: t.starters || [], words: t.words || [], archiveId: id };
    await fbSet(P('settings'), settings);
    await fbUpdate('shared/topicArchive/' + id, { useCount: (Number(t.useCount) || 0) + 1, lastUsed: nowIso() });
    return Object.assign({}, settings, { questions: toList(settings.questions), starters: toList(settings.starters), words: toList(settings.words) });
  },
  async deleteArchivedTopic({ id }) { await fbRemove('shared/topicArchive/' + id); return { deleted: true, id }; },

  /* ───────── 🆕 학급살이 되돌아보기 (월말 설문) ─────────
   * survey/{월}        그 달 설문 문항(열 때 복사) + open      → 같은 학년도 학생 읽기
   * surveyRes/{월}/{sid} 응답                                 → 선생님만 읽기, 학생은 한 번만 쓰기
   * surveyDone/{월}/{sid} = true                              → 학생이 냈는지 확인용
   * roster/{sid}       {name}  친구 고르기용 명단              → 같은 학년도 학생 읽기 (아이디는 안 담음) */
  async getRoster() {
    const r = (await fbGet(P('roster'))) || {};
    return Object.keys(r).map((sid) => ({ id: sid, name: (r[sid] && r[sid].name) || '' })).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  },
  async getSurveyTemplate() { return fbGet('shared/surveyTemplate'); },
  async saveSurveyTemplate(t) { await fbSet('shared/surveyTemplate', t); return t; },
  async getSurveys() { return (await fbGet(P('survey'))) || {}; },
  async openSurvey({ month, template }) {
    const cur = await fbGet(P('survey/' + month));
    if (cur) { await fbUpdate(P('survey/' + month), { open: true, reopenedAt: nowIso() }); return cur; }
    const meta = Object.assign({}, template, { month, open: true, openedAt: nowIso() });
    await fbSet(P('survey/' + month), meta);
    return meta;
  },
  async closeSurvey({ month }) { await fbUpdate(P('survey/' + month), { open: false, closedAt: nowIso() }); return true; },
  async getSurveyResponses({ month }) { return (await fbGet(P('surveyRes' + (month ? '/' + month : '')))) || {}; },
  async deleteSurveyResponses({ month }) {
    const up = {}; up['surveyRes/' + month] = null; up['surveyDone/' + month] = null; up['survey/' + month] = null;
    await fbUpdate('years/' + Y(), up);
    try { const idx = (await fbGet('shareIdx')) || {}; for (const id of Object.keys(idx)) if (String(idx[id].y) === String(Y()) && idx[id].month === month) await A.closeSurveyShare({ id }); } catch (e) { /* 규칙을 아직 안 올린 반 */ }   // 그 달 열람 링크도 닫는다
    return true;
  },
  /* 🔗 학급살이 분석 열람 링크 (lib/surveyShare.js) — share: 암호문(코드가 주소) · shareIdx: 링크 목록 · shareNames: 이름 든 원본. 뒤 둘은 선생님만 */
  async createSurveyShare({ id, code, secret, month, exp, label, box, full }) {
    const up = {};
    up['share/' + id] = { meta: { exp, label }, box: { [code]: box } };
    up['shareIdx/' + id] = { y: String(Y()), month, exp, code, secret, made: Date.now() };
    up['shareNames/' + id] = { json: JSON.stringify(full) };
    await fbUpdate('/', up); return true;
  },
  async listSurveyShares() {
    const idx = (await fbGet('shareIdx')) || {};
    return Object.keys(idx).filter((id) => String(idx[id].y) === String(Y())).map((id) => Object.assign({ id }, idx[id])).sort((a, b) => b.made - a.made);
  },
  async closeSurveyShare({ id }) { const up = {}; up['share/' + id] = null; up['shareIdx/' + id] = null; up['shareNames/' + id] = null; await fbUpdate('/', up); return true; },
  /** 학생: 지금 열려 있고 아직 안 낸 설문 */
  async getMyOpenSurveys({ userId }) {
    const all = (await fbGet(P('survey'))) || {};
    const open = Object.keys(all).filter((m) => all[m] && all[m].open).sort();
    const done = await Promise.all(open.map((m) => fbGet(P('surveyDone/' + m + '/' + userId))));
    return open.filter((m, i) => !done[i]).map((m) => Object.assign({ month: m }, all[m]));
  },
  async submitSurvey({ userId, month, answers }) {
    if (await fbGet(P('surveyDone/' + month + '/' + userId))) throw new Error('이번 달 설문은 이미 냈어요.');
    const up = {};
    up['surveyRes/' + month + '/' + userId] = Object.assign({ at: nowIso() }, answers);
    up['surveyDone/' + month + '/' + userId] = true;
    await fbUpdate('years/' + Y(), up);
    return { success: true };
  },
  /** 선생님: 학생 이름 고치기 (명단·친구 고르기에 바로 반영) */
  async renameStudent({ userId, name }) {
    const n = String(name || '').trim().slice(0, 20);
    if (!n) throw new Error('이름을 적어주세요.');
    const up = {}; up['students/' + userId + '/name'] = n; up['roster/' + userId + '/name'] = n;
    const [wall, wc] = await Promise.all([fbGet(P('wall')), fbGet(P('wallComments'))]);
    Object.keys(wall || {}).forEach((wid) => { if (wall[wid].sid === userId) up['wall/' + wid + '/name'] = n; });
    Object.keys(wc || {}).forEach((wid) => Object.keys(wc[wid] || {}).forEach((cid) => { if (wc[wid][cid].sid === userId) up['wallComments/' + wid + '/' + cid + '/name'] = n; }));
    await fbUpdate('years/' + Y(), up);
    return { success: true, name: n };
  },

  /* 🆕 알림 지우기: 지운 알림만 안 보이게 (읽은 알림은 그대로 남음) */
  async getHiddenNotis() {
    const who = S.role === 'teacher' ? 'teacher' : S.sid;
    return Object.keys((await fbGet(P('notiHidden/' + who))) || {});
  },
  async hideNotis({ keys }) {
    const who = S.role === 'teacher' ? 'teacher' : S.sid, up = {};
    (keys || []).forEach((k) => { up[notiKey(k)] = true; });
    if (Object.keys(up).length) await fbUpdate(P('notiHidden/' + who), up);
    return { success: true };
  },

  /* 🆕 자주 쓰는 댓글 단추 (선생님이 등록한 문구, 모든 학년도 공용) */
  async getCommentPresets() {
    const p = (await fbGet('shared/commentPresets')) || {};
    return { mood: toList(p.mood), writing: toList(p.writing) };
  },
  async saveCommentPresets({ kind, list }) {
    if (kind !== 'mood' && kind !== 'writing') throw new Error('알 수 없는 종류예요.');
    await fbSet('shared/commentPresets/' + kind, (list || []).map((x) => String(x).slice(0, 200)).slice(0, 12));
    return { success: true };
  },

  /* 주제 뱅크 (모든 학년도가 같이 씀) */
  async getTopicBank() {
    const b = (await fbGet('shared/topicBank')) || {};
    return Object.keys(b).map((id) => ({ id, topic: b[id].topic || '', tips: b[id].tips || '' }));
  },
  async bulkAddTopics({ topicsText }) {
    const lines = String(topicsText || '').split('\n').map((l) => l.trim()).filter(Boolean);
    const up = {};
    lines.forEach((line) => {
      const parts = line.split('|').map((x) => x.trim());
      if (parts[0]) up[newKey('shared/topicBank')] = { topic: parts[0], tips: parts.slice(1).join('|').trim() };
    });
    await fbUpdate('shared/topicBank', up);
    return { added: lines.length };
  },
  async addTopicBankItem({ topic, tips }) {
    const id = newKey('shared/topicBank');
    await fbSet('shared/topicBank/' + id, { topic: topic || '', tips: tips || '' });
    return { id, topic: topic || '', tips: tips || '' };
  },
  async updateTopicBankItem({ id, topic, tips }) { await fbUpdate('shared/topicBank/' + id, { topic: topic || '', tips: tips || '' }); return { id, topic, tips }; },
  async deleteTopicBankItem({ id }) { await fbRemove('shared/topicBank/' + id); return { deleted: true, id }; },

  /* 오늘의 어휘·독해 — 🆕 수준(상·중·하)별로 하나씩. 학생은 자기 수준 것을 받는다 (수준은 화면에 안 보여 줌)
   * 이미 만들어진 건 Firebase에서 바로, 없으면 GAS가 만든다. 받은 수준(lv)을 채점 때 같이 보낸다 */
  async myLevel() { return effLevel(await fbGet(P('levels/' + S.sid))); },
  async getDailyVocab({ date }) { return dailyFor('vocab', date); },
  /* 🔁 내가 틀렸던 낱말 다시 만나기: 내 퀴즈 기록(내가 읽을 수 있는 내 것)을 통째로 — 계산은 lib/vocabReview.js */
  async getMyQuizAll() { if (S.role !== 'student') return {}; return (await fbGet(P('quiz/' + S.sid)).catch(() => null)) || {}; },
  whoAmI() { return { y: S.y, sid: S.sid }; },
  async getDailyReading({ date }) { return dailyFor('reading', date); },
  submitVocabQuiz: (p) => SV.submitQuiz(ME(), { kind: 'vocab', date: p.date, answers: p.answers, lv: p.lv }),
  submitReadingQuiz: (p) => SV.submitQuiz(ME(), { kind: 'reading', date: p.date, answers: p.answers, lv: p.lv, summary: p.summary || '' }),
  regenerateDailyVocab: (p) => { needTeacher(); return SV.regenerateDaily(Y(), p.date, 'vocab', p.lv); },
  regenerateDailyReading: (p) => { needTeacher(); return SV.regenerateDaily(Y(), p.date, 'reading', p.lv); },
  /** 선생님 미리보기: 정답까지 (없으면 지금 만든다) */
  getDailyFull: (p) => { needTeacher(); return SV.ensureDailyFull(Y(), p.date, p.kind, p.lv); },
  /** 그날 어떤 수준이 이미 만들어졌는지 {vocab:{lo:true…}, reading:{…}} */
  async getDailyMade({ date }) {
    const lv = (await fbGet(P('daily/' + date + '/lv'))) || {};
    const made = { vocab: {}, reading: {} };
    Object.keys(lv).forEach((l) => { ['vocab', 'reading'].forEach((k) => { if (lv[l] && lv[l][k]) made[k][l] = true; }); });
    return made;
  },
  async getVocabLogsForDate({ date }) { return summaryList(await fbGet(P('quizSummary/' + date + '/vocab')), 5); },
  async getReadingLogsForDate({ date }) { return summaryList(await fbGet(P('quizSummary/' + date + '/reading')), 3); },

  /* 🆕 수준 관리 (선생님) */
  async getLevels() { return (await fbGet(P('levels'))) || {}; },
  async getAllQuiz() { return (await fbGet(P('quiz'))) || {}; },
  async setManualLevel({ userId, level }) {
    await fbUpdate(P('levels/' + userId), { manual: level || null, manualAt: level ? nowIso() : null });
    return { success: true };
  },
  /** 모든 학생 자동 수준 다시 계산 (채점 때마다 GAS가 하지만, 예전 기록으로 처음 맞출 때) */
  async recomputeLevels({ userIds }) {
    const [quiz, levels] = await Promise.all([fbGet(P('quiz')), fbGet(P('levels'))]);
    const up = {};
    (userIds || []).forEach((sid) => {
      const prev = (levels && levels[sid]) || {};
      const r = computeLevel((quiz || {})[sid], prev.auto);
      up[sid + '/auto'] = r.auto; up[sid + '/pct'] = r.pct; up[sid + '/n'] = r.n; up[sid + '/at'] = nowIso();
    });
    if (Object.keys(up).length) await fbUpdate(P('levels'), up);
    return (await fbGet(P('levels'))) || {};
  },

  /* 🆕 학년·담벼락 설정 (years/{y}/config) */
  async getConfig() { return Object.assign({ grade: 5, wallOff: false, commentsOff: false }, (await fbGet(P('config'))) || {}); },
  async saveConfig(patch) { await fbUpdate(P('config'), patch); return A.getConfig(); },

  /* ───────── 🆕 담벼락: 내가 공개한 글만 같은 반 친구들이 본다 (기본은 비공개 = 선생님과 나만) ─────────
   * wall/{wid}            {sid, name, type, date, final, topic, at}   글 복사본 (보안 규칙이 원본과 같은지 확인)
   * wallComments/{wid}/{cid} {sid, name, text, at}                    친구·선생님 댓글
   * wallSeen/{sid}        마지막으로 담벼락을 본 때 (새 댓글 알림용) */
  async getWall() {
    const [wall, comments] = await Promise.all([fbGet(P('wall')), fbGet(P('wallComments'))]);
    return Object.keys(wall || {}).map((wid) => {
      const c = (comments || {})[wid] || {};
      return Object.assign({ id: wid }, wall[wid], {
        comments: Object.keys(c).map((cid) => Object.assign({ id: cid }, c[cid])).sort((a, b) => String(a.at || '').localeCompare(String(b.at || '')))
      });
    }).sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
  },
  async publishWriting({ writingId }) {
    const w = await fbGet(P('writings/' + S.sid + '/' + writingId));
    if (!w || !w.final) throw new Error('공개할 글을 찾을 수 없어요.');
    const cfg = await A.getConfig();
    if (cfg.wallOff) throw new Error('지금은 선생님이 담벼락을 닫아 두셨어요.');
    const me = (await fbGet(P('students/' + S.sid + '/name'))) || '';
    await fbSet(P('wall/' + writingId), { sid: S.sid, name: me, type: w.type || '', date: w.date || '', final: (w.rev && w.rev.text) || w.final, topic: w.topic || '', at: nowIso() });
    return { success: true, public: true };
  },
  async unpublishWriting({ writingId }) { await fbRemove(P('wall/' + writingId)); return { success: true, public: false }; },
  async getWallComments({ wid }) {
    const c = (await fbGet(P('wallComments/' + wid))) || {};
    return Object.keys(c).map((cid) => Object.assign({ id: cid }, c[cid])).sort((a, b) => String(a.at || '').localeCompare(String(b.at || '')));
  },
  async isPublic({ writingId }) { return !!(await fbGet(P('wall/' + writingId + '/sid'))); },
  async addWallComment({ wid, text }) {
    const t = String(text || '').trim().slice(0, 300);
    if (!t) throw new Error('댓글을 적어 줘.');
    const isT = S.role === 'teacher';
    const name = isT ? '선생님' : ((await fbGet(P('students/' + S.sid + '/name'))) || '');
    const cid = newKey(P('wallComments/' + wid));
    const c = { sid: isT ? 'teacher' : S.sid, name, text: t, at: nowIso() };
    await fbSet(P('wallComments/' + wid + '/' + cid), c);
    return Object.assign({ id: cid }, c);
  },
  async deleteWallComment({ wid, cid }) { await fbRemove(P('wallComments/' + wid + '/' + cid)); return { success: true }; },
  async getWallSeen() { return (await fbGet(P('wallSeen/' + (S.role === 'teacher' ? 'teacher' : S.sid)))) || ''; },
  async markWallSeen() { const t = nowIso(); await fbSet(P('wallSeen/' + (S.role === 'teacher' ? 'teacher' : S.sid)), t); return t; },

  /* 💰 MKL 연결 기록 (선생님 설정에서 보기·풀기) — years/{y}/mkl/{sid} = {hub} */
  async getMklLinks() {
    const [m, st] = await Promise.all([fbGet(P('mkl')), fbGet(P('students'))]);
    return Object.keys(m || {}).map((sid) => ({ sid, name: (st && st[sid] && st[sid].name) || sid, hub: m[sid] && m[sid].hub })).sort((a, b) => String(a.hub).localeCompare(String(b.hub)));
  },
  async clearMklLink({ sid }) {
    const hub = await fbGet(P('mkl/' + sid + '/hub')).catch(() => null);
    const up = {}; up['years/' + Y() + '/mkl/' + sid] = null; up['keys/pin/' + Y() + '/' + sid] = null; up['pub/pinSalt/' + Y() + '/' + sid] = null;
    if (hub) up['hubmap/' + Y() + '/' + hub + '/' + sid] = null;
    await fbUpdate('/', up); return { success: true };
  },

  /* AI 피드백 */
  generateFeedback: (p) => SV.generateFeedback(p, Y())
};

/** 예전 GAS doPost와 같은 입구 */
export async function runAction(action, payload) {
  const fn = A[action];
  if (!fn) throw new Error('알 수 없는 액션입니다.');
  return fn(payload || {});
}
export { toList };
