/* 글쓰기 화면 (2026-12 개편)
 * 흐름: 생각 꺼내기 → 문단 쓰기(한 장에 이어서) → 스스로 점검 → 한 편으로 다듬기 → AI 피드백 → 고쳐서 제출
 * 원본과 바뀐 점: 예시 대신 생각 질문, 칸 나눔 대신 한 장 이어 쓰기, 이어주는 말은 보관함, 문장 점검(안내만),
 *                쓰던 글 자동 저장(새로고침·실수로 나가도 이어서 씀)
 * 글똥누기는 원본처럼 바로 쓰기(브레인스토밍)라 이 비계를 쓰지 않는다. */
import { useState, useEffect, useMemo } from 'react';
import { WRITING_TYPES } from '../lib/constants.js';
import { SCAFFOLDS } from '../lib/scaffold.js';
import { splitSentences, splitParagraphs } from '../lib/sentence.js';
import { shortMsg, reviseMsg } from '../lib/diff.js';
import { StepPath } from '../components/garden.jsx';
import { ModelPeek, ParagraphEditor, SentenceHints, SentenceTip, GeulttongHelp } from '../components/writingKit.jsx';

const STEPS = [['plan', '1단계: 생각 꺼내기', 'bg-yellow-100 text-yellow-800'], ['compose', '2단계: 문단 쓰기', 'bg-blue-100 text-blue-800'],
  ['polish', '3단계: 중심 문장 찾기', 'bg-teal-100 text-teal-800'], ['draft', '4단계: 한 편으로 다듬기', 'bg-purple-100 text-purple-800'],
  ['revising', '5단계: 고쳐 쓰기', 'bg-green-100 text-green-800']];

function store(key, val) {
  try {
    if (val === undefined) { const r = localStorage.getItem(key); return r ? JSON.parse(r) : null; }
    if (val === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(val));
  } catch (e) {}
  return null;
}

