/**
 * 학급살이 설문 결과 분석 (2026-12-12) — 화면 없는 계산만.
 *
 * 🔒 응답은 어디로도 보내지 않는다(Gemini·GAS 포함). 전부 선생님 브라우저 안에서 센다.
 * 그래서 '분석'은 글을 읽고 판단하는 것이 아니라 **지목 관계를 세고 묶는 것**까지다:
 *   - 교우관계 지도: 2-3 "같이 즐겁게 놀았던 친구" 지목을 선으로 (서로 고르면 굵은 선)
 *   - 무리: 서로 고른 선으로 이어진 학생들 묶음
 *   - 살펴볼 점: 아무도 고르지 않은 학생, 서로 고른 친구가 없는 학생, 여러 명이 힘들다고 한 학생 …
 * 평가 문장은 만들지 않는다. 숫자와 사실만 — 판단은 선생님이 상담·관찰로.
 */
import { NONE, kindGroup } from './surveyTemplate.js';

/* 문항 id (기본 설문 기준). 설문에 그 문항이 없으면 그 부분만 비어 나온다 */
export const Q = { respect: 'q1_1', better: 'q2_1', play: 'q2_3', want: 'q2_4', hard: 'q3_1', care: 'q4_1', upset: 'q6_1' };

const avg = (arr) => { const v = (arr || []).map(Number).filter((x) => x > 0); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; };
const key = (a, b) => (a < b ? a + '|' + b : b + '|' + a);

/** 한 문항의 지목을 [보낸 학생, 받은 학생] 목록으로 — 없음·자기 자신·명단에 없는 학생은 뺀다 */
export function edgesOf(res, qid, idSet) {
  const out = [];
  Object.keys(res || {}).forEach((from) => {
    if (!idSet[from]) return;
    const seen = {};
    ((res[from] || {})[qid] || []).forEach((to) => { if (to !== NONE && to !== from && idSet[to] && !seen[to]) { seen[to] = 1; out.push([from, to]); } });
  });
  return out;
}

/** 받은 수 {sid: n} */
export function received(edges) { const c = {}; edges.forEach(([, to]) => { c[to] = (c[to] || 0) + 1; }); return c; }

/** 서로 고른 쌍 [[a,b]…] 과 한쪽만 고른 선 [[from,to]…] */
export function splitMutual(edges) {
  const has = {}; edges.forEach(([a, b]) => { has[a + '>' + b] = 1; });
  const mutual = [], oneWay = [], done = {};
  edges.forEach(([a, b]) => {
    if (has[b + '>' + a]) { const k = key(a, b); if (!done[k]) { done[k] = 1; mutual.push(a < b ? [a, b] : [b, a]); } }
    else oneWay.push([a, b]);
  });
  return { mutual, oneWay };
}

/** 서로 고른 선으로 이어진 묶음(2명 이상) — 큰 묶음부터, 묶음 안은 명단 순서 */
export function groupsOf(ids, mutual) {
  const p = {}; ids.forEach((i) => { p[i] = i; });
  const find = (x) => { while (p[x] !== x) { p[x] = p[p[x]]; x = p[x]; } return x; };
  mutual.forEach(([a, b]) => { const ra = find(a), rb = find(b); if (ra !== rb) p[ra] = rb; });
  const g = {}; ids.forEach((i) => { const r = find(i); (g[r] = g[r] || []).push(i); });
  return Object.values(g).filter((m) => m.length > 1).sort((a, b) => b.length - a.length || ids.indexOf(a[0]) - ids.indexOf(b[0]));
}

/**
 * 이 달 설문 분석.
 * @param sv 그 달 설문(문항)  @param res 그 달 응답 {sid: {...}}  @param prev 지난 달 응답(없으면 null)  @param students [{id,name}]
 */
