/* 글쓰기 도움 도구 (2026-12 개편): 모범 문단 엿보기, 문단 편집기, 문장 점검 표시, AI 문장 질문 */
import { useState, useRef, useLayoutEffect } from 'react';
import { ROLE_STYLE, SENTENCE_GOAL } from '../lib/scaffold.js';
import { checkParagraph, countSentences } from '../lib/sentence.js';
import { markChanges } from '../lib/diff.js';

/** 막히면 보기: 다른 주제로 쓴 모범 글. 문장마다 역할(중심·뒷받침·이어주는 말)을 색칠해서 짜임만 보여 준다 */
export function ModelPeek({ model, focus }) {
  const [open, setOpen] = useState(false);
  if (!model) return null;
  return (
    <div className="rounded-2xl border-2 border-dashed border-gray-200 bg-white">
      <button type="button" onClick={() => setOpen(!open)} className="w-full text-left px-4 py-3 font-bold text-sm text-gray-500 flex justify-between items-center">
        <span>🧭 막히면 보기: 다른 주제로 쓴 글의 짜임</span><span>{open ? '접기 ▲' : '펼치기 ▾'}</span>
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-3 animate-fade-in">
          <p className="text-xs text-gray-500">주제는 <b>"{model.topic}"</b>이야. 내용은 따라 쓰지 말고, <b>문장들이 어떤 순서로 짜였는지</b>만 살펴봐.</p>
          <div className="flex flex-wrap gap-2 text-xs font-bold">
            {Object.keys(ROLE_STYLE).map((r) => <span key={r} className={`px-2 py-0.5 rounded ${ROLE_STYLE[r].cls}`}>{ROLE_STYLE[r].label}</span>)}
          </div>
          {model.paragraphs.map((p, i) => (
            <p key={i} className={`text-sm leading-8 p-3 rounded-xl ${focus === i ? 'bg-gray-50 ring-2 ring-gray-200' : ''}`}>
              <span className="text-xs font-bold text-gray-400 mr-2">{i + 1}문단</span>
              {p.map((s, j) => <span key={j}><span className={`px-0.5 rounded ${ROLE_STYLE[s.r].cls}`}>{s.t}</span>{s.r === 'link' ? '' : ' '}</span>)}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

/** 문장 점검 말풍선 (안내만) */
export function SentenceHints({ text, goal }) {
  const hints = checkParagraph(text, { goal });
  if (!hints.length) return null;
  return (
    <ul className="mt-2 space-y-1">
      {hints.map((h, i) => <li key={i} className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">💡 {h.msg}</li>)}
    </ul>
  );
}

/** 문장 수 배지 */
export function SentenceCount({ text, goal }) {
  const g = goal || SENTENCE_GOAL, n = countSentences(text), ok = n >= g;
  return <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${ok ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>문장 {n} / {g}{ok ? ' ✓' : ''}</span>;
}

/** 문단 편집기: 생각 질문 + 중심 문장 안내 + 앞 문단 끝 문장 + 이어주는 말 보관함 + 문장 수·점검 */
export function ParagraphEditor({ index, section, value, onChange, note, prevLast, connectors, th, active, onFocus }) {
  const ta = useRef(null);
  const pending = useRef(null);   // 이어주는 말을 넣은 뒤 커서를 둘 자리
  useLayoutEffect(() => {
    if (pending.current != null && ta.current) { const pos = pending.current; pending.current = null; ta.current.focus(); ta.current.setSelectionRange(pos, pos); }
  }, [value]);
  const insert = (phrase) => {
    const el = ta.current, v = value || '';
    if (!el) return onChange((phrase + ' ' + v).trim());
    const at = el.selectionStart != null && document.activeElement === el ? el.selectionStart : 0;
    const before = v.slice(0, at), after = v.slice(at);
    const add = (before && !/\s$/.test(before) ? ' ' : '') + phrase + ' ';
    pending.current = (before + add).length;
    onChange(before + add + after.replace(/^\s+/, ''));
  };
  return (
    <div className={`rounded-2xl p-4 transition-colors ${active ? 'bg-white ring-2 ring-gray-200 shadow-sm' : 'bg-white/60'}`}>
      <div className="flex items-center justify-between gap-2 mb-2">
        <p className="font-bold text-gray-800">{index + 1}문단 · {section.label}</p>
        <SentenceCount text={value} />
      </div>
      {note && <p className="text-xs font-bold text-gray-400 mb-2">📝 내가 꺼낸 생각: {note}</p>}
      {prevLast && (
        <div className="mb-2 text-sm text-gray-500 bg-gray-50 rounded-lg px-3 py-2">
          <span className="text-xs font-bold text-gray-400 mr-1">앞 문단 끝 →</span>"{prevLast}"
          {connectors && connectors.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-2">
              <span className="text-xs font-bold text-gray-400 self-center">이어서 시작해 볼까?</span>
              {connectors.map((c) => <button key={c} type="button" onClick={() => insert(c)} className="text-xs font-bold px-2.5 py-1 rounded-full border-2 border-green-200 text-green-700 bg-white hover:bg-green-50">{c}</button>)}
            </div>
          )}
        </div>
      )}
      <p className="text-sm font-bold text-gray-700 mb-1">🎯 {section.core}</p>
      {active && (
        <ul className="mb-2 text-sm text-gray-600 space-y-0.5 pl-1">
          {section.questions.map((q) => <li key={q}>• {q}</li>)}
        </ul>
      )}
      <textarea
        ref={ta}
        value={value || ''}
        onFocus={onFocus}
        onChange={(e) => onChange(e.target.value)}
        placeholder="질문에 답하듯 내 이야기로 써 봐. 문장마다 마침표(.)를 찍어 줘."
        className={`w-full p-4 rounded-xl border-2 ${th.border} focus:outline-none ${th.ringActive} focus:ring-4 focus:ring-opacity-30 resize-y min-h-[9.5rem] paper`}
      />
      <SentenceHints text={value} />
    </div>
  );
}

/** AI가 고른 내 문장 + 생각 질문 (대신 고쳐 주지 않음) */
export function SentenceTip({ tip }) {
  if (!tip || !tip.quote) return null;
  return (
    <div className="p-3 rounded-xl bg-yellow-50 border border-yellow-200">
      <p className="text-xs font-bold text-yellow-800 mb-1">✏️ 이 문장을 다듬어 볼까?</p>
      <p className="text-sm text-gray-800 bg-white rounded-lg px-2 py-1 mb-1">"{tip.quote}"</p>
      <p className="text-sm text-gray-700">{tip.question}</p>
    </div>
  );
}

/** 🆕 글똥누기 도움: 선생님이 고른 주제의 생각 질문 + (막히면) 시작 도움·낱말 */
export function GeulttongHelp({ settings, onStart }) {
  const [open, setOpen] = useState(false);
  const qs = (settings && settings.questions) || [], st = (settings && settings.starters) || [], ws = (settings && settings.words) || [];
  if (!qs.length && !st.length && !ws.length) return null;
  return (
    <div className="mt-3 space-y-2">
      {qs.length > 0 && (
        <div>
          <p className="text-xs font-bold text-yellow-800 mb-1">🤔 생각 질문</p>
          <ul className="text-sm text-gray-700 space-y-0.5">{qs.map((q, i) => <li key={i}>• {q}</li>)}</ul>
        </div>
      )}
      {(st.length > 0 || ws.length > 0) && (
        <div>
          <button type="button" onClick={() => setOpen(!open)} className="text-xs font-bold text-gray-500 hover:underline">{open ? '도움 접기 ▲' : '🧭 막히면 보기 ▾'}</button>
          {open && (
            <div className="mt-2 flex flex-wrap gap-4 animate-fade-in">
              {st.length > 0 && <div><p className="text-xs font-bold text-gray-500 mb-1">이렇게 시작해 볼까? (누르면 들어가)</p><div className="flex gap-1.5 flex-wrap">{st.map((x, i) => <button type="button" key={i} onClick={() => onStart && onStart(x)} className="text-xs font-bold px-2.5 py-1 rounded-full bg-white text-green-700 border-2 border-green-200 hover:bg-green-50">{x}…</button>)}</div></div>}
              {ws.length > 0 && <div><p className="text-xs font-bold text-gray-500 mb-1">써 보면 좋은 낱말</p><div className="flex gap-1.5 flex-wrap">{ws.map((x, i) => <span key={i} className="text-xs font-bold px-2.5 py-1 rounded-full bg-white text-sky-700 border-2 border-sky-200">{x}</span>)}</div></div>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** 🆕 달라진 곳 보기: 새 글에서 고치거나 새로 쓴 문장에 색, 빠진 문장은 아래에 줄 그어 보여 준다 (학생·선생님 공용) */
export function ChangeView({ before, after, className }) {
  const d = markChanges(before, after);
  return (
    <div className={className || ''} data-changes={d.fresh}>
      <div className="space-y-3 leading-8">
        {d.paras.map((p, i) => <p key={i}>{p.map((x, j) => <span key={j} className={x.fresh ? 'bg-emerald-100 border-b-2 border-emerald-400 rounded px-0.5' : ''}>{x.t} </span>)}</p>)}
      </div>
      <p className="text-xs font-bold text-gray-400 mt-2">
        <span className="bg-emerald-100 border-b-2 border-emerald-400 rounded px-1">고치거나 새로 쓴 문장</span> {d.fresh}개{d.gone.length > 0 && ` · 빠진 문장 ${d.gone.length}개`}
      </p>
      {d.gone.length > 0 && <ul className="mt-1 text-xs text-gray-400 space-y-0.5">{d.gone.map((g, i) => <li key={i} className="line-through">{g}</li>)}</ul>}
    </div>
  );
}