function WritingArea({ type, userId, today, teacherSettings, callAPI, onComplete, onBack, th }) {
  const writingInfo = WRITING_TYPES[type];
  const sc = SCAFFOLDS[type] || null;
  const saveKey = 'ms_draft_' + userId + '_' + today + '_' + type;
  const saved = useMemo(() => store(saveKey), []);

  const [step, setStep] = useState((saved && saved.step) || (sc ? 'plan' : 'draft'));
  const [notes, setNotes] = useState((saved && saved.notes) || {});
  const [paras, setParas] = useState((saved && saved.paras) || {});
  const [active, setActive] = useState(0);
  const [corePick, setCorePick] = useState({});   // 문단마다 내가 고른 중심 문장 번호
  const [warn, setWarn] = useState('');           // 화면 안 안내 (alert 대신)
  const say = (m) => { setWarn(m); setTimeout(() => setWarn((w) => (w === m ? '' : w)), 5000); };
  const [draftText, setDraftText] = useState((saved && saved.draftText) || '');
  const [currentText, setCurrentText] = useState((saved && saved.currentText) || '');
  const [feedback, setFeedback] = useState((saved && saved.feedback) || null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isGeulttong = type === 'geulttong';
  const tooShort = shortMsg(type, currentText);                                   // 분량이 모자라면 안내 글
  const notRevised = feedback ? reviseMsg(draftText, currentText, feedback.sentenceTip) : '';   // 피드백 뒤 정말 고쳤는지
  const isRevised = feedback !== null && !notRevised && !tooShort;
  const checklist = (sc && sc.checklist) || [];
  const allPicked = !sc || sc.sections.every((s) => corePick[s.id] != null);
  useEffect(() => { setWarn(''); }, [step]);

  /* 쓰던 글 자동 저장 */
  useEffect(() => { store(saveKey, { step, notes, paras, currentText, draftText, feedback }); }, [step, notes, paras, currentText, draftText, feedback]);

  const lastSentence = (text) => { const s = splitSentences(text); return s.length ? s[s.length - 1] : ''; };

  const goCompose = () => {
    const empty = sc.sections.filter((s) => !(notes[s.id] || '').trim()).length;
    if (empty) return say('칸마다 떠오르는 생각을 낱말로라도 적어볼까?');
    setActive(0); setStep('compose');
  };
  const goPolish = () => {
    const thin = sc.sections.filter((s) => splitSentences(paras[s.id]).length === 0);
    if (thin.length) return say('"' + thin[0].label + '" 문단이 비어 있어. 한 문장이라도 써 볼까?');
    setCorePick({});
    setStep('polish');
  };
  const mergeToDraft = () => {
    setCurrentText(sc.sections.map((s) => (paras[s.id] || '').trim()).filter(Boolean).join('\n\n'));
    setStep('draft');
  };

  const handleGetFeedback = async () => {
    if (tooShort) return say(tooShort);
    if (isGenerating) return;
    setIsGenerating(true);
    setDraftText(currentText);
    const res = await callAPI('generateFeedback', { type, title: writingInfo.title, text: currentText });
    if (res) { setFeedback(res); setStep('revising'); } else setStep('draft');
    setIsGenerating(false);
  };
  const [publish, setPublish] = useState(false);   // 🆕 담벼락 공개 (기본 비공개)
  const handleSubmit = async () => {
    if (isSubmitting) return;
    if (tooShort) return say(tooShort);
    setIsSubmitting(true);
    await onComplete({ userId, date: today, type, originalDraft: draftText || currentText, final: currentText, feedback, topic: isGeulttong ? teacherSettings.topic : '', publish });
    store(saveKey, null);
    setIsSubmitting(false);
  };

  const stepInfo = STEPS.find((s) => s[0] === step);
  const draftParas = splitParagraphs(currentText);

  return (
    <div className="animate-fade-in-up max-w-5xl mx-auto">
      <button onClick={onBack} className="back-btn">← 뒤로 가기 <span className="text-xs font-normal text-gray-400 ml-1">(쓰던 글은 저장돼)</span></button>
      <div className={`p-4 sm:p-6 md:p-8 rounded-3xl shadow-xl ${th.card} mb-6 border-t-8 ${th.border}`}>
        <div className="flex items-center gap-3 mb-4 flex-wrap">
          <div className={`p-3 rounded-xl text-3xl ${th.bgLight}`}>{writingInfo.icon}</div>
          <h2 className="text-2xl sm:text-3xl font-bold">{writingInfo.title}</h2>
        </div>
        {/* 단계 길: 지금 어디쯤인지, 얼마나 남았는지 */}
        {sc && <StepPath current={step} steps={[{ id: 'plan', name: '생각 꺼내기' }, { id: 'compose', name: '문단 쓰기' }, { id: 'polish', name: '중심 문장 찾기' }, { id: 'draft', name: '한 편으로' }, { id: 'revising', name: '고쳐 쓰기' }]} />}
        {stepInfo && <p className="sr-only">{stepInfo[1]}</p>}

        {(step === 'plan' || isGeulttong) ? (
        <div className="p-5 rounded-2xl bg-gray-50 border border-gray-100 mb-6 flex flex-col gap-3">
          <div className="flex gap-2 items-start">
            <div className="mt-1 text-xl">💡</div>
            <div>
              <p className="font-bold text-gray-800 mb-1">선생님의 글쓰기 꿀팁!</p>
              <p className="text-gray-600 text-sm leading-relaxed">{writingInfo.tip}</p>
            </div>
          </div>
          {isGeulttong && (
            <div className="mt-2 p-4 bg-yellow-50 rounded-xl border border-yellow-200 shadow-sm">
              <p className="text-xs text-yellow-800 font-bold mb-1">오늘의 주제</p>
              <p className="text-lg font-bold text-gray-900 mb-2 whitespace-pre-wrap">"{teacherSettings.topic}"</p>
              <p className="text-sm text-gray-700 whitespace-pre-wrap">💡 {teacherSettings.tips}</p>
              <GeulttongHelp settings={teacherSettings} onStart={(x) => setCurrentText((t) => (t.trim() ? t : x + ' '))} />
            </div>
          )}
        </div>
        ) : (
        <details className="mb-4 text-sm text-gray-500">
          <summary className="font-bold cursor-pointer select-none">💡 글쓰기 꿀팁 다시 보기</summary>
          <p className="mt-2 p-3 rounded-xl bg-gray-50 leading-relaxed">{writingInfo.tip}</p>
        </details>
        )}

        {/* 1단계: 생각 꺼내기 — 질문을 보고 낱말·짧은 말로 */}
        {step === 'plan' && sc && (
          <div className="flex flex-col gap-5">
            <p className="font-bold text-gray-700">글을 쓰기 전에, 질문을 보고 떠오르는 생각을 <span className="underline decoration-yellow-400 decoration-4">내 말로</span> 적어 봐. 낱말이어도 괜찮아.</p>
            {sc.sections.map((s, i) => (
              <div key={s.id} className="p-4 rounded-2xl border-2 border-gray-100">
                <p className="font-bold text-gray-800 mb-1">{i + 1}문단 · {s.label}</p>
                <ul className="text-sm text-gray-600 mb-2 space-y-0.5">{s.questions.map((q) => <li key={q}>• {q}</li>)}</ul>
                <textarea rows={2} value={notes[s.id] || ''} onChange={(e) => setNotes({ ...notes, [s.id]: e.target.value })}
                  placeholder="떠오르는 생각을 적어 봐"
                  className={`w-full p-3 rounded-xl border-2 ${th.border} focus:outline-none ${th.ringActive} focus:ring-4 focus:ring-opacity-30 resize-y leading-relaxed`} />
              </div>
            ))}
            <ModelPeek model={sc.model} />
            <div className="flex justify-end">
              <button onClick={goCompose} className="px-8 py-4 rounded-xl text-white font-bold text-lg shadow-lg bg-gray-800 hover:bg-gray-900 transition-transform hover:scale-105">✍️ 다음: 문단 쓰기</button>
            </div>
          </div>
        )}

        {/* 2단계: 문단 쓰기 — 한 장에 이어서 */}
        {step === 'compose' && sc && (
          <div className="flex flex-col gap-4">
            <button type="button" onClick={() => setStep('plan')} className="text-sm font-bold text-gray-400 hover:underline self-start">← 생각 다시 꺼내기</button>
            <p className="font-bold text-gray-700">세 문단이 한 편의 글이야. 문단마다 <b>첫 문장에 중심 생각</b>을 쓰고, 뒤에 <b>까닭이나 자세한 내용</b>을 덧붙여 봐.</p>
            <div className="rounded-3xl bg-gray-50 p-3 space-y-3 border border-gray-100">
              {sc.sections.map((s, i) => (
                <ParagraphEditor key={s.id} index={i} section={s} th={th}
                  value={paras[s.id] || ''} onChange={(v) => setParas((p) => ({ ...p, [s.id]: v }))}
                  note={notes[s.id]} active={active === i} onFocus={() => setActive(i)}
                  prevLast={i > 0 ? lastSentence(paras[sc.sections[i - 1].id]) : ''}
                  connectors={i > 0 ? sc.transitions[i - 1] : null} />
              ))}
            </div>
            <ModelPeek model={sc.model} focus={active} />
            <div className="flex justify-end">
              <button onClick={goPolish} className="px-8 py-4 rounded-xl text-white font-bold text-lg shadow-lg bg-gray-800 hover:bg-gray-900 transition-transform hover:scale-105">🔍 다음: 중심 문장 찾기</button>
            </div>
          </div>
        )}

        {/* 3단계: 중심 문장 찾기 — 체크만 하고 넘어가지 않게, 내 글에서 직접 찾는다 */}
        {step === 'polish' && sc && (
          <div className="flex flex-col gap-6">
            <button type="button" onClick={() => setStep('compose')} className="text-sm font-bold text-gray-400 hover:underline self-start">← 문단 다시 고치기</button>
            <div>
              <p className="font-bold text-gray-700 mb-1">📖 내 글을 처음부터 <b>소리 내어</b> 읽어 봐.</p>
              <p className="font-bold text-gray-700 mb-3">그리고 문단마다 <span className="px-1 rounded bg-yellow-100 border-b-2 border-yellow-400">중심 문장</span>을 하나씩 눌러서 찾아 줘.</p>
              <div className="rounded-2xl border-2 border-gray-100 space-y-3 paper">
                {sc.sections.map((s, i) => {
                  const ss = splitSentences(paras[s.id]);
                  return (
                    <div key={s.id} data-para={i}>
                      <p className="text-xs font-bold text-gray-400 mb-1">{i + 1}문단 · {s.label} {corePick[s.id] != null ? <span className="text-green-600">✓ 찾았어</span> : <span className="text-amber-600">중심 문장을 눌러 줘</span>}</p>
                      <p>
                        {ss.map((t, j) => (
                          <button type="button" key={j} data-sent={j} onClick={() => setCorePick((p) => ({ ...p, [s.id]: j }))}
                            className={`text-left rounded px-1 mr-1 transition-colors ${corePick[s.id] === j ? 'bg-yellow-100 border-b-2 border-yellow-400 font-bold' : 'hover:bg-gray-100'}`}>{t}</button>
                        ))}
                      </p>
                      <SentenceHints text={paras[s.id]} />
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="p-5 rounded-2xl bg-indigo-50 border border-indigo-100">
              <p className="font-bold text-indigo-900 mb-2">🔍 읽으면서 살펴볼 것</p>
              <ul className="text-sm text-indigo-900 font-medium space-y-1">{checklist.map((c, idx) => <li key={idx}>• {c}</li>)}</ul>
              <p className="text-xs text-indigo-500 mt-2">아니라고 생각되는 게 있으면 "← 문단 다시 고치기"로 돌아가서 고쳐 봐.</p>
            </div>
            <div className="flex justify-end">
              <button disabled={!allPicked} onClick={mergeToDraft} className={`px-8 py-4 rounded-xl text-white font-bold text-lg shadow-lg transition-all ${!allPicked ? 'bg-gray-400 cursor-not-allowed' : 'bg-gray-800 hover:bg-gray-900 hover:scale-105'}`}>
                {!allPicked ? '문단마다 중심 문장을 찾아 줘' : '📑 한 편의 글로 모으기'}
              </button>
            </div>
          </div>
        )}

        {/* 4·5단계: 한 편으로 다듬기 → AI 피드백 → 고쳐 쓰기 */}
        {(step === 'draft' || step === 'revising') && (
          <div className="flex flex-col lg:flex-row gap-6">
            <div className="flex-1">
              {sc && step === 'draft' && <button type="button" onClick={() => setStep('compose')} className="text-sm font-bold text-gray-400 hover:underline mb-2">← 문단별로 다시 쓰기</button>}
              <label className="block text-sm font-bold text-gray-700 mb-2">
                {step === 'revising' ? 'AI 편집장의 질문을 생각하며 내 손으로 고쳐 보자!' : (isGeulttong ? '여기에 자유롭게 생각을 펼쳐봐.' : '한 편의 글로 읽히도록 다듬어 봐. 문단 사이는 한 줄 비워 둬.')}
              </label>
              <textarea className={`w-full h-80 lg:h-96 p-5 rounded-2xl border-2 ${th.border} focus:outline-none ${th.ringActive} focus:ring-4 focus:ring-opacity-30 resize-none paper`} placeholder="여기에 써 봐" value={currentText} onChange={(e) => setCurrentText(e.target.value)} />
              {!isGeulttong && draftParas.map((p, i) => <SentenceHints key={i} text={p} />)}
            </div>
            {step === 'revising' && feedback && (
              <div className="flex-1 max-w-sm flex flex-col gap-3 p-5 rounded-2xl bg-indigo-50 border border-indigo-100 shadow-inner overflow-y-auto max-h-[32rem] lg:max-h-full">
                <h3 className="font-bold text-indigo-900 border-b border-indigo-200 pb-2">✨ AI 편집장이 읽어 봤어</h3>
                <div className="p-3 rounded-xl bg-green-100 bg-opacity-50"><p className="text-xs font-bold text-green-700 mb-1">이런 점이 참 좋아!</p><p className="text-sm text-gray-800">{feedback.strengths}</p></div>
                <SentenceTip tip={feedback.sentenceTip} />
                <div className="p-3 rounded-xl bg-purple-100 bg-opacity-50"><p className="text-xs font-bold text-purple-700 mb-1">편집장의 호기심 질문!</p><p className="text-sm text-gray-800">{feedback.questions}</p></div>
                <details className="text-sm">
                  <summary className="font-bold text-indigo-500 cursor-pointer select-none">더 고쳐 보고 싶다면 ▾</summary>
                  <div className="mt-2 p-3 rounded-xl bg-orange-100 bg-opacity-50"><p className="text-xs font-bold text-orange-700 mb-1">이 부분을 고쳐볼까?</p><p className="text-sm text-gray-800">{feedback.weaknesses}</p></div>
                  <div className="mt-2 p-3 rounded-xl bg-white"><p className="text-xs font-bold text-indigo-800 mb-1">👉 이렇게 해 봐</p><p className="text-sm text-indigo-900">{feedback.guidelines}</p></div>
                </details>
              </div>
            )}
          </div>
        )}

        {warn && <p role="status" className="mt-4 text-sm font-bold text-red-600 bg-red-50 border border-red-200 px-4 py-2 rounded-xl">{warn}</p>}

        {step === 'draft' && (
          <div className="mt-8 flex flex-col items-end gap-3">
            <label className="flex items-center gap-2 text-sm font-bold text-gray-600 bg-white border border-gray-200 rounded-xl px-3 py-2 cursor-pointer select-none">
              <input type="checkbox" checked={publish} onChange={(e) => setPublish(e.target.checked)} className="w-4 h-4" />
              🌏 담벼락에 공개하기 <span className="font-normal text-gray-400">(안 고르면 선생님과 나만 봐)</span>
            </label>
            {tooShort && currentText.trim() && <p className="text-sm text-amber-700 font-bold bg-amber-50 px-3 py-1 rounded-lg">{tooShort}</p>}
            <button disabled={isGenerating} onClick={handleGetFeedback} className={`px-8 py-4 rounded-xl text-white font-bold text-lg shadow-lg flex items-center gap-2 transition-transform ${isGenerating ? 'bg-gray-400 cursor-not-allowed' : `hover:scale-105 ${th.primary}`}`}>
              {isGenerating ? 'AI가 읽고 있어요...' : '✨ AI 피드백 받기'}
            </button>
            <button disabled={isSubmitting} onClick={handleSubmit} className={`px-6 py-2 rounded-xl text-white font-bold text-sm shadow-md transition-all ${isSubmitting ? 'bg-gray-400 cursor-not-allowed' : 'bg-gray-400 hover:bg-gray-500'}`}>
              {isSubmitting ? '제출 중...' : '🏃 선생님께 바로 제출하기 (AI 생략)'}
            </button>
          </div>
        )}
        {step === 'revising' && (
          <div className="mt-8 flex flex-col items-end gap-2">
            <label className="flex items-center gap-2 text-sm font-bold text-gray-600 bg-white border border-gray-200 rounded-xl px-3 py-2 cursor-pointer select-none">
              <input type="checkbox" checked={publish} onChange={(e) => setPublish(e.target.checked)} className="w-4 h-4" />
              🌏 담벼락에 공개하기 <span className="font-normal text-gray-400">(안 고르면 선생님과 나만 봐)</span>
            </label>
            {!isRevised && <p className="text-sm text-red-500 font-bold bg-red-50 px-3 py-1 rounded-lg">{tooShort || notRevised}</p>}
            <button disabled={!isRevised || isSubmitting} onClick={handleSubmit} className={`px-8 py-4 rounded-xl text-white font-bold text-lg shadow-lg transition-all ${(!isRevised || isSubmitting) ? 'bg-gray-400 cursor-not-allowed' : 'bg-green-500 hover:bg-green-600 hover:scale-105'}`}>
              {isSubmitting ? '제출 중...' : '✅ 최종 제출하기'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export { WritingArea };