export function analyze(sv, res, prev, students) {
  res = res || {};
  const ids = (students || []).map((s) => s.id), idSet = {}; ids.forEach((i) => { idSet[i] = 1; });
  const answered = ids.filter((i) => res[i]), missing = ids.filter((i) => !res[i]);
  const E = {}; Object.keys(Q).forEach((k) => { E[k] = edgesOf(res, Q[k], idSet); });
  const R = {}; Object.keys(E).forEach((k) => { R[k] = received(E[k]); });
  const play = splitMutual(E.play);
  const mutualOf = {}; play.mutual.forEach(([a, b]) => { (mutualOf[a] = mutualOf[a] || []).push(b); (mutualOf[b] = mutualOf[b] || []).push(a); });
  const sent = {}; E.play.forEach(([a]) => { sent[a] = (sent[a] || 0) + 1; });
  const groups = groupsOf(ids, play.mutual);
  const grouped = {}; groups.forEach((g, i) => g.forEach((s) => { grouped[s] = i; }));

  /* 살펴볼 점 — 사실만. 응답이 너무 적으면(3명 미만) 관계 항목은 내지 않는다 */
  const enough = answered.length >= 3;
  const unchosen = enough ? ids.filter((i) => !(R.play[i] > 0)) : [];                                   // 같이 논 친구로 아무도 고르지 않음
  const noMutual = enough ? answered.filter((i) => !(mutualOf[i] || []).length && R.play[i] > 0) : [];   // 골리긴 했지만 서로 고른 친구는 없음
  const pickedNone = answered.filter((i) => !(sent[i] > 0));                                             // 본인이 같이 논 친구를 한 명도 안 고름
  const list = (cnt, min) => Object.keys(cnt).filter((i) => cnt[i] >= min).sort((a, b) => cnt[b] - cnt[a] || ids.indexOf(a) - ids.indexOf(b)).map((i) => ({ sid: i, n: cnt[i] }));
  const hardMin = Math.max(2, Math.ceil(answered.length * 0.15));                                         // 답한 학생의 15% 이상(적어도 2명)이 지목
  const hard = list(R.hard, hardMin), hardFew = list(R.hard, 1).filter((x) => x.n < hardMin);
  const care = list(R.care, 1);
  const up = splitMutual(E.upset);
  /* 2-4 는 뜻이 다른 두 가지를 함께 묻는다 → 선을 둘로 가른다: unc = 지금 사이가 어색하거나 불편함 / wish = 아직 어색하지만 친해지고 싶음(종류 없는 예전 응답 포함) */
  const kindOf = (a, b) => ((res[a] || {})[Q.want + 'k'] || {})[b] || '';
  E.unc = E.want.filter(([a, b]) => kindGroup(kindOf(a, b)) === 'unc');
  E.wish = E.want.filter(([a, b]) => kindGroup(kindOf(a, b)) === 'want');
  R.unc = received(E.unc); R.wish = received(E.wish);
  const want = splitMutual(E.wish), unc = splitMutual(E.unc);
  const praise = {}; ids.forEach((i) => { const n = (R.respect[i] || 0) + (R.better[i] || 0); if (n) praise[i] = n; });
  const noPraise = enough ? ids.filter((i) => !praise[i]) : [];

  /* 자기평가 */
  const selfAvg = {}; answered.forEach((i) => { selfAvg[i] = avg(res[i].self); });
  const prevAvg = {}; Object.keys(prev || {}).forEach((i) => { if (idSet[i]) prevAvg[i] = avg(prev[i].self); });
  const lowSelf = answered.filter((i) => selfAvg[i] > 0 && selfAvg[i] < 3).map((i) => ({ sid: i, v: selfAvg[i] }));
  const dropSelf = answered.filter((i) => prevAvg[i] > 0 && selfAvg[i] > 0 && prevAvg[i] - selfAvg[i] >= 0.5).map((i) => ({ sid: i, v: selfAvg[i], was: prevAvg[i] })).sort((a, b) => (b.was - b.v) - (a.was - a.v));
  const items = (sv && sv.self || []).map((q, n) => {
    const now = avg(answered.map((i) => (res[i].self || [])[n])), was = prev ? avg(Object.keys(prev).filter((i) => idSet[i]).map((i) => (prev[i].self || [])[n])) : 0;
    return { n, q, now, was, diff: was && now ? now - was : 0 };
  });
  const ranked = items.filter((x) => x.now > 0).slice().sort((a, b) => a.now - b.now);

  /* 지난 달과 견주기: 힘들게 함·도움 필요 지목 수 변화(2 이상 달라진 학생만) */
  let change = [];
  if (prev) {
    const pe = received(edgesOf(prev, Q.hard, idSet));
    change = ids.map((i) => ({ sid: i, now: R.hard[i] || 0, was: pe[i] || 0 })).filter((x) => Math.abs(x.now - x.was) >= 2).sort((a, b) => (b.now - b.was) - (a.now - a.was));
  }

  return {
    ids, answered, missing, enough, edges: E, recv: R, sent,
    mutual: play.mutual, oneWay: play.oneWay, mutualOf, groups, grouped,
    unchosen, noMutual, pickedNone, hard, hardFew, hardMin, care,
    upsetMutual: up.mutual, upsetOne: up.oneWay, wantMutual: want.mutual, wantOne: want.oneWay, uncMutual: unc.mutual, uncOne: unc.oneWay, kindOf,
    praise: list(praise, 1), noPraise,
    selfAvg, prevAvg, lowSelf, dropSelf, items, lowItems: ranked.slice(0, 3), highItems: ranked.slice(-3).reverse(),
    classSelf: avg(answered.map((i) => selfAvg[i])), change
  };
}

