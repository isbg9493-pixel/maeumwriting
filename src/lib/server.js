/**
 * 예전 GAS(gas/Code.gs)가 하던 일을 브라우저에서 한다 — 독립판의 핵심 (CLAUDE.md 1·2·4·5장)
 *
 * - 로그인·가입·비밀번호: 해시를 경로 이름으로만 저장하고(keys/), 기기를 묶는다(bind). 규칙이 문지기.
 * - AI: lib/ai.js (Firebase AI Logic). 프롬프트는 원본 GAS 글자 그대로.
 * - 오늘의 어휘·독해: 처음 연 기기가 잠금을 잡고 만든다. 정답 든 원본은 tdaily/ (답을 낸 학생·선생님만 읽음)
 * - 채점: quizAns(한 번만) → tdaily 읽기 → 채점 → quiz·quizSummary·levels
 *
 * 돌려주는 모양은 원본 GAS 와 같게 둔다 → 화면 코드는 거의 그대로.
 */
import { fbGet, fbSet, fbUpdate, fbRemove, fbTx, ensureAnon, uid, rememberBind, logout as fbLogout } from './firebase.js';
import { callGemini } from './ai.js';
import { computeLevel } from './level.js';

/* ═════ 도구 ═════ */
export function fbKey(id) {
  return String(id).replace(/[.#$\[\]\/%]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
}
export async function sha256hex(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(str)));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
/** 원본 GAS hashPassword 와 같은 식: SHA-256(salt + pw) → 2026 계정 비밀번호가 그대로 맞는다 */
export const hashPassword = (pw, salt) => sha256hex((salt || '') + String(pw));
export function newSalt() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const a = new Uint8Array(16); crypto.getRandomValues(a);
  return Array.from(a).map((b) => b.toString(16).padStart(2, '0')).join('');
}
const nowIso = () => new Date().toISOString();
const isDenied = (e) => /permission|denied/i.test(String((e && e.message) || e));

export async function currentYear() {
  await ensureAnon();
  const y = await fbGet('meta/currentYear');
  if (!y) throw new Error('아직 학년도가 없어요. 선생님이 먼저 학년도를 만들어야 해요.');
  return String(y);
}

/* ═════ 선생님 로그인·비밀번호 ═════ */
export const TEACHER_MIN = 8;
/** 새 반인가? (선생님 비밀번호가 아직 없음) */
export async function needTeacherSetup() { await ensureAnon(); return (await fbGet('pub/teacherSalt')) == null; }
/** 처음 설정(setup): keys/teacher 가 비어 있을 때만 된다 (규칙) */
export async function createTeacherPassword(pw) {
  if (String(pw).length < TEACHER_MIN) throw new Error('선생님 비밀번호는 ' + TEACHER_MIN + '자 이상으로 만들어 주세요.');
  await ensureAnon();
  const salt = newSalt(), h = await hashPassword(pw, salt);
  const up = {}; up['pub/teacherSalt'] = salt; up['keys/teacher'] = { [h]: true }; up['teachers/' + uid()] = h;
  try { await fbUpdate('/', up); } catch (e) { if (isDenied(e)) throw new Error('이미 선생님 비밀번호가 있어요. 로그인 화면에서 들어가세요.'); throw e; }
  rememberBind({ role: 'teacher' });
  return true;
}
export async function teacherLogin(pw) {
  await ensureAnon();
  const salt = await fbGet('pub/teacherSalt');
  if (salt == null) throw new Error('아직 선생님 비밀번호가 없어요. 설치 안내(setup)를 먼저 해 주세요.');
  const h = await hashPassword(pw, salt);
  try { await fbSet('teachers/' + uid(), h); } catch (e) { if (isDenied(e)) throw new Error('선생님 비밀번호가 틀렸습니다.'); throw e; }
  rememberBind({ role: 'teacher' });
  return { user: { id: 'teacher', role: 'teacher', name: '선생님' } };
}
export async function changeTeacherPassword(newPw) {
  if (String(newPw || '').length < TEACHER_MIN) throw new Error('선생님 비밀번호는 ' + TEACHER_MIN + '자 이상으로 만들어 주세요.');
  const salt = newSalt(), h = await hashPassword(newPw, salt);
  const up = {}; up['pub/teacherSalt'] = salt; up['keys/teacher'] = { [h]: true }; up['teachers/' + uid()] = h;
  await fbUpdate('/', up);
  return true;
}

