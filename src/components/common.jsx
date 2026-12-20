/* 마음 쑥쑥 글쓰기 — 원본 index.html에서 옮김 */
import { useState, useEffect, useRef, useMemo } from 'react';
import { THEMES, WRITING_TYPES, MOOD_CATEGORIES, CATEGORY_STYLES, INTENSITY_LABELS, fmtDate, parseYMD, addDays, formatDateTime } from '../lib/constants.js';
import { askConfirm } from '../lib/ask';

// 우측 상단 알림 종 + 알림 내역 (2026-12: 읽은 알림도 남고, 지워야 사라짐. 누르면 그 페이지로 바로 이동)
function NotificationBell({ items, th, onDelete, onClear }) {
  const [open, setOpen] = useState(false);
  const unreadCount = items.filter(i => !i.seen).length;

  return (
    <div className="relative">
      <button
        type="button"
        aria-label="알림"
        onClick={() => setOpen(!open)}
        className="relative w-10 h-10 rounded-full bg-white shadow-md border border-gray-200 flex items-center justify-center hover:bg-gray-50 transition-all"
      >
        <span className="text-xl">🔔</span>
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] font-bold rounded-full min-w-[18px] h-[18px] px-1 flex items-center justify-center">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-[9998]" onClick={() => setOpen(false)}></div>
          <div className="fixed left-3 right-3 top-16 sm:absolute sm:left-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-80 max-h-[70vh] sm:max-h-[28rem] overflow-y-auto bg-white rounded-2xl shadow-2xl border border-gray-200 z-[9999] animate-fade-in-up">
            <div className="p-4 border-b border-gray-100 font-bold text-gray-700 sticky top-0 bg-white z-10 flex justify-between items-center">
              <span>🔔 알림 내역 {items.length > 0 && <span className="text-gray-400 font-normal">({items.length})</span>}</span>
              {items.length > 0 && onClear && <button type="button" onClick={async () => { if (await askConfirm('알림을 모두 지울까요?')) onClear(items.map(i => i.key)); }} className="text-xs font-bold text-gray-400 hover:text-red-500">모두 지우기</button>}
            </div>
            {items.length === 0 ? (
              <p className="text-center text-gray-400 text-sm py-10">아직 알림이 없어요.</p>
            ) : (
              items.map((item) => (
                <div key={item.key} className={`flex items-stretch border-b border-gray-50 ${!item.seen ? 'bg-indigo-50' : ''}`}>
                  <button
                    type="button"
                    onClick={() => { if (item.onClick) item.onClick(); setOpen(false); }}
                    className="flex-1 min-w-0 text-left p-4 pr-2 hover:bg-gray-50 transition-all flex flex-col gap-1"
                  >
                    <div className="flex justify-between items-center gap-2">
                      <span className={`text-xs font-bold truncate ${item.seen ? 'text-gray-400' : 'text-gray-600'}`}>{!item.seen && <span className="inline-block w-1.5 h-1.5 rounded-full bg-red-500 mr-1 align-middle"></span>}{item.label}</span>
                      <span className="text-[10px] text-gray-400 flex-shrink-0">{item.at}</span>
                    </div>
                    <p className={`text-sm line-clamp-2 ${item.seen ? 'text-gray-500' : 'text-gray-800'}`}>{item.preview}</p>
                    {item.onClick && <span className="text-[11px] font-bold text-indigo-400">눌러서 바로 가기 →</span>}
                  </button>
                  {onDelete && <button type="button" aria-label="알림 지우기" onClick={() => onDelete(item.key)} className="px-3 text-gray-300 hover:text-red-500 font-bold">✕</button>}
                </div>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}

function DateSelector({ selectedDate, onSelectDate, writingDates, th }) {
  const [showFullCalendar, setShowFullCalendar] = useState(false);
  // 📱 폰에서는 14일 띠가 화면보다 길다 — 고른 날(맨 끝)이 보이게 끝까지 밀어 둔다(예전엔 2주 전 날짜만 보이고 오늘이 화면 밖이었다)
  const strip = useRef(null);
  useEffect(() => { const el = strip.current; if (el) el.scrollLeft = el.scrollWidth; }, [selectedDate]);

  const weekDays = useMemo(() => {
    const end = parseYMD(selectedDate);
    const days = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(end);
      d.setDate(d.getDate() - i);
      days.push(d);
    }
    return days;
  }, [selectedDate]);

  const weekdayLabels = ['일', '월', '화', '수', '목', '금', '토'];
  const todayStr = fmtDate(new Date());

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-4 w-full lg:w-auto lg:min-w-[420px]">
      <div className="flex items-center justify-between mb-3">
        <span className="text-sm font-bold text-gray-500">📅 날짜 선택</span>
        <button
          type="button"
          onClick={() => setShowFullCalendar(!showFullCalendar)}
          className="text-xs font-bold text-gray-500 hover:text-gray-700 flex items-center gap-1 px-2 py-2 -my-2 -mr-2 min-h-[36px]"
        >
          {showFullCalendar ? '접기 ▲' : '전체 캘린더 ▾'}
        </button>
      </div>

      <div ref={strip} className="flex gap-1.5 overflow-x-auto pb-1" data-datestrip>
        {weekDays.map((d, idx) => {
          const dStr = fmtDate(d);
          const isSelected = dStr === selectedDate;
          const isToday = dStr === todayStr;
          const hasWriting = writingDates.has(dStr);
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onSelectDate(dStr)}
              className={`flex flex-col items-center justify-center gap-1 flex-shrink-0 w-10 h-16 rounded-xl transition-all ${
                isSelected ? `${th.primary} text-white shadow-md` :
                isToday ? 'bg-gray-200 text-gray-800' :
                'hover:bg-gray-100 text-gray-600'
              }`}
            >
              <span className="text-[11px] font-bold opacity-80">{weekdayLabels[d.getDay()]}</span>
              <span className="text-sm font-bold">{d.getDate()}</span>
              <span className={`w-1.5 h-1.5 rounded-full ${hasWriting ? (isSelected ? 'bg-white' : 'bg-red-400') : 'bg-transparent'}`}></span>
            </button>
          );
        })}
      </div>

      {showFullCalendar && (
        <div className="mt-4 pt-4 border-t border-gray-100 animate-fade-in-up">
          <MiniCalendar
            selectedDate={selectedDate}
            onSelectDate={(d) => { onSelectDate(d); setShowFullCalendar(false); }}
            writingDates={writingDates}
            th={th}
          />
        </div>
      )}
    </div>
  );
}

