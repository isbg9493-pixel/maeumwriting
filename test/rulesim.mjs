/**
 * 작은 Realtime Database 보안 규칙 흉내 (에뮬레이터를 받을 수 없는 곳에서 규칙을 시험하려고)
 * - .read/.write: 그 자리나 윗자리 규칙 중 하나라도 true 면 허용 (아랫자리 규칙은 윗자리를 열지 못함)
 * - .validate: 바뀐 자리와 그 윗자리·아랫자리(새 값이 있는 곳)를 모두 통과해야 함
 * - 여러 자리 update: 자리마다 따로 판단, 하나라도 거절이면 전체 거절
 * 지원하는 식: root/data/newData 의 child·val·exists·isString·isNumber·isBoolean·hasChildren·hasChild·parent, auth, now, $변수, 문자열 .matches
 */
const clone = (v) => (v == null ? null : JSON.parse(JSON.stringify(v)));
const split = (p) => String(p || '').split('/').filter(Boolean);
function getAt(tree, parts) { let t = tree; for (const k of parts) { if (t == null || typeof t !== 'object') return null; t = t[k]; } return t == null ? null : t; }
function prune(v) {
  if (v == null || typeof v !== 'object') return v;
  if (Array.isArray(v)) { const a = v.map(prune); return a.some((x) => x != null) ? a : null; }   // RTDB 도 0..n 키는 배열로 돌려준다
  const o = {}; let n = 0;
  for (const k of Object.keys(v)) { const c = prune(v[k]); if (c != null) { o[k] = c; n++; } }
  return n ? o : null;
}
function setAt(tree, parts, val) {
  if (!parts.length) return clone(val);
  const t = tree && typeof tree === 'object' ? clone(tree) : {};
  let cur = t;
  for (let i = 0; i < parts.length - 1; i++) { if (cur[parts[i]] == null || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {}; cur = cur[parts[i]]; }
  cur[parts[parts.length - 1]] = clone(val);
  return prune(t);
}
class Snap {
  constructor(tree, parts) { this.t = tree; this.p = parts; }
  _v() { return getAt(this.t, this.p); }
  child(path) { return new Snap(this.t, this.p.concat(split(path))); }
  parent() { return new Snap(this.t, this.p.slice(0, -1)); }
  val() { const v = this._v(); return v; }
  exists() { return this._v() != null; }
  isString() { return typeof this._v() === 'string'; }
  isNumber() { return typeof this._v() === 'number'; }
  isBoolean() { return typeof this._v() === 'boolean'; }
  hasChildren(list) { const v = this._v(); if (!v || typeof v !== 'object') return false; return (list || Object.keys(v)).every((k) => v[k] != null) && (list ? true : Object.keys(v).length > 0); }
  hasChild(k) { return this.child(k).exists(); }
}
/* 규칙 글 → 함수 (=== 그대로, 문자열 matches 는 String.prototype 에 붙임) */
if (!String.prototype.beginsWith) Object.defineProperty(String.prototype, 'beginsWith', { value: function (x) { return this.startsWith(x); } });
if (!String.prototype.matches) Object.defineProperty(String.prototype, 'matches', { value: function (re) { return re.test(this); } });
const cache = new Map();
function compile(expr, vars) {
  const key = expr + '|' + vars.join(',');
  if (!cache.has(key)) cache.set(key, new Function('root', 'data', 'newData', 'auth', 'now', ...vars, '"use strict"; return (' + expr + ');'));
  return cache.get(key);
}
function evalRule(expr, ctx, vars) {
  if (expr === true || expr === false) return expr;
  const names = Object.keys(vars);
  try { return compile(String(expr), names)(ctx.root, ctx.data, ctx.newData, ctx.auth, Date.now(), ...names.map((n) => vars[n])) === true; }
  catch (e) { return false; }   // 규칙 식 오류 = 거절 (Firebase 와 같음)
}
/* 경로에 맞는 규칙 노드들 (뿌리부터) */
function ruleChain(rules, parts) {
  const out = [{ node: rules, vars: {}, depth: 0 }];
  let node = rules, vars = {};
  for (let i = 0; i < parts.length; i++) {
    if (!node) break;
    const k = parts[i];
    let next = node[k];
    if (next === undefined) { const w = Object.keys(node).find((x) => x[0] === '$'); if (w) { next = node[w]; vars = Object.assign({}, vars, { [w]: k }); } }
    node = next; if (!node) break;
    out.push({ node, vars, depth: i + 1 });
  }
  return out;
}
export function makeDb(rulesJson) {
  const rules = rulesJson.rules;
  let tree = null;
  const api = {
    dump: () => clone(tree),
    load: (t) => { tree = clone(t); },
    canRead(path, auth) {
      const parts = split(path);
      const ctx = { root: new Snap(tree, []), auth, newData: null };
      for (const { node, vars, depth } of ruleChain(rules, parts)) {
        if (node['.read'] !== undefined && evalRule(node['.read'], Object.assign({}, ctx, { data: new Snap(tree, parts.slice(0, depth)) }), vars)) return true;
      }
      return false;
    },
    get(path, auth) { if (!api.canRead(path, auth)) throw new Error('PERMISSION_DENIED: read ' + path); return clone(getAt(tree, split(path))); },
    /* writes: [[path, value], …] 한꺼번에 (update) */
    write(writes, auth) {
      let next = tree;
      for (const [p, v] of writes) next = setAt(next, split(p), v);
      for (const [p] of writes) {
        const parts = split(p);
        const chain = ruleChain(rules, parts);
        let ok = false;
        for (const { node, vars, depth } of chain) {
          if (node['.write'] === undefined) continue;
          const sub = parts.slice(0, depth);
          if (evalRule(node['.write'], { root: new Snap(tree, []), data: new Snap(tree, sub), newData: new Snap(next, sub), auth }, vars)) { ok = true; break; }
        }
        if (!ok) throw new Error('PERMISSION_DENIED: write ' + p);
        /* validate: 윗자리 + 이 자리 아래 새 값 전체 */
        const check = (node, vars, sub) => {
          if (getAt(next, sub) == null) return;
          if (node['.validate'] !== undefined && !evalRule(node['.validate'], { root: new Snap(tree, []), data: new Snap(tree, sub), newData: new Snap(next, sub), auth }, vars)) throw new Error('PERMISSION_DENIED: validate ' + sub.join('/'));
        };
        chain.forEach(({ node, vars, depth }) => check(node, vars, parts.slice(0, depth)));
        const last = chain[chain.length - 1];
        if (last.depth === parts.length) {
          const walk = (node, vars, sub) => {
            const v = getAt(next, sub);
            if (!v || typeof v !== 'object') return;
            for (const k of Object.keys(v)) {
              let cn = node[k], cv = vars;
              if (cn === undefined) { const w = Object.keys(node).find((x) => x[0] === '$'); if (w) { cn = node[w]; cv = Object.assign({}, vars, { [w]: k }); } }
              if (!cn) continue;
              check(cn, cv, sub.concat(k)); walk(cn, cv, sub.concat(k));
            }
          };
          walk(last.node, last.vars, parts);
        }
      }
      tree = next;
    }
  };
  return api;
}