/* ═════ 학생 로그인·가입·비밀번호 ═════ */
async function bindStudent(y, sid, h) {
  await fbSet('years/' + y + '/bind/' + uid(), { sid, h });
  rememberBind({ role: 'student', y });
}
async function studentUser(y, sid) {
  const st = (await fbGet('years/' + y + '/students/' + sid)) || {};
  return { id: sid, role: 'student', name: st.name || '', mustChangePassword: !!st.mustChange, year: y };
}
export async function studentLogin(p) {
  const y = await currentYear(), sid = fbKey(String(p.id || '').trim());
  const bad = () => new Error('아이디나 비밀번호가 틀렸습니다.');
  if (!sid) throw bad();
  const salt = await fbGet('pub/salt/' + y + '/' + sid);
  if (salt == null) throw bad();
  const h = await hashPassword(String(p.pw || ''), salt);
  try { await bindStudent(y, sid, h); } catch (e) { if (isDenied(e)) throw bad(); throw e; }
  return { user: await studentUser(y, sid) };
}
export async function register(p) {
  const y = await currentYear();
  const rawId = String(p.id || '').trim(), name = String(p.name || '').trim().slice(0, 20);
  if (!rawId || rawId.length > 30) throw new Error('아이디는 1~30자로 만들어줘.');
  if (!name) throw new Error('이름을 적어줘.');
  if (String(p.pw || '').length < 4) throw new Error('비밀번호는 4자 이상으로 만들어줘.');
  const sid = fbKey(rawId);
  if ((await fbGet('pub/salt/' + y + '/' + sid)) != null) throw new Error('이미 있는 아이디야. 다른 아이디로 해줘.');
  const salt = newSalt(), h = await hashPassword(p.pw, salt);
  const up = {};
  up['pub/salt/' + y + '/' + sid] = salt;
  up['keys/s/' + y + '/' + sid] = { [h]: true };
  up['years/' + y + '/students/' + sid] = { name, loginId: rawId, createdAt: nowIso() };
  up['years/' + y + '/roster/' + sid] = { name };
  try { await fbUpdate('/', up); }
  catch (e) { if (isDenied(e)) throw new Error('지금은 가입할 수 없어요. 이미 있는 아이디이거나 선생님이 가입을 닫아 두셨어요.'); throw e; }
  await bindStudent(y, sid, h);
  return { user: { id: sid, role: 'student', name, mustChangePassword: false, year: y } };
}
export async function changeStudentPassword(me, p) {
  if (!me || me.role !== 'student') throw new Error('학생만 쓸 수 있어요.');
  const newPw = String(p.newPw || '');
  if (newPw.length < 4) throw new Error('비밀번호는 4자 이상으로 만들어줘.');
  const salt = newSalt(), h = await hashPassword(newPw, salt), y = me.y, sid = me.sid;
  const up = {};
  up['pub/salt/' + y + '/' + sid] = salt;
  up['keys/s/' + y + '/' + sid] = { [h]: true };
  up['years/' + y + '/bind/' + uid() + '/h'] = h;
  up['years/' + y + '/students/' + sid + '/mustChange'] = false;
  await fbUpdate('/', up);
  return { success: true };
}
/** 선생님: 임시 비밀번호 1234 로 초기화 → 그 학생이 묶여 있던 다른 기기는 바로 권한을 잃는다 */
export async function resetStudentPassword(p) {
  const y = String(p.year), sid = String(p.userId || '');
  if ((await fbGet('pub/salt/' + y + '/' + sid)) == null) throw new Error('해당 학생을 찾을 수 없습니다.');
  const salt = newSalt(), h = await hashPassword('1234', salt);
  const up = {};
  up['pub/salt/' + y + '/' + sid] = salt;
  up['keys/s/' + y + '/' + sid] = { [h]: true };
  up['keys/pin/' + y + '/' + sid] = null;   // 초기화하면 4자리 열쇠도 지운다(다시 MKL 연결하면 생김)
  up['years/' + y + '/students/' + sid + '/mustChange'] = true;
  await fbUpdate('/', up);
  return { success: true, userId: sid };
}
export async function deleteStudentAccount(p) {
  const y = String(p.year), sid = String(p.userId || '');
  if (!sid) throw new Error('삭제할 학생 아이디가 없습니다.');
  const up = {};
  ['students', 'roster', 'writings', 'writeIdx', 'quiz', 'quizAns', 'levels', 'moodIdx', 'notiHidden', 'wallSeen', 'mkl'].forEach((k) => { up[k + '/' + sid] = null; });
  const [wall, wc, moods, sums, months, binds] = await Promise.all(['wall', 'wallComments', 'moods', 'quizSummary', 'surveyDone', 'bind'].map((k) => fbGet('years/' + y + '/' + k)));
  Object.keys(wall || {}).forEach((wid) => { if (wall[wid] && wall[wid].sid === sid) { up['wall/' + wid] = null; up['wallComments/' + wid] = null; } });
  Object.keys(wc || {}).forEach((wid) => Object.keys(wc[wid] || {}).forEach((cid) => { if (wc[wid][cid] && wc[wid][cid].sid === sid && up['wallComments/' + wid] !== null) up['wallComments/' + wid + '/' + cid] = null; }));
  Object.keys(moods || {}).forEach((d) => { if (moods[d] && moods[d][sid]) up['moods/' + d + '/' + sid] = null; });
  Object.keys(months || {}).forEach((m) => { up['surveyRes/' + m + '/' + sid] = null; up['surveyDone/' + m + '/' + sid] = null; });
  Object.keys(sums || {}).forEach((d) => ['vocab', 'reading'].forEach((k) => { if (sums[d] && sums[d][k] && sums[d][k][sid] != null) up['quizSummary/' + d + '/' + k + '/' + sid] = null; }));
  Object.keys(binds || {}).forEach((u) => { if (binds[u] && binds[u].sid === sid) up['bind/' + u] = null; });
  await fbUpdate('years/' + y, up);
  const top = {}; top['pub/salt/' + y + '/' + sid] = null; top['keys/s/' + y + '/' + sid] = null;
  top['pub/pinSalt/' + y + '/' + sid] = null; top['keys/pin/' + y + '/' + sid] = null;
  const hm = (await fbGet('hubmap/' + y).catch(() => null)) || {};
  Object.keys(hm).forEach((hub) => { if (hm[hub] && hm[hub][sid]) top['hubmap/' + y + '/' + hub + '/' + sid] = null; });
  await fbUpdate('/', top);
  return { success: true, deletedId: sid };
}
/** 🗑️ 학년도 지우기 — 학생 로그인 중인 학년도는 거절. shared/ 는 남긴다 */
export async function purgeYear(p) {
  const y = String(p.year || '');
  if (!/^20[0-9]{2}$/.test(y)) throw new Error('지울 학년도가 이상해요.');
  if (y === (await currentYear())) throw new Error('학생이 로그인 중인 학년도는 지울 수 없어요. 먼저 다른 학년도를 학생 로그인 학년도로 지정해 주세요.');
  const up = {};
  ['years/', 'pub/salt/', 'keys/s/', 'pub/pinSalt/', 'keys/pin/', 'hubmap/', 'tdaily/', 'logs/', 'meta/years/'].forEach((k) => { up[k + y] = null; });
  await fbUpdate('/', up);
  return { success: true, year: y };
}
export async function logout() { await fbLogout(); }

