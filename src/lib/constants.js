/* 마음 쑥쑥 글쓰기 — 상수와 날짜 도구 (원본 index.html 34~159줄 그대로) */

const THEMES = {
  pink: { bg: 'bg-pink-50', text: 'text-pink-900', primary: 'bg-pink-700', primaryHover: 'hover:bg-pink-800', card: 'bg-white', border: 'border-pink-200', borderActive: 'border-pink-400', ringActive: 'focus:ring-pink-400', bgLight: 'bg-pink-100', btn: 'bg-pink-300' },
  mint: { bg: 'bg-teal-50', text: 'text-teal-900', primary: 'bg-teal-700', primaryHover: 'hover:bg-teal-800', card: 'bg-white', border: 'border-teal-200', borderActive: 'border-teal-400', ringActive: 'focus:ring-teal-400', bgLight: 'bg-teal-100', btn: 'bg-teal-300' },
  blue: { bg: 'bg-sky-50', text: 'text-sky-900', primary: 'bg-sky-700', primaryHover: 'hover:bg-sky-800', card: 'bg-white', border: 'border-sky-200', borderActive: 'border-sky-400', ringActive: 'focus:ring-sky-400', bgLight: 'bg-sky-100', btn: 'bg-sky-300' }
};

const WRITING_TYPES = {
  geulttong: { id: 'geulttong', title: '글똥누기', icon: '💡', tip: "선생님이 주신 주제를 보고 내 생각을 자유롭게 브레인스토밍하듯 적어보는 거야! 정답은 없으니 떠오르는 단어와 느낌을 솔직하게 표현해 봐." },
  diary: { 
    id: 'diary', title: '나의 일기', icon: '📖', tip: "단순히 한 일을 나열하기보다, '기억에 남는 사건 - 감정 - 깨달음'의 3단계로 적어보는 거야. 오감을 활용해 자세히 쓰면 훨씬 생생해져!",
    structure: [
      { id: 's1', label: '1. 기억에 남는 사건', placeholder: '오늘 가장 기억에 남는 에피소드는 무엇인가요? (예: 체육 시간에 피구 하던 일)', outlineHint: '예: 피구 경기, 발표 시간, 짝과 다툰 일' },
      { id: 's2', label: '2. 나의 감정과 생각', placeholder: '그때 어떤 기분이 들었고, 무슨 생각을 했나요? 내 마음을 솔직하게 들여다보세요.', outlineHint: '예: 속상함, 뿌듯함, 억울함' },
      { id: 's3', label: '3. 깨달음 및 다짐', placeholder: '이 일을 통해 새롭게 알게 된 점이나 앞으로 어떻게 하고 싶은지 적어주세요.', outlineHint: '예: 다음엔 더 침착하게, 고마움을 알게 됨' }
    ],
    checklist: [
      "기억에 남는 사건이 구체적으로 드러나 있나요?",
      "그때 느낀 내 감정이 표현되어 있나요?",
      "이 일을 통해 느끼거나 배운 점이 담겨 있나요?"
    ],
    connectorOptions: [
      ["그때 나는", "그 순간", "이 일을 겪으며", "그러자"],
      ["이 일을 통해", "그래서 나는", "이번 경험으로", "돌이켜보니"]
    ]
  },
  letter: { 
    id: 'letter', title: '마음 편지', icon: '💌', tip: "받는 사람을 명확히 하고, '첫인사 - 전하고 싶은 본론 - 따뜻한 끝인사'의 형식을 갖추어 진심을 전달해 보는 거야.",
    structure: [
      { id: 's1', label: '1. 받는 사람과 첫인사', placeholder: '누구에게 보내는 편지인가요? 상황에 맞는 다정한 첫인사를 건네보세요.', outlineHint: '예: 엄마께, 짝꿍에게' },
      { id: 's2', label: '2. 전하고 싶은 마음 (본론)', placeholder: '고마움, 미안함, 축하 등 어떤 마음을 전하고 싶나요? 관련된 구체적인 에피소드를 포함하면 좋아요.', outlineHint: '예: 도시락 챙겨주셔서 감사, 빌려준 지우개 고마워' },
      { id: 's3', label: '3. 끝인사 및 마무리', placeholder: '앞으로의 바램이나 따뜻한 인사말로 편지를 맺어주세요.', outlineHint: '예: 항상 건강하세요, 또 놀자' }
    ],
    checklist: [
      "받는 사람이 누구인지 분명히 드러나 있나요?",
      "전하고 싶은 마음이 구체적인 이유·상황과 함께 담겨 있나요?",
      "끝인사가 따뜻하게 마무리되어 있나요?"
    ],
    connectorOptions: [
      ["그 이유는요,", "다름이 아니라", "왜냐하면", "사실은"],
      ["앞으로도", "다시 한번", "끝으로", "이 편지를 마치며"]
    ]
  },
  explanatory: { 
    id: 'explanatory', title: '설명하는 글', icon: '🗣️', tip: "읽는 사람이 쉽게 이해하도록 정확한 정보를 전달하는 거야. '정의', '예시', '비교와 대조', '순서' 등을 적절히 섞어서 써봐.",
    structure: [
      { id: 's1', label: '1. 설명할 대상 소개 (도입)', placeholder: '어떤 대상에 대해 설명할 것인가요? 읽는 사람의 흥미를 끌 수 있도록 대상을 소개해 보세요.', outlineHint: '예: 축구의 규칙, 화산의 종류' },
      { id: 's2', label: '2. 구체적인 특징 (본론)', placeholder: '특징을 자세히 설명해 주세요. (순서대로 나열하거나, 다른 것과 비교/대조하는 방법을 쓰면 좋아요.)', outlineHint: '예: 오프사이드 규칙, 활화산과 사화산의 차이' },
      { id: 's3', label: '3. 요약 및 마무리 (결론)', placeholder: '지금까지 설명한 내용을 간단히 한두 문장으로 요약하며 글을 마무리해 주세요.', outlineHint: '예: 규칙을 알면 경기가 더 재밌어짐' }
    ],
    checklist: [
      "설명하는 대상이 무엇인지 처음에 분명히 밝혔나요?",
      "설명이 정확하고 순서에 맞게 되어 있나요?",
      "읽는 사람이 이해하기 쉽게 예시나 비교를 사용했나요?"
    ],
    connectorOptions: [
      ["구체적으로 살펴보면", "그 특징은 다음과 같습니다", "먼저", "예를 들어"],
      ["지금까지 살펴본 것처럼", "정리하면", "이처럼", "결론적으로"]
    ]
  },
  persuasive: { 
    id: 'persuasive', title: '주장하는 글', icon: '✍️', tip: "'문제 상황 - 나의 주장 - 타당한 근거(2~3가지) - 결론'의 구조를 갖추어야 상대를 설득할 수 있어. 예상되는 반론을 스스로 꺾는 내용도 들어가면 완벽해!",
    structure: [
      { id: 's1', label: '1. 문제 상황과 나의 주장 (서론)', placeholder: '어떤 문제가 발생하고 있나요? 이 문제에 대한 나의 뚜렷한 주장은 무엇인지 적어보세요.', outlineHint: '예: 급식 잔반 문제, 교실 정리정돈' },
      { id: 's2', label: '2. 주장을 뒷받침하는 근거 (본론)', placeholder: '내 주장이 옳다고 생각하는 까닭(근거)을 객관적인 자료나 구체적인 이유를 들어 2~3가지 적어보세요.', outlineHint: '예: 음식물 쓰레기 감소, 건강에 좋음' },
      { id: 's3', label: '3. 주장 다시 강조하기 (결론)', placeholder: '지금까지 한 이야기를 바탕으로 나의 주장을 다시 한번 강조하며 강렬하게 마무리해 보세요.', outlineHint: '예: 우리 모두 실천하자' }
    ],
    checklist: [
      "나의 주장이 분명하게 드러나 있나요?",
      "주장을 뒷받침하는 근거가 2가지 이상 있나요?",
      "결론에서 주장을 다시 한번 강조했나요?"
    ],
    connectorOptions: [
      ["그 까닭은 다음과 같습니다", "왜냐하면", "그 이유는", "첫째로"],
      ["따라서", "이러한 이유로", "그러므로", "다시 한번 말하지만"]
    ]
  },
  bookReport: { 
    id: 'bookReport', title: '독서 감상문', icon: '📚', tip: "책을 읽고 난 후의 생각과 느낌을 정리해보는 거야. '책 소개 - 인상 깊은 장면/구절 - 나의 느낀 점' 순서로 적으면 아주 훌륭해!",
    structure: [
      { id: 's1', label: '1. 책 소개 및 동기', placeholder: '어떤 책을 읽었나요? 이 책을 읽게 된 이유는 무엇인가요?', outlineHint: '예: 나의 라임 오렌지나무, 추천받아서' },
      { id: 's2', label: '2. 가장 인상 깊은 장면이나 구절', placeholder: '책에서 가장 기억에 남는 부분과 그 이유는 무엇인가요?', outlineHint: '예: 제제가 밍기뉴와 대화하는 장면' },
      { id: 's3', label: '3. 나의 생각과 변화', placeholder: '책을 읽고 나서 내 생각이 어떻게 달라졌나요? 앞으로의 다짐을 적어주세요.', outlineHint: '예: 아픔도 이겨낼 수 있다는 걸 배움' }
    ],
    checklist: [
      "줄거리 나열이 아니라 나만의 생각과 느낌이 담겨 있나요?",
      "인상 깊은 장면과 그 이유가 구체적으로 드러나 있나요?",
      "책을 읽고 달라진 내 생각이나 다짐이 담겨 있나요?"
    ],
    connectorOptions: [
      ["그 중에서도", "특히 기억에 남는 부분은", "무엇보다", "가장 인상 깊었던 것은"],
      ["이 책을 읽고 나서", "이를 통해 나는", "그 결과", "이제 나는"]
    ]
  }
};

