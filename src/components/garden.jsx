/* 🪴 창가 화분 — 오늘 할 일을 '씨앗 → 꽃'으로 보여 준다 (2026-12-11 디자인 개편)
 * 왜: 네모 칸 네 개는 "뭘 해야 하는지"는 알려 줘도 하고 싶게 만들지는 못했다. 앱 이름이 '쑥쑥'이니
 *     한 일은 꽃이 피고, 아직인 일은 씨앗으로 남고, 다음 차례 화분만 살짝 흔들린다.
 * 이 화면에서 눈에 띄는 것은 이 창가 하나뿐 — 다른 카드는 조용하게 둔다. */

const FLOWER = { mood: '#FF8FAB', vocab: '#FFC94D', reading: '#7CB8FF', writing: '#B79CFF' };

/** 화분 그림 (SVG, 가로 72 × 세로 92). done = 꽃, 아니면 흙 위 씨앗 */
function PotArt({ id, done }) {
  const c = FLOWER[id] || '#FF8FAB';
  return (
    <svg viewBox="0 0 72 92" aria-hidden="true" className="pot-art">
      {done ? (
        <g className="pot-grow">
          <path d="M36 62 C36 48 35 40 36 30" stroke="#3DAA6D" strokeWidth="4" strokeLinecap="round" fill="none" />
          <path d="M36 50 C27 49 22 43 21 37 C29 37 35 42 36 50Z" fill="#55C283" />
          <path d="M36 44 C45 43 50 37 51 31 C43 31 37 36 36 44Z" fill="#3DAA6D" />
          {[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx="36" cy="14" rx="6.5" ry="9" fill={c} transform={`rotate(${a} 36 22)`} />)}
          <circle cx="36" cy="22" r="6" fill="#FFF3C4" />
        </g>
      ) : (
        <g>
          <ellipse cx="36" cy="60" rx="5" ry="3.4" fill="#E9C99A" />
          <path d="M36 57 C36 53 38 51 41 50" stroke="#9BD3AE" strokeWidth="2.5" strokeLinecap="round" fill="none" strokeDasharray="1 5" />
        </g>
      )}
      <ellipse cx="36" cy="63" rx="22" ry="5" fill="#6B4A35" />
      <path d="M12 60 H60 L55 86 Q54 90 50 90 H22 Q18 90 17 86 Z" fill="#D9925F" />
      <rect x="10" y="57" width="52" height="9" rx="4.5" fill="#E8A877" />
      <path d="M20 70 L22 84" stroke="#fff" strokeOpacity=".35" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** todo = [{id, label, done, go}] — 첫 번째 '아직'이 다음 차례 */
export function Garden({ todo }) {
  const nextId = (todo.find((t) => !t.done) || {}).id;
  return (
    <div className="garden" role="list">
      {todo.map((t) => {
        const isNext = t.id === nextId;
        return (
          <button key={t.id} type="button" role="listitem" data-todo={t.id} data-done={t.done ? '1' : '0'} disabled={!t.go} onClick={t.go}
            aria-label={`${t.label} — ${t.done ? '다 했어' : isNext ? '다음 차례' : '아직'}`}
            className={`pot ${t.done ? 'is-done' : ''} ${isNext ? 'is-next' : ''}`}>
            {isNext && <span className="pot-flag">다음 차례!</span>}
            <PotArt id={t.id} done={t.done} />
            <span className="pot-text">
              <span className="pot-label">{t.label}</span>
              <span className="pot-state">{t.done ? '다 했어!' : '눌러서 하기'}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** 글쓰기 단계 길: 지금 어디쯤인지 한눈에 (지나온 칸은 새싹색) */
export function StepPath({ steps, current }) {
  const at = steps.findIndex((s) => s.id === current);
  return (
    <ol className="step-path" aria-label="글쓰기 단계">
      {steps.map((s, i) => (
        <li key={s.id} className={i < at ? 'was' : i === at ? 'now' : ''} aria-current={i === at ? 'step' : undefined}>
          <span className="dot">{i < at ? '✓' : i + 1}</span>
          <span className="name">{s.name}</span>
        </li>
      ))}
    </ol>
  );
}

/** "하늘아" / "솔아" / "지우야" — 성을 뺀 이름에 받침에 맞는 부름말 */
export function callName(name) {
  const n = String(name || '').trim();
  if (!n) return '';
  const given = /^[가-힣]{2,4}$/.test(n) ? n.slice(1) : n;
  const last = given.charCodeAt(given.length - 1);
  if (last < 0xAC00 || last > 0xD7A3) return given + ',';
  return given + ((last - 0xAC00) % 28 ? '아,' : '야,');
}