/**
 * 교우관계 지도 자리 잡기 — 늘 같은 그림이 나오게(무작위 없음) 스프링 계산.
 * 서로 고른 친구끼리 가까이, 선이 없는 학생은 바깥으로 밀린다.
 * @returns {sid: {x, y}}  (0~W, 0~H 안)
 */
export function layout(ids, mutual, oneWay, W, H) {
  const n = ids.length, pos = {};
  if (!n) return pos;
  const cx = W / 2, cy = H / 2, R0 = Math.min(W, H) * 0.36;
  /* 처음 자리: 무리끼리 붙여서 둥글게 (무리 → 무리 없는 학생 순) */
  const order = []; const gs = groupsOf(ids, mutual); const used = {};
  gs.forEach((g) => g.forEach((s) => { order.push(s); used[s] = 1; }));
  ids.forEach((s) => { if (!used[s]) order.push(s); });
  order.forEach((s, i) => { const a = (i / n) * Math.PI * 2 - Math.PI / 2; pos[s] = { x: cx + Math.cos(a) * R0 * (W / H > 1 ? 1.25 : 1), y: cy + Math.sin(a) * R0 }; });
  if (n < 3) return pos;
  const k = Math.sqrt((W * H) / n) * 0.5;
  const links = mutual.map(([a, b]) => [a, b, 1]).concat(oneWay.map(([a, b]) => [a, b, 0.3]));
  for (let it = 0; it < 320; it++) {
    const t = 0.1 * k * (1 - it / 320) + 0.4, d = {};
    ids.forEach((s) => { d[s] = { x: 0, y: 0 }; });
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = pos[ids[i]], b = pos[ids[j]]; let dx = a.x - b.x, dy = a.y - b.y; let dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 0.01) { dx = 0.01 * (i + 1); dy = 0.01 * (j + 1); dist = Math.sqrt(dx * dx + dy * dy); }
      const f = (k * k) / dist; dx = dx / dist * f; dy = dy / dist * f;
      d[ids[i]].x += dx; d[ids[i]].y += dy; d[ids[j]].x -= dx; d[ids[j]].y -= dy;
    }
    links.forEach(([a, b, w]) => {
      const pa = pos[a], pb = pos[b]; if (!pa || !pb) return;
      const dx = pa.x - pb.x, dy = pa.y - pb.y, dist = Math.sqrt(dx * dx + dy * dy) || 0.01, f = (dist * dist) / k * w;
      d[a].x -= dx / dist * f; d[a].y -= dy / dist * f; d[b].x += dx / dist * f; d[b].y += dy / dist * f;
    });
    ids.forEach((s) => {
      const p = pos[s]; d[s].x += (cx - p.x) * (W >= H ? 1.0 : 1.9); d[s].y += (cy - p.y) * (W >= H ? 1.9 : 1.0);   // 가운데로 당김(짧은 쪽을 더 세게 — 가로 그림은 세로를, 📱 세로 그림은 가로를). 약하면 이어지지 않은 무리들이 벽에 붙는다
      const len = Math.sqrt(d[s].x * d[s].x + d[s].y * d[s].y) || 0.01, m = Math.min(len, t);
      p.x = Math.min(W - 46, Math.max(46, p.x + d[s].x / len * m)); p.y = Math.min(H - 34, Math.max(34, p.y + d[s].y / len * m));
    });
  }
  /* 마지막에 겹친 이름표 떼기 */
  for (let it = 0; it < 40; it++) for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const a = pos[ids[i]], b = pos[ids[j]], dx = a.x - b.x, dy = a.y - b.y;
    if (Math.abs(dx) < 62 && Math.abs(dy) < 34) { const px = (62 - Math.abs(dx)) / 2 * (dx < 0 ? -1 : 1), py = (34 - Math.abs(dy)) / 2 * (dy < 0 ? -1 : 1);
      if (Math.abs(px) < Math.abs(py)) { a.x = Math.min(W - 46, Math.max(46, a.x + px)); b.x = Math.min(W - 46, Math.max(46, b.x - px)); } else { a.y = Math.min(H - 34, Math.max(34, a.y + py)); b.y = Math.min(H - 34, Math.max(34, b.y - py)); } }
  }
  return pos;
}