/* ═════ 🔢 체크보드 비밀번호 4자리로 로그인 (CLAUDE.md 2-6) ═════
 * MKL 연결을 할 때(그때 학생은 이미 로그인 상태) 체크보드 번호 + 4자리로 두 번째 열쇠를 만들어 둔다.
 *   pub/pinSalt/{y}/{sid}           salt
 *   keys/pin/{y}/{sid}/{h} = true   h = SHA-256(salt + 체크보드번호 + ':' + 4자리)  (읽기 금지)
 *   hubmap/{y}/{hub}/{sid} = true   체크보드 번호 → 이 앱 학생 (로그인 화면이 찾음)
 * 로그인: 체크보드가 4자리를 먼저 확인(기기 안) → 같은 4자리로 이 앱 bind. 체크보드 비밀번호를 바꿨으면
 * 한 번 아이디로 들어오면 새 4자리로 열쇠를 다시 만든다(pending). */
const pinHash = (salt, hub, pin) => sha256hex(salt + hub + ':' + String(pin));
export async function savePinKey(y, sid, hub, pin) {
  if (!/^s[0-9]{2,3}$/.test(String(hub)) || !/^[0-9]{4}$/.test(String(pin))) return false;
  const salt = newSalt(), h = await pinHash(salt, hub, pin);
  const up = {};
  up['pub/pinSalt/' + y + '/' + sid] = salt;
  up['keys/pin/' + y + '/' + sid] = { [h]: true };
  up['hubmap/' + y + '/' + hub + '/' + sid] = true;
  await fbUpdate('/', up);
  return true;
}
export async function hubCodeForLogin() {
  const y = await currentYear();
  return { code: String((await fbGet('years/' + y + '/config/mklHub').catch(() => '')) || '') };
}
const PENDING = 'ms_pin_pending';
export function rememberPendingPin(hub, pin) { try { sessionStorage.setItem(PENDING, JSON.stringify({ hub, pin, at: Date.now() })); } catch (e) {} }
/** 아이디로 로그인한 뒤: 방금 4자리로 실패한 기록이 있고 그 학생의 MKL 연결과 같으면 열쇠를 새로 만든다 */
export async function applyPendingPin(y, sid) {
  let p = null; try { p = JSON.parse(sessionStorage.getItem(PENDING) || 'null'); sessionStorage.removeItem(PENDING); } catch (e) {}
  if (!p || Date.now() - p.at > 15 * 60000) return false;
  const link = await fbGet('years/' + y + '/mkl/' + sid + '/hub').catch(() => null);
  /* 아직 MKL 연결이 없는 친구: 방금 체크보드가 이 4자리를 확인했고(그 체크보드 이름의 주인), 지금 아이디·비밀번호도 맞혔으니
     같은 사람 → 연결까지 한 번에 해 준다. 다른 체크보드 이름과 이미 연결돼 있으면 건드리지 않는다 */
  if (!link) {
    try { await fbSet('years/' + y + '/mkl/' + sid, { hub: p.hub }); } catch (e) { return false; }
  } else if (link !== p.hub) return false;
  return savePinKey(y, sid, p.hub, p.pin).then(() => (link ? 'key' : 'linked')).catch(() => false);
}
export async function hubLogin(p) {
  const y = await currentYear(), hub = String(p.hubSid || ''), pin = String(p.pin || '');
  if (!/^s[0-9]{2,3}$/.test(hub) || !/^[0-9]{4}$/.test(pin)) throw new Error('체크보드 로그인 정보가 없어요. 다시 해 주세요.');
  const map = (await fbGet('hubmap/' + y + '/' + hub)) || {};
  const sids = Object.keys(map);
  const first = '처음 한 번만 아이디·비밀번호로 들어와 줘. 그러면 이 4자리가 자동으로 연결돼서 다음부터는 4자리로 바로 들어올 수 있어요. (15분 안에)';
  if (!sids.length) { rememberPendingPin(hub, pin); throw new Error(first); }
  if (sids.length > 1) throw new Error('이 체크보드 이름이 글쓰기 계정 여러 개와 연결돼 있어요. 선생님께 말씀드려요.');
  const sid = sids[0];
  const salt = await fbGet('pub/pinSalt/' + y + '/' + sid);
  if (salt == null) { rememberPendingPin(hub, pin); throw new Error(first); }
  const h = await pinHash(salt, hub, pin);
  try { await bindStudent(y, sid, h); }
  catch (e) { if (isDenied(e)) { rememberPendingPin(hub, pin); throw new Error('체크보드 비밀번호가 바뀐 것 같아요. 이번 한 번만 아이디로 들어오면 다음부터 새 4자리로 돼요.'); } throw e; }
  return { user: await studentUser(y, sid) };
}

/* ═════ 학년·수준 (원본 GAS 그대로) ═════ */
const LEVELS = ['lo', 'mid', 'hi'];
const checkLevel = (lv) => (LEVELS.indexOf(lv) >= 0 ? lv : 'mid');
async function gradeOf(y) {
  const g = Number(await fbGet('years/' + y + '/config/grade'));
  return g >= 1 && g <= 6 ? g : 5;
}
const gradeName = (g) => (g >= 7 ? '중학교 ' + (g - 6) + '학년' : '초등학교 ' + g + '학년');
function levelDesc(g, lv) {
  if (lv === 'lo') return gradeName(g) + ' 학생 중 읽기·어휘가 아직 어려운 아이들용. ' + (g > 1 ? gradeName(g - 1) + ' 수준에 가까운 ' : '') + '쉬운 낱말과 짧은 문장(한 문장 30자 안팎)으로 쓰고, 어려운 낱말은 문장 안에서 뜻이 드러나게 해 주세요.';
  if (lv === 'hi') return gradeName(g) + ' 학생 중 읽기를 잘하는 아이들용. ' + gradeName(g + 1) + ' 수준의 어휘와 조금 더 긴 문장, 생각을 깊게 하게 하는 내용으로 써 주세요.';
  return gradeName(g) + ' 교과서 수준에 맞춰 주세요.';
}
function readingSize(g, lv) {
  const base = g <= 2 ? [250, 400] : g <= 4 ? [400, 650] : [600, 900];
  const k = lv === 'lo' ? 0.7 : lv === 'hi' ? 1.3 : 1;
  const paras = lv === 'lo' ? '3' : lv === 'hi' ? '4~5' : '3~4';
  return { min: Math.round(base[0] * k / 10) * 10, max: Math.round(base[1] * k / 10) * 10, paras };
}
const LITERACY_SKILLS = [
  ['사실 확인', '글에 직접 나온 내용을 정확히 찾는 문제 (몇 문단에 근거가 있는지 해설에 밝히기)'],
  ['중심 생각', '글 전체나 한 문단의 중심 내용·주제를 파악하는 문제'],
  ['낱말 뜻', '글 속 낱말이 이 문맥에서 어떤 뜻으로 쓰였는지 묻는 문제 (사전 뜻이 아니라 문맥 뜻)'],
  ['추론', '글에 직접 쓰지 않았지만 근거를 들어 짐작할 수 있는 내용(까닭·마음·결과)을 묻는 문제'],
  ['구조·평가', '문단과 문단의 관계(원인-결과, 비교, 차례 등)나 글쓴이의 생각·주장이 타당한지, 내 삶에 어떻게 적용할지를 판단하는 문제']
];

