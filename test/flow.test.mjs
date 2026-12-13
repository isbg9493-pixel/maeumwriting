/**
 * 독립판 흐름 + 보안 규칙 시험 (진짜 database.rules.json 을 rulesim 으로 돌림)
 *   node tools/build-rules.mjs && sh test/flow-test.sh
 */
import './setup-globals.mjs';
import * as SV from '../src/lib/server.js';
import { fbGet, fbSet, fbUpdate, whoAmI, logout } from '../src/lib/firebase.js';
import { importYear, inspectExport } from '../src/lib/importOld.js';

const F = globalThis.__FAKE;
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } };
async function denied(p, m) { try { await p; ok(false, m + ' (거절돼야 하는데 됨)'); } catch (e) { ok(/PERMISSION|틀렸|없어요|할 수 없|이미|권한|이상으로|바뀐|처음 한 번/.test(e.message), m + ' → ' + e.message.slice(0, 50)); } }
async function allowed(p, m) { try { const r = await p; ok(true, m); return r; } catch (e) { ok(false, m + ' → ' + e.message); } }
const dev = (n) => globalThis.__dev(n);

/* 가짜 AI: 프롬프트 종류에 맞는 JSON */
F.ai = async (prompt) => {
  if (/오늘의 어휘/.test(prompt)) return { words: [0, 1, 2, 3, 4].map((i) => ({ word: '낱말' + i, meaning: '뜻' + i, example: '예문', quiz: { question: '문제' + i, options: ['가', '나', '다', '라', '마'], answerIndex: 0 } })) };
  if (/오늘의 독해/.test(prompt)) return { title: '꿀벌', topic: '꿀벌', paragraphs: ['하나', '둘', '셋'], questions: [0, 1, 2, 3, 4].map((i) => ({ skill: '사실 확인', question: 'Q' + i, options: ['a', 'b', 'c', 'd', 'e'], answerIndex: 1, explanation: '1문단' })) };
  if (/피드백|초안/.test(prompt)) return { strengths: '좋아', weaknesses: '', questions: '', guidelines: '', sentenceTip: { quote: '', question: '' } };
  return { topic: '주제', tips: '', questions: [], starters: [], words: [] };
};

console.log('\n[1] 선생님 처음 설정');
dev('T1');
await allowed(SV.createTeacherPassword('teacherpw1'), '첫 선생님 비밀번호 만들기');
await allowed(fbUpdate('/', { 'meta/currentYear': '2027', 'meta/years/2027': { label: '2027학년도', createdAt: 'x' }, 'years/2027/config': { grade: 5 } }), '선생님: 학년도 만들기');
ok((await whoAmI()).role === 'teacher', 'whoAmI = 선생님');
dev('X');
await denied(SV.createTeacherPassword('another123'), '두 번째 처음 설정은 거절');
await denied(SV.teacherLogin('wrongpass1'), '선생님 틀린 비밀번호');
await denied(fbGet('years/2027/students'), '로그인 안 한 사람은 학생 명단 못 읽음');

console.log('\n[2] 학생 가입·로그인');
dev('A');
const ra = await allowed(SV.register({ id: 'minsu', pw: 'aaaa', name: '민수' }), '민수 가입');
ok(ra && ra.user.id === 'minsu', '가입 결과 모양 (원본과 같음)');
ok((await whoAmI()).sid === 'minsu', 'whoAmI = 민수');
dev('B');
await allowed(SV.register({ id: 'jiwoo', pw: 'bbbb', name: '지우' }), '지우 가입');
dev('C');
await denied(SV.register({ id: 'minsu', pw: 'cccc', name: '가짜' }), '같은 아이디 가입 거절');
await denied(SV.studentLogin({ id: 'minsu', pw: 'xxxx' }), '민수 틀린 비밀번호');
await denied(fbGet('keys/s/2027/minsu'), '비밀번호 해시는 아무도 못 읽음');
await denied(fbSet('years/2027/bind/' + F.current.uid, { sid: 'minsu', h: 'f'.repeat(64) }), '해시를 몰라서 남의 계정에 묶기 거절');

console.log('\n[3] 자기 것만');
dev('A');
await allowed(fbUpdate('years/2027/moods/2027-03-02/minsu', { category: 'happy', emotion: '기쁨', intensity: 3, reason: '좋아', at: 'x' }), '민수: 내 감정 쓰기');
await denied(fbUpdate('years/2027/moods/2027-03-02/jiwoo', { category: 'sad', emotion: '슬픔', intensity: 3, reason: '', at: 'x' }), '민수: 지우 감정 쓰기 거절');
await denied(fbGet('years/2027/writings/jiwoo'), '민수: 지우 글 읽기 거절');
await denied(fbSet('years/2027/moods/2027-03-02/minsu/comment', '선생님인 척'), '민수: 선생님 댓글 칸 쓰기 거절');
await allowed(fbGet('years/2027/roster'), '민수: 친구 명단 읽기');

