/**
 * 보안 규칙 만들기: tools/rules.base.json(원본 GAS판 규칙) → database.rules.json (독립판)
 *   node tools/build-rules.mjs
 * 원본의 auth.token.role/y/sid 판단을 '기기 묶기(bind)' 판단으로 바꾸고, 독립판에 새로 생긴 칸 규칙을 더한다 (CLAUDE.md 2-4).
 * database.rules.json 은 손으로 고치지 말고 이 파일을 고친다.
 */
import { readFileSync, writeFileSync } from 'fs';
const here = new URL('.', import.meta.url);
const base = JSON.parse(readFileSync(new URL('rules.base.json', here), 'utf8'));

/* ── 판단식 ── */
const TEACHER = "(auth != null && root.child('teachers/' + auth.uid).isString() && root.child('keys/teacher/' + root.child('teachers/' + auth.uid).val()).exists())";
const B = "root.child('years/' + $y + '/bind/' + auth.uid)";
/* 열쇠 둘 중 하나: 비밀번호(keys/s) 또는 체크보드 4자리(keys/pin) */
const KEY_OK = (rootExpr, sidExpr, hExpr) => `(${rootExpr}.child('keys/s/' + $y + '/' + ${sidExpr} + '/' + ${hExpr}).exists() || ${rootExpr}.child('keys/pin/' + $y + '/' + ${sidExpr} + '/' + ${hExpr}).exists())`;
const STU_ANY = `(auth != null && ${B}.child('sid').isString() && ${KEY_OK('root', B + ".child('sid').val()", B + ".child('h').val()")})`;
const STU = (sidVar) => `(${STU_ANY} && ${B}.child('sid').val() === ${sidVar})`;
const MESID = `${B}.child('sid').val()`;

/* ── 원본 식 바꾸기 (긴 것부터) ── */
const SUBS = [
  ["auth != null && auth.token.role === 'student' && auth.token.y === $y && auth.token.sid === $sid", STU('$sid')],
  ["auth != null && auth.token.role === 'student' && auth.token.y === $y", STU_ANY],
  ["auth != null && auth.token.role === 'teacher'", TEACHER],
  ["auth != null && auth.token.y === $y", `(${STU_ANY} || ${TEACHER})`],
  ["auth.token.role === 'teacher'", TEACHER],
  ['auth.token.sid', MESID]
];
function sub(v) {
  if (typeof v === 'string') { let s = v; for (const [a, b] of SUBS) s = s.split(a).join(b); if (/auth\.token/.test(s)) throw new Error('남은 auth.token: ' + s); return s; }
  if (Array.isArray(v)) return v.map(sub);
  if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v)) o[k] = sub(v[k]); return o; }
  return v;
}
const R = sub(base);
const rules = R.rules;
delete rules.private;

/* ── 새 칸: 로그인 (CLAUDE.md 2장) ── */
const NO_TEACHER_YET = "!root.child('keys/teacher').exists()";
const JOIN_OK = "root.child('meta/currentYear').val() === $y && root.child('years/' + $y + '/config/joinOpen').val() !== false";
rules.pub = {
  teacherSalt: { '.read': 'auth != null', '.write': `${TEACHER} || ${NO_TEACHER_YET}`, '.validate': 'newData.isString() && newData.val().length >= 8' },
  salt: { $y: { '.write': TEACHER, $sid: {
    '.read': 'auth != null',
    '.write': `${TEACHER} || ${STU('$sid')} || (!data.exists() && ${JOIN_OK})`,
    '.validate': 'newData.isString() && newData.val().length <= 64'   // 2026 에서 옮긴 아주 옛 계정은 salt 가 빈 글자일 수 있음
  } } }
};
rules.keys = {
  '.read': false,
  teacher: { '.write': `${TEACHER} || ${NO_TEACHER_YET}`, $h: { '.validate': "newData.val() === true && $h.matches(/^[0-9a-f]{64}$/)" } },
  s: { $y: { '.write': TEACHER, $sid: {
    '.write': `${TEACHER} || ${STU('$sid')} || (!data.exists() && !root.child('pub/salt/' + $y + '/' + $sid).exists() && ${JOIN_OK})`,
    $h: { '.validate': "newData.val() === true && $h.matches(/^[0-9a-f]{64}$/)" }
  } } }
};
/* 🔢 체크보드 4자리 로그인 (2-6) */
rules.pub.pinSalt = { $y: { '.write': TEACHER, $sid: { '.read': 'auth != null', '.write': `${TEACHER} || ${STU('$sid')}`, '.validate': 'newData.isString() && newData.val().length <= 64' } } };
rules.keys.pin = { $y: { '.write': TEACHER, $sid: { '.write': `${TEACHER} || ${STU('$sid')}`, $h: { '.validate': "newData.val() === true && $h.matches(/^[0-9a-f]{64}$/)" } } } };
rules.hubmap = { $y: { '.write': TEACHER, $hub: { '.read': 'auth != null', $sid: {
  '.write': `${TEACHER} || ${STU('$sid')}`,
  '.validate': "newData.val() === true && $hub.matches(/^s[0-9]{2,3}$/) && newData.parent().parent().parent().parent().child('years/' + $y + '/mkl/' + $sid + '/hub').val() === $hub"
} } } };
rules.teachers = { $uid: {
  '.read': 'auth != null && auth.uid === $uid',
  '.write': 'auth != null && auth.uid === $uid',
  '.validate': "newData.isString() && newData.parent().parent().child('keys/teacher/' + newData.val()).exists()"
} };

