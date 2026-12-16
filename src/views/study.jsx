/* 마음 쑥쑥 글쓰기 — 원본 index.html에서 옮김 */
import { useState, useEffect, useRef, useMemo } from 'react';
import { collect as collectMisses, dueToday, makeItem, after as afterAnswer, loadState, saveState } from '../lib/vocabReview.js';
import { THEMES, WRITING_TYPES, MOOD_CATEGORIES, CATEGORY_STYLES, INTENSITY_LABELS, fmtDate, parseYMD, addDays, formatDateTime } from '../lib/constants.js';

// ==========================================
// 🔁 내가 틀렸던 낱말 다시 만나기 (연습 — 점수·MKL 없음, AI 없음. lib/vocabReview.js)
// ==========================================
function MyWordReview({ today, callAPI, th }) {
  const [items, setItems] = useState(null);   // 오늘 다시 볼 문제들
  const [picked, setPicked] = useState({});   // {문제 번호: 고른 보기}
  const who = useRef(null);
  useEffect(() => {
    (async () => {
      const me = await callAPI('whoAmI', {}), all = await callAPI('getMyQuizAll', {});
      if (!me || !me.sid) return setItems([]);
      who.current = me;
      const { misses, words } = collectMisses(all);
      setItems(dueToday(misses, loadState(me.y, me.sid), today).map((m) => makeItem(m, words)).filter(Boolean));
    })();
  }, []);
  if (!items || !items.length) return null;
  const choose = (i, k) => {
    if (picked[i] !== undefined) return;
    setPicked((p) => ({ ...p, [i]: k }));
    const me = who.current; saveState(me.y, me.sid, afterAnswer(loadState(me.y, me.sid), items[i], k === items[i].answerIndex, today));
  };
  return (
    <div className={`p-6 rounded-3xl shadow-md mb-6 ${th.card}`} data-myreview="1">
      <h3 className="text-lg font-bold mb-1">🔁 내가 틀렸던 낱말 다시 만나기</h3>
      <p className="text-sm text-gray-600 mb-4">전에 틀렸던 낱말이에요. 뜻을 읽고 알맞은 낱말을 골라 봐요. (연습이라 점수에는 안 들어가요)</p>
      <div className="space-y-4">
        {items.map((it, i) => {
          const done = picked[i] !== undefined, ok = picked[i] === it.answerIndex;
          return (
            <div key={it.word} className="p-4 rounded-2xl bg-white border-2 border-amber-100" data-rv={it.word}>
              <p className="font-bold text-gray-800 mb-3">{i + 1}. “{it.meaning}”</p>
              <div className="grid grid-cols-2 gap-2">
                {it.options.map((o, k) => (
                  <button key={k} type="button" disabled={done} onClick={() => choose(i, k)} data-opt={k}
                    className={`min-h-[48px] px-3 py-2 rounded-xl font-bold border-2 ${done && k === it.answerIndex ? 'bg-green-100 border-green-400 text-green-800' : done && k === picked[i] ? 'bg-red-100 border-red-300 text-red-700' : 'bg-gray-50 border-gray-200 text-gray-800'}`}>{o}</button>
                ))}
              </div>
              {done && <p className={`mt-3 text-sm font-bold ${ok ? 'text-green-700' : 'text-red-600'}`}>{ok ? (it.stage >= 1 ? '✅ 이제 내 낱말이 됐어요!' : '✅ 맞았어요! 일주일 뒤에 한 번만 더 만나요.') : '❌ 정답은 “' + it.word + '”. 내일 다시 만나요.'}{it.example ? ' — ' + it.example : ''}</p>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ==========================================
// 🔤 오늘의 어휘 학습
// ==========================================
function VocabStudy({ userId, today, callAPI, th, onBack, mandatory, onContinue }) {
  const [phase, setPhase] = useState('loading'); // loading | cards | quiz | result
  const [words, setWords] = useState([]);
  const [review, setReview] = useState([]);   // 🆕 복습 문제 (전에 배운 낱말, 뜻은 안 보여 줌)
  const [revealed, setRevealed] = useState({});
  const [answers, setAnswers] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [lv, setLv] = useState('');

  useEffect(() => {
    (async () => {
      const status = await callAPI('getVocabStatus', { userId, date: today });
      if (status && status.completed) {
        setResult(status);
        setPhase('result');
        return;
      }
      const content = await callAPI('getDailyVocab', { date: today });
      if (content) {
        setWords(listOf(content.words));
        setReview(listOf(content.review));
        setLv(content.lv || '');
        setPhase('cards');
      }
    })();
  }, []);

  const toggleReveal = (idx) => setRevealed(prev => ({ ...prev, [idx]: !prev[idx] }));

  const items = words.concat(review.map((r) => ({ ...r, isReview: true })));   // 새 낱말 5문제 + 복습 문제
  const allAnswered = items.length > 0 && items.every((_, idx) => answers[idx] !== undefined);

  const handleSubmit = async () => {
    if (!allAnswered || isSubmitting) return;
    setIsSubmitting(true);
    const answerArray = items.map((_, idx) => answers[idx]);
    const res = await callAPI('submitVocabQuiz', { userId, date: today, answers: answerArray, lv });
    setIsSubmitting(false);
    if (res) {
      setResult(res);
      setPhase('result');
    }
  };

  if (phase === 'loading') {
    return (
      <div className="max-w-3xl mx-auto mt-16 text-center text-gray-400 font-bold animate-pulse">
        오늘의 단어를 준비하고 있어요... 📚
      </div>
    );
  }

  return (
    <div className="animate-fade-in-up max-w-3xl mx-auto">
      {mandatory ? (
        <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-sm font-bold text-amber-700">
          🔒 오늘의 어휘·독해 학습을 마쳐야 글쓰기 메뉴로 이동할 수 있어!
        </div>
      ) : (
        <button onClick={onBack} className="back-btn">← 뒤로 가기</button>
      )}

      {phase === 'cards' && (
        <div>
          <h2 className="text-2xl font-bold mb-2">🔤 오늘의 어휘</h2>
          <p className="text-gray-500 mb-6">카드를 눌러서 뜻과 예문을 확인해봐! 다 보고 나면 퀴즈를 풀 수 있어.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
            {words.map((w, idx) => (
              <button
                key={idx}
                onClick={() => toggleReveal(idx)}
                className={`p-6 rounded-3xl shadow-md text-left transition-all min-h-[9rem] ${revealed[idx] ? `${th.bgLight} border-2 ${th.borderActive}` : `${th.card} hover:-translate-y-1 hover:shadow-xl`}`}
              >
                {!revealed[idx] ? (
                  <div className="flex flex-col items-center justify-center h-full gap-2">
                    <span className="text-3xl">🔤</span>
                    <span className="text-xl font-bold text-gray-800">{w.word}</span>
                    <span className="text-xs text-gray-400 font-bold">눌러서 뜻 보기</span>
                  </div>
                ) : (
                  <div>
                    <p className="text-lg font-bold text-gray-900 mb-2">{w.word}</p>
                    <p className="text-sm text-gray-700 mb-2">{w.meaning}</p>
                    <p className="text-sm text-gray-500 italic">"{w.example}"</p>
                  </div>
                )}
              </button>
            ))}
          </div>
          <div className="flex justify-end">
            <button onClick={() => setPhase('quiz')} className={`px-8 py-4 rounded-xl text-white font-bold text-lg shadow-lg ${th.primary} ${th.primaryHover} hover:scale-105 transition-transform`}>
              ✏️ 퀴즈 풀러 가기
            </button>
          </div>
        </div>
      )}

      {phase === 'quiz' && (
        <div>
          <h2 className="text-2xl font-bold mb-2">✏️ 어휘 퀴즈</h2>
          <p className="text-gray-500 mb-6">{items.length}문제 모두 골라야 제출할 수 있어!{review.length > 0 && ' 마지막 ' + review.length + '문제는 전에 배운 낱말 복습이야.'}</p>
          <div className="space-y-6">
            {items.map((w, idx) => (
              <div key={idx} className={`p-6 rounded-3xl shadow-md ${th.card}`} data-review={w.isReview ? '1' : '0'}>
                {w.isReview && <span className="inline-block text-[11px] font-bold px-2 py-0.5 rounded-full mb-2 bg-amber-100 text-amber-700">🔁 복습 · 전에 배운 낱말 "{w.word}"</span>}
                <p className="font-bold text-gray-800 mb-4">{idx + 1}. {w.quiz.question}</p>
                <div className="flex flex-col gap-2">
                  {w.quiz.options.map((opt, optIdx) => (
                    <button
                      key={optIdx}
                      onClick={() => setAnswers(prev => ({ ...prev, [idx]: optIdx }))}
                      className={`text-left p-3 rounded-xl border-2 font-medium transition-all ${answers[idx] === optIdx ? `${th.borderActive} ${th.bgLight}` : 'border-gray-200 hover:bg-gray-50'}`}
                    >
                      {optIdx + 1}. {opt}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-8 flex justify-end">
            <button disabled={!allAnswered || isSubmitting} onClick={handleSubmit} className={`px-8 py-4 rounded-xl text-white font-bold text-lg shadow-lg transition-all ${(!allAnswered || isSubmitting || (typeof sumOk !== 'undefined' && !sumOk)) ? 'bg-gray-400 cursor-not-allowed' : 'bg-green-500 hover:bg-green-600 hover:scale-105'}`}>
              {isSubmitting ? '채점 중...' : '✅ 채점하기'}
            </button>
          </div>
        </div>
      )}

      {phase === 'result' && result && (
        <div>
          <h2 className="text-2xl font-bold mb-2">📊 어휘 퀴즈 결과</h2>
          <div className={`p-6 rounded-3xl shadow-md mb-6 text-center ${th.card}`}>
            <p className="text-5xl font-black text-gray-800 mb-1">{result.score} / {result.total}</p>
            <p className="text-gray-500 font-bold">오늘의 어휘 점수</p>
          </div>
          <MyWordReview today={today} callAPI={callAPI} th={th} />
          <div className="space-y-4">
            {result.results.map((r, idx) => (
              <div key={idx} className={`p-5 rounded-2xl border-2 ${r.isCorrect ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
                <p className="font-bold text-gray-800 mb-1">{idx + 1}. {r.word} — {r.isCorrect ? '✅ 정답' : '❌ 오답'}{r.review && <span className="ml-2 text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">🔁 복습</span>}</p>
                <p className="text-sm text-gray-600 mb-2">{r.meaning}</p>
                {r.example && <p className="text-sm text-gray-500 italic mb-2">"{r.example}"</p>}
                <p className="text-sm text-gray-700 font-bold">{r.question}</p>
                <p className="text-sm text-green-700 mt-1">정답: {r.options[r.answerIndex]}</p>
                {!r.isCorrect && r.studentAnswer !== undefined && (
                  <p className="text-sm text-red-500">네가 고른 답: {r.options[r.studentAnswer]}</p>
                )}
              </div>
            ))}
          </div>
          {mandatory && (
            <div className="mt-8 flex justify-end">
              <button onClick={onContinue} className={`px-8 py-4 rounded-xl text-white font-bold text-lg shadow-lg ${th.primary} ${th.primaryHover} hover:scale-105 transition-transform`}>
                📖 다음: 오늘의 독해 하러 가기 →
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ==========================================
// 🆕 지문: 문단마다 번호를 붙여 보여 준다 (문제에서 "2문단"이라고 가리키므로)
// ==========================================
const listOf = (v) => (Array.isArray(v) ? v : v ? Object.values(v) : []);
function Passage({ content }) {
  let paras = listOf(content && content.paragraphs).filter(Boolean);
  if (!paras.length) paras = String((content && content.passage) || '').split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
  if (paras.length <= 1) return <div className="whitespace-pre-wrap leading-relaxed text-gray-700 text-[15px]">{(content && content.passage) || ''}</div>;
  return (
    <div className="space-y-3">
      {paras.map((p, i) => (
        <div key={i} className="flex gap-2">
          <span className="flex-shrink-0 text-xs font-black text-gray-400 mt-1 whitespace-nowrap">{i + 1}문단</span>
          <p className="leading-relaxed text-gray-700 text-[15px]" style={{ textIndent: '0.5em' }}>{p}</p>
        </div>
      ))}
    </div>
  );
}
const SKILL_COLOR = { '사실 확인': 'bg-sky-100 text-sky-700', '중심 생각': 'bg-emerald-100 text-emerald-700', '낱말 뜻': 'bg-violet-100 text-violet-700', '추론': 'bg-amber-100 text-amber-700', '구조·평가': 'bg-rose-100 text-rose-700' };
function SkillTag({ skill }) {
  if (!skill) return null;
  return <span className={`inline-block text-[11px] font-bold px-2 py-0.5 rounded-full mb-2 ${SKILL_COLOR[skill] || 'bg-gray-100 text-gray-600'}`}>{skill}</span>;
}

// ==========================================
// 📖 오늘의 독해 학습
// ==========================================
function ReadingStudy({ userId, today, callAPI, th, onBack, mandatory, onContinue }) {
  const [phase, setPhase] = useState('loading'); // loading | quiz | result
  const [content, setContent] = useState(null);
  const [answers, setAnswers] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [summary, setSummary] = useState('');   // 🆕 한 문장 요약 (채점 안 함, 선생님만 봄)
  const sumOk = summary.replace(/\s/g, '').length >= 8;

  useEffect(() => {
    (async () => {
      const status = await callAPI('getReadingStatus', { userId, date: today });
      if (status && status.completed) {
        setResult(status);
        setPhase('result');
        return;
      }
      const res = await callAPI('getDailyReading', { date: today });
      if (res) {
        setContent({ ...res, questions: listOf(res.questions) });
        setPhase('quiz');
      }
    })();
  }, []);

  const allAnswered = content && content.questions.every((_, idx) => answers[idx] !== undefined);

  const handleSubmit = async () => {
    if (!allAnswered || !sumOk || isSubmitting) return;
    setIsSubmitting(true);
    const answerArray = content.questions.map((_, idx) => answers[idx]);
    const res = await callAPI('submitReadingQuiz', { userId, date: today, answers: answerArray, lv: content.lv, summary: summary.trim() });
    setIsSubmitting(false);
    if (res) {
      setResult(res);
      setPhase('result');
    }
  };

  if (phase === 'loading') {
    return (
      <div className="max-w-3xl mx-auto mt-16 text-center text-gray-400 font-bold animate-pulse">
        오늘의 지문을 준비하고 있어요... 📖
      </div>
    );
  }

  return (
    <div className="animate-fade-in-up max-w-6xl mx-auto">
      {mandatory ? (
        <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-sm font-bold text-amber-700">
          🔒 오늘의 독해 학습을 마쳐야 글쓰기 메뉴로 이동할 수 있어!
        </div>
      ) : (
        <button onClick={onBack} className="back-btn">← 뒤로 가기</button>
      )}

      {phase === 'quiz' && content && (
        <div>
          <h2 className="text-2xl font-bold mb-4">📖 오늘의 독해</h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <div className={`p-6 rounded-3xl shadow-md ${th.card} lg:sticky lg:top-4`}>
              <h3 className="text-xl font-bold mb-3 text-gray-800">{content.title}</h3>
              <Passage content={content} />
            </div>

            <div className="space-y-6">
              {content.questions.map((q, idx) => (
                <div key={idx} className={`p-6 rounded-3xl shadow-md ${th.card}`}>
                  <SkillTag skill={q.skill} />
                  <p className="font-bold text-gray-800 mb-4">{idx + 1}. {q.question}</p>
                  <div className="flex flex-col gap-2">
                    {q.options.map((opt, optIdx) => (
                      <button
                        key={optIdx}
                        onClick={() => setAnswers(prev => ({ ...prev, [idx]: optIdx }))}
                        className={`text-left p-3 rounded-xl border-2 font-medium transition-all ${answers[idx] === optIdx ? `${th.borderActive} ${th.bgLight}` : 'border-gray-200 hover:bg-gray-50'}`}
                      >
                        {optIdx + 1}. {opt}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              <div className={`p-6 rounded-3xl shadow-md ${th.card}`}>
                <p className="font-bold text-gray-800 mb-1">✍️ 이 글은 무엇에 대한 글이야? 한 문장으로 줄여 써 봐.</p>
                <p className="text-xs text-gray-500 mb-3">점수에는 들어가지 않아. 선생님만 읽어 보셔.</p>
                <textarea data-summary value={summary} onChange={(e) => setSummary(e.target.value.slice(0, 200))} rows={2} placeholder="이 글은 …에 대한 글이다."
                  className={`w-full p-3 rounded-xl border-2 ${th.border} focus:outline-none ${th.ringActive} focus:ring-4 focus:ring-opacity-30 resize-none`} />
              </div>
              <div className="flex justify-end items-center gap-3">
                {allAnswered && !sumOk && <span className="text-sm font-bold text-amber-700">한 문장 요약도 써 줘!</span>}
                <button disabled={!allAnswered || !sumOk || isSubmitting} onClick={handleSubmit} className={`px-8 py-4 rounded-xl text-white font-bold text-lg shadow-lg transition-all ${(!allAnswered || isSubmitting || (typeof sumOk !== 'undefined' && !sumOk)) ? 'bg-gray-400 cursor-not-allowed' : 'bg-green-500 hover:bg-green-600 hover:scale-105'}`}>
                  {isSubmitting ? '채점 중...' : '✅ 채점하기'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {phase === 'result' && result && (
        <div>
          <h2 className="text-2xl font-bold mb-2">📊 독해 문제 결과</h2>
          <div className={`p-6 rounded-3xl shadow-md mb-6 text-center ${th.card}`}>
            <p className="text-5xl font-black text-gray-800 mb-1">{result.score} / {result.total}</p>
            <p className="text-gray-500 font-bold">오늘의 독해 점수</p>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <div className={`p-6 rounded-3xl shadow-md ${th.card} lg:sticky lg:top-4`}>
              <h3 className="text-xl font-bold mb-3 text-gray-800">{result.title}</h3>
              <Passage content={result} />
              {result.summary && <p className="mt-4 text-sm bg-gray-50 border border-gray-200 rounded-xl p-3"><b className="text-gray-500">내가 줄여 쓴 한 문장</b><br />{result.summary}</p>}
            </div>
            <div className="space-y-4">
              {listOf(result.results).map((r, idx) => (
                <div key={idx} className={`p-5 rounded-2xl border-2 ${r.isCorrect ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
                  <SkillTag skill={r.skill} />
                  <p className="font-bold text-gray-800 mb-2">{idx + 1}. {r.question} — {r.isCorrect ? '✅ 정답' : '❌ 오답'}</p>
                  <p className="text-sm text-green-700">정답: {r.options[r.answerIndex]}</p>
                  {!r.isCorrect && r.studentAnswer !== undefined && (
                    <p className="text-sm text-red-500">네가 고른 답: {r.options[r.studentAnswer]}</p>
                  )}
                  <p className="text-sm text-gray-600 mt-2 bg-white p-3 rounded-xl">💡 {r.explanation}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      {mandatory && phase === 'result' && result && (
        <div className="mt-8 flex justify-end">
          <button onClick={onContinue} className={`px-8 py-4 rounded-xl text-white font-bold text-lg shadow-lg ${th.primary} ${th.primaryHover} hover:scale-105 transition-transform`}>
            🚀 학습 마치고 메뉴로 가기 →
          </button>
        </div>
      )}
    </div>
  );
}

export { VocabStudy, ReadingStudy, Passage, SkillTag, SKILL_COLOR };