/* ═════ AI 피드백 (원본 그대로) ═════ */
const FEEDBACK_CRITERIA = {
  geulttong: '생각이 자유롭게 잘 드러났는지, 떠오른 느낌을 솔직하게 표현했는지',
  diary: '기억에 남는 사건이 구체적으로 드러났는지, 그때 느낀 감정이 잘 표현됐는지, 그 일을 통해 깨달은 점이나 다짐으로 잘 마무리됐는지',
  letter: '받는 사람에게 어울리는 인사로 시작했는지, 전하고 싶은 마음이 구체적인 이유·상황과 함께 잘 드러났는지, 마무리 인사가 따뜻한지',
  explanatory: '설명이 정확하고 논리적인 순서로 되어 있는지, 읽는 사람이 이해하기 쉽게 썼는지, 예시나 비교가 이해에 도움이 되는지',
  persuasive: '주장이 분명한지, 그 주장을 뒷받침하는 근거가 2가지 이상 타당하게 제시됐는지, 반대 의견이나 예상 반론을 고려했는지',
  bookReport: '줄거리를 나열하는 데 그치지 않고 자기만의 생각과 느낌이 잘 드러났는지, 인상 깊은 장면과 그 이유가 구체적인지'
};
const COMMON_CRITERIA = '문단마다 중심 문장과 이를 뒷받침하는 문장이 있는지, 문단과 문단이 이어주는 말로 자연스럽게 이어지는지, 너무 길거나 주어와 서술어가 어울리지 않는 문장은 없는지';
export async function generateFeedback(p, y) {
  const g = await gradeOf(y);
  const type = p.type, title = p.title, text = p.text;
  const criteria = FEEDBACK_CRITERIA[type] || FEEDBACK_CRITERIA.geulttong;
  const common = type === 'geulttong' ? '' : '\n  그리고 공통 기준도 함께 봐주세요: ' + COMMON_CRITERIA;
  const prompt = '학생이 작성한 [' + title + '] 초안입니다. ' + gradeName(g) + ' 눈높이에 맞춰 친절하고 다정한 "~거야, ~해봐" 어투로 피드백해주세요.' +
    '\n  이 글의 종류(' + title + ')에서 특히 중요한 다음 기준을 중심으로 살펴봐주세요: ' + criteria + common +
    '\n  중요: 학생 글을 대신 고쳐 쓰거나 완성된 문장을 제시하지 마세요. 학생이 스스로 생각해서 고치도록 질문과 방향만 주세요.' +
    '\n  sentenceTip에는 학생 글에서 고치면 좋을 문장 하나를 글자 그대로 옮기고(quote), 그 문장을 어떻게 다듬을지 스스로 생각하게 하는 질문 하나(question)를 적어주세요.' +
    '\n  다음 JSON 형태로만 엄격하게 답하세요:' +
    '\n  {"strengths": "칭찬할 점 1~2문장", "weaknesses": "아쉬운 점 1~2문장", "questions": "생각을 확장시킬 수 있는 질문 1개", "guidelines": "어떻게 고치면 좋을지 방향 1~2문장 (완성 문장 제시 금지)", "sentenceTip": {"quote": "학생 글의 문장 그대로", "question": "그 문장을 다듬도록 돕는 질문"}}' +
    '\n  글 내용: ' + String(text || '').slice(0, 6000);
  return callGemini(prompt);
}

