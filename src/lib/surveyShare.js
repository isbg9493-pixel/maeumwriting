/**
 * 학급살이 분석 '열람 링크' (2026-12-12) — 상담 때 선생님이 화면으로 보여 주는 읽기 전용 자료.
 *
 * 누가 누구를 골랐는지가 실명으로 든 자료라, 링크가 새어도 덜 위험하게 두 겹으로 나눈다:
 *   ① share/{id}/box/{열람 코드}  '이름 가린 자료'(safe)를 **암호문으로** 저장. 코드가 '주소'라서 코드를 모르면 암호문도 못 받고(목록 읽기 불가),
 *                        기한(meta/exp)이 지나면 규칙이 막는다. 열쇠 = 열람 코드 + 링크 끝의 비밀 글자(# 뒤, 서버로 안 감).
 *                        safe 에는 '고른 친구가 누구인지'가 **아예 없다**(받은 수·까닭 글·자기평가만).
 *   ② shareNames/{id}   '이름까지 든 원본'(full) + 링크·코드 기록. **선생님만** 읽는다 → 열람 화면에서 선생님 비밀번호를 넣어야 이름이 보임.
 * AI·GAS 로 응답을 보내지 않는다(이름 보기의 비밀번호 확인만 기존 로그인 그대로).
 */
import { NONE, hasKinds, kindGroup, KINDS } from './surveyTemplate.js';
import { Q } from './surveyAnalysis.js';

const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (buf) => { let s = ''; const a = new Uint8Array(buf); for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = (s) => { const t = atob(String(s).replace(/-/g, '+').replace(/_/g, '/')); const a = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) a[i] = t.charCodeAt(i); return a; };
export const randomId = (n) => b64(crypto.getRandomValues(new Uint8Array(n)));
export const randomCode = () => { const a = crypto.getRandomValues(new Uint32Array(1))[0] % 1000000; return String(a).padStart(6, '0'); };

async function keyOf(code, secret, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(String(code).trim() + '.' + secret), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
/** obj → {ct, iv, salt} (AES-GCM) */
export async function seal(obj, code, secret) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyOf(code, secret, salt), enc.encode(JSON.stringify(obj)));
  return { ct: b64(ct), iv: b64(iv), salt: b64(salt) };
}
/** 코드가 틀리면 예외 */
export async function unseal(box, code, secret) {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, await keyOf(code, secret, unb64(box.salt)), unb64(box.ct));
  return JSON.parse(dec.decode(pt));
}

/* 까닭 글이 달린 고르기 문항과 그 이름표 (2-4 는 둘로 가름) */
export const SECTIONS = [
  { key: 'respect', q: 'q1_1', label: '1-1 친절하고 존중해 주는 친구', tone: 'good' },
  { key: 'better', q: 'q2_1', label: '2-1 말과 행동이 좋아진 친구', tone: 'good' },
  { key: 'wish', q: 'q2_4', kg: 'want', label: '2-4 아직 어색하지만 친해지고 싶은 친구', tone: 'bond' },
  { key: 'unc', q: 'q2_4', kg: 'unc', label: '2-4 지금 사이가 어색하거나 불편한 친구', tone: 'care' },
  { key: 'hard', q: 'q3_1', label: '3-1 힘들게 하는 말과 행동', tone: 'hard' },
  { key: 'care', q: 'q4_1', label: '4-1 도움·관심이 필요한 친구', tone: 'care' },
  { key: 'upset', q: 'q6_1', label: '6-1 속상한 마음이 남은 친구', tone: 'hard' }
];
const avg = (arr) => { const v = (arr || []).map(Number).filter((x) => x > 0); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; };
/** 순서를 섞는다(명단 순서로 누가 썼는지 짐작하지 못하게). 같은 자료면 늘 같은 순서 */
function shuffled(list, seed) {
  let h = 2166136261; for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  const rnd = () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; };
  const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a;
}
/** 한 달 응답에서 '그 학생이 받은 것': {sid: {section: [{by, text, kind, multi}]}} — by(고른 친구)는 full 에만 남긴다 */
export function receivedOf(sv, res, idSet) {
  const items = ((sv && sv.blocks) || []).flatMap((b) => b.items), out = {};
  Object.keys(res || {}).forEach((r) => {
    if (!idSet[r]) return;
    SECTIONS.forEach((sec) => {
      const it = items.find((x) => x.id === sec.q); if (!it) return;
      const txt = items.find((x) => x.of === sec.q);
      const picked = ((res[r][sec.q] || []).filter((id) => id !== NONE && id !== r && idSet[id]));
      picked.forEach((to) => {
        const k = hasKinds(it) ? ((res[r][sec.q + 'k'] || {})[to] || '') : '';
        if (sec.kg && kindGroup(k) !== sec.kg) return;
        const own = (res[r][sec.q + 'r'] || {})[to];
        const text = String(own || (txt ? res[r][txt.id] : '') || '').trim();
        ((out[to] = out[to] || {})[sec.key] = out[to][sec.key] || []).push({ by: r, text, kind: KINDS[k] ? KINDS[k].short : '', multi: !own && picked.length > 1 });   // multi = 여러 친구를 함께 고르며 쓴 글(다른 친구 얘기가 섞였을 수 있음)
      });
    });
  });
  return out;
}

/**
 * 열람 자료 만들기.
 * @returns {safe, full}  safe = 이름 가린 자료(암호문으로 공개 저장) · full = 고른 친구 이름까지(선생님만)
 */
export function buildShare({ surveys, month, months, allRes, students, yearLabel }) {
  const ids = students.map((s) => s.id), idSet = {}; ids.forEach((i) => { idSet[i] = 1; });
  const sv = surveys[month], res = allRes[month] || {};
  const recv = receivedOf(sv, res, idSet);
  /* 달마다: 받은 수(이름 없음)·같이 논 친구로 골린 수·자기평가 */
  const trend = months.map((m) => {
    const rr = allRes[m] || {}, rc = receivedOf(surveys[m], rr, idSet), cnt = {}, self = {}, playIn = {};
    ids.forEach((i) => { cnt[i] = {}; SECTIONS.forEach((s) => { cnt[i][s.key] = ((rc[i] || {})[s.key] || []).length; }); if (rr[i]) self[i] = (rr[i].self || []).map(Number); });
    Object.keys(rr).forEach((r) => { if (idSet[r]) (rr[r][Q.play] || []).forEach((to) => { if (to !== NONE && to !== r && idSet[to]) playIn[to] = (playIn[to] || 0) + 1; }); });
    return { m, cnt, self, playIn, n: Object.keys(rr).filter((i) => idSet[i]).length };
  });
  const anon = {}, named = {};
  ids.forEach((i) => {
    anon[i] = {}; named[i] = {};
    SECTIONS.forEach((s) => {
      const list = (recv[i] || {})[s.key] || [];
      anon[i][s.key] = shuffled(list.filter((x) => x.text), month + i + s.key).map((x) => ({ text: x.text, multi: x.multi }));   // 누가 썼는지 없음, 순서도 섞음
      named[i][s.key] = list;
    });
  });
  const pm = months[months.indexOf(month) - 1] || '';
  return {
    safe: { v: 1, month, months, yearLabel: yearLabel || '', made: Date.now(), students: students.map((s) => ({ id: s.id, name: s.name })), selfQ: (sv && sv.self) || [], answered: ids.filter((i) => res[i]), trend, recv: anon },
    full: { recv: named, sv, res, prev: pm ? allRes[pm] || null : null, prevMonth: pm }
  };
}
export const avgOf = avg;
