/**
 * 📦 학년도 기록 내보내기 — 선생님이 학년말에 한 번.
 * 결과: ZIP 하나
 *   - 학생별 HTML(내 글 + 내 감정 기록 + 선생님 댓글·내 답글) → 아이에게 돌려주거나 인쇄용. 친구 이야기(설문)는 넣지 않는다.
 *   - 목록.html (학생별 글·감정 수)
 *   - 선생님용_전체백업.json (years/{y} 통째로 — 설문 포함. 학생에게 주지 말 것)
 * 왜: 학년도가 끝나면 Firebase 에서 지우기 전에 기록을 남겨 두려고(보관 기간을 정해 지우는 것이 개인정보 원칙).
 */
import { fbGet } from './firebase.js';
import { makeZip } from './zip.js';
import { WRITING_TYPES, MOOD_CATEGORIES, INTENSITY_LABELS } from './constants.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// 파일 이름: 글자·숫자·공백·. _ - 만 (기기마다 저장할 때 깨지지 않게)
const fileSafe = (s) => String(s || '').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 40) || '이름없음';

const PAGE_CSS = `body{font-family:-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;max-width:760px;margin:24px auto;padding:0 16px;color:#222;line-height:1.6}
h1{font-size:26px;margin:0 0 4px}h2{font-size:20px;margin:28px 0 10px;border-bottom:2px solid #2ecbb8;padding-bottom:4px}
.sub{color:#777;margin:0 0 16px}.w{border:1px solid #ddd;border-radius:12px;padding:14px 16px;margin:12px 0;page-break-inside:avoid}
.w h3{margin:0 0 4px;font-size:17px}.meta{color:#777;font-size:13px;margin-bottom:8px}.txt{white-space:pre-wrap}
.c{margin-top:10px;padding:8px 12px;border-radius:8px;background:#eef6ff;font-size:14px}.r{background:#f4fbf1}
table{border-collapse:collapse;width:100%;font-size:14px}th,td{border:1px solid #ddd;padding:6px 8px;vertical-align:top;text-align:left}th{background:#f5f5f5}
@media print{.w{border-color:#bbb}}`;
const page = (title, body) => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title><style>${PAGE_CSS}</style></head><body>${body}</body></html>`;

/** years/{y} 자료 → [{sid, name, loginId, writings[], moods[]}] (이름순) */
export function collectByStudent(data) {
  const students = data.students || {};
  const writings = data.writings || {};
  const moods = data.moods || {};
  const sids = new Set([...Object.keys(students), ...Object.keys(writings)]);
  Object.keys(moods).forEach((d) => Object.keys(moods[d] || {}).forEach((sid) => sids.add(sid)));
  return [...sids].map((sid) => {
    const st = students[sid] || {};
    const ws = Object.keys(writings[sid] || {}).map((wid) => Object.assign({ wid }, writings[sid][wid]))
      .sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const ms = Object.keys(moods).filter((d) => moods[d] && moods[d][sid]).sort().map((d) => Object.assign({ date: d }, moods[d][sid]));
    return { sid, name: st.name || sid, loginId: st.loginId || sid, writings: ws, moods: ms };
  }).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
}

export function studentPage(y, s) {
  const wHtml = s.writings.length ? s.writings.map((w) => {
    const t = WRITING_TYPES[w.type] || {};
    return `<div class="w"><h3>${esc((t.icon || '📝') + ' ' + (t.title || w.type || '글'))}</h3>
<div class="meta">${esc(w.date)}${w.topic ? ' · 주제: ' + esc(w.topic) : ''}</div>
<div class="txt">${esc(w.final || w.originalDraft || '')}</div>
${w.rev && w.rev.text ? `<div class="c" style="background:#ecfdf5">🌱 댓글을 받고 다시 쓴 글</div><div class="txt">${esc(w.rev.text)}</div>` : ''}
${w.teacherComment ? `<div class="c">💬 선생님: ${esc(w.teacherComment)}</div>` : ''}${w.studentReply ? `<div class="c r">↩️ 내 답글: ${esc(w.studentReply)}</div>` : ''}</div>`;
  }).join('') : '<p class="sub">쓴 글이 없어요.</p>';
  const mHtml = s.moods.length ? `<table><tr><th>날짜</th><th>마음</th><th>세기</th><th>까닭</th><th>선생님 댓글</th></tr>${s.moods.map((m) => {
    const c = MOOD_CATEGORIES[m.category] || {};
    return `<tr><td>${esc(m.date)}</td><td>${esc((c.icon || '') + ' ' + (m.emotion || ''))}</td><td>${esc(INTENSITY_LABELS[(Number(m.intensity) || 0) - 1] || '')}</td><td>${esc(m.reason)}</td><td>${esc(m.comment)}${m.studentReply ? '<br>↩️ ' + esc(m.studentReply) : ''}</td></tr>`;
  }).join('')}</table>` : '<p class="sub">남긴 감정 기록이 없어요.</p>';
  return page(`${s.name} · ${y}학년도 마음 쑥쑥 기록`,
    `<h1>🌱 ${esc(s.name)}의 마음 쑥쑥 기록</h1><p class="sub">${esc(y)}학년도 · 글 ${s.writings.length}편 · 감정 기록 ${s.moods.length}번</p>