/* ═════ 글똥누기 주제 만들기 (주제 DB = shared/topicDb) ═════ */
async function topicDb() {
  const raw = (await fbGet('shared/topicDb')) || {};
  return Object.keys(raw).map((no) => ({ no: String(no), topic: String(raw[no] || '').trim() })).filter((r) => r.topic.length >= 2);
}
function pickRandom(arr, n) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
  return a.slice(0, n);
}
export async function generateTopic(p, y) {
  const g = await gradeOf(y);
  const db = await topicDb();
  if (!db.length) throw new Error('주제 DB가 비어 있어요. 선생님 설정 → 주제 DB 넣기에서 먼저 넣어 주세요.');
  const keyword = String(p.keyword || '').trim().slice(0, 30);
  const exclude = (p.exclude || []).map(String);
  let picked = null, prompt;
  const common =
    '\n\n' + gradeName(g) + ' 학생이 "글똥누기"(5~10분 동안 자유롭게 생각을 펼쳐 쓰는 짧은 글)로 쓸 주제와 글쓰기 도움을 만들어주세요.' +
    '\n조건:' +
    '\n- topic: 아이에게 말을 거는 한 문장 (40자 이내, 맞춤법 정확하게)' +
    '\n- tips: 어떻게 쓰면 좋을지 한두 문장, "~해 봐" 말투' +
    '\n- questions: 생각을 꺼내는 질문 3개 (예/아니오로 끝나지 않게, 아이 자신의 경험·상상을 묻기)' +
    '\n- starters: 첫 문장을 여는 짧은 시작 말 2개 (10자 이내, 완성된 문장 금지. 예: "내가 만약", "그날 아침")' +
    '\n- words: 이 글에 쓰면 좋은 표현 낱말 4개 (감정·감각·꾸며 주는 말 위주)' +
    '\n- 무섭거나 잔인하거나, 특정 친구를 놀리거나, 가정 형편·외모를 드러내게 하는 주제는 피하세요.' +
    '\n다른 설명 없이 JSON만: {"topic":"","tips":"","questions":["","",""],"starters":["",""],"words":["","","",""]}';
  if (p.mode === 'new') {
    const examples = pickRandom(db, 15).map((r) => '- ' + r.topic).join('\n');
    let used = [];
    try {
      const arc = (await fbGet('shared/topicArchive')) || {};
      used = Object.keys(arc).map((k) => arc[k]).filter((a) => a && a.topic).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))).slice(0, 60).map((a) => String(a.topic).slice(0, 60));
    } catch (e) {}
    prompt = '아래는 우리 반이 좋아한 글똥누기 주제들입니다. 이 분위기(엉뚱한 상상, 일상 경험, 생각해 볼 질문)를 참고해 겹치지 않는 새 주제를 하나 만들어주세요.' +
      (keyword ? '\n이번 주제에는 "' + keyword + '"을(를) 자연스럽게 담아주세요.' : '') + '\n\n' + examples +
      (used.length ? '\n\n[이미 쓴 주제 — 이것들과 소재도 물음도 겹치면 안 됩니다]\n' + used.map((t) => '- ' + t).join('\n') : '') + common;
  } else {
    let pool = db.filter((r) => exclude.indexOf(r.no) < 0);
    if (keyword) { const k = pool.filter((r) => r.topic.indexOf(keyword) >= 0); if (k.length) pool = k; }
    if (!pool.length) pool = db;
    picked = pickRandom(pool, 1)[0];
    prompt = '주제 DB에서 뽑은 주제: "' + picked.topic + '"' +
      '\n이 주제의 생각과 재미는 그대로 살리고, 맞춤법과 띄어쓰기만 바로잡아 아이에게 묻는 문장으로 다듬어주세요. 장난처럼 의미 없는 주제라면 비슷한 분위기의 쓸 만한 주제로 바꿔주세요.' + common;
  }
  const out = await callGemini(prompt);
  const arr = (v, n) => (Array.isArray(v) ? v : []).map((x) => String(x).trim()).filter(Boolean).slice(0, n);
  return {
    topic: String(out.topic || '').trim(), tips: String(out.tips || '').trim(),
    questions: arr(out.questions, 3), starters: arr(out.starters, 2), words: arr(out.words, 4),
    source: picked ? 'db' : 'ai', dbNo: picked ? picked.no : '', dbTopic: picked ? picked.topic : '', keyword
  };
}
/** 구글 시트에서 복사한 주제 목록 넣기: 줄마다 '번호<탭>주제' 또는 주제만 */
export async function importTopicDb(text) {
  const lines = String(text || '').split('\n').map((l) => l.trim()).filter(Boolean);
  const up = {}; let n = 0;
  lines.forEach((line, i) => {
    const cells = line.split('\t').map((c) => c.trim());
    let no = '', topic = '';
    if (cells.length >= 2 && /^\d+$/.test(cells[0])) { no = cells[0]; topic = cells.slice(1).join(' ').trim(); }
    else topic = cells.join(' ').trim();
    if (/^(번호|일기 주제)$/.test(no || topic) || topic === '일기 주제') return;
    if (topic.length < 2) return;
    up[no || String(i + 1)] = topic.slice(0, 200); n++;
  });
  if (!n) throw new Error('넣을 주제가 없어요.');
  await fbSet('shared/topicDb', up);
  return { added: n };
}

/* ═════ 오늘의 어휘·독해 (원본 그대로 + 저장 위치만 바뀜) ═════ */
function shuffleOptionsKeepingAnswer(options, answerIndex) {
  const order = options.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  return { options: order.map((i) => options[i]), answerIndex: order.indexOf(answerIndex) };
}
function shuffleVocab(c) { c.words.concat(c.review || []).forEach((w) => { const s = shuffleOptionsKeepingAnswer(w.quiz.options, w.quiz.answerIndex); w.quiz.options = s.options; w.quiz.answerIndex = s.answerIndex; }); return c; }
function shuffleReading(c) { c.questions.forEach((q) => { const s = shuffleOptionsKeepingAnswer(q.options, q.answerIndex); q.options = s.options; q.answerIndex = s.answerIndex; }); return c; }

