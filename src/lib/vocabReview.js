/* 🔁 내가 틀렸던 낱말 다시 만나기 (2026-12-16)
 *
 * 오늘의 어휘에 붙는 복습 문제는 '수준별 공용'이라, 내가 틀린 낱말이 다시 나온다는 보장이 없었다.
 * → 내 지난 퀴즈 결과(years/{y}/quiz/{sid} — 내가 읽을 수 있는 내 기록)에서 틀린 낱말을 모아, 간격을 두고 다시 묻는다.
 *
 *  - AI 를 쓰지 않는다: 문제는 '뜻을 보고 낱말 고르기'. 뜻·예문은 그날 결과에 이미 저장돼 있고, 틀린 보기는 내가 배운 다른 낱말에서 고른다.
 *  - 간격: 틀린 날 +3일 → 맞히면 +7일 뒤 한 번 더 → 또 맞히면 졸업. 틀리면 내일 다시.
 *  - 점수·수준·MKL 에 들어가지 않는다(연습). 하루 3개까지.
 *  - 어디까지 했는지는 이 기기에만 기억한다(localStorage ms_vrev_{y}_{sid}) — 새 Firebase 경로·규칙이 없다.
 *    기기를 바꾸면 처음부터 다시 묻는다(더 연습할 뿐 잃는 것은 없다).
 * 화면 없는 순수 계산 — test/vocabReview.test.mjs 로 시험한다.
 */
import { addDays } from './constants.js';

export const VREV = { FIRST: 3, SECOND: 7, PER_DAY: 3 };

/** 내 퀴즈 기록 전체 → 틀린 낱말 [{word, meaning, example, d(가장 최근에 틀린 날)}] + 배운 낱말 모음(보기용) */
export function collect(quizAll) {
  const miss = {}, seen = {};
  Object.keys(quizAll || {}).sort().forEach((d) => {
    const v = quizAll[d] && quizAll[d].vocab; if (!v || !v.results) return;
    const rs = Array.isArray(v.results) ? v.results : Object.values(v.results);
    rs.forEach((r) => {
      if (!r || !r.word) return;
      if (r.meaning) seen[r.word] = r.meaning;
      if (r.isCorrect === false && r.meaning) miss[r.word] = { word: r.word, meaning: r.meaning, example: r.example || '', d };
      else if (r.isCorrect === true && miss[r.word] && r.review) delete miss[r.word];   // 뒤에 공용 복습 문제로 다시 나와 맞혔으면 뺀다
    });
  });
  return { misses: Object.values(miss), words: Object.keys(seen) };
}

/** 오늘 다시 물을 낱말(오래 기다린 것부터, 하루 PER_DAY 개) */
export function dueToday(misses, state, today) {
  return (misses || []).map((m) => {
    const st = (state || {})[m.word] || {};
    const again = !!st.from && st.from < m.d;        // 기억해 둔 것보다 뒤에 또 틀렸다 → 처음부터 다시
    if (st.done && !again) return null;              // 졸업한 낱말
    const fresh = again || !st.next;
    const next = fresh ? addDays(m.d, VREV.FIRST) : st.next;
    return next <= today ? Object.assign({ next, stage: fresh ? 0 : st.s || 0 }, m) : null;
  }).filter(Boolean).sort((a, b) => (a.next < b.next ? -1 : a.next > b.next ? 1 : 0)).slice(0, VREV.PER_DAY);
}

/** 한 문제 만들기: 뜻 → 낱말 고르기(보기 4개). 보기로 쓸 다른 낱말이 3개가 안 되면 null. rnd = 0~1 난수(시험에서 고정) */
export function makeItem(m, words, rnd = Math.random) {
  const others = (words || []).filter((w) => w !== m.word);
  if (others.length < 3) return null;
  const pick = []; const pool = others.slice();
  while (pick.length < 3) pick.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
  const at = Math.floor(rnd() * 4), options = pick.slice(); options.splice(at, 0, m.word);
  return { word: m.word, meaning: m.meaning, example: m.example, d: m.d, stage: m.stage || 0, options, answerIndex: at };
}

/** 답한 뒤 상태: 맞힘 → 다음 단계(0 → +7일 뒤 한 번 더 → 졸업), 틀림 → 내일 다시 */
export function after(state, item, ok, today) {
  const s = Object.assign({}, state);
  if (!ok) s[item.word] = { s: item.stage || 0, next: addDays(today, 1), from: item.d };
  else if ((item.stage || 0) >= 1) s[item.word] = { done: true, from: item.d };
  else s[item.word] = { s: 1, next: addDays(today, VREV.SECOND), from: item.d };
  return s;
}

const key = (y, sid) => 'ms_vrev_' + y + '_' + sid;
export function loadState(y, sid) { try { return JSON.parse(localStorage.getItem(key(y, sid)) || '{}') || {}; } catch (e) { return {}; } }
export function saveState(y, sid, s) { try { localStorage.setItem(key(y, sid), JSON.stringify(s)); } catch (e) {} }
