/* 시험용 가짜 Firebase SDK (Node) — 데이터는 rulesim 이 들고 있고, 모든 읽기·쓰기가 진짜 규칙(database.rules.json)을 거친다.
   firebase/app · auth · database · app-check · ai 를 이 파일 하나로 바꿔 끼운다 (test/flow.test.mjs). */
const G = globalThis.__FAKE;   // { db: makeDb(...), users: {}, current: {uid}, ai: fn }
export const initializeApp = () => ({});
export const initializeAppCheck = () => ({});
export class ReCaptchaV3Provider { constructor() {} }
export class ReCaptchaEnterpriseProvider { constructor() {} }
export const getAuth = () => ({ get currentUser() { return G.current; } });
export async function signInAnonymously() { G.current = { uid: 'u' + (++G.seq) }; return { user: G.current }; }
export async function signOut() { G.current = null; }
export function onAuthStateChanged(a, cb) { setTimeout(() => cb(G.current), 0); return () => {}; }
const authOf = () => (G.current ? { uid: G.current.uid, token: {} } : null);
export const getDatabase = () => ({});
export const ref = (db, path) => ({ path: String(path || '').replace(/^\/+|\/+$/g, '') });
export const child = (r, p) => ({ path: [r.path, p].filter(Boolean).join('/') });
let seq = 0;
export const push = () => ({ key: 'k' + (++seq).toString().padStart(6, '0') });
export async function get(r) { const v = G.db.get(r.path, authOf()); return { val: () => v, exists: () => v != null }; }
export async function set(r, v) { G.db.write([[r.path, v]], authOf()); }
export async function remove(r) { G.db.write([[r.path, null]], authOf()); }
export async function update(r, obj) { G.db.write(Object.keys(obj).map((k) => [[r.path, k].filter(Boolean).join('/'), obj[k]]), authOf()); }
export async function runTransaction(r, fn) {
  const cur = G.db.get(r.path, authOf());
  const nv = fn(cur);
  if (nv === undefined) return { committed: false, snapshot: { val: () => cur } };
  G.db.write([[r.path, nv]], authOf());
  return { committed: true, snapshot: { val: () => nv } };
}
/* AI */
export class GoogleAIBackend {}
export const getAI = () => ({});
export const getGenerativeModel = () => ({ generateContent: async (prompt) => { G.aiCalls = (G.aiCalls || 0) + 1; const out = await G.ai(prompt); return { response: { text: () => JSON.stringify(out) } }; } });
