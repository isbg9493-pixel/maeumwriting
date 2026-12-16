/* 🔁 내가 틀렸던 낱말 다시 만나기 — 계산 시험:  npx esbuild test/vocabReview.test.mjs --bundle --platform=node --format=esm --log-level=error | node --input-type=module */
import { collect, dueToday, makeItem, after, VREV } from '../src/lib/vocabReview.js';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } };
const R = (word, isCorrect, extra) => Object.assign({ word, meaning: word + '의 뜻', example: word + ' 예문', isCorrect }, extra || {});
const quiz = {
  '2027-03-02': { vocab: { results: [R('가', true), R('나', false), R('다', false), R('라', true), R('마', true)] } },
  '2027-03-04': { vocab: { results: [R('바', false), R('사', true), R('나', true, { review: true })] }, reading: { results: [{ isCorrect: false }] } },
};
const { misses, words } = collect(quiz);
ok(misses.map((m) => m.word).join() === '다,바' && words.length === 7, '틀린 낱말만 모음(뒤에 복습 문제로 맞힌 "나"는 빠짐, 독해는 안 봄)');
ok(dueToday(misses, {}, '2027-03-04').length === 0, '틀린 날 +3일 전에는 안 나옴');
let due = dueToday(misses, {}, '2027-03-05');
ok(due.length === 1 && due[0].word === '다' && due[0].stage === 0, '+3일째에 다시 만남');
const it = makeItem(due[0], words, () => 0.5);
ok(it.options.length === 4 && it.options[it.answerIndex] === '다' && new Set(it.options).size === 4 && it.meaning === '다의 뜻', '뜻 → 낱말 고르기(보기 4개, 겹치지 않음)');
ok(makeItem(due[0], ['다', '가', '나']) === null, '보기로 쓸 낱말이 모자라면 만들지 않음');
let st = after({}, it, true, '2027-03-05');
ok(st['다'].s === 1 && st['다'].next === '2027-03-12' && dueToday(misses, st, '2027-03-11').every((x) => x.word !== '다'), '맞히면 일주일 뒤에 한 번 더');
due = dueToday(misses, st, '2027-03-12');
ok(due.some((x) => x.word === '다' && x.stage === 1), '일주일 뒤 다시 나옴(2단계)');
st = after(st, Object.assign({}, it, { stage: 1 }), true, '2027-03-12');
ok(st['다'].done && dueToday(misses, st, '2027-04-30').every((x) => x.word !== '다'), '또 맞히면 졸업');
let st2 = after({}, it, false, '2027-03-05');
ok(st2['다'].next === '2027-03-06' && dueToday(misses, st2, '2027-03-06').some((x) => x.word === '다'), '틀리면 내일 다시');
const later = collect(Object.assign({}, quiz, { '2027-04-01': { vocab: { results: [R('다', false)] } } })).misses;
ok(dueToday(later, st, '2027-04-04').some((x) => x.word === '다' && x.stage === 0), '졸업한 뒤 또 틀리면 처음부터 다시');
const many = collect({ '2027-03-02': { vocab: { results: 'abcdefg'.split('').map((w) => R(w, false)) } } });
ok(dueToday(many.misses, {}, '2027-03-20').length === VREV.PER_DAY, '하루 ' + VREV.PER_DAY + '개까지');
console.log(fail ? '실패 ' + fail + '개' : '모두 통과 ✅ (' + pass + '개)');
process.exit(fail ? 1 : 0);
