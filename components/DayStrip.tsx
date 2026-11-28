'use client';

import { useRef } from 'react';
import { DAYS, type MapEvent } from '@/lib/data';

/* Полоса дней: тап — один день, палец поперёк — сразу промежуток из нескольких. */
export default function DayStrip({
  days,
  events,
  onPick,
  onRange,
}: {
  days: [number, number];
  events: MapEvent[];
  onPick: (day: number) => void;
  onRange: (a: number, b: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ a: number; b: number; id: number } | null>(null);
  const moved = useRef(false);

  const indexAt = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y)?.closest('.days button');
    const wrap = box.current;
    if (!el || !wrap) return null;
    const all = [...wrap.querySelectorAll('button')];
    const i = all.indexOf(el as HTMLButtonElement);
    return i < 0 ? null : i;
  };

  return (
    <div
      className="days"
      ref={box}
      onPointerDown={(e) => {
        const i = indexAt(e.clientX, e.clientY);
        if (i == null) return;
        moved.current = false;
        drag.current = { a: i, b: i, id: e.pointerId };
        /* захват ставим только на движении: с захватом сразу click по дню
           уходит в контейнер, и выбор дня перестаёт работать */
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        const i = indexAt(e.clientX, e.clientY);
        if (i == null || i === d.b) return;
        if (!moved.current) {
          moved.current = true;
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        }
        d.b = i;
        onRange(Math.min(d.a, d.b), Math.max(d.a, d.b));
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        drag.current = null;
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
        const n = events.filter((e) => e.when.split(', ')[0] === d.label).length;
        const on = i >= days[0] && i <= days[1];
        return (
          <button
            key={d.label}
            className={on ? 'on' : ''}
            aria-pressed={on}
            onClick={() => {
              if (moved.current) return;
              onPick(i);
            }}
          >
            <b>{d.label.split(' ')[0]}</b>
            <i>{d.short}</i>
            <span className={`load ${n > 4 ? 'hi' : n > 0 ? 'mid' : ''}`} />
          </button>
        );
      })}
    </div>
  );
}