const MOOD_CATEGORIES = {
  red: { id: 'red', label: '화남 계열', icon: '😠', emotions: ['짜증남', '답답함', '화남', '분노'] },
  yellow: { id: 'yellow', label: '신남 계열', icon: '😆', emotions: ['신남', '설렘', '기대됨', '자신감'] },
  blue: { id: 'blue', label: '슬픔 계열', icon: '😢', emotions: ['슬픔', '외로움', '속상함', '실망'] },
  green: { id: 'green', label: '평온 계열', icon: '😌', emotions: ['편안함', '안심됨', '만족스러움', '차분함'] }
};

const CATEGORY_STYLES = {
  red: { bg: 'bg-red-50', border: 'border-red-200', borderActive: 'border-red-400', text: 'text-red-600', bgLight: 'bg-red-100', bar: 'bg-red-400', btn: 'bg-red-400 hover:bg-red-500', accent: '#ef4444' },
  yellow: { bg: 'bg-yellow-50', border: 'border-yellow-200', borderActive: 'border-yellow-400', text: 'text-yellow-600', bgLight: 'bg-yellow-100', bar: 'bg-yellow-400', btn: 'bg-yellow-400 hover:bg-yellow-500', accent: '#eab308' },
  blue: { bg: 'bg-blue-50', border: 'border-blue-200', borderActive: 'border-blue-400', text: 'text-blue-600', bgLight: 'bg-blue-100', bar: 'bg-blue-400', btn: 'bg-blue-400 hover:bg-blue-500', accent: '#3b82f6' },
  green: { bg: 'bg-green-50', border: 'border-green-200', borderActive: 'border-green-400', text: 'text-green-600', bgLight: 'bg-green-100', bar: 'bg-green-400', btn: 'bg-green-400 hover:bg-green-500', accent: '#22c55e' }
};