async function vocabHistory(y, lv, date) {
  const log = (await fbGet('logs/' + y + '/vocab/' + lv).catch(() => null)) || {};
  const days = Object.keys(log).filter((d) => d < date).sort();
  const wordsOf = (d) => ((log[d] && log[d].words) || []).filter((w) => w && w.word);
  const avoid = []; days.slice(-30).forEach((d) => wordsOf(d).forEach((w) => { if (avoid.indexOf(w.word) < 0) avoid.push(w.word); }));
  const review = [];
  [3, 7].forEach((back) => {
    const d = days[days.length - back] || (back === 3 ? days[days.length - 1] : days[0]);
    if (!d) return;
    const pool = wordsOf(d).filter((w) => !review.some((r) => r.word === w.word));
    if (pool.length) review.push(Object.assign({ from: d }, pool[Math.floor(Math.random() * pool.length)]));
  });
  return { avoid, review };
}
async function genVocab(g, lv, y, date) {
  const hist = await vocabHistory(y, lv, date);
  const avoidAsk = hist.avoid.length ? '\n- 다음 낱말은 최근에 이미 배웠으니 words에 다시 넣지 마세요: ' + hist.avoid.join(', ') : '';
  const reviewAsk = avoidAsk + (hist.review.length ? '\n- 그리고 "review" 배열에 복습 문제를 ' + hist.review.length + '개 만들어 주세요. 전에 배운 다음 낱말을 새 문장 상황에서 알맞게 쓸 수 있는지 묻는 문제입니다(전에 낸 문제와 다르게): '
    + hist.review.map((r) => r.word + '(뜻: ' + r.meaning + ')').join(' / ') + '. 모양: {"word": "낱말", "quiz": {"question": "...", "options": ["보기 5개"], "answerIndex": 0}}' : '');
  const prompt = `${gradeName(g)} 학생을 위한 오늘의 어휘 학습 자료를 만들어주세요.
수준: ${levelDesc(g, lv)}
국어 교과 수준에 맞는 유익한 단어 5개를 골라, 다음 JSON 형식으로만 정확하게 응답하세요. 다른 설명이나 마크다운 없이 JSON만 출력하세요.

{
  "words": [
    {
      "word": "단어",
      "meaning": "이 학년 아이가 이해하기 쉬운 뜻풀이",
      "example": "그 단어가 자연스럽게 쓰인 예문 한 문장",
      "quiz": {
        "question": "이 단어의 뜻이나 쓰임을 확인하는 문제",
        "options": ["보기1", "보기2", "보기3", "보기4", "보기5"],
        "answerIndex": 0
      }
    }
  ]
}

주의사항:
- words 배열에는 정확히 5개의 단어를 담으세요
- 단어는 서로 겹치지 않게 다양하게 선정하세요 (순우리말, 한자어, 관용 표현 등 골고루)
- 퀴즈는 뜻 외우기만 묻지 말고, 문장 속에서 알맞게 쓰였는지 고르는 문제도 섞으세요
- options는 정확히 5개이며, answerIndex는 0부터 시작하는 정답 인덱스입니다
- 오답 보기도 그럴듯하게 만들어서 변별력 있게 하세요
- 정답 위치(answerIndex)는 문제마다 다르게 무작위로 섞어주세요
- 예문에 사람 이름이 필요하면 지어낸 이름(예: 하늘, 솔, 도윤, 서아)을 쓰세요. 실제 연예인·운동선수·유튜버 등 살아 있는 실존 인물의 이름은 쓰지 마세요${reviewAsk}`;
  const out = await callGemini(prompt);
  if (!out || !Array.isArray(out.words) || !out.words.length) throw new Error('AI가 어휘를 제대로 만들지 못했어요. 다시 눌러 주세요.');
  out.review = (Array.isArray(out.review) ? out.review : []).map((r) => {
    const src = hist.review.filter((h) => r && h.word === r.word)[0];
    if (!src || !r.quiz || !Array.isArray(r.quiz.options) || r.quiz.options.length < 2 || !(r.quiz.answerIndex >= 0 && r.quiz.answerIndex < r.quiz.options.length)) return null;
    return { word: src.word, meaning: src.meaning, example: src.example || '', from: src.from, quiz: r.quiz };
  }).filter(Boolean).slice(0, 2);
  return shuffleVocab(out);
}
const READING_GENRES = {
  0: { name: '창작 동화·우화', desc: '교훈이 담긴 짧은 창작 동화나 우화. 등장인물의 행동과 그로 인한 결과가 분명히 드러나야 함' },
  1: { name: '생활 이야기(서사문)', desc: '또래 학생이 겪을 법한 사건 중심의 짧은 생활 이야기. 사건-감정-결말 흐름이 있는 서사' },
  2: { name: '설명문(과학·자연)', desc: '과학적 원리나 자연 현상, 동식물의 특징 등을 알기 쉽게 풀어 설명하는 글' },
  3: { name: '설명문(사회·역사·문화)', desc: '역사적 사실, 전통문화, 사회 제도, 세계 여러 나라 이야기 등을 다루는 정보성 글' },
  4: { name: '기사문(뉴스 스타일)', desc: '어린이 신문처럼 육하원칙에 따라 사실을 전달하는 기사문 형식의 글' },
  5: { name: '실용문(편지·안내문·설명서)', desc: '편지, 안내문, 사용설명서, 광고문 등 실생활에서 접하는 실용적인 글 형식' },
  6: { name: '인물 이야기(전기문)', desc: '어떤 인물이 겪은 일화나 업적을 소개하는 짧은 전기문 형식의 글' }
};
const weekday = (d) => { const p = String(d).split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]).getDay(); };
const cleanParas = (arr) => (Array.isArray(arr) ? arr : []).map((p) => String(p || '').replace(/\s*\n+\s*/g, ' ').trim()).filter(Boolean);
async function readingHistory(y, date) {
  const log = (await fbGet('logs/' + y + '/reading').catch(() => null)) || {};
  const out = [];
  Object.keys(log).filter((d) => d < date).sort().slice(-30).forEach((d) => Object.keys(log[d] || {}).forEach((l) => {
    const x = log[d][l] || {}, t = [x.topic, x.title].filter(Boolean).join(' / ');
    if (t && out.indexOf(t) < 0) out.push(t);
  }));
  return out;
}
async function genReading(date, g, lv, y) {
  const past = await readingHistory(y, date);
  const pastAsk = past.length ? '\n- 다음은 최근에 이미 읽은 지문의 소재/제목입니다. 같은 소재·같은 인물·비슷한 줄거리는 피하고 새로운 소재로 쓰세요: ' + past.join(' | ') : '';
  const genre = READING_GENRES[weekday(date)] || READING_GENRES[1];
  const size = readingSize(g, lv);
  const skills = LITERACY_SKILLS.map((s, i) => (i + 1) + '번 [' + s[0] + '] ' + s[1]).join('\n');
  const prompt = `${gradeName(g)} 학생을 위한 오늘의 독해 학습 자료를 만들어주세요. 오늘은 반드시 다음 장르로 지문을 창작해주세요: [${genre.name}] — ${genre.desc}
수준: ${levelDesc(g, lv)}

[지문]
- 전체 ${size.min}~${size.max}자, 반드시 ${size.paras}개 문단으로 나누어 쓰세요 (최소 3문단).
- 문단마다 중심 생각이 하나씩 있고, 문단과 문단이 자연스럽게 이어지게 쓰세요 (처음-가운데-끝 구조가 보이게).
- paragraphs 배열에 문단을 하나씩 담으세요. 문단 안에는 줄바꿈을 넣지 마세요.

[문제] 문해력을 재는 5문제를 아래 순서대로 하나씩 만드세요. skill에는 [ ] 안의 이름을 그대로 적으세요.
${skills}
- 문제에서 특정 문단을 가리킬 때는 "2문단"처럼 문단 번호로 말하세요.
- 답은 반드시 지문에 근거가 있어야 하고, 배경지식만으로 풀 수 있는 문제는 피하세요.
- explanation에는 정답의 근거가 몇 문단의 어떤 내용인지 밝혀 주세요.

다음 JSON 형식으로만 정확하게 응답하세요. 다른 설명이나 마크다운 없이 JSON만 출력하세요.
{
  "title": "지문 제목",
  "topic": "이 지문의 소재를 한두 낱말로 (예: 꿀벌의 춤, 세종대왕과 측우기)",
  "paragraphs": ["1문단", "2문단", "3문단"],
  "questions": [
    { "skill": "사실 확인", "question": "문제 내용", "options": ["보기1", "보기2", "보기3", "보기4", "보기5"], "answerIndex": 0, "explanation": "정답 근거 (몇 문단인지 포함)" }
  ]
}

주의사항:
- questions 배열에는 정확히 5개의 문제를 담으세요
- 지문은 기존 도서나 저작물을 베끼지 말고 완전히 새로 창작하세요
- options는 정확히 5개이며, answerIndex는 0부터 시작하는 정답 인덱스입니다
- 정답 위치(answerIndex)는 문제마다 다르게 무작위로 섞어주세요
- 지문에 등장인물 이름이 필요하면 지어낸 이름(예: 하늘, 솔, 도윤, 서아)을 쓰세요. 실제 연예인·운동선수·유튜버 등 살아 있는 실존 인물의 이름은 쓰지 마세요. 전기문은 교과서에 나오는 역사 인물만, 널리 알려진 사실만 다루세요${pastAsk}`;
  let out = null;
  for (let tries = 0; tries < 2; tries++) {
    out = await callGemini(prompt);
    let paras = cleanParas(out && out.paragraphs);
    if (paras.length < 3 && out && out.passage) paras = cleanParas(String(out.passage).split(/\n\s*\n|\n/));
    if (paras.length >= 3 && Array.isArray(out.questions) && out.questions.length >= 3) { out.paragraphs = paras; break; }
    out = null;
  }
  if (!out) throw new Error('AI가 문단을 제대로 나누지 못했어요. 다시 눌러 주세요.');
  out.passage = out.paragraphs.join('\n\n');
  out.questions = out.questions.slice(0, 5).map((q, i) => Object.assign({}, q, { skill: String(q.skill || (LITERACY_SKILLS[i] || ['기타'])[0]).trim() }));
  return shuffleReading(out);
}
function stripVocab(c) {
  const out = { words: c.words.map((w) => ({ word: w.word, meaning: w.meaning, example: w.example, quiz: { question: w.quiz.question, options: w.quiz.options } })) };
  if (c.review && c.review.length) out.review = c.review.map((w) => ({ word: w.word, from: w.from || '', quiz: { question: w.quiz.question, options: w.quiz.options } }));
  return out;
}
function stripReading(c) {
  const out = { title: c.title, passage: c.passage, questions: c.questions.map((q) => ({ question: q.question, options: q.options, skill: q.skill || '' })) };
  if (c.paragraphs) out.paragraphs = c.paragraphs;
  return out;
}
function checkKind(kind) { if (kind !== 'vocab' && kind !== 'reading') throw new Error('알 수 없는 학습 종류예요.'); }
function checkDate(date) { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date))) throw new Error('날짜 형식이 이상해요.'); }
const paths = (y, date, kind, lv) => ({
  full: 'tdaily/' + y + '/' + date + '/' + lv + '/' + kind,
  pub: 'years/' + y + '/daily/' + date + '/lv/' + lv + '/' + kind,
  lock: 'years/' + y + '/daily/' + date + '/lv/' + lv + '/_lock/' + kind
});
const LOCK_MS = 90000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** 만들기: 잠금을 잡은 기기만 AI 를 부르고, 나머지는 기다렸다가 같은 자료를 받는다. 돌려주는 것은 정답 든 원본(만든 기기만) 또는 null */
async function makeDaily(y, date, kind, lv) {
  const P = paths(y, date, kind, lv);
  const me = uid() + ':' + Math.random().toString(36).slice(2, 8);
  const tx = await fbTx(P.lock, (cur) => (cur && Date.now() - (cur.at || 0) < LOCK_MS ? undefined : { by: me, at: Date.now() }));
  const got = tx.committed && tx.snapshot.val() && tx.snapshot.val().by === me;
  if (!got) {
    const until = Date.now() + LOCK_MS + 5000;
    while (Date.now() < until) {
      await sleep(2000);
      const pub = await fbGet(P.pub);
      if (pub) return null;
      const lk = await fbGet(P.lock);
      if (!lk || Date.now() - (lk.at || 0) >= LOCK_MS) return makeDaily(y, date, kind, lv);   // 만들던 기기가 사라짐 → 넘겨받기
    }
    throw new Error('오늘의 문제를 만드는 데 너무 오래 걸려요. 잠시 뒤 다시 열어 주세요.');
  }
  try {
    const g = await gradeOf(y);
    const content = kind === 'vocab' ? await genVocab(g, lv, y, date) : await genReading(date, g, lv, y);
    content.level = lv; content.grade = g;
    const up = {};
    up[P.full] = content;
    if (kind === 'vocab') up['logs/' + y + '/vocab/' + lv + '/' + date] = { words: content.words.map((w) => ({ word: w.word, meaning: w.meaning, example: w.example || '' })) };
    else up['logs/' + y + '/reading/' + date + '/' + lv] = { title: String(content.title || '').slice(0, 60), topic: String(content.topic || '').slice(0, 40) };
    await fbUpdate('/', up);
    await fbSet(P.pub, kind === 'vocab' ? stripVocab(content) : stripReading(content));
    return content;
  } finally { fbRemove(P.lock).catch(() => {}); }
}
/** 학생·선생님: 학생용 자료 (없으면 만든다) */
export async function ensureDaily(y, date, kind, lv) {
  checkKind(kind); checkDate(date); lv = checkLevel(lv);
  const P = paths(y, date, kind, lv);
  let pub = await fbGet(P.pub);
  if (!pub) {
    const full = await makeDaily(y, date, kind, lv);
    pub = full ? (kind === 'vocab' ? stripVocab(full) : stripReading(full)) : await fbGet(P.pub);
  }
  return pub ? Object.assign({}, pub, { lv }) : null;
}
/** 선생님 미리보기: 정답까지 (없으면 지금 만든다) */
export async function ensureDailyFull(y, date, kind, lv) {
  checkKind(kind); checkDate(date); lv = checkLevel(lv);
  const P = paths(y, date, kind, lv);
  let full = await fbGet(P.full);
  if (!full) { full = await makeDaily(y, date, kind, lv); if (!full) full = await fbGet(P.full); }
  return full;
}
export async function regenerateDaily(y, date, kind, lv) {
  checkKind(kind); checkDate(date);
  const list = lv ? [checkLevel(lv)] : LEVELS;
  const up = {};
  list.forEach((l) => {
    const P = paths(y, date, kind, l);
    up[P.full] = null; up[P.pub] = null; up[P.lock] = null;
    if (kind === 'vocab') up['logs/' + y + '/vocab/' + l + '/' + date] = null; else up['logs/' + y + '/reading/' + date + '/' + l] = null;
  });
  up['years/' + y + '/daily/' + date + '/' + kind] = null;   // 예전(수준 없던) 자료
  await fbUpdate('/', up);
  return lv ? ensureDaily(y, date, kind, lv) : { cleared: true };
}

