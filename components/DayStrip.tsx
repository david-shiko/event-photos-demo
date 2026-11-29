'use client';

import { useEffect, useRef, useState } from 'react';
import { DAYS } from '@/lib/data';

const CAL_ICON = (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
    <rect x="3" y="4.6" width="18" height="15.4" rx="3.4" />
    <path d="M8 2.6v4M16 2.6v4M3.2 9.8h17.6" />
    <circle cx="8.4" cy="13.6" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="12" cy="13.6" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="8.4" cy="17" r="1.1" fill="currentColor" stroke="none" />
  </svg>
);

/* Подсказка нужна один раз: дальше человек уже знает, что по дням можно вести. */
const HINT_KEY = 'ep-days-hint';

/* Полоса дней: тап — одни сутки, палец поперёк — сколько угодно суток подряд.
   Календарь справа открывает те же даты месяцем: лента и он меняют одно окно. */
export default function DayStrip({
  days,
  onPick,
  onRange,
  onCalendar,
}: {
  days: [number, number];
  onPick: (day: number) => void;
  onRange: (a: number, b: number) => void;
  onCalendar: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ a: number; b: number; id: number } | null>(null);
  const moved = useRef(false);
  const [hint, setHint] = useState(false);

  useEffect(() => {
    try {
      setHint(!localStorage.getItem(HINT_KEY));
    } catch {
      setHint(true);
    }
  }, []);

  const seen = () => {
    if (!hint) return;
    setHint(false);
    try {
      localStorage.setItem(HINT_KEY, '1');
    } catch {
      /* приватный режим — подсказка просто покажется ещё раз */
    }
  };

  /* День ищем по горизонтали: ряд может поехать вверх-вниз прямо под пальцем
     (подсказка исчезла, лента уступила место периоду), и тогда хит-тест
     по исходной высоте улетает в карту — протяжка обрывается на середине. */
  const indexAt = (x: number, _y: number) => {
    const wrap = box.current;
    const r = wrap?.getBoundingClientRect();
    const el = document.elementFromPoint(x, r ? r.top + r.height / 2 : _y)?.closest('.days button');
    if (!el || !wrap) return null;
    const all = [...wrap.querySelectorAll('button')];
    const i = all.indexOf(el as HTMLButtonElement);
    return i < 0 || i >= DAYS.length ? null : i;
  };

  const many = days[1] > days[0];

  return (
    <div className="dwrap">
      <div
        className={`days ${many ? 'rng' : ''}`}
        ref={box}
        /* палец по полосе — жест, а не прокрутка страницы: без этого браузер
           забирает движение себе, и протяжка по дням не работает на телефоне */
        onPointerDown={(e) => {
          const i = indexAt(e.clientX, e.clientY);
          if (i == null) return;
          e.stopPropagation();
          moved.current = false;
          drag.current = { a: i, b: i, id: e.pointerId };
          /* захват ставим только на движении: с захватом сразу click по дню
             уходит в контейнер, и выбор дня перестаёт работать */
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || d.id !== e.pointerId) return;
          const hit = indexAt(e.clientX, e.clientY);
          if (hit == null) return;
          if (hit === d.b) return;
          if (!moved.current) {
            moved.current = true;
            try {
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            } catch {
              /* синтетический указатель — обойдёмся без захвата */
            }
          }
          d.b = hit;
          onRange(Math.min(d.a, hit), Math.max(d.a, hit));
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          if (!d || d.id !== e.pointerId) return;
          drag.current = null;
          if (moved.current) seen();
          try {
            (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
          } catch {
            /* уже отпущено */
          }
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
      >
        {DAYS.map((d, i) => {
          const on = i >= days[0] && i <= days[1];
          const edge = on && i === days[0] ? 'f' : on && i === days[1] ? 'l' : '';
          return (
            <button
              key={d.label}
              className={`${on ? 'on' : ''} ${edge}`.trim()}
              aria-pressed={on}
              onClick={() => {
                if (moved.current) return;
                seen();
                onPick(i);
              }}
            >
              <b>{d.label.split(' ')[0]}</b>
              <i>{d.short}</i>
            </button>
          );
        })}
        <button className="cal" onClick={onCalendar} aria-label="Выбрать даты в календаре">
          {CAL_ICON}
        </button>
      </div>
      {hint && !many && (
        <div className="dhint">проведите по дням, чтобы взять несколько подряд</div>
      )}
    </div>
  );
}
