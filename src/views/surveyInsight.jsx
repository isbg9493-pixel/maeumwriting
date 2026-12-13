/* 🔎 학급살이 설문 결과 분석 + 🕸️ 교우관계 지도 (2026-12-12) — 선생님 화면 '결과 분석' 탭
 * 계산은 lib/surveyAnalysis.js (브라우저 안에서만, 응답을 밖으로 보내지 않는다).
 * 지도는 🧊 입체(기본 — 끌어서 돌려 봄, 가까운 학생이 크고 진하게) / ▦ 평면 두 가지. 입체도 SVG 로 직접 비춘다(three.js 없음).
 * 평가 문장은 만들지 않는다 — 누가 누구를 골랐는지 세고 묶어서 보여 줄 뿐. 안내 글(확인 안 된 의견)을 늘 함께 둔다. */
import { useMemo, useState, useEffect, useRef } from 'react';
import { analyze, layout, layout3d, project } from '../lib/surveyAnalysis.js';
import { monthLabel, NONE, TONE, KINDS, hasKinds } from '../lib/surveyTemplate.js';

/* 지도 크기: 넓은 화면 960×620(가로), 📱 폰 400×560(세로 — 가로 그림을 폰 너비에 줄이면 이름이 5px 로 작아져 못 읽는다). 인쇄는 늘 가로 */
const WIDE = [960, 620], TALL = [400, 560];
function useNarrow() {
  const [n, setN] = useState(typeof window !== 'undefined' && window.innerWidth < 640);
  useEffect(() => { const f = () => setN(window.innerWidth < 640); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  return n;
}
const f1 = (n) => (n ? n.toFixed(1) : '-');
/* 지도에 겹쳐 볼 수 있는 선 — 같이 논 친구는 늘 바탕에 */
/* 색으로 긍정·부정을 가른다(2026-12-12): 긍정 = 초록·파랑 계열, 부정 = 갈색·주황·빨강 계열(2-4 어색·불편은 갈색 — 누가 잘못했다는 지목이 아니라서 가장 순한 색). 색만으로 헷갈리지 않게 선 모양(점선 간격)도 서로 다르다 */
const C = { mutual: '#12805c', play: '#4fb58f', wish: '#2f6fde', unc: '#a16207', upset: '#e8590c', hard: '#c81e4a' };
const LAYERS = [
  { k: 'wish', sign: 'pos', label: '친해지고 싶은 친구 (2-4)', color: C.wish, dash: '2 7' },
  { k: 'unc', sign: 'neg', label: '어색·불편한 친구 (2-4)', color: C.unc, dash: '1 6' },
  { k: 'upset', sign: 'neg', label: '속상한 마음이 남은 친구 (6-1)', color: C.upset, dash: '9 6' },
  { k: 'hard', sign: 'neg', label: '힘들게 한다고 고른 친구 (3-1)', color: C.hard, dash: '4 4' }
];

function Names({ list, nm, onPick, empty }) {
  if (!list.length) return <span className="text-gray-400">{empty || '없음'}</span>;
  return <span className="flex flex-wrap gap-1.5">{list.map((x) => { const id = x.sid || x; return (
    <button key={id} type="button" onClick={() => onPick(id)} className="px-2 py-1 rounded-lg bg-white border border-gray-200 text-sm font-bold hover:border-indigo-400">
      {nm(id)}{x.n ? <span className="ml-1 text-xs font-normal text-gray-500">{x.n}명</span> : null}{x.v ? <span className="ml-1 text-xs font-normal text-gray-500">{f1(x.v)}{x.was ? ' ← ' + f1(x.was) : ''}</span> : null}
    </button>); })}</span>;
}

function Row({ title, hint, children }) {
  return <div className="py-3 border-t border-gray-100 first:border-t-0"><p className="text-sm font-bold text-gray-700">{title}</p>{hint && <p className="text-xs text-gray-500 mb-1.5">{hint}</p>}<div className="mt-1">{children}</div></div>;
}

function SurveyInsight({ sv, res, prev, month, prevMonth, students }) {
  const [layers, setLayers] = useState({});
  const [focus, setFocus] = useState('');
  const [why, setWhy] = useState(null);   // 📌 '친구들이 고른 학생'에서 누른 이름 {sid, row, qs} — **그 줄의 질문(qs)에서** 누가 어떤 까닭으로 골랐는지만 그 줄 아래에 펼친다
  const names = useMemo(() => { const m = {}; (students || []).forEach((s) => { m[s.id] = s.name; }); return m; }, [students]);
  const nm = (id) => names[id] || '(지운 학생)';
  const A = useMemo(() => analyze(sv, res, prev, students), [sv, res, prev, students]);
  const [printing, setPrinting] = useState(null);   // 🖨️ 인쇄 창(열어 둔 새 창). 인쇄용은 평면 지도로 다시 그린 뒤 그 모습을 옮긴다
  const narrow = useNarrow() && !printing;
  const [W, H] = narrow ? TALL : WIDE;
  const pos = useMemo(() => layout(A.ids, A.mutual, A.oneWay, W, H), [A, W, H]);
  /* 🧊 입체: 자리는 한 번 계산해 두고, 돌리는 각도(rot)만 바꿔 다시 비춘다 */
  const pos3 = useMemo(() => layout3d(A.ids, A.mutual, A.oneWay), [A]);
  const [mode, setMode] = useState(() => (typeof window !== 'undefined' && window.innerWidth < 640 ? '2d' : '3d'));   // 📱 폰은 평면부터(좁은 화면에서 입체는 이름표가 겹친다) — 입체로 바꿔 볼 수는 있다
  const [rot, setRot] = useState({ a: 0.6, b: -0.32 });
  const [spin, setSpin] = useState(false);
  const drag = useRef(null);
  useEffect(() => {   // 천천히 돌리기 (끄면 멈춤 — 기본은 꺼짐: 끌어서 돌린다)
    if (!spin || mode !== '3d') return undefined;
    let id = 0, last = 0;
    const tick = (t) => { const dt = last ? t - last : 0; last = t; if (dt && !drag.current) setRot((r) => ({ a: r.a + dt * 0.00035, b: r.b })); id = requestAnimationFrame(tick); };   // dt 는 미리 셈한다 — setRot 안의 함수는 나중에 불려서 그때는 last 가 이미 바뀌어 있다
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [spin, mode]);
  const onDown = (e) => { if (mode !== '3d') return; drag.current = { x: e.clientX, y: e.clientY, a: rot.a, b: rot.b, moved: false }; };
  const onMove = (e) => {
    const d = drag.current; if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y; if (Math.abs(dx) + Math.abs(dy) > 4) d.moved = true;
    if (d.moved) { e.preventDefault(); setRot({ a: d.a + dx * 0.008, b: Math.max(-1.3, Math.min(1.3, d.b - dy * 0.008)) }); }
  };
  const onUp = () => { const d = drag.current; drag.current = null; if (d && d.moved) justDragged.current = Date.now(); };
  const justDragged = useRef(0);
  const tapNode = (i) => { if (Date.now() - justDragged.current < 250) return; setFocus(focus === i ? '' : i); };   // 돌리다 손을 뗀 것은 누르기로 치지 않는다
  const pick = (id) => { setFocus(focus === id ? '' : id); const el = document.getElementById('sociomap'); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };

  /* 🖨️ 인쇄·PDF: 새 창에 지금 분석 화면(평면 지도 + 켜 둔 겹쳐 보기)을 옮겨 인쇄한다 — 브라우저 인쇄 창에서 'PDF 로 저장'. 응답은 밖으로 나가지 않는다(새 창도 이 기기 안) */
  const rootRef = useRef(null);
  useEffect(() => {
    if (!printing) return undefined;
    const t = setTimeout(() => {
      const w = printing, el = rootRef.current;
      try {
        // 이 화면의 스타일을 새 창에 그대로 옮겨 적는다(새 창에서 app.css 를 다시 받아 오게 하면 늦거나 빠질 수 있다). 글꼴처럼 내용을 못 읽는 바깥 스타일만 주소로 건다
        let links = '', rules = '';
        Array.from(document.styleSheets).forEach((ss) => { try { rules += Array.from(ss.cssRules).map((r) => r.cssText).join('\n') + '\n'; } catch (e) { if (ss.href) links += '<link rel="stylesheet" href="' + ss.href + '">'; } });
        const css = links + '<style>' + rules.replace(/<\/style/gi, '') + '</style>';
        const head = '<p class="noprint" style="text-align:right;margin:0 0 12px"><button onclick="window.print()" style="font-size:15px;padding:8px 16px;border-radius:8px;border:1px solid #999;background:#fff">🖨️ 인쇄 · PDF로 저장</button></p>' +
          '<h1 style="font-size:22px;margin:0 0 4px">' + monthLabel(month) + ' 학급살이 설문 결과</h1><p style="font-size:13px;color:#444;margin:0 0 6px">응답 ' + A.answered.length + ' / ' + A.ids.length + '명 · 뽑은 날 ' + new Date().toLocaleDateString('ko-KR') + '</p>' +
          '<p style="font-size:12.5px;border:1px solid #d9a400;background:#fff8dc;border-radius:8px;padding:8px 10px;margin:0 0 14px">🔒 선생님만 보는 자료예요. 친구 지목은 <b>확인되지 않은 아이들의 의견</b>이에요. 학생·학부모에게 보여 주거나 밖으로 내보내지 않도록 보관에 주의해 주세요.</p>';
        w.document.open();
        w.document.write('<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>' + monthLabel(month) + ' 학급살이 설문 결과</title>' + css +
          '<style>body{background:#fff;margin:0;padding:18px 20px;font-family:Pretendard,sans-serif}.no-print,.noprint-live{display:none!important}section{break-inside:avoid}svg{max-height:none!important;min-width:0!important}@page{size:A4;margin:12mm}@media print{.noprint{display:none}body{padding:0}}</style></head><body>' +
          head + (el ? el.outerHTML : '') + '</body></html>');
        w.document.close();
      } catch (e) { /* 새 창을 못 쓰면 조용히 */ }
      setPrinting(null);
    }, 80);
    return () => clearTimeout(t);
  }, [printing]);
  const doPrint = () => { const w = window.open('', '_blank'); if (w) { setFocus(''); setPrinting(w); } };   // 창은 누른 그 순간 열어야 팝업으로 막히지 않는다

  /* 누른 학생을 고른 친구와 까닭: 문항마다 [고른 친구, 까닭 글, (2-4 어느 쪽)] — 친구별로 쓴 글(q..r)이 있으면 그것, 없으면 그 친구가 그 문항에 쓴 글 전체 */
  const pickWhy = (row, qs) => (id) => { const same = why && why.sid === id && why.row === row; setWhy(same ? null : { sid: id, row, qs }); setFocus(same ? '' : id); };
  const whyRows = useMemo(() => {
    if (!why) return [];
    const items = (sv.blocks || []).flatMap((b) => b.items), id = why.sid;
    return items.filter((it) => it.type === 'pick' && why.qs.indexOf(it.id) >= 0).map((it) => {   // 누른 줄의 질문만 (3-1 줄에서 눌렀으면 3-1 까닭만)
      const txt = items.find((x) => x.of === it.id);
      const who = Object.keys(res || {}).filter((r) => r !== id && (res[r][it.id] || []).indexOf(id) >= 0 && (res[r][it.id] || []).indexOf(NONE) < 0);
      return { it, hasText: !!txt, who: who.map((r) => ({ r, text: String((res[r][it.id + 'r'] || {})[id] || (txt ? res[r][txt.id] : '') || '').trim(), kind: hasKinds(it) ? (res[r][it.id + 'k'] || {})[id] : '' })) };
    }).filter((x) => x.who.length);
  }, [why, sv, res]);
  /* 2-4 줄(어색·불편 / 친해지고 싶음)에서 'A → B'를 누르면 A 가 B 에 대해 쓴 이유(서로 골랐으면 B 가 쓴 것도) */
  const [pair, setPair] = useState(null);
  const pickPair = (row, a, b) => { const same = pair && pair.row === row && pair.a === a && pair.b === b; setPair(same ? null : { row, a, b }); setFocus(same ? '' : a); };
  const pairBox = (row) => {
    if (!pair || pair.row !== row) return null;
    const say = (x, y) => { const r = res[x] || {}; if ((r.q2_4 || []).indexOf(y) < 0) return null; const k = (r.q2_4k || {})[y]; return { x, y, kind: KINDS[k] ? KINDS[k].short : '', text: String((r.q2_4r || {})[y] || r.q2_5 || '').trim() }; };
    const lines = [say(pair.a, pair.b), say(pair.b, pair.a)].filter(Boolean);
    return (
      <div className="mt-2 p-4 rounded-xl bg-gray-50 border-2 border-gray-300" data-pair={pair.a + '>' + pair.b}>
        <div className="flex items-center gap-2 mb-2"><b>{nm(pair.a)} · {nm(pair.b)}</b><span className="text-sm text-gray-600">이(가) 쓴 이유</span><span className="flex-1"></span><button type="button" onClick={() => { setPair(null); setFocus(''); }} className="no-print px-2.5 py-1 rounded-lg text-sm font-bold bg-white border border-gray-300">✕ 닫기</button></div>
        {lines.map((l) => <p key={l.x} className="text-sm text-gray-800 bg-white rounded-lg px-3 py-2 mb-1 border border-gray-200"><b className="text-gray-600">{nm(l.x)} → {nm(l.y)}{l.kind ? ' · ' + l.kind : ''}:</b> {l.text || <span className="text-gray-400">(글 없음)</span>}</p>)}
      </div>
    );
  };
  /* 누른 줄 바로 아래에 펼치는 까닭 상자 */
  const whyBox = (row) => (why && why.row === row ? (
    <div className="mt-2 p-4 rounded-xl bg-gray-50 border-2 border-gray-300" data-why={why.sid} data-why-row={row}>
      <div className="flex items-center gap-2 mb-2"><b className="text-base">{nm(why.sid)}</b><span className="text-sm text-gray-600">을(를) 고른 친구와 까닭</span><span className="flex-1"></span><button type="button" onClick={() => { setWhy(null); setFocus(''); }} className="no-print px-2.5 py-1 rounded-lg text-sm font-bold bg-white border border-gray-300">✕ 닫기</button></div>
      {whyRows.length === 0 && <p className="text-sm text-gray-500">이 질문에서 이 학생을 고른 친구가 없어요.</p>}
      {whyRows.map(({ it, who, hasText }) => (
        <div key={it.id} className="mt-3 first:mt-0" data-why-q={it.id}>
          <p className="text-sm font-bold mb-1"><span className={`text-xs px-1.5 py-0.5 rounded mr-1 ${TONE[it.tone] ? TONE[it.tone].cls : ''}`}>{it.id.replace('q', '').replace('_', '-')} {TONE[it.tone] ? TONE[it.tone].label : ''}</span>{who.length}명</p>
          {hasText
            ? who.map((x) => <p key={x.r} className="text-sm text-gray-800 bg-white rounded-lg px-3 py-2 mb-1 border border-gray-200"><b className="text-gray-600">{nm(x.r)}{KINDS[x.kind] ? ' · ' + KINDS[x.kind].short : ''}:</b> {x.text || <span className="text-gray-400">(글 없음)</span>}</p>)
            : <p className="text-sm text-gray-800">{who.map((x) => nm(x.r)).join(', ')}</p>}
        </div>
      ))}
      <p className="text-xs text-gray-500 mt-3">친구들이 쓴 글 그대로예요 — 확인되지 않은 의견이니 상담·관찰로 확인해 주세요.</p>
    </div>
  ) : null);

  if (A.answered.length === 0) return <p className="text-center text-gray-400 font-bold py-10">아직 응답이 없어요. 학생들이 설문을 내면 여기에 분석이 나와요.</p>;

  const maxIn = Math.max(1, ...A.ids.map((i) => A.recv.play[i] || 0));
  /* 이름표 크기: 많이 골린 학생일수록 크게 */
  const is3 = mode === '3d' && !printing;
  /* 화면 자리 P[i] = {x, y, k(배율), z(깊이)} — 평면이면 k=1 */
  const P = {}; A.ids.forEach((i) => { if (is3) { const q = project(pos3[i], rot.a, rot.b, W / 2, H / 2, narrow ? 150 : 236); q.x = W / 2 + (q.x - W / 2) * (narrow ? 1 : 1.5); P[i] = q; } else P[i] = { x: pos[i].x, y: pos[i].y, k: 1, z: 0 }; });   // 그림이 가로로 길어서 입체는 가로로 1.5배 펼친다
  const box = (i) => { const s = (0.86 + ((A.recv.play[i] || 0) / maxIn) * 0.42) * P[i].k; return { s, w: Math.max(54, nm(i).length * 15 + 18) * s, h: 28 * s }; };
  const near = (i) => (is3 ? Math.max(0, Math.min(1, (P[i].z + 1) / 2)) : 1);   // 0 = 가장 멀리, 1 = 가장 가까이
  /* 그림 테두리: 평면은 학생들이 놓인 자리에 맞춰 잘라 빈 곳을 줄이고, 입체는 돌려도 흔들리지 않게 고정 */
  const xs = A.ids.map((i) => pos[i].x), ys = A.ids.map((i) => pos[i].y);
  const vb = is3 ? [0, 0, W, H] : [Math.min(...xs) - 70, Math.min(...ys) - 48, Math.max(...xs) - Math.min(...xs) + 140, Math.max(Math.max(...ys) - Math.min(...ys) + 96, 260)];
  const order = A.ids.slice().sort((a, b) => P[a].z - P[b].z);   // 먼 학생부터 그려 가까운 이름표가 위에
  /* 선 하나: 받는 쪽 이름표 테두리 앞에서 멈춰 화살촉이 보이게 */
  const line = (a, b, o) => {
    const p = P[a], q = P[b]; if (!p || !q) return null;
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.sqrt(dx * dx + dy * dy) || 1, bb = box(b), dep = is3 ? 0.3 + 0.7 * (near(a) + near(b)) / 2 : 1;
    const cut = o.arrow ? Math.min(d - 4, Math.min(bb.w / 2 / (Math.abs(dx) / d || 0.001), bb.h / 2 / (Math.abs(dy) / d || 0.001)) + 5) : 0;
    const on = !focus || a === focus || b === focus;
    return <line key={o.id + a + b} x1={p.x} y1={p.y} x2={q.x - dx / d * cut} y2={q.y - dy / d * cut} stroke={o.color} strokeWidth={o.w * (is3 ? 0.55 + 0.6 * (near(a) + near(b)) / 2 : 1)} strokeDasharray={o.dash} strokeLinecap="round" opacity={on ? o.op * dep : 0.07} markerEnd={o.arrow ? 'url(#ah-' + o.id + ')' : undefined} />;
  };
  const fx = focus && { in: A.edges.play.filter(([, t]) => t === focus).map(([f]) => f), out: A.edges.play.filter(([f]) => f === focus).map(([, t]) => t) };

  return (
    <div className="space-y-6" data-insight ref={rootRef}>
      <div className="flex justify-end no-print"><button type="button" data-print onClick={doPrint} className="px-4 py-2 rounded-xl text-sm font-bold bg-white border border-gray-300 hover:border-gray-500">🖨️ 인쇄 · PDF로 저장</button></div>
      {sv.open && <p className="text-sm font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-xl px-4 py-2">아직 응답을 받는 중이에요({A.answered.length} / {A.ids.length}명). 마감한 뒤에 보면 더 정확해요.</p>}

      {/* 🕸️ 교우관계 지도 */}
      <section id="sociomap" className="rounded-2xl bg-white border border-gray-200 p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 mb-1">
          <h4 className="font-bold text-lg">🕸️ {monthLabel(month)} 교우관계 지도</h4>
          <span className="text-xs text-gray-500">2-3 "자주 대화하고 같이 즐겁게 놀았던 친구"로 그렸어요</span>
          <span className="flex-1"></span>
          <span className="inline-flex text-sm bg-gray-200 p-1 rounded-xl no-print" data-mapmode>
            {[['3d', '🧊 입체'], ['2d', '▦ 평면']].map(([k, l]) => <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)} className={`px-3 py-1.5 rounded-lg font-bold ${mode === k ? 'bg-white shadow-sm' : 'text-gray-500'}`}>{l}</button>)}
          </span>
        </div>
        {is3 && <p className="flex flex-wrap items-center gap-2 text-sm text-gray-600 mb-2 no-print">
          <span>지도를 <b>끌어서 돌려</b> 보세요. 가까운 학생은 크고 진하게, 먼 학생은 작고 흐리게 보여요.</span>
          <button type="button" onClick={() => setSpin(!spin)} aria-pressed={spin} className={`px-3 py-1.5 rounded-lg text-sm font-bold border ${spin ? 'bg-gray-800 text-white border-gray-800' : 'bg-white border-gray-200'}`}>{spin ? '⏸ 멈추기' : '▶ 천천히 돌리기'}</button>
          <button type="button" onClick={() => { setSpin(false); setRot({ a: 0.6, b: -0.32 }); }} className="px-3 py-1.5 rounded-lg text-sm font-bold bg-white border border-gray-200">처음 각도로</button>
        </p>}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-gray-600 mb-3">
          <span className="inline-flex items-center gap-1.5"><svg width="34" height="8"><line x1="2" y1="4" x2="32" y2="4" stroke={C.mutual} strokeWidth="4" strokeLinecap="round" /></svg>서로 고름</span>
          <span className="inline-flex items-center gap-1.5"><svg width="34" height="8"><line x1="2" y1="4" x2="26" y2="4" stroke={C.play} strokeWidth="1.8" /><path d="M26 0.5 L33 4 L26 7.5 Z" fill={C.play} /></svg>한쪽만 고름</span>
          <span className="inline-flex items-center gap-1.5"><span className="inline-block w-3 h-3 rounded-full border-2 border-dashed border-gray-400"></span>설문을 안 낸 학생</span>
          <span>이름표가 클수록 많이 골린 학생 · 이름을 누르면 그 학생의 선만 보여요</span>
          <span className="basis-full"></span>
          <span className="inline-flex items-center gap-1.5 font-bold" style={{ color: C.mutual }}>🟢 긍정 = 초록·파랑 선</span>
          <span className="inline-flex items-center gap-1.5 font-bold" style={{ color: C.hard }}>🔴 부정 = 갈색·주황·빨강 선 (2-4 어색·불편 · 6-1 속상함 · 3-1 힘들게 함)</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 mb-3 no-print" data-layers>
          <span className="text-xs font-bold text-gray-500">겹쳐 보기</span>
          <button type="button" data-neg onClick={() => { const on = !(layers.upset && layers.hard && layers.unc); setLayers(Object.assign({}, layers, { upset: on, hard: on, unc: on })); }} className={`px-3 py-2 rounded-xl border text-sm font-bold ${layers.upset && layers.hard && layers.unc ? 'bg-red-600 text-white border-red-600' : 'bg-white text-red-700 border-red-200'}`}>🔴 부정적 관계 모두</button>
          {LAYERS.map((l) => (
            <label key={l.k} className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-sm font-bold cursor-pointer ${layers[l.k] ? 'text-white' : 'bg-white text-gray-600 border-gray-200'}`} style={layers[l.k] ? { background: l.color, borderColor: l.color } : undefined}>
              <input type="checkbox" className="sr-only" checked={!!layers[l.k]} onChange={() => setLayers(Object.assign({}, layers, { [l.k]: !layers[l.k] }))} />
              <svg width="26" height="6"><line x1="1" y1="3" x2="25" y2="3" stroke={layers[l.k] ? '#fff' : l.color} strokeWidth="2.5" strokeDasharray={l.dash} /></svg>{l.label}
            </label>
          ))}
          {focus && <button type="button" onClick={() => setFocus('')} className="px-3 py-2 rounded-xl text-sm font-bold bg-indigo-100 text-indigo-800">✕ {nm(focus)} 선만 보기 끄기</button>}
        </div>
        {LAYERS.some((l) => layers[l.k]) && <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-700 mb-2" data-shown>
          <b>겹쳐 본 선</b>
          {LAYERS.filter((l) => layers[l.k]).map((l) => <span key={l.k} className="inline-flex items-center gap-1.5"><svg width="30" height="8"><line x1="1" y1="4" x2="22" y2="4" stroke={l.color} strokeWidth="2.6" strokeDasharray={l.dash} /><path d="M22 0.5 L29 4 L22 7.5 Z" fill={l.color} /></svg>{l.label}</span>)}
        </p>}
        <div className="overflow-x-auto rounded-xl bg-[#f6f7fb] border border-gray-100">
          <svg viewBox={vb.join(' ')} className={narrow ? 'w-full' : 'w-full min-w-[640px]'} style={{ maxHeight: narrow ? 'none' : '78vh', touchAction: is3 ? 'none' : 'auto', cursor: is3 ? 'grab' : 'default', userSelect: 'none' }} data-mode={mode}
            onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={onUp} onPointerCancel={onUp} role="img" aria-label={monthLabel(month) + ' 교우관계 지도'}>
            <defs>
              {[['play', C.play]].concat(LAYERS.map((l) => [l.k, l.color])).map(([id, c]) => <marker key={id} id={'ah-' + id} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 1 L9 5 L0 9 Z" fill={c} /></marker>)}
            </defs>
            {A.oneWay.map(([a, b]) => line(a, b, { id: 'play', color: C.play, w: 1.8, op: 0.9, arrow: true }))}
            {A.mutual.map(([a, b]) => line(a, b, { id: 'm', color: C.mutual, w: 4.5, op: 0.9 }))}
            {LAYERS.filter((l) => layers[l.k]).map((l) => A.edges[l.k].map(([a, b]) => line(a, b, { id: l.k, color: l.color, w: l.sign === 'neg' ? 2.8 : 2.4, op: 0.95, dash: l.dash, arrow: true })))}
            {order.map((i) => {
              const p = P[i]; if (!p) return null;
              const n = A.recv.play[i] || 0, { s, w, h } = box(i);
              const lone = A.enough && !n, off = !res[i], on = !focus || i === focus || (fx && (fx.in.indexOf(i) >= 0 || fx.out.indexOf(i) >= 0));
              return (
                <g key={i} transform={`translate(${p.x},${p.y})`} opacity={on ? (is3 ? 0.62 + 0.38 * near(i) : 1) : 0.22} onClick={() => tapNode(i)} style={{ cursor: 'pointer' }} data-node={i}>
                  <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={h / 2} fill={i === focus ? '#3f4a8a' : lone ? '#fff3d6' : '#fff'} stroke={i === focus ? '#3f4a8a' : lone ? '#d99a1c' : off ? '#9aa3b5' : '#c9cfdd'} strokeWidth={lone || i === focus ? 2.2 : 1.4} strokeDasharray={off ? '4 3' : undefined} />
                  <text textAnchor="middle" dominantBaseline="central" fontSize={13.5 * s} fontWeight="700" fill={i === focus ? '#fff' : '#24262e'}>{nm(i)}</text>
                  {n > 0 && <text x={w / 2 - 2} y={-h / 2 - 3} textAnchor="end" fontSize={10.5 * Math.max(0.8, p.k)} fontWeight="700" fill="#5a6072">{n}</text>}
                </g>
              );
            })}
          </svg>
        </div>
        {focus && (
          <p className="mt-3 text-sm text-gray-700 bg-gray-50 rounded-xl px-4 py-3" data-focus>
            <b>{nm(focus)}</b> — 서로 고른 친구 <b>{(A.mutualOf[focus] || []).map(nm).join(', ') || '없음'}</b> · {nm(focus)}을(를) 고른 친구 {fx.in.length}명{fx.in.length ? ' (' + fx.in.map(nm).join(', ') + ')' : ''} · {nm(focus)}이(가) 고른 친구 {fx.out.length}명{fx.out.length ? ' (' + fx.out.map(nm).join(', ') + ')' : ''}{!res[focus] ? ' · 설문을 안 냄' : ''}
          </p>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 관계 */}
        <section className="rounded-2xl bg-white border border-gray-200 p-5">
          <h4 className="font-bold mb-1">👥 관계에서 살펴볼 점</h4>
          <p className="text-xs text-gray-500 mb-2">아이들이 고른 것을 센 결과예요. 한 번의 설문만으로 단정하지 말고 관찰·상담으로 확인해 주세요.</p>
          {!A.enough && <p className="text-sm text-gray-500">응답이 3명보다 적어 관계 분석은 아직 내지 않아요.</p>}
          {A.enough && <>
            <Row title={`서로 고른 친구끼리 이어진 무리 ${A.groups.length}개`} hint="같이 논 친구로 서로를 고른 학생들을 이어 묶었어요.">
              {A.groups.length ? <div className="space-y-1.5">{A.groups.map((g, i) => <p key={i} className="text-sm"><span className="inline-block w-12 text-xs font-bold text-gray-500">{g.length}명</span>{g.map(nm).join(' · ')}</p>)}</div> : <span className="text-gray-400">서로 고른 쌍이 없어요</span>}
            </Row>
            <Row title="같이 논 친구로 아무도 고르지 않은 학생" hint="지도에서 노란 이름표예요."><Names list={A.unchosen} nm={nm} onPick={pick} /></Row>
            <Row title="골리기는 했지만 서로 고른 친구는 없는 학생"><Names list={A.noMutual} nm={nm} onPick={pick} /></Row>
            <Row title="같이 논 친구를 한 명도 고르지 않은 학생"><Names list={A.pickedNone} nm={nm} onPick={pick} /></Row>
            <Row title="서로 속상한 마음이 남았다고 고른 사이 (6-1)" hint="두 학생이 서로를 골랐어요.">
              {A.upsetMutual.length ? <span className="flex flex-wrap gap-1.5">{A.upsetMutual.map(([a, b]) => <span key={a + b} className="px-2 py-1 rounded-lg bg-red-50 border border-red-200 text-sm font-bold text-red-800">{nm(a)} ↔ {nm(b)}</span>)}</span> : <span className="text-gray-400">없음</span>}
            </Row>
            <Row title="지금 사이가 어색하거나 불편하다고 고른 친구 (2-4)" hint="고른 학생 → 그 친구. 굵은 ↔ 는 두 학생이 서로를 골랐어요. 이름을 누르면 불편한 이유가 펼쳐져요.">
              {(A.uncMutual.length + A.uncOne.length) ? <span className="flex flex-wrap gap-1.5">
                {A.uncMutual.map(([a, b]) => <button key={a + b} type="button" onClick={() => pickPair('unc', a, b)} className="px-2 py-1 rounded-lg bg-amber-100 border border-amber-400 text-sm font-bold text-amber-950">{nm(a)} ↔ {nm(b)}</button>)}
                {A.uncOne.map(([a, b]) => <button key={a + b} type="button" onClick={() => pickPair('unc', a, b)} className="px-2 py-1 rounded-lg bg-amber-50 border border-amber-200 text-sm font-bold text-amber-900">{nm(a)} → {nm(b)}</button>)}
              </span> : <span className="text-gray-400">없음</span>}
              {pairBox('unc')}
            </Row>
            <Row title="아직 어색하지만 친해지고 싶다고 고른 친구 (2-4)" hint="고른 학생 → 그 친구. 짝·모둠을 정할 때 참고할 수 있어요. 이름을 누르면 친해지고 싶은 이유가 펼쳐져요.">
              {A.wantOne.length ? <span className="flex flex-wrap gap-1.5">{A.wantOne.map(([a, b]) => <button key={a + b} type="button" onClick={() => pickPair('wish', a, b)} className="px-2 py-1 rounded-lg bg-sky-50 border border-sky-200 text-sm font-bold text-sky-800">{nm(a)} → {nm(b)}</button>)}</span> : <span className="text-gray-400">{A.wantMutual.length ? '한쪽만 고른 경우는 없어요' : '없음'}</span>}
              {pairBox('wish')}
            </Row>
            <Row title="서로 친해지고 싶다고 고른 사이 (2-4)" hint="짝·모둠을 정할 때 참고할 수 있어요.">
              {A.wantMutual.length ? <span className="flex flex-wrap gap-1.5">{A.wantMutual.map(([a, b]) => <span key={a + b} className="px-2 py-1 rounded-lg bg-sky-50 border border-sky-200 text-sm font-bold text-sky-800">{nm(a)} ↔ {nm(b)}</span>)}</span> : <span className="text-gray-400">없음</span>}
            </Row>
          </>}
        </section>

        {/* 지목 */}
        <section className="rounded-2xl bg-white border border-gray-200 p-5">
          <h4 className="font-bold mb-1">📌 친구들이 고른 학생</h4>
          <p className="text-xs text-gray-500 mb-2">숫자는 그 학생을 고른 친구 수예요. <b>이름을 누르면</b> 그 질문에서 누가 어떤 까닭으로 골랐는지 바로 아래에 펼쳐져요.</p>
          <Row title={`여러 친구가 힘들게 한다고 고른 학생 (3-1, ${A.hardMin}명 이상)`}><Names list={A.hard} nm={nm} onPick={pickWhy('hard', ['q3_1'])} />{whyBox('hard')}</Row>
          {A.hardFew.length > 0 && <Row title={`3-1에서 ${A.hardMin}명보다 적게 고른 학생`}><Names list={A.hardFew} nm={nm} onPick={pickWhy('hardFew', ['q3_1'])} />{whyBox('hardFew')}</Row>}
          <Row title="도움·관심이 필요하다고 고른 학생 (4-1)"><Names list={A.care} nm={nm} onPick={pickWhy('care', ['q4_1'])} />{whyBox('care')}</Row>
          <Row title="칭찬으로 고른 학생 (1-1 존중 + 2-1 좋아짐)"><Names list={A.praise.slice(0, 8)} nm={nm} onPick={pickWhy('praise', ['q1_1', 'q2_1'])} />{whyBox('praise')}</Row>
          {A.enough && <Row title="칭찬 문항에서 아직 한 번도 고르지 않은 학생" hint="좋은 점을 찾아 말해 줄 기회예요."><Names list={A.noPraise} nm={nm} onPick={pick} empty="모든 학생이 한 번 이상 골렸어요" /></Row>}
          {prev && <Row title={`${monthLabel(prevMonth)}보다 3-1 지목이 2명 이상 달라진 학생`}>
            {A.change.length ? <span className="flex flex-wrap gap-1.5">{A.change.map((x) => <button key={x.sid} type="button" onClick={() => pickWhy('change', ['q3_1'])(x.sid)} className={`px-2 py-1 rounded-lg border text-sm font-bold ${x.now > x.was ? 'bg-red-50 border-red-200 text-red-800' : 'bg-green-50 border-green-200 text-green-800'}`}>{nm(x.sid)} {x.was} → {x.now}</button>)}</span> : <span className="text-gray-400">없음</span>}
            {whyBox('change')}
          </Row>}
        </section>

        {/* 자기평가 */}
        <section className="rounded-2xl bg-white border border-gray-200 p-5 lg:col-span-2">
          <h4 className="font-bold mb-1">🙋 자기평가에서 살펴볼 점</h4>
          <p className="text-xs text-gray-500 mb-2">반 평균 {f1(A.classSelf)} / 5{prev ? ' · ' + monthLabel(prevMonth) + '과 견준 변화를 함께 보여 줘요' : ''}</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8">
            <div>
              <Row title="반 평균이 낮은 문항">{A.lowItems.map((x) => <p key={x.n} className="text-sm"><b className="inline-block w-9">{f1(x.now)}</b>{x.n + 1}. {x.q}{x.diff ? <span className={`ml-1 text-xs font-bold ${x.diff < 0 ? 'text-red-600' : 'text-green-700'}`}>{x.diff > 0 ? '+' : ''}{x.diff.toFixed(1)}</span> : null}</p>)}</Row>
              <Row title="반 평균이 높은 문항">{A.highItems.map((x) => <p key={x.n} className="text-sm"><b className="inline-block w-9">{f1(x.now)}</b>{x.n + 1}. {x.q}{x.diff ? <span className={`ml-1 text-xs font-bold ${x.diff < 0 ? 'text-red-600' : 'text-green-700'}`}>{x.diff > 0 ? '+' : ''}{x.diff.toFixed(1)}</span> : null}</p>)}</Row>
            </div>
            <div>
              <Row title="자기평가 평균이 3점보다 낮은 학생"><Names list={A.lowSelf} nm={nm} onPick={pick} /></Row>
              {prev && <Row title={`${monthLabel(prevMonth)}보다 0.5점 이상 내려간 학생`}><Names list={A.dropSelf} nm={nm} onPick={pick} /></Row>}
              <Row title="설문을 안 낸 학생"><Names list={A.missing} nm={nm} onPick={pick} empty="모두 냈어요" /></Row>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

export { SurveyInsight };