<h2>✍️ 내가 쓴 글</h2>${wHtml}<h2>💗 내 마음 기록</h2>${mHtml}`);
}

/**
 * 🆕 학생 한 명 요약 한 장 (2026-12-11) — 상담·생활기록부 쓸 때 보려고. 선생님 화면에서 새 창으로 열고 인쇄(PDF 저장)한다.
 * o = {y, name, from, to, writings[], moods[], skills{영역:{ok,n}}, quizDays[{date, vocab, reading}]}
 * 숫자는 '있는 그대로'만(편수·문장 수·영역 정답률). 학생을 평가하는 문장은 만들지 않는다 — 판단은 선생님 몫.
 */
export function studentReport(o) {
  const ws = (o.writings || []).slice().sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const ms = (o.moods || []).slice().sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const sent = (t) => (String(t || '').replace(/\s+/g, ' ').trim().match(/[^.!?…]+[.!?…]+["'”’)]*|[^.!?…]+$/g) || []).length;
  const types = Object.values(WRITING_TYPES).map((t) => ({ t, n: ws.filter((w) => w.type === t.id).length })).filter((x) => x.n);
  const long = ws.filter((w) => w.type !== 'geulttong');
  const avg = long.length ? Math.round((long.reduce((a, w) => a + sent((w.rev && w.rev.text) || w.final), 0) / long.length) * 10) / 10 : 0;
  const cats = Object.values(MOOD_CATEGORIES).map((c) => ({ c, n: ms.filter((m) => m.category === c.id).length }));
  const skills = Object.keys(o.skills || {}).filter((k) => o.skills[k].n > 0);
  const pct = (ok, n) => (n ? Math.round((ok / n) * 100) + '%' : '–');
  const qd = o.quizDays || [];
  const sum = (k) => { const a = qd.filter((d) => d[k]); return a.length ? pct(a.reduce((x, d) => x + d[k].score, 0), a.reduce((x, d) => x + d[k].total, 0)) + ' (' + a.length + '번)' : '–'; };
  const body = `<p style="text-align:right" class="noprint"><button onclick="window.print()" style="font-size:15px;padding:8px 16px;border-radius:8px;border:1px solid #999;background:#fff">🖨️ 인쇄 · PDF로 저장</button></p>
