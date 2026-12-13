/**
 * 문장 점검 (AI 없이 화면에서 바로) — 막지 않고 "안내만" 한다.
 * 5학년 글에서 자주 보이는 문제: 한 문장짜리 문단, 그리고…그리고… 긴 문장,
 * 같은 말로 시작하는 문장 반복, "~했다."로만 끝나는 문장, 마침표 빠짐, ㅋㅋ·ㅠㅠ
 */
import { SENTENCE_GOAL } from './scaffold.js';

/** 문장 나누기: . ! ? … 뒤에서 자른다. 마침표 없이 끝난 마지막 조각도 한 문장으로 센다 */
export function splitSentences(text) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (!t) return [];
  return (t.match(/[^.!?…]+[.!?…]+["'”’)]*|[^.!?…]+$/g) || []).map((s) => s.trim()).filter(Boolean);
}
export function splitParagraphs(text) {
  return String(text || '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
}
const snip = (s, n) => (s.length > n ? s.slice(0, n) + '…' : s);
const firstWord = (s) => (s.replace(/^["'“‘(]+/, '').split(/[\s,]/)[0] || '');
const ending = (s) => s.replace(/[.!?…"'”’)\s]+$/, '').slice(-2);

/** 한 문단 점검 → [{kind, msg}] (가장 중요한 것부터 최대 3개) */
export function checkParagraph(text, opts) {
  const goal = (opts && opts.goal) || SENTENCE_GOAL;
  const ss = splitSentences(text);
  const out = [];
  if (!ss.length) return out;
  if (ss.length < goal) out.push({ kind: 'short', msg: '문장이 ' + ss.length + '개야. 뒷받침 문장을 ' + (goal - ss.length) + '개 더 써 볼까? (목표 ' + goal + '문장)' });
  const long = ss.find((s) => s.replace(/\s/g, '').length > 45);
  if (long) out.push({ kind: 'long', msg: '"' + snip(long, 18) + '" 문장이 길어. 두 문장으로 나눠 볼까?' });
  const andHeavy = ss.find((s) => (s.match(/그리고|그래서|그런데/g) || []).length >= 2);
  if (andHeavy) out.push({ kind: 'and', msg: '"' + snip(andHeavy, 18) + '" 문장에 이어주는 말이 여러 번 나와. 문장을 나눠 볼까?' });
  for (let i = 2; i < ss.length; i++) {
    const w = firstWord(ss[i]);
    if (w.length >= 1 && w === firstWord(ss[i - 1]) && w === firstWord(ss[i - 2])) { out.push({ kind: 'start', msg: '"' + w + '"(으)로 시작하는 문장이 계속 이어져. 다른 말로 시작해 볼까?' }); break; }
  }
  for (let i = 2; i < ss.length; i++) {
    const e = ending(ss[i]);
    if (e && e === ending(ss[i - 1]) && e === ending(ss[i - 2])) { out.push({ kind: 'end', msg: '문장 끝이 "~' + e + '"(으)로 계속 끝나. 끝맺음을 바꿔 볼까?' }); break; }
  }
  if (!/[.!?…"'”’)]$/.test(ss[ss.length - 1])) out.push({ kind: 'dot', msg: '마지막 문장 끝에 마침표(.)를 찍어 줘.' });
  if (/ㅋㅋ|ㅎㅎ|ㅠㅠ|ㅜㅜ|ㄷㄷ/.test(text)) out.push({ kind: 'chat', msg: '글에서는 ㅋㅋ, ㅠㅠ 대신 그 마음을 말로 표현해 봐.' });
  return out.slice(0, 3);
}
export const countSentences = (text) => splitSentences(text).length;