/* ── years/$y 안 ── */
const Y = rules.years.$y;
Y.bind = { $uid: {
  '.read': 'auth != null && auth.uid === $uid',
  '.write': `auth != null && auth.uid === $uid && (!newData.exists() || root.child('meta/currentYear').val() === $y)`,
  '.validate': "newData.hasChildren(['sid', 'h']) && " + KEY_OK('newData.parent().parent().parent().parent()', "newData.child('sid').val()", "newData.child('h').val()"),
  sid: { '.validate': 'newData.isString()' }, h: { '.validate': 'newData.isString()' }, $other: { '.validate': false }
} };
/* 가입: 학생 칸·명단을 처음 한 번 만들 수 있다. 비밀번호 바꾼 뒤 mustChange 를 끄는 것도 본인이 */
const JOINING = `!data.exists() && !root.child('pub/salt/' + $y + '/' + $sid).exists() && ${JOIN_OK}`;
Y.students.$sid['.write'] = JOINING;
Y.students.$sid['.validate'] = "newData.hasChildren(['name']) && newData.child('name').isString() && newData.child('name').val().length <= 20";
Y.students.$sid.mustChange = { '.write': `${STU('$sid')} && newData.val() === false` };
Y.config.mklHub = { '.read': 'auth != null' };   // 로그인 전 화면이 4자리 단추를 보일지 정하려고 (연결 코드는 비밀 아님)
Y.roster.$sid = { '.write': JOINING, '.validate': "newData.hasChildren(['name']) && newData.child('name').isString() && newData.child('name').val().length <= 20" };

/* 오늘의 어휘·독해: 묶인 학생도 처음 한 번 만들 수 있고, 만들기 잠금을 잡을 수 있다 */
/* 만들기 잠금을 잡은 기기만 학생용 자료·정답 원본을 쓸 수 있다 (다른 학생이 가짜 문제·가짜 정답을 먼저 써 넣는 것 막기) */
const HOLDS_LOCK = (kind) => `root.child('years/' + $y + '/daily/' + $d + '/lv/' + $lv + '/_lock/' + ${kind} + '/by').isString() && root.child('years/' + $y + '/daily/' + $d + '/lv/' + $lv + '/_lock/' + ${kind} + '/by').val().beginsWith(auth.uid + ':')`;
Object.assign(Y.daily, { $d: { lv: { $lv: {
  $kind: { '.write': `${STU_ANY} && !data.exists() && ($kind === 'vocab' || $kind === 'reading') && ${HOLDS_LOCK('$kind')}` },
  _lock: { $k: { '.write': STU_ANY, '.validate': "newData.child('by').isString() && newData.child('by').val().beginsWith(auth.uid + ':') && newData.child('at').isNumber()" } }
} } } });
/* 채점: 답(quizAns)은 한 번만 → 그 뒤에 결과(quiz·quizSummary)도 한 번만 */
Y.quizAns = { $sid: {
  '.read': STU('$sid'),
  $d: { $kind: { '.write': `${STU('$sid')} && !data.exists()`, '.validate': "newData.hasChildren(['a', 'lv', 'at'])" } }
} };
Y.quiz.$sid.$d = { $kind: { '.write': `${STU('$sid')} && !data.exists() && root.child('years/' + $y + '/quizAns/' + $sid + '/' + $d + '/' + $kind).exists()` } };
Y.quizSummary = { $d: { $kind: { $sid: { '.write': `${STU('$sid')} && !data.exists() && root.child('years/' + $y + '/quizAns/' + $sid + '/' + $d + '/' + $kind).exists()` } } } };
Y.levels.$sid = Object.assign(Y.levels.$sid, {
  auto: { '.write': STU('$sid'), '.validate': "newData.val() === 'lo' || newData.val() === 'mid' || newData.val() === 'hi'" },
  pct: { '.write': STU('$sid'), '.validate': 'newData.isNumber()' },
  n: { '.write': STU('$sid'), '.validate': 'newData.isNumber()' },
  at: { '.write': STU('$sid'), '.validate': 'newData.isString()' }
});

/* 정답 든 원본: 선생님 + 그날 그 종류 답을 낸 학생만 읽기. 처음 만드는 기기는 쓰기(새로만) */
const STU_ANY_Y = STU_ANY;
rules.tdaily = { $y: {
  '.read': TEACHER, '.write': TEACHER,
  $d: { $lv: { $kind: {
    '.read': `${STU_ANY_Y} && root.child('years/' + $y + '/quizAns/' + ${MESID} + '/' + $d + '/' + $kind).exists()`,
    '.write': `${STU_ANY_Y} && !data.exists() && ${HOLDS_LOCK('$kind')}`
  } } }
} };
/* 어휘·독해 기록장 (낱말·제목만) */
rules.logs = { $y: { '.read': `${STU_ANY} || ${TEACHER}`, '.write': TEACHER,
  vocab: { $lv: { $d: { '.write': `${STU_ANY} && !data.exists()` } } },
  reading: { $d: { $lv: { '.write': `${STU_ANY} && !data.exists()` } } }
} };

/* 🛡️ 규칙 버전 표시: 관리자 화면(views/standalone.jsx RULES_VER)이 이 칸이 읽히는지로 '최신 규칙'인지 안다. 규칙을 바꾸면 둘 다 올린다 */
export const RULES_VER = 'r20261213a';
rules._rv = { $v: { '.read': "$v === '" + RULES_VER + "'", '.write': false } };

writeFileSync(new URL('../database.rules.json', here), JSON.stringify(R, null, 2) + '\n');
console.log('database.rules.json 만듦', JSON.stringify(R).length, '글자');
