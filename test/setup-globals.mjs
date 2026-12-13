/* Node 에서 브라우저 흉내 (flow.test 가 맨 먼저 불러온다) */
import { readFileSync } from 'fs';
import { makeDb } from './rulesim.mjs';
const rules = JSON.parse(readFileSync(process.env.RULES || 'database.rules.json', 'utf8'));
const stores = {};
let dev = 'd0';
globalThis.__dev = (name) => { dev = name; globalThis.__FAKE.current = globalThis.__FAKE.devUser[name] || null; };
globalThis.localStorage = {
  getItem: (k) => ((stores[dev] || {})[k] ?? null),
  setItem: (k, v) => { (stores[dev] = stores[dev] || {})[k] = String(v); },
  removeItem: (k) => { if (stores[dev]) delete stores[dev][k]; }
};
globalThis.location = { href: 'https://x.test/maeumwriting/' };
globalThis.history = { replaceState() {} };
globalThis.window = globalThis;
window.MAEUM_CONFIG = { firebase: { apiKey: 'T', databaseURL: 'https://x' }, recaptchaKey: 'site-key' };
const F = globalThis.__FAKE = { db: makeDb(rules), seq: 0, current: null, devUser: {} };
/* 기기 바꿀 때 로그인 상태도 기기마다 따로 */
const origSet = Object.getOwnPropertyDescriptor(F, 'current');
let cur = null;
Object.defineProperty(F, 'current', { get: () => cur, set: (v) => { cur = v; F.devUser[dev] = v; } });
