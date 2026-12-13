// 시험용 가짜 Firebase SDK. 데이터는 시험 프로그램(Python)이 들고 있고 window.__db(...)로 주고받는다.
// 빌드할 때 firebase/app, firebase/auth, firebase/database 대신 이 파일을 끼운다(test/build-test.sh).
const call = (...a) => window.__db(...a);
let user = null; const watchers = [];
function claimsOf(token) { try { return JSON.parse(token); } catch (e) { return null; } }
function makeUser(c) {
  return { uid: c.uid, getIdTokenResult: async () => ({ claims: c }), getIdToken: async () => JSON.stringify(c) };
}
try { const saved = sessionStorage.getItem('fake_user'); if (saved) user = makeUser(JSON.parse(saved)); } catch (e) {}
export const initializeApp = () => ({});
export const getAuth = () => ({ get currentUser() { return user; } });
export function onAuthStateChanged(auth, cb) { setTimeout(() => cb(user), 0); watchers.push(cb); return () => {}; }
export async function signInWithCustomToken(auth, token) {
  const c = claimsOf(token); if (!c) throw new Error('bad token');
  user = makeUser(c); sessionStorage.setItem('fake_user', JSON.stringify(c)); return { user };
}
export async function signOut() { user = null; sessionStorage.removeItem('fake_user'); }
export const getDatabase = () => ({});
export const ref = (db, path) => ({ path: String(path || '').replace(/^\/+/, '') });
export const child = (r, path) => ({ path: (r.path ? r.path + '/' : '') + path });
let seq = 0;
export const push = (r) => ({ key: 'k' + Date.now().toString(36) + (++seq) });
const who = () => (user ? JSON.stringify(user ? { role: (user.__c || {}).role } : null) : '');
export const get = async (r) => { const v = await call('get', r.path, user ? user.uid : ''); return { val: () => v, exists: () => v != null }; };
export const set = (r, v) => call('set', r.path, v, user ? user.uid : '');
export const update = (r, v) => call('update', r.path, v, user ? user.uid : '');
export const remove = (r) => call('set', r.path, null, user ? user.uid : '');
