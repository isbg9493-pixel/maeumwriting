/* 마음 쑥쑥 글쓰기 — 원본 index.html에서 옮김 */
import { useState, useEffect, useRef, useMemo } from 'react';
import { THEMES, WRITING_TYPES, MOOD_CATEGORIES, CATEGORY_STYLES, INTENSITY_LABELS, fmtDate, parseYMD, addDays, formatDateTime } from '../lib/constants.js';

function MoodCheckIn({ userId, today, onComplete, th }) {
  const [step, setStep] = useState(1);
  const [category, setCategory] = useState(null);
  const [emotion, setEmotion] = useState(null);
  const [intensity, setIntensity] = useState(3);
  const [reason, setReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const cat = category ? MOOD_CATEGORIES[category] : null;
  const cs = category ? CATEGORY_STYLES[category] : null;

  const handleSelectCategory = (id) => {
    setCategory(id);
    setEmotion(null);
    setStep(2);
  };

  const handleSelectEmotion = (word) => {
    setEmotion(word);
    setStep(3);
  };

  const handleSubmit = async () => {
    if (!reason.trim()) return;   // 단추가 이미 잠겨 있음 (브라우저 알림창은 쓰지 않는다)
    if (isSubmitting) return;
    setIsSubmitting(true);
    await onComplete({ userId, date: today, category, emotion, intensity, reason });
    setIsSubmitting(false);
  };

  return (
    <div className="max-w-2xl mx-auto mt-6 animate-fade-in">
      <div className="flex justify-center gap-2 mb-6">
        {[1, 2, 3].map(n => (
          <div key={n} className={`w-2.5 h-2.5 rounded-full transition-all ${step >= n ? (cs ? cs.bar : 'bg-gray-400') : 'bg-gray-200'}`}></div>
        ))}
      </div>

      {step === 1 && (
        <div className="bg-white rounded-3xl shadow-xl p-8 text-center">
          <h2 className="text-3xl font-bold mb-2">오늘 하루는 어땠어?</h2>
          <p className="text-gray-500 mb-8">가장 가까운 느낌의 색깔을 골라봐!</p>
          <div className="grid grid-cols-2 gap-4">
            {Object.values(MOOD_CATEGORIES).map(c => {
              const s = CATEGORY_STYLES[c.id];
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => handleSelectCategory(c.id)}
                  className={`p-6 rounded-2xl border-2 ${s.border} ${s.bg} hover:-translate-y-1 hover:shadow-lg transition-all flex flex-col items-center gap-2`}
                >
                  <span className="text-5xl">{c.icon}</span>
                  <span className={`font-bold ${s.text}`}>{c.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {step === 2 && cat && (
        <div className="bg-white rounded-3xl shadow-xl p-8 animate-fade-in-up">
          <button type="button" onClick={() => setStep(1)} className="text-gray-400 font-bold mb-4 hover:underline flex items-center gap-1">← 다시 고르기</button>
          <h2 className="text-2xl font-bold mb-1 flex items-center gap-2">{cat.icon} {cat.label}</h2>
          <p className="text-gray-500 mb-6">그 중에서 지금 기분이랑 제일 비슷한 걸 골라봐!</p>
          <div className="grid grid-cols-2 gap-3">
            {cat.emotions.map(word => (
              <button
                key={word}
                type="button"
                onClick={() => handleSelectEmotion(word)}
                className={`p-5 rounded-2xl border-2 ${cs.border} font-bold text-gray-800 text-lg transition-all hover:-translate-y-0.5 hover:shadow-md hover:${cs.bgLight}`}
              >
                {word}
              </button>
            ))}
          </div>
        </div>
      )}

      {step === 3 && cat && emotion && (
        <div className="bg-white rounded-3xl shadow-xl p-8 animate-fade-in-up">
          <button type="button" onClick={() => setStep(2)} className="text-gray-400 font-bold mb-4 hover:underline flex items-center gap-1">← 다시 고르기</button>

          <div className="text-center mb-6">
            <span
              className="inline-block transition-all"
              style={{ fontSize: `${2 + intensity * 0.6}rem`, opacity: 0.5 + intensity * 0.1 }}
            >
              {cat.icon}
            </span>
            <p className={`font-bold text-xl mt-2 ${cs.text}`}>{emotion}</p>
          </div>

          <label className="block text-sm font-bold text-gray-600 mb-2">이 감정이 얼마나 강하게 느껴져?</label>
          <input
            type="range"
            min="1"
            max="5"
            step="1"
            value={intensity}
            onChange={e => setIntensity(Number(e.target.value))}
            className="w-full mb-2"
            style={{ accentColor: cs.accent }}
          />
          <div className="flex justify-between text-xs font-bold text-gray-400 mb-2">
            <span>1</span><span>2</span><span>3</span><span>4</span><span>5</span>
          </div>
          <p className={`text-center font-bold mb-6 ${cs.text}`}>{INTENSITY_LABELS[intensity - 1]}</p>

          <label className="block text-sm font-bold text-gray-600 mb-2">왜 그런 기분이야? <span className="text-red-500">*꼭 적어줘!</span></label>
          <textarea
            value={reason}
            onChange={e => setReason(e.target.value)}
            placeholder="편하게 한 줄로 적어봐!"
            className={`w-full p-4 rounded-2xl border-2 ${cs.border} h-20 resize-none focus:outline-none mb-2`}
          />
          <p className="text-xs text-gray-400 mb-6">🔒 내 마음과 이유는 선생님만 봐요. (체크보드 출석부에도 선생님만 보이게 전해져요)</p>

          <button
            type="button"
            disabled={isSubmitting || !reason.trim()}
            onClick={handleSubmit}
            className={`w-full p-4 rounded-xl text-white font-bold text-lg shadow-md transition-colors ${(isSubmitting || !reason.trim()) ? 'bg-gray-400 cursor-not-allowed' : cs.btn}`}
          >
            {isSubmitting ? '전송 중입니다... 🚀' : '내 마음 전송하기 🚀'}
          </button>
        </div>
      )}
    </div>
  );
}

// 🆕 학생이 선생님의 감정 댓글에 다는 답글
function MoodReplyBox({ userId, date, initialReply, callAPI, onSaved }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(initialReply || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setText(initialReply || '');
    setEditing(false);
  }, [userId, date, initialReply]);

  const hasReply = (initialReply || '').trim().length > 0;

  const handleSave = async () => {
    if (saving || !text.trim()) return;
    setSaving(true);
    const res = await callAPI('saveMoodReply', { userId, date, reply: text.trim() });
    setSaving(false);
    if (res) {
      setEditing(false);
      onSaved(text.trim());
    }
  };

  if (!editing) {
    return hasReply ? (
      <div className="mt-3 p-3 rounded-xl bg-white border border-indigo-200">
        <p className="text-xs font-bold text-indigo-400 mb-1">💬 내가 남긴 답글</p>
        <p className="text-sm text-gray-700 whitespace-pre-wrap">{initialReply}</p>
        <button type="button" onClick={() => setEditing(true)} className="text-xs font-bold text-indigo-400 hover:underline mt-1">수정</button>
      </div>
    ) : (
      <button type="button" onClick={() => setEditing(true)} className="mt-3 text-sm font-bold text-indigo-500 hover:underline">💬 답글 남기기</button>
    );
  }

  return (
    <div className="mt-3 flex flex-col gap-2">
      <textarea
        value={text}
        onChange={e => setText(e.target.value)}
        placeholder="선생님께 하고 싶은 말을 적어봐"
        className="w-full p-3 text-sm rounded-xl border border-indigo-200 focus:outline-none focus:ring-2 focus:ring-indigo-300 resize-none h-16"
      />
      <div className="flex gap-2 justify-end">
        <button type="button" onClick={() => { setEditing(false); setText(initialReply || ''); }} className="text-xs font-bold text-gray-400 px-2">취소</button>
        <button type="button" disabled={saving || !text.trim()} onClick={handleSave} className={`text-xs font-bold px-3 py-1 rounded-lg text-white ${(saving || !text.trim()) ? 'bg-gray-400' : 'bg-indigo-500 hover:bg-indigo-600'}`}>
          {saving ? '저장중...' : '답글 저장'}
        </button>
      </div>
    </div>
  );
}

/* 🆕 지난 감정 기록 + 선생님 댓글 보기 (알림에서 바로 오는 페이지) */
function MoodDetailView({ userId, date, callAPI, th, onBack }) {
  const [mood, setMood] = useState(undefined);
  const markedRef = useRef(false);
  useEffect(() => {
    callAPI('getMood', { userId, date }).then((m) => {
      setMood(m || null);
      if (m && m.comment && !m.commentSeen && !markedRef.current) { markedRef.current = true; callAPI('markMoodCommentSeen', { userId, date }); }
    });
  }, [date]);
  const cat = mood && MOOD_CATEGORIES[mood.category];
  const cs = mood && CATEGORY_STYLES[mood.category];
  return (
    <div className="animate-fade-in-up max-w-2xl mx-auto">
      <button onClick={onBack} className="back-btn">← 메뉴로 돌아가기</button>
      {mood === undefined ? <p className="text-center text-gray-400 font-bold animate-pulse mt-10">불러오는 중...</p> : !mood ? (
        <p className="text-center text-gray-400 font-bold mt-10">{date}의 감정 기록을 찾을 수 없어요.</p>
      ) : (
        <div className={`p-6 rounded-3xl shadow-xl bg-white border-t-8 ${cs ? cs.border : 'border-gray-200'}`}>
          <p className="text-sm font-bold text-gray-400 mb-2">📅 {date}의 내 마음</p>
          <div className="flex items-center gap-3 mb-3">
            <span className="text-5xl">{cat ? cat.icon : '🙂'}</span>
            <div>
              <p className={`text-xl font-bold ${cs ? cs.text : ''}`}>{mood.emotion}</p>
              <p className="text-xs font-bold text-gray-400">강도 {mood.intensity}/5</p>
            </div>
          </div>
          <p className="text-gray-700 bg-gray-50 p-3 rounded-xl mb-4 whitespace-pre-wrap">"{mood.reason}"</p>
          {mood.comment && (
            <div id="mood-detail-comment" className="p-5 rounded-2xl bg-indigo-50 border-2 border-indigo-200">
              <p className="text-sm font-bold text-indigo-500 mb-1">💌 선생님 댓글</p>
              <p className="text-lg font-bold text-indigo-900 whitespace-pre-wrap">{mood.comment}</p>
              <MoodReplyBox userId={userId} date={date} initialReply={mood.studentReply} callAPI={callAPI} onSaved={(reply) => setMood({ ...mood, studentReply: reply })} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export { MoodCheckIn, MoodReplyBox, MoodDetailView };
