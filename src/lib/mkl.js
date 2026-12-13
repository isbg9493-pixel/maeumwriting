/**
 * 💰 MKL 학급 은행 연결 (MKL WORLD 허브 = 우리반 체크보드 classcheck) — wonri-engine PLAN §5·§6, M5
 *
 * 하는 일
 *  - 선생님이 정한 연결 코드(years/{y}/config/mklHub)가 있으면, 엔진의 v1/bank-client.js 를 불러 체크보드를 '두 번째 앱'으로 연다.
 *  - 학생은 기기마다 한 번 "체크보드 이름 + 체크보드 비밀번호"로 연결한다(bind). 어떤 체크보드 번호와 연결했는지는
 *    years/{y}/mkl/{sid} = {hub:'s07'} 에 남겨 둔다 → 다른 기기에서도 같은 번호로만 연결되게.
 *  - 감정·어휘·독해·글 제출이 끝나면 award()로 app 'writing' 에 적립(하루 상한·중복은 허브 규칙이 막음).
 *  - 마음 쑥쑥 로그인과 체크보드 로그인은 서로 다른 프로젝트라 섞이지 않는다. 실패해도 마음 쑥쑥은 그대로 동작한다.
 */
import { fbGet, fbSet } from './firebase.js';
import { savePinKey } from './server.js';
import { MKL_REWARDS } from './constants.js';

// 엔진 bank-client 판 번호 — 주소에 붙여 아이패드가 예전 파일(캐시)을 쓰지 않게 한다. 엔진의 bank-client 를 고치면 함께 올린다
const BANK_CLIENT_V = '1.7';   // 1.7: 💭 감정 출석 postMood
const ENGINE = [new URL('../wonri-engine/v1/', location.href).href, 'https://isbg9493-pixel.github.io/wonri-engine/v1/'];
// esbuild 가 묶지 않도록 브라우저의 import() 를 그대로 쓴다
const dynImport = new Function('u', 'return import(u)');

const M = { lib: null, hub: null, y: null, sid: null, code: '', link: '', status: 'off', subs: new Set() };
const emit = () => M.subs.forEach((f) => { try { f(snapshot()); } catch (e) {} });
const LS = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } };

export function snapshot() {
  const h = M.hub;
  return { status: M.status, link: M.link, balance: h && h.sid ? h.balance() : 0, today: h && h.sid ? h.today('writing') : 0, cap: h && h.sid ? h.cap('writing') : 0 };
}
export function onMkl(fn) { M.subs.add(fn); fn(snapshot()); return () => M.subs.delete(fn); }

async function loadLib() {
  if (M.lib) return M.lib;
  let last;
  for (const b of ENGINE) { try { M.lib = await dynImport(b + 'bank-client.js?v=' + BANK_CLIENT_V); return M.lib; } catch (e) { last = e; } }
  throw last || new Error('ENGINE');
}

/** 학생 로그인 뒤 한 번. → status: 'off'(연결 코드 없음) | 'need'(이 기기 연결 필요) | 'ok' | 'error' */
export async function initMkl({ y, sid }) {
  M.y = y; M.sid = sid; M.status = 'off'; M.link = '';
  try {
    const cfg = (await fbGet('years/' + y + '/config')) || {};
    M.code = cfg.mklHub || '';
    if (!M.code) { emit(); return M.status; }
    const lib = await loadLib();
    M.hub = await lib.connectHub(M.code);
    M.link = ((await fbGet('years/' + y + '/mkl/' + sid)) || {}).hub || LS('mkl_link_' + y + '_' + sid) || '';
    const cur = await M.hub.resume();
    // 이 계정이 연결했던 체크보드 번호와 이 기기의 체크보드 로그인이 같을 때만 바로 적립 (같은 기기를 여러 명이 써도 안전)
    if (cur && M.link && cur === M.link) {
      await M.hub.start(cur); M.hub.onChange(emit); M.status = 'ok';
      syncTodayMood();   // 연결 전에 기록한 오늘 마음도 체크보드 출석부로
    } else M.status = 'need';
  } catch (e) {
    console.warn('[mkl] 연결 실패', e);
    M.status = 'error';
  }
  emit();
  return M.status;
}

async function saveLink(hubSid) {
  M.link = hubSid;
  LS('mkl_link_' + M.y + '_' + M.sid, hubSid);
  await fbSet('years/' + M.y + '/mkl/' + M.sid, { hub: hubSid }).catch((e) => console.warn('[mkl] 연결 기록 저장 실패', e));
}

/** 연결 화면용: 체크보드 명단 + 이미 정한 연결 번호 */
export async function hubRoster() { return M.hub ? M.hub.roster() : []; }
/** 이 기기에 이미 로그인된 체크보드 번호(연결 화면에서 미리 골라 두기용) */
export async function hubDeviceSid() { return M.hub ? M.hub.resume() : null; }
export async function hubHasPin(hubSid) { return M.hub ? M.hub.hasPin(hubSid) : false; }
export const isEasyPin = (v) => (M.lib ? M.lib.isEasyPin(v) : false);

