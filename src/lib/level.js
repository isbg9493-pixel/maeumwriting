/**
 * 어휘·독해 수준 (상·중·하) — GAS의 computeLevel_과 **같은 규칙**이어야 한다.
 *  - 최근 어휘·독해 기록 10번의 정답률: 85% 이상 상, 55% 미만 하, 그 사이 중
 *  - 기록이 4번보다 적으면 중
 *  - 경계에서 오락가락하지 않게: 상이던 아이는 78%까지, 하이던 아이는 62% 미만까지 그대로
 *  - 선생님이 고른 수준(manual)이 있으면 그것이 우선
 * 학생 화면에는 수준을 절대 보여 주지 않는다 (낙인 방지). 저장 키: lo / mid / hi
 */
export const LEVELS = ['hi', 'mid', 'lo'];
export const LEVEL_LABEL = { hi: '상', mid: '중', lo: '하' };
export const LEVEL_STYLE = { hi: 'bg-blue-100 text-blue-700', mid: 'bg-green-100 text-green-700', lo: 'bg-amber-100 text-amber-700' };

export function computeLevel(quizBySid, prevAuto) {
  const recs = [];
  Object.keys(quizBySid || {}).forEach((d) => ['vocab', 'reading'].forEach((k) => {
    const q = quizBySid[d] && quizBySid[d][k];
    if (q && q.completed && Number(q.total) > 0) recs.push({ d, s: Number(q.score) || 0, t: Number(q.total) });
  }));
  recs.sort((a, b) => (a.d < b.d ? 1 : -1));
  const last = recs.slice(0, 10);
  if (last.length < 4) return { auto: 'mid', pct: null, n: last.length };
  const pct = last.reduce((a, r) => a + r.s, 0) / last.reduce((a, r) => a + r.t, 0);
  let auto = pct >= 0.85 ? 'hi' : pct < 0.55 ? 'lo' : 'mid';
  if (prevAuto === 'hi' && pct >= 0.78) auto = 'hi';
  if (prevAuto === 'lo' && pct < 0.62) auto = 'lo';
  return { auto, pct: Math.round(pct * 100), n: last.length };
}
export const effLevel = (l) => (l && (l.manual || l.auto)) || 'mid';

/** 독해 문해력 5영역 (GAS LITERACY_SKILLS와 같은 이름) */
export const LITERACY_SKILLS = ['사실 확인', '중심 생각', '낱말 뜻', '추론', '구조·평가'];
/** 한 학생의 독해 기록 → 영역별 {ok, n} (since 이후 날짜만) */
export function skillStats(quizBySid, since) {
  const out = {};
  LITERACY_SKILLS.forEach((s) => { out[s] = { ok: 0, n: 0 }; });
  Object.keys(quizBySid || {}).forEach((d) => {
    if (since && d < since) return;
    const r = quizBySid[d] && quizBySid[d].reading;
    (r && r.results ? (Array.isArray(r.results) ? r.results : Object.values(r.results)) : []).forEach((x) => {
      if (!x || !out[x.skill]) return;
      out[x.skill].n += 1; if (x.isCorrect) out[x.skill].ok += 1;
    });
  });
  return out;
}