/**
 * 입체 지도 자리 잡기 (2026-12-12) — layout() 과 같은 스프링 계산을 공간(x·y·z)에서. 무작위 없음.
 * 평면에서는 선이 다른 학생 위를 지나가 헷갈리는 반이 있어서, 돌려 보며 무리를 구분할 수 있게 했다.
 * @returns {sid: {x, y, z}}  가운데가 (0,0,0), 가장 먼 학생이 반지름 1
 */
export function layout3d(ids, mutual, oneWay) {
  const n = ids.length, pos = {};
  if (!n) return pos;
  /* 처음 자리: 무리끼리 붙여서 공 겉면에 고르게(피보나치 나선) */
  const order = [], used = {};
  groupsOf(ids, mutual).forEach((g) => g.forEach((s) => { order.push(s); used[s] = 1; }));
  ids.forEach((s) => { if (!used[s]) order.push(s); });
  const ga = Math.PI * (3 - Math.sqrt(5));
  order.forEach((s, i) => { const y = n === 1 ? 0 : 1 - (i / (n - 1)) * 2, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * ga; pos[s] = { x: Math.cos(a) * r, y, z: Math.sin(a) * r }; });
  if (n < 3) return pos;
  const k = 0.75 * Math.cbrt(4.19 / n);
  const links = mutual.map(([a, b]) => [a, b, 1]).concat(oneWay.map(([a, b]) => [a, b, 0.3]));
  const AX = ['x', 'y', 'z'];
  for (let it = 0; it < 320; it++) {
    const t = 0.08 * (1 - it / 320) + 0.004, d = {};
    ids.forEach((s) => { d[s] = { x: 0, y: 0, z: 0 }; });
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = pos[ids[i]], b = pos[ids[j]]; let dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z, dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (dist < 1e-4) { dx = 1e-3 * (i + 1); dy = 1e-3 * (j + 1); dz = 1e-3; dist = Math.sqrt(dx * dx + dy * dy + dz * dz); }
      const f = (k * k) / dist / dist;   // 방향(단위 벡터) × k²/거리
      d[ids[i]].x += dx * f; d[ids[i]].y += dy * f; d[ids[i]].z += dz * f; d[ids[j]].x -= dx * f; d[ids[j]].y -= dy * f; d[ids[j]].z -= dz * f;
    }
    links.forEach(([a, b, w]) => {
      const pa = pos[a], pb = pos[b]; if (!pa || !pb) return;
      const dx = pa.x - pb.x, dy = pa.y - pb.y, dz = pa.z - pb.z, dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-4, f = dist / k * w;
      AX.forEach((c, q) => { const v = [dx, dy, dz][q] * f; d[a][c] -= v; d[b][c] += v; });
    });
    ids.forEach((s) => {
      const p = pos[s]; AX.forEach((c) => { d[s][c] -= p[c] * 1.1; });   // 가운데로 당김 — 이어지지 않은 무리가 멀리 달아나지 않게
      const len = Math.sqrt(d[s].x * d[s].x + d[s].y * d[s].y + d[s].z * d[s].z) || 1e-4, m = Math.min(len, t);
      AX.forEach((c) => { p[c] += d[s][c] / len * m; });
    });
  }
  let max = 0; ids.forEach((s) => { const p = pos[s]; max = Math.max(max, Math.sqrt(p.x * p.x + p.y * p.y + p.z * p.z)); });
  if (max > 0) ids.forEach((s) => { AX.forEach((c) => { pos[s][c] /= max; }); });
  return pos;
}

/** 공간의 한 점을 돌려서(yaw → pitch) 화면에 비춘다. k = 가까울수록 큰 배율, z = 깊이(클수록 가까움) */
export function project(p, yaw, pitch, cx, cy, S) {
  const cy1 = Math.cos(yaw), sy1 = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const x1 = p.x * cy1 + p.z * sy1, z1 = -p.x * sy1 + p.z * cy1, y2 = p.y * cp - z1 * sp, z2 = p.y * sp + z1 * cp;
  const k = 3.8 / (3.8 - z2);
  return { x: cx + x1 * S * k, y: cy + y2 * S * k, k, z: z2 };
}