/* ═════ 채점: 먼저 내고(quizAns) → 정답 원본 읽기 → 채점 (CLAUDE.md 5장) ═════ */
function gradeResults(kind, content, answers) {
  if (kind === 'vocab') {
    return content.words.concat((content.review || []).map((r) => Object.assign({ isReview: true }, r))).map((w, i) => {
      const r = { word: w.word, meaning: w.meaning, example: w.example || '', question: w.quiz.question,
        options: w.quiz.options, answerIndex: w.quiz.answerIndex, studentAnswer: answers[i], isCorrect: answers[i] === w.quiz.answerIndex };
      if (w.isReview) r.review = true;
      return r;
    });
  }
  return content.questions.map((q, i) => ({ question: q.question, options: q.options, answerIndex: q.answerIndex, skill: q.skill || '',
    explanation: q.explanation, studentAnswer: answers[i], isCorrect: answers[i] === q.answerIndex }));
}
export async function submitQuiz(me, p) {
  if (!me || me.role !== 'student') throw new Error('학생만 제출할 수 있어요.');
  const kind = p.kind, date = p.date, y = me.y, sid = me.sid;
  checkKind(kind); checkDate(date);
  const base = 'years/' + y + '/';
  if (await fbGet(base + 'quiz/' + sid + '/' + date + '/' + kind + '/completed')) throw new Error(kind === 'vocab' ? '오늘 어휘 학습은 이미 완료했어요! 내일 또 도전해볼까? 😊' : '오늘 독해 학습은 이미 완료했어요! 내일 또 도전해볼까? 😊');
  const level = checkLevel(p.lv);
  const ans = (p.answers || []).map((a) => (a === null || a === undefined ? -1 : Number(a)));
  /* 1) 답 내기 (한 번만). 이미 냈으면(채점 중 끊김) 그때 낸 답으로 이어서 */
  const ansPath = base + 'quizAns/' + sid + '/' + date + '/' + kind;
  let sent = await fbGet(ansPath);
  if (!sent) { await fbSet(ansPath, { lv: level, a: ans.length ? ans : [-1], at: nowIso() }); sent = { lv: level, a: ans }; }
  const lv = checkLevel(sent.lv), answers = (sent.a || []).map(Number);
  /* 2) 정답 원본 읽기 (규칙: 답을 낸 학생만) */
  const content = await fbGet(paths(y, date, kind, lv).full);
  if (!content) throw new Error('오늘의 문제를 먼저 열어줘.');
  /* 3) 채점·저장 */
  const results = gradeResults(kind, content, answers);
  const score = results.filter((r) => r.isCorrect).length;
  const out = { completed: true, score, total: results.length, results, answers, at: nowIso(), lv };
  if (kind === 'reading') { out.title = content.title; out.passage = content.passage; if (content.paragraphs) out.paragraphs = content.paragraphs; }
  const sum = kind === 'reading' ? String(p.summary || '').replace(/\s+/g, ' ').trim().slice(0, 300) : '';
  if (sum) out.summary = sum;
  const up = {};
  up['quiz/' + sid + '/' + date + '/' + kind] = out;
  up['quizSummary/' + date + '/' + kind + '/' + sid] = sum ? { score, total: results.length, lv, summary: sum } : { score, total: results.length, lv };
  await fbUpdate('years/' + y, up);
  try {
    const [quiz, cur] = await Promise.all([fbGet(base + 'quiz/' + sid), fbGet(base + 'levels/' + sid)]);
    const r = computeLevel(quiz, (cur || {}).auto);
    await fbUpdate(base + 'levels/' + sid, { auto: r.auto, pct: r.pct, n: r.n, at: nowIso() });
  } catch (e) {}
  return out;
}
