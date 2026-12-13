/**
 * Firebase 연결 — 다른 파일은 SDK를 직접 부르지 않고 여기서 꺼내 쓴다. (독립판: GAS 없음)
 *
 * 설정값 고르는 순서: 주소의 ?c=(setup.html 이 만든 우리 반 주소) → 이 기기에 저장된 것(ms_cfg) → docs/config.js 기본값
 * 로그인: 익명 로그인 + 기기 묶기(bind). 누구인지는 DB의 teachers/{uid} · years/{y}/bind/{uid} 로 안다 (CLAUDE.md 2장).
 */
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, signOut, onAuthStateChanged } from 'firebase/auth';
import { getDatabase, ref, get, set, update, remove, push, child, runTransaction } from 'firebase/database';
import { initializeAppCheck, ReCaptchaEnterpriseProvider, ReCaptchaV3Provider } from 'firebase/app-check';

/* ───── 설정 읽기 ───── */
function b64dec(s) {
  s = String(s).replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  return decodeURIComponent(escape(atob(s)));
}
export function b64enc(str) {
  return btoa(unescape(encodeURIComponent(str))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function readCfg() {
  let cfg = null;
  try {
    const u = new URL(location.href), c = u.searchParams.get('c');
    if (c) {
      cfg = JSON.parse(b64dec(c));
      try { localStorage.setItem('ms_cfg', JSON.stringify(cfg)); } catch (e) {}
      u.searchParams.delete('c');
      history.replaceState(null, '', u.pathname + (u.search || '') + u.hash);
    }
  } catch (e) { cfg = null; }
  if (!cfg) { try { cfg = JSON.parse(localStorage.getItem('ms_cfg') || 'null'); } catch (e) {} }
  if (!cfg) cfg = window.MAEUM_CONFIG || {};
  return cfg;
}
const CFG = readCfg();
export const CONFIG = CFG;
export const CONFIG_OK = !!(CFG.firebase && CFG.firebase.apiKey && CFG.firebase.databaseURL);

export const app = CONFIG_OK ? initializeApp(CFG.firebase) : null;
/* App Check: reCAPTCHA 키가 있을 때만 (AI Logic 보호). 없으면 AI만 안 되고 나머지는 그대로.
   기본은 reCAPTCHA Enterprise(구글 클라우드에서 만든 키). 예전 v3(클래식) 키는 recaptchaType:'v3' 일 때만 — 클래식은 새로 못 만든다 */
export const APPCHECK_ON = !!(app && CFG.recaptchaKey);
if (APPCHECK_ON) {
  const Provider = CFG.recaptchaType === 'v3' ? ReCaptchaV3Provider : ReCaptchaEnterpriseProvider;
  try { initializeAppCheck(app, { provider: new Provider(CFG.recaptchaKey), isTokenAutoRefreshEnabled: true }); } catch (e) { console.warn('App Check', e); }
}
export const auth = app ? getAuth(app) : null;
export const db = app ? getDatabase(app) : null;

export const r = (path) => ref(db, path);
export const fbGet = (path) => get(r(path)).then((s) => s.val());
export const fbSet = (path, v) => set(r(path), v);
export const fbUpdate = (path, v) => update(r(path), v);
export const fbRemove = (path) => remove(r(path));
export const newKey = (path) => push(child(r('/'), path)).key;
export const fbTx = (path, fn) => runTransaction(r(path), fn);

/** 익명으로 들어가 있게 한다 (DB를 읽으려면 auth 가 필요) */
export async function ensureAnon() {
  if (!auth) throw new Error('설정이 없어요.');
  if (auth.currentUser) return auth.currentUser;
  const c = await signInAnonymously(auth);
  return c.user;
}
export const uid = () => (auth && auth.currentUser ? auth.currentUser.uid : '');

/* ───── 기기 묶기 기억 (어느 학년도에 묶였는지는 DB만 보고는 바로 알 수 없어서 기기에 적어 둔다) ───── */
const LS = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } };
export function rememberBind(info) { LS('ms_bind', info ? JSON.stringify(info) : null); }
function boundInfo() { try { return JSON.parse(LS('ms_bind') || 'null'); } catch (e) { return null; } }

/** 로그인한 사람 정보: {role:'student'|'teacher', y, sid} | null — 규칙이 인정하는 묶기만 (h 가 맞는지까지는 규칙이 본다) */
export async function whoAmI() {
  const u = auth && auth.currentUser;
  if (!u) return null;
  const b = boundInfo();
  if (b && b.role === 'teacher') {
    const h = await fbGet('teachers/' + u.uid).catch(() => null);
    if (!h) return null;
    const ok = await fbGet('shareIdx').then(() => true).catch(() => false);   // 선생님만 읽히는 칸 → 비밀번호가 바뀌었으면 false
    return ok ? { uid: u.uid, role: 'teacher', y: null, sid: null } : null;
  }
  if (b && b.role === 'student' && b.y) {
    const bd = await fbGet('years/' + b.y + '/bind/' + u.uid).catch(() => null);
    if (!bd || !bd.sid) return null;
    const ok = await fbGet('years/' + b.y + '/students/' + bd.sid + '/name').then(() => true).catch(() => false);   // 비밀번호가 초기화됐으면 false
    return ok ? { uid: u.uid, role: 'student', y: String(b.y), sid: bd.sid } : null;
  }
  return null;
}

/** 로그아웃: 이 기기 묶기를 지우고 익명 세션도 끝낸다 (같은 아이패드를 다른 학생이 쓰므로) */
export async function logout() {
  const u = auth && auth.currentUser;
  const b = boundInfo();
  if (u && b) {
    try {
      if (b.role === 'teacher') await fbRemove('teachers/' + u.uid);
      else if (b.y) await fbRemove('years/' + b.y + '/bind/' + u.uid);
    } catch (e) {}
  }
  rememberBind(null);
  if (auth) await signOut(auth);
}
export function watchAuth(cb) { return auth ? onAuthStateChanged(auth, cb) : (cb(null), () => {}); }