console.log('\n[4] 오늘의 어휘: 한 번만 만들고, 답 내기 전엔 정답 못 봄');
await denied(fbSet('tdaily/2027/2027-03-02/mid/vocab', { words: [] }), '민수: 잠금 없이 가짜 정답 원본 먼저 쓰기 거절');
await denied(fbSet('years/2027/daily/2027-03-02/lv/mid/vocab', { words: [] }), '민수: 잠금 없이 가짜 문제 먼저 쓰기 거절');
await denied(fbSet('years/2027/daily/2027-03-02/lv/mid/_lock/vocab', { by: 'someoneelse:1', at: 1 }), '민수: 남의 이름으로 잠금 잡기 거절');
const d = '2027-03-02';
const before = F.aiCalls || 0;
const pubA = await allowed(SV.ensureDaily('2027', d, 'vocab', 'mid'), '민수: 오늘 어휘 열기(만들기)');
ok(pubA && pubA.words && pubA.words[0].quiz.answerIndex === undefined, '학생용 자료에 정답 없음');
dev('B');
await allowed(SV.ensureDaily('2027', d, 'vocab', 'mid'), '지우: 같은 어휘 열기');
ok((F.aiCalls || 0) - before === 1, 'AI 는 한 번만 불림 (' + ((F.aiCalls || 0) - before) + '번)');
await denied(fbGet('tdaily/2027/' + d + '/mid/vocab'), '지우: 답 내기 전 정답 원본 읽기 거절');
const res = await allowed(SV.submitQuiz({ role: 'student', y: '2027', sid: 'jiwoo' }, { kind: 'vocab', date: d, answers: [0, 0, 1, 1, 0], lv: 'mid' }), '지우: 제출·채점');
const full = await fbGet('tdaily/2027/' + d + '/mid/vocab');
const expect = full.words.filter((w, i) => [0, 0, 1, 1, 0][i] === w.quiz.answerIndex).length;
ok(res && res.score === expect && res.total === 5, '점수 = 원본 정답과 맞춘 수 (' + (res && res.score) + '/' + expect + ')');
await denied(SV.submitQuiz({ role: 'student', y: '2027', sid: 'jiwoo' }, { kind: 'vocab', date: d, answers: [0, 0, 0, 0, 0], lv: 'mid' }), '지우: 다시 제출 거절');
await denied(fbSet('years/2027/quizAns/jiwoo/' + d + '/vocab', { a: [0, 0, 0, 0, 0], lv: 'mid', at: 'x' }), '지우: 낸 답 고치기 거절');
await allowed(fbGet('tdaily/2027/' + d + '/mid/vocab'), '지우: 낸 뒤에는 해설 읽기');
await denied(fbSet('years/2027/levels/jiwoo/manual', 'hi'), '지우: 수준 직접 고치기 거절');
await denied(fbSet('years/2027/quiz/minsu/' + d + '/vocab', { completed: true, score: 5 }), '지우: 민수 점수 쓰기 거절');

console.log('\n[5] 선생님: 학생 비밀번호 초기화 → 그 기기 권한 잃음');
dev('T1');
await allowed(SV.resetStudentPassword({ year: '2027', userId: 'minsu' }), '선생님: 민수 초기화');
dev('A');
ok((await whoAmI()) === null, '민수 기기: 바로 로그아웃 상태');
await denied(fbGet('years/2027/writings/minsu'), '민수 옛 기기: 내 글 못 읽음');
const r1234 = await allowed(SV.studentLogin({ id: 'minsu', pw: '1234' }), '민수: 임시 비번 1234 로그인');
ok(r1234 && r1234.user.mustChangePassword, '새 비번 바꾸기 화면으로 (mustChange)');
await allowed(SV.changeStudentPassword({ role: 'student', y: '2027', sid: 'minsu' }, { newPw: 'newpw' }), '민수: 새 비밀번호');
ok((await whoAmI()).sid === 'minsu', '바꾼 뒤에도 그대로 로그인');
await logout();
await allowed(SV.studentLogin({ id: 'minsu', pw: 'newpw' }), '민수: 새 비밀번호로 로그인');

console.log('\n[6] 선생님 비밀번호 바꾸기 → 다른 선생님 기기 권한 잃음');
dev('T2');
await allowed(SV.teacherLogin('teacherpw1'), '두 번째 기기 선생님 로그인');
await denied(SV.changeTeacherPassword('short'), '8자 미만 거절');
await allowed(SV.changeTeacherPassword('teacherpw2'), '선생님 비밀번호 바꾸기');
dev('T1');
ok((await whoAmI()) === null, '첫 기기: 선생님 권한 잃음');
await denied(fbGet('years/2027/surveyRes'), '첫 기기: 설문 응답 못 읽음');
await allowed(SV.teacherLogin('teacherpw2'), '첫 기기: 새 비밀번호로 다시');