/** 체크보드 비밀번호로 이 기기 연결. create=true 면 처음 비밀번호 정하기 → {ok, msg} */
export async function linkHub(hubSid, pin, create) {
  if (!M.hub) return { ok: false, msg: '체크보드에 연결하지 못했어요.' };
  if (M.link && M.link !== hubSid) return { ok: false, msg: '이 계정은 다른 체크보드 이름과 연결돼 있어요. 선생님께 말씀드려요.' };
  const r = create ? await M.hub.createPin(hubSid, pin) : await M.hub.login(hubSid, pin);
  if (r !== true) return { ok: false, msg: create ? '이미 비밀번호가 정해져 있어요. 비밀번호를 넣어 주세요.' : '비밀번호가 달라요.' };
  await saveLink(hubSid);
  savePinKey(M.y, M.sid, hubSid, pin).catch((e) => console.warn('[mkl] 4자리 로그인 열쇠 저장 실패', e));   // 독립판: 다음부터 4자리로 로그인
  await M.hub.start(hubSid); M.hub.onChange(emit); M.status = 'ok'; emit();
  syncTodayMood();
  return { ok: true };
}

/** 적립: kind = mood|vocab|reading|writing, key = 그날 활동 구분(날짜·글 종류) → 보여 줄 한 줄('' 이면 조용히) */
export async function award(kind, key, why) {
  if (M.status !== 'ok' || !M.hub) return '';
  const amt = MKL_REWARDS[kind] || 0;
  if (!amt) return '';
  const r = await M.hub.earn('writing', amt, ('🌱 ' + why).slice(0, 40), 'writing:' + kind + ':' + key, { perDay: true });
  emit();
  if (r.reason === 'ok') return `💰 MKL +${r.got}`;
  if (r.reason === 'cap') return '오늘 마음 쑥쑥 MKL은 다 모았어요 💰';
  if (r.reason === 'denied') return 'MKL 저장이 안 됐어요. 선생님께 말씀드려요.';
  return '';
}

/**
 * 💭 감정 출석 → 체크보드 출석부 (엔진 v1.7 postMood, 2026-12-13)
 *  오늘 마음(계열·감정·강도·이유)을 체크보드 mood/{날짜}/{체크보드 번호} 에 적는다. 체크보드 선생님 화면에서만 보인다(학생은 못 읽음).
 *  체크보드와 연결 안 된 학생·규칙이 옛것이면 조용히 넘어간다(마음 쑥쑥 기록은 그대로).
 */
export async function postMood(p) {
  if (M.status !== 'ok' || !M.hub || typeof M.hub.postMood !== 'function' || !p || !p.category) return false;
  return M.hub.postMood(p.date, { c: p.category, e: p.emotion, i: p.intensity, r: p.reason }).catch(() => false);
}
/** 연결된 순간: 오늘 이미 기록한 마음이 있으면 한 번 보낸다(기록한 뒤에 연결한 학생) */
async function syncTodayMood() {
  try {
    const d = new Date(), day = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const m = await fbGet('years/' + M.y + '/moods/' + day + '/' + M.sid);
    if (m && m.category) await postMood({ date: day, category: m.category, emotion: m.emotion, intensity: m.intensity, reason: m.reason });
  } catch (e) { /* 조용히 */ }
}

/* ───── 🔢 체크보드 비밀번호로 로그인 (로그인 화면에서, 마음 쑥쑥 로그인 전) ───── */
/** 체크보드를 열고 명단 + 이 기기가 이미 로그인된 체크보드 번호 */
export async function hubForLogin(code) {
  const lib = await loadLib();
  M.code = code;
  M.hub = await lib.connectHub(code);
  const [roster, dev] = await Promise.all([M.hub.roster(), M.hub.resume().catch(() => null)]);
  return { roster, dev };
}
/** 체크보드 비밀번호 확인 → {ok, idToken} | {ok:false, msg}. 맞으면 이 기기가 그 번호로 체크보드에 로그인(bind)된다 */
export async function hubLoginProof(hubSid, pin) {
  if (!M.hub) return { ok: false, msg: '체크보드에 연결하지 못했어요.' };
  if (!(await M.hub.hasPin(hubSid))) return { ok: false, msg: '아직 체크보드 비밀번호가 없어요. 체크보드에서 먼저 정해 주세요.' };
  if ((await M.hub.login(hubSid, pin)) !== true) return { ok: false, msg: '비밀번호가 달라요.' };
  if (typeof M.hub.idToken !== 'function') return { ok: false, msg: '체크보드 연결 도구가 옛것이에요. 잠시 뒤 다시 해 주세요.' };
  return { ok: true, idToken: await M.hub.idToken() };
}

/** 로그아웃: 체크보드 연결은 기기에 남겨 둔다(다음에 바로 적립). 기기를 넘겨줄 때는 unlinkDevice() */
export function stopMkl() { if (M.hub) M.hub.stop(); M.status = 'off'; M.sid = null; emit(); }
export async function unlinkDevice() { if (M.hub) await M.hub.logout(); M.status = M.code ? 'need' : 'off'; emit(); }

/** 선생님: 연결 코드 시험 → '명단 n명 · …' 또는 '❌ …' */
export async function testHubCode(code) {
  try {
    const lib = await loadLib();
    if (!lib.configFromCode(code)) return '❌ 연결 코드 모양이 달라요 (apiKey.projectId.region)';
    const h = await lib.connectHub(code, { name: 'mkl-hub-teacher' });
    const [name, list] = await Promise.all([h.className().catch(() => ''), h.roster()]);
    await h.start('_none'); const app = h.apps && h.apps.writing; h.stop();
    const capTxt = app ? (app.on ? `마음 쑥쑥 MKL 하루 ${app.cap}` : '⚠️ 체크보드에서 마음 쑥쑥 적립이 꺼져 있어요') : '⚠️ 체크보드 💰 MKL 메뉴를 한 번 열어 주세요';
    return `${name || '체크보드'} · 명단 ${list.length}명 · ${capTxt}`;
  } catch (e) {
    return '❌ 체크보드에 연결하지 못했어요 (코드·인터넷, wonri-engine 저장소 Pages 확인)';
  }
}
