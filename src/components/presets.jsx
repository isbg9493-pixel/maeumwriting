/* 🆕 자주 쓰는 댓글 단추 (2026-12-11)
 * 왜: 글·감정 댓글을 매번 처음부터 치기 부담스럽다 → 선생님이 직접 등록한 문구를 눌러 넣고 이어서 쓴다.
 * 저장: shared/commentPresets/{mood|writing} = [글, …] (모든 학년도 공용, 선생님만 씀). AI가 만든 문구가 아니라 선생님 말만 담는다. */
import { useState, useEffect } from 'react';
import { runAction } from '../lib/api.js';

let cache = null, waiters = [];
const load = () => {
  if (cache) return Promise.resolve(cache);
  return new Promise((ok) => {
    waiters.push(ok);
    if (waiters.length > 1) return;
    runAction('getCommentPresets').catch(() => ({})).then((p) => { cache = p || {}; waiters.forEach((w) => w(cache)); waiters = []; });
  });
};

export function PresetChips({ kind, text, onPick }) {
  const [list, setList] = useState((cache && cache[kind]) || []);
  const [edit, setEdit] = useState(false);
  useEffect(() => { let on = true; load().then((p) => { if (on) setList(p[kind] || []); }); return () => { on = false; }; }, [kind]);
  const save = (next) => { cache = Object.assign({}, cache, { [kind]: next }); setList(next); runAction('saveCommentPresets', { kind, list: next }).catch(() => {}); };
  const t = String(text || '').trim();
  const canAdd = t.length > 0 && t.length <= 200 && list.indexOf(t) < 0 && list.length < 12;
  return (
    <div className="flex flex-wrap items-center gap-1.5" data-presets={kind}>
      {list.map((p, i) => (
        <span key={i} className="inline-flex items-center">
          <button type="button" onClick={() => onPick(p)} title={p} className="text-xs font-bold px-2.5 py-1 rounded-full border border-indigo-200 text-indigo-600 bg-white hover:bg-indigo-50 max-w-[14rem] truncate">{p}</button>
          {edit && <button type="button" aria-label="단추 지우기" onClick={() => save(list.filter((_, j) => j !== i))} className="ml-0.5 text-xs text-red-400 font-bold px-1">✕</button>}
        </span>
      ))}
      {canAdd && <button type="button" data-preset-add onClick={() => save(list.concat([t]))} className="text-xs font-bold px-2.5 py-1 rounded-full border border-dashed border-gray-300 text-gray-500 hover:bg-gray-50">＋ 지금 쓴 글을 단추로</button>}
      {list.length > 0 && <button type="button" onClick={() => setEdit(!edit)} className="text-[11px] font-bold text-gray-400 hover:underline">{edit ? '정리 끝' : '단추 정리'}</button>}
      {!list.length && !canAdd && <span className="text-[11px] text-gray-400">자주 쓰는 말을 적고 '단추로'를 누르면 다음부터 눌러서 넣을 수 있어요.</span>}
    </div>
  );
}