console.log('\n[7] 가입 닫기·담벼락·학년도');
await allowed(fbSet('years/2027/config/joinOpen', false), '선생님: 가입 닫기');
dev('D');
await denied(SV.register({ id: 'newkid', pw: 'nnnn', name: '새친구' }), '가입 닫힘 → 거절');
dev('B');
const wid = 'w1';
await allowed(fbUpdate('years/2027', { ['writings/jiwoo/' + wid + '/date']: d, ['writings/jiwoo/' + wid + '/type']: 'diary', ['writings/jiwoo/' + wid + '/final']: '글이다', ['writings/jiwoo/' + wid + '/at']: 'x', ['writeIdx/jiwoo/' + d + '/diary']: wid }), '지우: 글 제출');
await allowed(fbSet('years/2027/wall/' + wid, { sid: 'jiwoo', name: '지우', type: 'diary', date: d, final: '글이다', topic: '', at: 'x' }), '지우: 담벼락 공개');
await denied(fbSet('years/2027/wall/w2', { sid: 'jiwoo', name: '지우', type: 'diary', date: d, final: '없는 글', topic: '', at: 'x' }), '지우: 원본과 다른 글 공개 거절');
dev('A');
await allowed(fbSet('years/2027/wallComments/' + wid + '/c1', { sid: 'minsu', name: '민수', text: '멋져', at: 'x' }), '민수: 친구 글에 댓글');
await denied(fbSet('years/2027/wallComments/' + wid + '/c2', { sid: 'jiwoo', name: '지우', text: '사칭', at: 'x' }), '민수: 지우 이름으로 댓글 거절');
dev('T1');
await denied(SV.purgeYear({ year: '2027' }), '학생 로그인 중인 학년도는 못 지움');
await allowed(SV.deleteStudentAccount({ year: '2027', userId: 'jiwoo' }), '선생님: 지우 계정 삭제');
ok((await fbGet('years/2027/students/jiwoo')) === null && (await fbGet('pub/salt/2027/jiwoo')) === null, '지우 기록·salt 지워짐');
dev('B');
ok((await whoAmI()) === null, '지우 기기: 권한 잃음');

console.log('\n[7-2] 🔢 체크보드 4자리 로그인');
globalThis.sessionStorage = globalThis.sessionStorage || { _m: {}, getItem(k) { return this._m[k] ?? null; }, setItem(k, v) { this._m[k] = String(v); }, removeItem(k) { delete this._m[k]; } };
dev('T1'); await fbSet('years/2027/config/joinOpen', true);
dev('E');
await allowed(SV.register({ id: 'haneul', pw: 'hhhh', name: '하늘' }), '하늘 가입');
await allowed(fbSet('years/2027/mkl/haneul', { hub: 's07' }), '하늘: MKL 연결(체크보드 s07)');
await allowed(SV.savePinKey('2027', 'haneul', 's07', '4321'), '하늘: 4자리 열쇠 저장');
await denied(fbSet('hubmap/2027/s08/haneul', true), '하늘: 연결 안 한 체크보드 번호로 지도 쓰기 거절');
await logout();
dev('F');
await denied(SV.hubLogin({ hubSid: 's07', pin: '1111' }), '틀린 4자리 거절');
const hl = await allowed(SV.hubLogin({ hubSid: 's07', pin: '4321' }), '4자리로 로그인');
ok(hl && hl.user.id === 'haneul' && (await whoAmI()).sid === 'haneul', '4자리 로그인 = 하늘');
await allowed(fbGet('years/2027/writings/haneul'), '4자리로 들어와도 내 글 읽기');
await denied(fbSet('keys/pin/2027/minsu', { ['a'.repeat(64)]: true }), '하늘: 민수 4자리 열쇠 쓰기 거절');
await logout();
dev('G');
await denied(SV.hubLogin({ hubSid: 's09', pin: '1234' }), '연결 안 된 체크보드 → 아이디로 먼저 안내');
dev('T1');
await allowed(SV.resetStudentPassword({ year: '2027', userId: 'haneul' }), '선생님: 하늘 비번 초기화 (4자리 열쇠도 지움)');
dev('F');
ok((await whoAmI()) === null, '4자리로 들어온 기기도 권한 잃음');
dev('H');
await denied(SV.hubLogin({ hubSid: 's07', pin: '4321' }), '초기화 뒤 옛 4자리 거절');
const r2 = await allowed(SV.studentLogin({ id: 'haneul', pw: '1234' }), '하늘: 아이디로 다시 로그인');
ok(r2 && (await SV.applyPendingPin('2027', 'haneul')) === 'key', '방금 실패한 4자리로 열쇠 다시 만듦 (pending)');
await logout();
await allowed(SV.hubLogin({ hubSid: 's07', pin: '4321' }), '다시 4자리로 로그인');
dev('J');
await denied(SV.hubLogin({ hubSid: 's11', pin: '5555' }), '연결 안 한 친구: 4자리 → 아이디로 한 번 안내');
await allowed(SV.register({ id: 'doyun', pw: 'dddd', name: '도윤' }), '도윤 가입(아이디)');
ok((await SV.applyPendingPin('2027', 'doyun')) === 'linked', '아이디로 들어오면 MKL 연결 + 4자리 열쇠 자동');
ok((await fbGet('years/2027/mkl/doyun/hub')) === 's11', '도윤 MKL 연결 = s11');
await logout();
await allowed(SV.hubLogin({ hubSid: 's11', pin: '5555' }), '도윤: 다음부터 4자리로 바로');

