/**
 * 글 분량·고쳐 쓰기 확인 + 달라진 문장 찾기 (2026-12-11)
 *
 * 왜: "조금이라도 고치면 제출"은 띄어쓰기 하나로 통과됐고, 빈 글도 낼 수 있었다.
 *     선생님은 초안과 고친 글에서 무엇이 달라졌는지 눈으로 찾아야 했다.
 * 원칙: 띄어쓰기·줄바꿈만 바뀐 것은 고친 것으로 치지 않는다. 문장 단위로 비교한다.
 */
import { splitSentences, splitParagraphs } from './sentence.js';

/** 비교용: 빈칸을 모두 없앤 글 */
export const squash = (s) => String(s || '').replace(/\s+/g, '');

/** 글 종류별 최소 분량. 글똥누기는 생각 꺼내기라 글자 수로, 나머지는 문장 수로 본다 */
export const MIN_RULE = { geulttong: { chars: 30 }, default: { sentences: 5 } };

/** 분량이 모자라면 안내 글, 충분하면 '' */
export function shortMsg(type, text) {
  const r = MIN_RULE[type] || MIN_RULE.default;
  if (r.chars) {
    const n = squash(text).length;
    return n >= r.chars ? '' : '생각을 조금 더 꺼내 볼까? ' + (r.chars - n) + '글자만 더 쓰면 낼 수 있어.';
  }
  const n = splitSentences(text).length;
  return n >= r.sentences ? '' : '지금 ' + n + '문장이야. ' + (r.sentences - n) + '문장만 더 쓰면 낼 수 있어. (최소 ' + r.sentences + '문장)';
}

/** 옛 글에 없던 문장 수 (새로 쓰거나 고친 문장) */
export function newSentenceCount(oldText, newText) {
  const old = new Set(splitSentences(oldText).map(squash));
  return splitSentences(newText).filter((s) => !old.has(squash(s))).length;
}

/**
 * 피드백 뒤에 정말 고쳤는지: '' 이면 통과, 아니면 안내 글
 * - AI가 짚은 문장(tip.quote)이 초안에 있었으면 → 그 문장이 바뀌어야 한다
 * - 짚은 문장이 없거나 초안에서 못 찾으면 → 문장 하나 이상이 바뀌어야 한다
 */
export function reviseMsg(draft, cur, tip) {
  if (squash(draft) === squash(cur)) return '아직 고친 곳이 없어. 문장을 하나라도 다듬어 보자!';
  const q = tip && tip.quote ? squash(tip.quote) : '';
  if (q && squash(draft).indexOf(q) >= 0) {
    return squash(cur).indexOf(q) >= 0 ? '편집장이 짚어 준 문장이 그대로야. 그 문장을 내 손으로 다듬어 보자!' : '';
  }
  return newSentenceCount(draft, cur) > 0 ? '' : '문장을 하나라도 고치거나 새로 써 보자!';
}

/**
 * 달라진 곳 표시용: 새 글을 문단 → 문장으로 나누고, 옛 글에 없던 문장에 fresh 표시
 * → [[{t, fresh}, …], …]  /  gone = 옛 글에만 있던 문장들
 */
export function markChanges(oldText, newText) {
  const old = splitSentences(oldText), oldSet = new Set(old.map(squash));
  const paras = splitParagraphs(newText).map((p) => splitSentences(p).map((t) => ({ t, fresh: !oldSet.has(squash(t)) })));
  const nowSet = new Set(splitSentences(newText).map(squash));
  return { paras, gone: old.filter((s) => !nowSet.has(squash(s))), fresh: paras.reduce((n, p) => n + p.filter((s) => s.fresh).length, 0) };
}

/** 글 한 편의 가장 새 원고 (다시 쓴 글이 있으면 그것) */
export const latestText = (w) => (w && w.rev && w.rev.text) || (w && w.final) || '';
