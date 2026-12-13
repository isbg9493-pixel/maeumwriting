/**
 * 🔗 학급살이 분석 열람 화면 (읽기 전용, 로그인 없음) — index.html?share={id}#{비밀 글자}
 * 상담 때 선생님이 자기 기기로 보여 주는 자료. 첫 탭 = 종합, 그 뒤 학생마다 한 탭.
 * 기본은 '고른 친구 이름'이 자료에 아예 없고(safe), 선생님 비밀번호를 넣으면 이름 든 원본(선생님만 읽는 칸)을 받아 온다.
 */
import { useState, useEffect, useMemo } from 'react';
import { fbGet, logout, whoAmI } from '../lib/firebase.js';
import { runAction } from '../lib/api.js';
import { unseal, SECTIONS } from '../lib/surveyShare.js';
import { monthLabel, NONE, KINDS, hasKinds } from '../lib/surveyTemplate.js';
import { SurveyInsight } from './surveyInsight.jsx';

const TONE = { good: ['#12805c', '#e8f6ef'], bond: ['#2f6fde', '#e9f0fd'], care: ['#a16207', '#fbf3df'], hard: ['#c81e4a', '#fdecef'] };
const avg = (a) => { const v = (a || []).map(Number).filter((x) => x > 0); return v.length ? v.reduce((x, y) => x + y, 0) / v.length : 0; };
const fmt = (n) => (Math.round(n * 10) / 10).toFixed(1);
const dayText = (ms) => { const d = new Date(ms); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일'; };

/* 자기평가: 문항마다 이번 달 점수 막대 + 지난 달과 차이 */
function SelfBlock({ selfQ, now, before, beforeLabel }) {
  if (!now || !now.length) return <p className="text-sm text-gray-500">이번 달 설문을 내지 않았어요.</p>;
  return (
    <div className="grid sm:grid-cols-2 gap-x-8 gap-y-2">
      {selfQ.map((q, i) => { const v = Number(now[i]) || 0, b = before ? Number(before[i]) || 0 : 0, d = b ? v - b : 0;
        return (
          <div key={i} className="sh-self">
            <p className="text-sm text-gray-700">{q}</p>
            <div className="flex items-center gap-2">
              <div className="sh-bar"><i style={{ width: (v / 5 * 100) + '%' }} /></div>
              <b className="w-6 text-right">{v || '-'}</b>
              <span className={`w-20 text-xs font-bold ${d > 0 ? 'text-green-700' : d < 0 ? 'text-red-600' : 'text-gray-400'}`}>{b ? (d === 0 ? beforeLabel + '과 같음' : beforeLabel + '보다 ' + (d > 0 ? '+' : '') + d) : ''}</span>
            </div>
          </div>
        ); })}
      <p className="text-sm font-bold text-gray-700 pt-1 sm:col-span-2">평균 {fmt(avg(now))}점{before && avg(before) ? ` (${beforeLabel} ${fmt(avg(before))}점)` : ''}</p>
    </div>
  );
}

/* 학생 한 명 쪽 */
function StudentPage({ data, full, sid, names }) {
  const st = data.students.find((s) => s.id === sid), T = data.trend, cur = T[T.length - 1], prev = T[T.length - 2];
  const mine = full && full.res[sid];
  const items = full ? ((full.sv && full.sv.blocks) || []).flatMap((b) => b.items) : [];
  return (
    <section className="sh-page" data-page={sid}>
      <h2 className="text-2xl mb-1">{st.name}</h2>
      <p className="text-sm text-gray-500 mb-4">{data.yearLabel} {monthLabel(data.month)} 학급살이 되돌아보기{data.answered.includes(sid) ? '' : ' · 이번 달 설문을 내지 않음'}</p>

      <div className="sh-card">
        <h3 className="text-lg mb-2">스스로 돌아본 나</h3>
        <SelfBlock selfQ={data.selfQ} now={cur.self[sid]} before={prev && prev.self[sid]} beforeLabel={prev ? monthLabel(prev.m) : ''} />
      </div>

      <div className="sh-card">
        <h3 className="text-lg">친구들이 본 {st.name}</h3>
        <p className="text-xs text-gray-500 mb-3">친구들이 설문에 쓴 그대로이고, 확인되지 않은 아이들의 의견이에요.{full ? '' : ' 누가 썼는지는 가려 두었어요.'}</p>
        <p className="text-sm mb-3"><b>같이 즐겁게 놀았다고 고른 친구</b> {cur.playIn[sid] || 0}명{prev ? <span className="text-gray-500"> ({monthLabel(prev.m)} {prev.playIn[sid] || 0}명)</span> : null}
          {full && <span data-by className="text-gray-600"> — {Object.keys(full.res).filter((r) => r !== sid && (full.res[r].q2_3 || []).includes(sid)).map((r) => names[r]).join(', ') || '없음'}</span>}</p>
        <div className="space-y-3">
          {SECTIONS.map((sec) => { const list = full ? full.recv[sid][sec.key] || [] : data.recv[sid][sec.key] || [], n = cur.cnt[sid][sec.key], [c, bg] = TONE[sec.tone];
            return (
              <div key={sec.key} data-sec={sec.key} className="sh-sec" style={{ borderColor: c, background: n ? bg : '#fff' }}>
                <p className="font-bold text-sm" style={{ color: n ? c : '#6b7280' }}>{sec.label} <span className="ml-1">{n}명</span>
                  {T.length > 1 && <span className="font-normal text-xs text-gray-500 ml-2">{T.map((t) => monthLabel(t.m) + ' ' + t.cnt[sid][sec.key]).join(' → ')}</span>}</p>
                {list.length > 0 && <ul className="mt-1 space-y-1">
                  {list.map((x, i) => (full || x.text) && (
                    <li key={i} className="text-sm text-gray-800">
                      {full && <b data-by className="mr-1">{names[x.by]}{x.kind ? ' (' + x.kind + ')' : ''}:</b>}
                      {x.text ? '“' + x.text + '”' : <span className="text-gray-400">까닭을 쓰지 않음</span>}
                      {x.multi && <span className="text-xs text-gray-400"> · 여러 친구를 함께 고르며 쓴 글</span>}
                    </li>))}
                </ul>}
              </div>
            ); })}
        </div>
      </div>

      {full && mine && (
        <div className="sh-card" data-mine>
          <h3 className="text-lg mb-2">{st.name} 학생이 고른 친구와 쓴 글</h3>
          <div className="space-y-2">
            {items.filter((it) => it.type !== 'text' || !it.of).map((it) => {
              if (it.type === 'text') return mine[it.id] ? <p key={it.id} className="text-sm"><b>{it.id.replace('q', '').replace('_', '-')}</b> {mine[it.id]}</p> : null;
              const picked = (mine[it.id] || []), txt = items.find((x) => x.of === it.id);
              if (!picked.length) return null;
              return (
                <div key={it.id} className="text-sm">
                  <b>{it.id.replace('q', '').replace('_', '-')}</b>{' '}
                  {picked.includes(NONE) ? <span className="text-gray-500">없음 · 잘 모르겠음</span> : picked.map((p) => { const k = hasKinds(it) ? (mine[it.id + 'k'] || {})[p] : ''; const why = (mine[it.id + 'r'] || {})[p];
                    return <span key={p} className="mr-2">{names[p] || p}{k && KINDS[k] ? ' (' + KINDS[k].short + ')' : ''}{why ? ' “' + why + '”' : ''}</span>; })}
                  {txt && mine[txt.id] && !mine[it.id + 'r'] ? <span className="text-gray-700"> — “{mine[txt.id]}”</span> : null}
                </div>
              ); })}
          </div>
        </div>
      )}
    </section>
  );
}

/* 종합(이름 가림): 반 전체 숫자만 */
function ClassPage({ data }) {
  const T = data.trend, cur = T[T.length - 1], prev = T[T.length - 2], ids = data.students.map((s) => s.id);
  const item = (t, i) => avg(ids.map((s) => (t.self[s] || [])[i]));
  return (
    <section className="sh-page" data-page="all">
      <h2 className="text-2xl mb-1">우리 반 종합</h2>
      <p className="text-sm text-gray-500 mb-4">{data.yearLabel} {monthLabel(data.month)} · 응답 {data.answered.length} / {ids.length}명 · {dayText(data.made)}에 만든 자료</p>
      <div className="sh-card">
        <h3 className="text-lg mb-2">자기평가 반 평균</h3>
        <div className="grid sm:grid-cols-2 gap-x-8 gap-y-2">
          {data.selfQ.map((q, i) => { const v = item(cur, i), b = prev ? item(prev, i) : 0;
            return (
              <div key={i} className="sh-self">
                <p className="text-sm text-gray-700">{q}</p>
                <div className="flex items-center gap-2"><div className="sh-bar"><i style={{ width: (v / 5 * 100) + '%' }} /></div><b className="w-8 text-right">{v ? fmt(v) : '-'}</b>
                  <span className="w-20 text-xs text-gray-500">{b ? monthLabel(prev.m) + ' ' + fmt(b) : ''}</span></div>
              </div>
            ); })}
        </div>
      </div>
      <div className="sh-card">
        <h3 className="text-lg mb-2">친구 돌아보기</h3>
        <table className="sh-table"><thead><tr><th>질문</th>{T.map((t) => <th key={t.m}>{monthLabel(t.m)}</th>)}</tr></thead>
          <tbody>{SECTIONS.map((sec) => (
            <tr key={sec.key}><td>{sec.label}</td>{T.map((t) => { const got = ids.filter((s) => t.cnt[s][sec.key] > 0).length, sum = ids.reduce((a, s) => a + t.cnt[s][sec.key], 0);
              return <td key={t.m}>{got}명이 골림 <span className="text-gray-500">(모두 {sum}번)</span></td>; })}</tr>))}</tbody></table>
        <p className="text-xs text-gray-500 mt-3">이름이 들어간 종합 분석과 교우관계 지도는 위의 [🔒 이름 보기]를 켜면 나와요.</p>
      </div>
    </section>
  );
}

function ShareView({ id }) {
  const secret = (location.hash || '').slice(1);
  const [meta, setMeta] = useState(undefined);       // undefined 읽는 중 · null 닫힘
  const [code, setCode] = useState('');
  const [data, setData] = useState(null);
  const [full, setFull] = useState(null);
  const [tab, setTab] = useState('all');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(false);
  const [pw, setPw] = useState('');
  const [printAll, setPrintAll] = useState(false);
  const expired = meta && meta.exp <= Date.now();

  const open = async (c) => {
    setBusy(true); setMsg('');
    try {
      const box = await fbGet('share/' + id + '/box/' + String(c).trim());
      if (!box) throw new Error('열람 코드가 맞지 않아요.');
      setData(await unseal(box, c, secret));
      try { sessionStorage.setItem('ms_share_' + id, String(c).trim()); } catch (e) {}
    } catch (e) { setMsg(/permission/i.test(String(e && e.message)) ? '기한이 지났거나 닫힌 링크예요.' : (e && e.message && /코드/.test(e.message) ? e.message : '열 수 없어요. 코드와 링크를 다시 확인해 주세요.')); }
    setBusy(false);
  };
  useEffect(() => {
    document.title = '학급살이 되돌아보기 · 열람';
    fbGet('share/' + id + '/meta').then((m) => {
      setMeta(m || null);
      let c = ''; try { c = sessionStorage.getItem('ms_share_' + id) || ''; } catch (e) {}
      if (m && m.exp > Date.now() && c) open(c);   // 새로고침하면 이 탭에서는 코드를 다시 묻지 않음
    }).catch(() => setMeta(null));
  }, []);

  /* 🔒 이름 보기: 선생님 비밀번호 확인(기존 로그인) → 선생님만 읽는 칸에서 원본을 받고, 원래 로그인 상태로 돌려놓는다 */
  const reveal = async () => {
    setBusy(true); setMsg('');
    try {
      const before = await whoAmI();
      const was = before && before.role === 'teacher';
      if (!was) await runAction('login', { id: 'teacher', pw: pw.trim(), isTeacher: true });   // 독립판: 이 기기를 잠깐 선생님으로 묶는다
      let raw; try { raw = await fbGet('shareNames/' + id + '/json'); } finally { if (!was) await logout(); }
      if (!raw) throw new Error('이름 자료가 없어요. 링크를 새로 만들어 주세요.');
      setFull(JSON.parse(raw)); setAsk(false); setPw('');
    } catch (e) { setMsg((e && e.message) || '확인하지 못했어요.'); }
    setBusy(false);
  };
  const names = useMemo(() => { const m = {}; ((data && data.students) || []).forEach((s) => { m[s.id] = s.name; }); return m; }, [data]);
  /* 인쇄 창이 닫힌 뒤(afterprint)에 한 쪽 보기로 돌아온다 — 아이패드는 print() 가 바로 돌아와서, 곧바로 되돌리면 한 쪽만 찍혔다 */
  const print = (all) => {
    setPrintAll(all);
    setTimeout(() => { const done = () => { setPrintAll(false); window.removeEventListener('afterprint', done); }; window.addEventListener('afterprint', done); window.print(); }, 150);
  };

  if (meta === undefined) return <div className="sh-wrap"><p className="text-center text-gray-500 py-20">여는 중…</p></div>;
  if (!meta || expired || !secret) return (
    <div className="sh-wrap"><div className="sh-gate" data-closed>
      <h1 className="text-2xl mb-2">열 수 없는 링크예요</h1>
      <p className="text-gray-600">{!meta ? '선생님이 닫았거나 없는 링크예요.' : expired ? '볼 수 있는 기한(' + dayText(meta.exp) + ')이 지났어요.' : '링크가 끝까지 복사되지 않았어요. 전체 주소로 다시 열어 주세요.'}</p>
    </div></div>
  );
  if (!data) return (
    <div className="sh-wrap"><form className="sh-gate" onSubmit={(e) => { e.preventDefault(); if (code.trim()) open(code); }}>
      <h1 className="text-2xl mb-1">학급살이 되돌아보기</h1>
      <p className="text-gray-600 mb-4">{meta.label} · {dayText(meta.exp)}까지 볼 수 있어요</p>
      <label className="block text-sm font-bold mb-1" htmlFor="sh-code">열람 코드</label>
      <input id="sh-code" inputMode="numeric" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} className="w-full p-3 rounded-xl border-2 border-gray-300 text-2xl tracking-widest text-center font-bold" placeholder="숫자 6자리" />
      {msg && <p role="alert" className="text-red-600 text-sm font-bold mt-2">{msg}</p>}
      <button type="submit" disabled={busy || code.length < 6} className="w-full mt-4 py-3 rounded-xl text-white font-bold bg-emerald-600 disabled:opacity-40">{busy ? '여는 중…' : '열기'}</button>
    </form></div>
  );

  const pages = printAll ? ['all'].concat(data.students.map((s) => s.id)) : [tab];
  return (
    <div className="sh-wrap" data-share data-names={full ? 'on' : 'off'}>
      <header className="sh-head no-print">
        <div>
          <h1 className="text-xl">학급살이 되돌아보기 <span className="text-gray-500 text-base">{data.yearLabel} {monthLabel(data.month)}</span></h1>
          <p className="text-xs text-gray-500">읽기 전용 · {dayText(meta.exp)}까지 · 확인되지 않은 아이들의 의견이 들어 있어요</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {full ? <button type="button" data-hide onClick={() => setFull(null)} className="sh-btn sh-on">🔓 이름 가리기</button>
            : <button type="button" data-reveal onClick={() => { setAsk(true); setMsg(''); }} className="sh-btn">🔒 이름 보기</button>}
          <button type="button" data-pdf="one" onClick={() => print(false)} className="sh-btn">📄 이 쪽 PDF로 내보내기</button>
          <button type="button" data-pdf="all" onClick={() => print(true)} className="sh-btn">📚 모든 쪽 PDF로</button>
        </div>
      </header>
      {ask && (
        <form className="sh-ask no-print" onSubmit={(e) => { e.preventDefault(); if (pw.trim()) reveal(); }}>
          <label htmlFor="sh-pw" className="text-sm font-bold">선생님 비밀번호를 넣으면 고른 친구 이름이 보여요</label>
          <div className="flex gap-2 mt-1"><input id="sh-pw" type="password" autoComplete="off" value={pw} onChange={(e) => setPw(e.target.value)} className="flex-1 min-w-0 p-2 rounded-lg border-2 border-gray-300" />
            <button type="submit" disabled={busy || !pw.trim()} className="sh-btn sh-on">{busy ? '확인 중…' : '확인'}</button>
            <button type="button" onClick={() => setAsk(false)} className="sh-btn">취소</button></div>
          {msg && <p role="alert" className="text-red-600 text-sm font-bold mt-1">{msg}</p>}
        </form>
      )}
      {full && <p className="sh-warn" data-warn>🔓 이름 보기가 켜져 있어요 — 누가 누구를 골랐는지 보이니 선생님만 보세요. 학생·학부모에게 보여 줄 때는 [이름 가리기]를 누르세요.</p>}
      <nav className="sh-tabs no-print" aria-label="쪽 고르기">
        <button type="button" data-tab="all" aria-current={tab === 'all'} onClick={() => { setTab('all'); setPrintAll(false); }}>종합</button>
        {data.students.map((s) => <button key={s.id} type="button" data-tab={s.id} aria-current={tab === s.id} onClick={() => { setTab(s.id); setPrintAll(false); }}>{s.name}</button>)}
      </nav>
      <main>
        {pages.map((p) => p === 'all'
          ? (full ? <section key="all" className="sh-page" data-page="all"><SurveyInsight sv={full.sv} res={full.res} prev={full.prev} month={data.month} prevMonth={full.prevMonth} students={data.students} /></section> : <ClassPage key="all" data={data} />)
          : <StudentPage key={p} data={data} full={full} sid={p} names={names} />)}
      </main>
    </div>
  );
}

export { ShareView };