const INTENSITY_LABELS = ['아주 약하게', '약하게', '보통', '강하게', '아주 강하게'];

const fmtDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseYMD = (str) => { const [y, m, d] = str.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (dateStr, n) => { const d = parseYMD(dateStr); d.setDate(d.getDate() + n); return fmtDate(d); };

// 🆕 알림 시각 표시용 (오늘이면 "오늘 HH:mm", 아니면 "M/D HH:mm")
const formatDateTime = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const now = new Date();
  const sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return sameDay ? `오늘 ${hh}:${mm}` : `${d.getMonth() + 1}/${d.getDate()} ${hh}:${mm}`;
};

// 💰 MKL(학급 은행) — 활동 하나에 주는 MKL. 하루 상한은 체크보드 앱 상한 'writing'(기본 5)이 정한다
export const MKL_REWARDS = { mood: 1, vocab: 1, reading: 1, writing: 2 };
// 선생님 설정의 연결 코드 기본값(우리반 체크보드)
export const MKL_HUB_DEFAULT = 'AIzaSyD5dz7lP6ms7ugJcKFAJkzSB1kgjJUqdpM.classcheck-a6747.asia-southeast1';

export { THEMES, WRITING_TYPES, MOOD_CATEGORIES, CATEGORY_STYLES, INTENSITY_LABELS, fmtDate, parseYMD, addDays, formatDateTime };


/* 📌 요일별 의무 제출 (2026-12-20): 선생님 설정 config/weekly = {mon:'diary', fri:'bookReport', …} ('' = 그 요일은 없음).
 * 아직 한 번도 안 정한 반(weekly 없음)은 기본값 — 월요일 일기, 금요일 독서 감상문.
 * 키를 요일 글자로 둔 까닭: 숫자 키(1·5)는 Firebase 가 배열로 바꿔 돌려준다 */
export const WEEK_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
export const WEEKLY_DEFAULT = { mon: 'diary', fri: 'bookReport' };
export const weeklyMap = (cfg) => (cfg && cfg.weekly && typeof cfg.weekly === 'object') ? cfg.weekly : WEEKLY_DEFAULT;
/** 그날(YYYY-MM-DD) 꼭 내야 하는 글 종류 id, 없으면 '' */
export const weeklyType = (cfg, ymd) => {
  const d = parseYMD(ymd); if (!d || isNaN(d)) return '';
  const t = weeklyMap(cfg)[WEEK_KEYS[d.getDay()]];
  return t && WRITING_TYPES[t] ? t : '';
};