console.log('\n[8] 2026 기록 옮기기 (예전 앱 JSON)');
dev('T1');
const oldSalt = 'old-salt-0001-uuid';
const old = {
  meta: { currentYear: '2026', years: { 2026: { label: '2026학년도' } } },
  private: { users: { 2026: { yuna: { id: 'yuna', pw: await SV.hashPassword('yunapw', oldSalt), salt: oldSalt, name: '유나' }, oldkid: { id: 'oldkid', pw: 'plain11', name: '옛친구' } } },
    daily: { 2026: { '2026-11-02': { lv: { mid: { vocab: { words: [] } } } } } } },
  years: { 2026: {
    students: { yuna: { name: '유나', loginId: 'yuna' }, oldkid: { name: '옛친구', loginId: 'oldkid' } },
    roster: { yuna: { name: '유나' }, oldkid: { name: '옛친구' } },
    moods: { '2026-11-02': { yuna: { category: 'happy', emotion: '기쁨', intensity: 4, reason: '좋아', at: 'x', comment: '좋네', commentSeen: true } } },
    writings: { yuna: { w9: { date: '2026-11-02', type: 'diary', final: '옛 글', at: 'x', teacherComment: '잘 썼어' } } },
    writeIdx: { yuna: { '2026-11-02': { diary: 'w9' } } },
    wall: { w9: { sid: 'yuna', name: '유나', type: 'diary', date: '2026-11-02', final: '옛 글', topic: '', at: 'x' } },
    surveyRes: { '2026-11': { yuna: { at: 'x', self: [3] } } }
  } },
  shared: { topicBank: { t1: { topic: '옛 주제', tips: '' } } }
};
ok(inspectExport(old)[0].writings === 1, '파일 살펴보기: 2026 글 1편');
const imp = await allowed(importYear(old, '2026', null), '선생님: 2026 옮기기');
ok(imp && JSON.stringify(imp.before) === JSON.stringify(imp.after), '원본 = 옮긴 것 (' + JSON.stringify(imp && imp.after) + ')');
await denied(importYear(old, '2026', null), '덮어쓰기 묻지 않으면 다시 옮기기 거절');
await allowed(importYear(old, '2026', null, true), '다시 옮기기(덮어쓰기)');
ok((await fbGet('years/2026/wall/w9')) && (await fbGet('shared/topicBank/t1')), '담벼락·주제 뱅크도 옮겨짐');
await allowed(fbSet('meta/currentYear', '2026'), '(시험) 학생 로그인 학년도를 2026으로');
dev('Y');
await allowed(SV.studentLogin({ id: 'yuna', pw: 'yunapw' }), '유나: 2026 원래 비밀번호로 로그인');
ok((await fbGet('years/2026/writings/yuna/w9/final')) === '옛 글', '유나: 옛 글 그대로 보임');
await allowed(SV.studentLogin({ id: 'oldkid', pw: 'plain11' }), '아주 옛 계정(비밀번호 글자 저장)도 로그인');
dev('T1'); await fbSet('meta/currentYear', '2027');

console.log('\n[9] 🛡️ 규칙 버전 표시');
dev('Z'); await SV.currentYear().catch(() => {});
await allowed(fbGet('_rv/r20261213a'), '지금 규칙 버전 칸은 읽힘 (관리자 화면 ✅)');
await denied(fbGet('_rv/r20000101a'), '다른 버전 칸은 거절 (옛 규칙이면 ⚠️)');

console.log('\n결과: ' + pass + '개 통과, ' + fail + '개 실패');
process.exit(fail ? 1 : 0);