function MiniCalendar({ selectedDate, onSelectDate, writingDates, th }) {
  const [viewDate, setViewDate] = useState(() => {
    const d = parseYMD(selectedDate);
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const firstDayOfWeek = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const fmt = (d) => `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const todayStr = fmtDate(new Date());

  const cells = [];
  for (let i = 0; i < firstDayOfWeek; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const weekDaysLabel = ['일', '월', '화', '수', '목', '금', '토'];

  const goPrevMonth = () => setViewDate(new Date(year, month - 1, 1));
  const goNextMonth = () => setViewDate(new Date(year, month + 1, 1));

  return (
    <div className="w-full">
      <div className="flex justify-between items-center mb-3">
        <button type="button" onClick={goPrevMonth} className="w-8 h-8 rounded-lg hover:bg-gray-100 font-bold text-gray-500">◀</button>
        <span className="font-bold text-gray-800">{year}년 {month + 1}월</span>
        <button type="button" onClick={goNextMonth} className="w-8 h-8 rounded-lg hover:bg-gray-100 font-bold text-gray-500">▶</button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold text-gray-400 mb-1">
        {weekDaysLabel.map(w => <div key={w}>{w}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((d, idx) => {
          if (d === null) return <div key={idx}></div>;
          const dateStr = fmt(d);
          const isSelected = dateStr === selectedDate;
          const isToday = dateStr === todayStr;
          const hasWriting = writingDates.has(dateStr);
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onSelectDate(dateStr)}
              className={`aspect-square rounded-lg text-sm font-bold transition-all relative flex flex-col items-center justify-center gap-0.5 ${
                isSelected ? `${th.primary} text-white shadow-md` :
                isToday ? 'bg-gray-200 text-gray-800' :
                'hover:bg-gray-100 text-gray-600'
              }`}
            >
              <span>{d}</span>
              <span className={`w-1.5 h-1.5 rounded-full ${hasWriting ? (isSelected ? 'bg-white' : 'bg-red-400') : 'bg-transparent'}`}></span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export { NotificationBell, DateSelector, MiniCalendar };
