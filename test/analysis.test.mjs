/* 설문 분석 계산 시험:  npx esbuild test/analysis.test.mjs --bundle --platform=node --format=esm --log-level=error | node --input-type=module */
import { analyze, layout, layout3d, project, edgesOf, splitMutual, groupsOf, Q } from '../src/lib/surveyAnalysis.js';
import { NONE, DEFAULT_SURVEY } from '../src/lib/surveyTemplate.js';
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('  ✗ ' + m); } else console.log('  ✓ ' + m); };
const S = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id) => ({ id, name: id.toUpperCase() }));
const self = (v) => Array(15).fill(v);
const res = {
  a: { self: self(4), q2_3: ['b', 'c', 'a', 'zz', 'b'], q3_1: ['e'], q6_1: ['e'], q1_1: ['b'], q2_4: ['f', 'b', 'e'], q2_4k: { f: 'want', b: 'unc', e: 'awk', zz: 'unc' } },
  b: { self: self(5), q2_3: ['a', 'c'], q3_1: ['e'], q6_1: [NONE], q1_1: ['a'] },
  c: { self: self(4), q2_3: ['a'], q3_1: [NONE], q4_1: ['g'] },
  d: { self: self(2), q2_3: ['e'], q3_1: ['e'] },
  e: { self: self(3), q2_3: ['d'], q6_1: ['a'], q3_1: [NONE] },
  f: { self: self(4), q2_3: [], q2_4: ['a'] }
};
const prev = { e: { self: self(4), q2_3: ['d'] }, a: { self: self(4), q3_1: [] }, d: { self: self(2) } };
const ids = {}; S.forEach((s) => { ids[s.id] = 1; });
ok(JSON.stringify(edgesOf(res, 'q2_3', ids).filter((x) => x[0] === 'a')) === '[["a","b"],["a","c"]]', '지목 읽기: 나 자신·명단에 없는 학생·두 번 고른 것·없음은 뺀다');
const A = analyze(DEFAULT_SURVEY, res, prev, S);
ok(A.answered.length === 6 && A.missing.join() === 'g', '응답 6명, 안 낸 학생 g');
ok(A.mutual.map((p) => p.join('')).sort().join() === 'ab,ac,de' && A.oneWay.map((p) => p.join('>')).join() === 'b>c', '서로 고른 쌍 ab·ac·de, 한쪽만 b>c');
ok(A.groups.length === 2 && A.groups[0].join('') === 'abc' && A.groups[1].join('') === 'de', '무리 2개: abc / de (큰 무리부터)');
ok(A.unchosen.join() === 'f,g' && A.pickedNone.join() === 'f' && A.noMutual.length === 0, '아무도 안 고른 학생 f·g, 한 명도 안 고른 학생 f');
ok(A.hardMin === 2 && A.hard.length === 1 && A.hard[0].sid === 'e' && A.hard[0].n === 3 && A.hardFew.length === 0, '힘들게 함: e 3명(기준 2명 이상)');
ok(A.care[0].sid === 'g' && A.upsetMutual.join() === 'a,e' && A.wantMutual.join() === 'a,f', '도움 필요 g · 서로 속상 a↔e · 서로 친해지고 싶음 a↔f');
ok(A.lowSelf.length === 1 && A.lowSelf[0].sid === 'd' && A.dropSelf.length === 1 && A.dropSelf[0].sid === 'e' && A.dropSelf[0].was === 4, '자기평가 낮음 d(2.0), 내려감 e(4→3)');
ok(A.change.length === 1 && A.change[0].sid === 'e' && A.change[0].was === 0 && A.change[0].now === 3, '지난 달보다 3-1 지목 0 → 3');
ok(A.praise.map((x) => x.sid).sort().join() === 'a,b' && A.noPraise.join() === 'c,d,e,f,g', '칭찬 받은 학생·아직 못 받은 학생');
ok(A.uncOne.map((p) => p.join('>')).join() === 'a>b,a>e' && A.uncMutual.length === 0 && A.edges.wish.map((p) => p.join('>')).join() === 'a>f,f>a' && A.kindOf('f', 'a') === '', "2-4 를 둘로 가름: 어색·불편 a>b·a>e(옛 awk 포함) / 친해지고 싶음 a>f·f>a(종류 없는 예전 응답 포함)");
const few = analyze(DEFAULT_SURVEY, { a: res.a, b: res.b }, null, S);
ok(!few.enough && few.unchosen.length === 0 && few.noPraise.length === 0, '응답 3명 미만이면 관계 항목을 내지 않음');
const empty = analyze(DEFAULT_SURVEY, {}, null, S); ok(empty.answered.length === 0 && empty.groups.length === 0, '응답이 없어도 오류 없음');
/* 자리 잡기 */
const many = Array.from({ length: 30 }, (_, i) => 's' + i), mm = []; for (let i = 0; i < 28; i += 3) { mm.push([many[i], many[i + 1]]); mm.push([many[i + 1], many[i + 2]]); }
const p1 = layout(many, mm, [], 960, 620), p2 = layout(many, mm, [], 960, 620);
ok(JSON.stringify(p1) === JSON.stringify(p2), '지도 자리는 늘 같다(무작위 없음)');
ok(many.every((s) => p1[s].x >= 46 && p1[s].x <= 914 && p1[s].y >= 34 && p1[s].y <= 586 && isFinite(p1[s].x)), '30명 모두 그림 안');
let lap = 0; for (let i = 0; i < 30; i++) for (let j = i + 1; j < 30; j++) if (Math.abs(p1[many[i]].x - p1[many[j]].x) < 50 && Math.abs(p1[many[i]].y - p1[many[j]].y) < 24) lap++;
ok(lap === 0, '이름표가 겹치지 않음 (겹친 쌍 ' + lap + ')');
const dist = (a, b) => Math.hypot(p1[a].x - p1[b].x, p1[a].y - p1[b].y);
ok(dist('s0', 's1') < dist('s0', 's15'), '서로 고른 친구가 더 가까이');
ok(Object.keys(layout(['x'], [], [], 960, 620)).length === 1 && Object.keys(layout([], [], [], 960, 620)).length === 0, '1명·0명도 오류 없음');
/* 입체 자리 */
const q1 = layout3d(many, mm, []), q2 = layout3d(many, mm, []);
ok(JSON.stringify(q1) === JSON.stringify(q2) && many.every((s) => ['x', 'y', 'z'].every((c) => isFinite(q1[s][c]) && Math.abs(q1[s][c]) <= 1.0001)), '입체 자리도 늘 같고 반지름 1 안');
const d3 = (a, b) => Math.hypot(q1[a].x - q1[b].x, q1[a].y - q1[b].y, q1[a].z - q1[b].z);
let closeN = 0, minD = 9; for (let i = 0; i < 30; i++) for (let j = i + 1; j < 30; j++) minD = Math.min(minD, d3(many[i], many[j]));
mm.forEach(([a, b]) => { if (d3(a, b) < d3(a, many[(many.indexOf(a) + 15) % 30])) closeN++; });
ok(minD > 0.08 && closeN >= mm.length * 0.85, '입체: 겹친 학생 없음(가장 가까운 거리 ' + minD.toFixed(2) + '), 서로 고른 친구가 더 가까이(' + closeN + '/' + mm.length + ')');
const zs = many.map((s) => q1[s].z); ok(Math.max(...zs) - Math.min(...zs) > 0.8, '입체: 깊이 방향으로도 퍼져 있음');
const pj = project({ x: 0, y: 0, z: 1 }, 0, 0, 480, 310, 200), pk = project({ x: 0, y: 0, z: -1 }, 0, 0, 480, 310, 200), pr = project({ x: 1, y: 0, z: 0 }, Math.PI / 2, 0, 480, 310, 200);
ok(pj.k > 1 && pk.k < 1 && Math.abs(pj.x - 480) < 1e-6 && Math.abs(pr.z + 1) < 1e-6, '비추기: 가까우면 크게·멀면 작게, 90° 돌리면 옆이 뒤로');
ok(Object.keys(layout3d(['x'], [], [])).length === 1 && Object.keys(layout3d([], [], [])).length === 0, '입체 1명·0명도 오류 없음');
console.log(fail ? '실패 ' + fail + '개' : '모두 통과 ✅'); process.exit(fail ? 1 : 0);
