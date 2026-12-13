/**
 * 2026 기록 옮기기 (CLAUDE.md 10장) — 원본(GAS판) Firebase 콘솔에서 내보낸 JSON 전체를 받아 독립판 자리로 옮긴다.
 *  - years/{y}/* 그대로 · shared/* (없는 것만) · meta/years/{y}
 *  - private/users/{y}/{sid} {pw, salt} → pub/salt + keys/s (비밀번호 그대로 유지)
 *  - private/daily/{y}/{d}/lv/{lv}/{kind} → tdaily · private/vocabLog·readingLog → logs
 *  - share 링크는 옮기지 않는다(새로 만들기)
 * 이미 그 학년도가 있으면 덮어쓰지 않고 멈춘다. 원본은 건드리지 않는다.
 */
import { fbGet, fbUpdate, fbSet } from './firebase.js';
import { hashPassword, newSalt } from './server.js';

const keysOf = (o) => Object.keys(o || {});
function countYear(Y) {
  Y = Y || {};
  let writings = 0, moods = 0;
  keysOf(Y.writings).forEach((s) => { writings += keysOf(Y.writings[s]).length; });
  keysOf(Y.moods).forEach((d) => keysOf(Y.moods[d]).forEach((s) => { if (Y.moods[d][s] && Y.moods[d][s].category) moods++; }));
  let surveys = 0; keysOf(Y.surveyRes).forEach((m) => { surveys += keysOf(Y.surveyRes[m]).length; });
  let quiz = 0; keysOf(Y.quiz).forEach((s) => keysOf(Y.quiz[s]).forEach((d) => { quiz += keysOf(Y.quiz[s][d]).length; }));
  return { students: keysOf(Y.students).length, writings, moods, surveys, quiz };
}
/** 파일을 읽고 무엇이 들어 있는지 먼저 보여 준다 */
export function inspectExport(root) {
  if (!root || typeof root !== 'object' || !root.years) throw new Error('마음 쑥쑥 Firebase 내보내기 파일이 아니에요. (years 가 없어요)');
  return keysOf(root.years).sort().map((y) => Object.assign({ y }, countYear(root.years[y]), { users: keysOf(((root.private || {}).users || {})[y]).length }));
}
/** 이미 옮긴 학년도가 있나 (다시 가져오기 = 덮어쓰기 확인용) */
export async function alreadyImported(y) { return !!(await fbGet('years/' + y + '/students')); }
/** overwrite: 예전 앱을 더 쓴 뒤 최신 파일로 다시 옮길 때 — 이 앱의 그 학년도를 비우고 새로 넣는다 */
export async function importYear(root, y, onStep, overwrite) {
  const step = (t) => onStep && onStep(t);
  const Y = root.years && root.years[y];
  if (!Y) throw new Error(y + '학년도 자료가 파일에 없어요.');
  if (await fbGet('years/' + y + '/students')) {
    if (!overwrite) throw new Error(y + '학년도에 이미 학생이 있어요. 덮어쓰지 않으려고 멈췄어요.');
    step('전에 옮긴 ' + y + '학년도 비우는 중');
    const cur = await fbGet('meta/currentYear');
    if (String(cur) === String(y)) throw new Error(y + '학년도가 지금 학생 로그인 학년도예요. 다른 학년도로 바꾼 뒤 다시 가져와 주세요.');
    const del = {}; ['years/', 'pub/salt/', 'keys/s/', 'tdaily/', 'logs/'].forEach((k) => { del[k + y] = null; });
    await fbUpdate('/', del);
  }
  /* 1) 학년도 기록: 칸마다 나눠서 (한 번에 너무 크지 않게) */
  const late = ['wall', 'wallComments'];   // 담벼락 규칙은 원본 글이 먼저 있어야 통과
  const parts = keysOf(Y).filter((k) => k !== 'bind' && late.indexOf(k) < 0).concat(late.filter((k) => Y[k]));
  for (let i = 0; i < parts.length; i++) { step('기록 옮기는 중 ' + (i + 1) + '/' + parts.length + ' (' + parts[i] + ')'); await fbSet('years/' + y + '/' + parts[i], Y[parts[i]]); }
  /* 2) 계정: 비밀번호 해시·salt 그대로 */
  step('계정 옮기는 중');
  const users = ((root.private || {}).users || {})[y] || {};
  const up = {};
  for (const sid of keysOf(users)) {
    const u = users[sid] || {};
    let salt = u.salt || '', h = String(u.pw || '');
    if (!/^[0-9a-f]{64}$/.test(h)) { salt = newSalt(); h = await hashPassword(String(u.pw || ''), salt); }   // 아주 옛 계정(비밀번호 글자 그대로 저장)
    up['pub/salt/' + y + '/' + sid] = salt;
    up['keys/s/' + y + '/' + sid] = { [h]: true };
  }
  if (keysOf(up).length) await fbUpdate('/', up);
  /* 3) 정답 원본·기록장 */
  step('어휘·독해 원본 옮기는 중');
  const pd = (((root.private || {}).daily || {})[y]) || {};
  const td = {};
  keysOf(pd).forEach((d) => { const lv = (pd[d] || {}).lv || {}; keysOf(lv).forEach((l) => keysOf(lv[l]).forEach((k) => { td[d + '/' + l + '/' + k] = lv[l][k]; })); });
  if (keysOf(td).length) await fbUpdate('tdaily/' + y, td);
  const vl = (((root.private || {}).vocabLog || {})[y]); if (vl) await fbSet('logs/' + y + '/vocab', vl);
  const rl = (((root.private || {}).readingLog || {})[y]); if (rl) await fbSet('logs/' + y + '/reading', rl);
  /* 4) 공용(없는 것만)·학년도 목록 */
  step('공용 자료 옮기는 중');
  const shared = root.shared || {}, cur = (await fbGet('shared')) || {};
  const su = {};
  keysOf(shared).forEach((k) => { if (cur[k] == null) su[k] = shared[k]; });
  if (keysOf(su).length) await fbUpdate('shared', su);
  const meta = (await fbGet('meta')) || {};
  await fbSet('meta/years/' + y, Object.assign({ label: y + '학년도', createdAt: new Date().toISOString(), imported: true }, ((root.meta || {}).years || {})[y] || {}));
  if (!meta.currentYear) await fbSet('meta/currentYear', y);
  /* 5) 확인: 원본과 옮긴 것 나란히 */
  step('확인하는 중');
  const after = {};
  for (const k of ['students', 'writings', 'moods', 'surveyRes', 'quiz']) after[k] = await fbGet('years/' + y + '/' + k);
  return { before: countYear(Y), after: countYear(after), accounts: keysOf(users).length };
}
