/** 알림을 눌렀을 때 그 카드로 스크롤하고 잠깐 반짝이게 한다. 화면이 아직 안 그려졌으면 잠깐 기다렸다 찾는다 */
export function focusEl(id, tries) {
  const left = tries == null ? 30 : tries;
  const el = document.getElementById(id);
  if (!el) { if (left > 0) setTimeout(() => focusEl(id, left - 1), 150); return; }
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.classList.add('ring-4', 'ring-amber-300', 'ring-offset-2');
  setTimeout(() => el.classList.remove('ring-4', 'ring-amber-300', 'ring-offset-2'), 2600);
}