<h1>🌱 ${esc(o.name)} — 마음 쑥쑥 요약</h1><p class="sub">${esc(o.y)}학년도 · ${esc(o.from)} ~ ${esc(o.to)} · 만든 날 ${esc(new Date().toLocaleDateString('ko-KR'))}</p>
<h2>한눈에</h2>
<table><tr><th>글</th><td>${ws.length}편${types.length ? ' (' + types.map((x) => esc(x.t.title) + ' ' + x.n).join(' · ') + ')' : ''}</td></tr>
<tr><th>글 길이</th><td>글똥누기를 뺀 글 평균 ${avg}문장</td></tr>
<tr><th>다시 쓴 글</th><td>${ws.filter((w) => w.rev && w.rev.text).length}편 · 선생님 댓글 ${ws.filter((w) => w.teacherComment).length}편 · 학생 답글 ${ws.filter((w) => w.studentReply).length}편</td></tr>
<tr><th>마음 기록</th><td>${ms.length}번 (${cats.map((x) => esc(x.c.icon + ' ' + x.c.label.replace(' 계열', '')) + ' ' + x.n).join(' · ')})</td></tr>
<tr><th>어휘 · 독해</th><td>어휘 정답률 ${sum('vocab')} · 독해 정답률 ${sum('reading')}</td></tr>
${skills.length ? `<tr><th>문해력 영역</th><td>${skills.map((k) => esc(k) + ' ' + pct(o.skills[k].ok, o.skills[k].n)).join(' · ')}</td></tr>` : ''}</table>
<h2>✍️ 쓴 글</h2>${ws.length ? ws.map((w) => { const t = WRITING_TYPES[w.type] || {}; return `<div class="w"><h3>${esc((t.icon || '📝') + ' ' + (t.title || '글'))}</h3>
<div class="meta">${esc(w.date)}${w.topic ? ' · 주제: ' + esc(w.topic) : ''}</div><div class="txt">${esc(w.final || w.originalDraft || '')}</div>
${w.teacherComment ? `<div class="c">💬 선생님: ${esc(w.teacherComment)}</div>` : ''}${w.studentReply ? `<div class="c r">↩️ 학생 답글: ${esc(w.studentReply)}</div>` : ''}
${w.rev && w.rev.text ? `<div class="c" style="background:#ecfdf5">🌱 다시 쓴 글</div><div class="txt">${esc(w.rev.text)}</div>` : ''}</div>`; }).join('') : '<p class="sub">이 기간에 쓴 글이 없어요.</p>'}
<h2>💗 마음 기록</h2>${ms.length ? `<table><tr><th>날짜</th><th>마음</th><th>세기</th><th>까닭</th><th>선생님 댓글</th></tr>${ms.map((m) => { const c = MOOD_CATEGORIES[m.category] || {};
    return `<tr><td>${esc(m.date)}</td><td>${esc((c.icon || '') + ' ' + (m.emotion || ''))}</td><td>${esc(m.intensity || '')}</td><td>${esc(m.reason)}</td><td>${esc(m.comment)}${m.studentReply ? '<br>↩️ ' + esc(m.studentReply) : ''}</td></tr>`; }).join('')}</table>` : '<p class="sub">이 기간에 남긴 마음 기록이 없어요.</p>'}
<p class="sub" style="margin-top:24px">⚠️ 학생의 글과 마음이 담긴 개인 기록이에요. 상담·기록 용도로만 쓰고, 다 쓴 뒤에는 지워 주세요.</p>
<style>@media print{.noprint{display:none}}</style>`;
  return page(`${o.name} 마음 쑥쑥 요약`, body);
}

/** 내보내기 → {blob, fileName, students, writings, moods} */
export async function buildYearZip(y) {
  const data = (await fbGet('years/' + y)) || {};
  const list = collectByStudent(data);
  const used = new Set();
  const files = list.map((s) => {
    let base = fileSafe(s.name) + ' ' + fileSafe(s.loginId);
    while (used.has(base)) base += '_';
    used.add(base);
    return { name: `학생별/${base}.html`, data: studentPage(y, s) };
  });
  const nW = list.reduce((a, s) => a + s.writings.length, 0), nM = list.reduce((a, s) => a + s.moods.length, 0);
  files.unshift({ name: '목록.html', data: page(`${y}학년도 마음 쑥쑥 기록 목록`,
    `<h1>📦 ${esc(y)}학년도 마음 쑥쑥 기록</h1><p class="sub">내보낸 날 ${esc(new Date().toLocaleString('ko-KR'))} · 학생 ${list.length}명 · 글 ${nW}편 · 감정 기록 ${nM}번</p>
<p>학생별 파일은 <b>학생별</b> 폴더에 있어요. 그 학생에게만 돌려주거나 인쇄해 주세요.</p>
<p>⚠️ <b>선생님용_전체백업.json</b>은 설문(친구 이야기)까지 모두 들어 있는 원본이에요. 학생에게 주지 말고 안전한 곳에 보관하세요.</p>
<table><tr><th>이름</th><th>아이디</th><th>글</th><th>감정 기록</th></tr>${list.map((s) => `<tr><td>${esc(s.name)}</td><td>${esc(s.loginId)}</td><td>${s.writings.length}</td><td>${s.moods.length}</td></tr>`).join('')}</table>`) });
  files.push({ name: '선생님용_전체백업.json', data: JSON.stringify({ year: y, exportedAt: new Date().toISOString(), data }, null, 1) });
  return { blob: makeZip(files), fileName: `마음쑥쑥 ${y}학년도 기록.zip`, students: list.length, writings: nW, moods: nM };
}

/** 브라우저에서 파일 내려받기 */
export function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = fileName;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
