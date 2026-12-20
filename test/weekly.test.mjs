// 📌 요일별 의무 제출 계산 시험: npx esbuild test/weekly.test.mjs --bundle --platform=node --format=esm --log-level=error | node --input-type=module
import { weeklyType, weeklyMap, WEEKLY_DEFAULT } from '../src/lib/constants.js';
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('✗', m); } else console.log('✓', m); };
ok(weeklyType({}, '2026-12-21') === 'diary', '기본: 월요일(2026-12-21) = 나의 일기');
ok(weeklyType({}, '2026-12-25') === 'bookReport', '기본: 금요일(2026-12-25) = 독서 감상문');
ok(weeklyType({}, '2026-12-23') === '', '기본: 수요일은 없음');
ok(weeklyType({ weekly: { mon: '', wed: 'letter' } }, '2026-12-21') === '' && weeklyType({ weekly: { mon: '', wed: 'letter' } }, '2026-12-23') === 'letter', '선생님이 바꾸면: 월 없음 · 수 마음 편지');
ok(weeklyType({ weekly: { mon: 'nope' } }, '2026-12-21') === '', '없는 글 종류는 무시');
ok(weeklyType({ weekly: { fri: 'explanatory' } }, '2026-12-25') === 'explanatory' && weeklyType({ weekly: { fri: 'explanatory' } }, '2026-12-21') === '', '정한 요일만 의무 (정한 뒤에는 기본값을 쓰지 않음)');
ok(weeklyMap(null) === WEEKLY_DEFAULT && weeklyMap({ weekly: null }) === WEEKLY_DEFAULT, 'weekly 를 지우면 기본값');
console.log(bad ? `실패 ${bad} / ${n}` : `모두 통과 ✅ (${n}개)`); if (bad) process.exit(1);
