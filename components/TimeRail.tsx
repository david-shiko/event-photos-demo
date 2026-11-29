'use client';

import { useEffect, useRef, type CSSProperties } from 'react';
import { clockOf, DAYS } from '@/lib/data';

export type Win = [number, number];

/* Окно двигается часом: одно деление ленты — час, как и просили.
   Мельче не надо: подписи часов идут через 3 и 6, и час на глаз уже одно деление. */
const SNAP = 60;
export const DAY = 1440;
/* Окно не короче трёх часов на сутках и шести на двух: короче — кружки слипаются. */
export const gapOf = (days: [number, number]) => ((days[1] - days[0] + 1) * DAY > DAY ? 360 : 180);

/* Нажали и держим ленту — с этой стороны приезжают вторые сутки. */
const HOLD = 420;
/* Дальше семи суток демо не живёт: 10–16 июля. */
const ALL = 7 * DAY;

const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);
const snap = (v: number) => Math.round(v / SNAP) * SNAP;

/* Ползунок суток: лента показывает ровно выбранные дни, прокрутки нет.
   Каждое деление — час; подписи — через три часа на сутках и через шесть на двух.
   На трёх сутках и больше часы не читаются: подписи — дни, а лента всегда на месте. */
export default function TimeRail({
  days,
  win,
  onWin,
}: {
  days: [number, number];
  win: Win;
  onWin: (a: number, b: number) => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<null | { kind: 'start' | 'end' | 'move'; id: number; x: number; a: number; b: number }>(null);
  /* долгое нажатие: таймер живёт здесь, чтобы pointerup его снимал */
  const hold = useRef<null | { id: number; x: number; t0: number; dir: 'left' | 'right' | null; timer: number }>(null);

  const dayCount = days[1] - days[0] + 1;
  const from = days[0] * DAY;
  const to = (days[1] + 1) * DAY;
  const span = to - from;
  /* на трёх сутках час — четыре пикселя: лента показывает дни, а не часы */
  const byDay = dayCount >= 3;
  const step = byDay ? DAY : span > DAY ? 360 : 180;
  const gap = gapOf(days);

  const a = clamp(win[0], from, to);
  const b = clamp(win[1], from, to);

  const pct = (m: number) => ((m - from) / span) * 100;

  /* экранная точка → минуты в ленте */
  const timeAt = (clientX: number) => {
    const el = track.current;
    if (!el) return from;
    const r = el.getBoundingClientRect();
    return from + ((clientX - r.left) / r.width) * span;
  };

  const apply = (clientX: number) => {
    const d = drag.current;
    if (!d) return;
    const t = timeAt(clientX);
    if (d.kind === 'start') {
      const next = clamp(snap(t), from, b - gap);
      if (next !== a) onWin(next, b);
    } else if (d.kind === 'end') {
      const next = clamp(snap(t), a + gap, to);
      if (next !== b) onWin(a, next);
    } else {
      const w = d.b - d.a;
      const start = clamp(snap(d.a + t - timeAt(d.x)), from, to - w);
      if (start !== a) onWin(start, start + w);
    }
  };

  const drop = (e: React.PointerEvent) => {
    /* таймер мог не успеть под нагрузкой: досчитываем удержание по часам */
    if (hold.current && Date.now() - hold.current.t0 >= HOLD) fireHold();
    stopHold();
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      /* уже отпущено */
    }
  };

  const grab = (kind: 'start' | 'end' | 'move') => (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    drag.current = { kind, id: e.pointerId, x: e.clientX, a, b };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    /* держим кружок или середину окна — так и зовутся соседние сутки */
    holdDown(e, kind === 'start' ? 'left' : kind === 'end' ? 'right' : null);
  };

  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    e.stopPropagation();
    /* палец ещё не поехал: это может быть удержание, а не перенос окна */
    if (hold.current) {
      if (Math.abs(e.clientX - hold.current.x) <= 8) return;
      stopHold();
    }
    apply(e.clientX);
  };

  /* ---- удержание на пустой части ленты: добавить сутки с этой стороны ---- */
  const stopHold = () => {
    if (!hold.current) return;
    window.clearTimeout(hold.current.timer);
    hold.current = null;
  };

  useEffect(() => stopHold, []);

  const fireHold = () => {
    const h = hold.current;
    if (!h) return;
    hold.current = null;
    window.clearTimeout(h.timer);
    drag.current = null;
    const side = h.dir ?? (h.x < (a + b) / 2 ? 'left' : 'right');
    if (side === 'left') {
      if (a > 0) onWin(Math.max(0, a - DAY), b);
    } else if (b < ALL) {
      onWin(a, Math.min(ALL, b + DAY));
    }
  };

  const holdDown = (e: React.PointerEvent, dir: 'left' | 'right' | null = null) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const x = e.clientX;
    const id = e.pointerId;
    stopHold();
    /* палец ушёл — это не удержание, а жест по ленте */
    const timer = window.setTimeout(fireHold, HOLD);
    hold.current = { id, x, t0: Date.now(), dir, timer };
  };

  const holdMove = (e: React.PointerEvent) => {
    const h = hold.current;
    if (h && (h.id !== e.pointerId || Math.abs(e.clientX - h.x) > 8)) stopHold();
  };

  const ticks: number[] = [];
  if (byDay) {
    for (let d = days[0]; d <= days[1]; d++) ticks.push(d * DAY);
  } else {
    for (let m = 0; m <= span; m += step) ticks.push(from + m);
  }
  /* часовые деления рисует сам трек: их может быть 24 или 48, тэгами это мусор */
  const slots = byDay ? 0 : span / 60;

  /* граница суток: белая черта с тёмным краем читается и на заливке, и на треке */
  const cuts: number[] = [];
  for (let d = days[0] + 1; d <= days[1]; d++) cuts.push(d * DAY);

  return (
    <div
      className={`rail${byDay ? ' day' : ''}`}
      data-from={a}
      data-to={b}
      data-day-a={days[0]}
      data-day-b={days[1]}
      data-step={step}
      data-slot={byDay ? 0 : 60}
      data-slots={slots}
      data-scale={byDay ? 'day' : 'hour'}
      tabIndex={0}
      aria-label={`Промежуток ${clockOf(a).label}, ${clockOf(a).time} — ${clockOf(b).time}`}
      aria-description="Удержите ленту слева или справа, чтобы добавить сутки"
      onKeyDown={(e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        const dir = e.key === 'ArrowLeft' ? -1 : 1;
        const shift = (e.shiftKey ? 180 : 60) * dir;
        const w = b - a;
        if (w >= span) return;
        const start = clamp(a + shift, from, to - w);
        onWin(start, start + w);
      }}
    >
      <div
        className="rtrack"
        ref={track}
        style={{ '--h': `${100 / (slots || 24)}%` } as CSSProperties}
        onPointerDown={holdDown}
        onPointerMove={holdMove}
        onPointerUp={stopHold}
        onPointerCancel={stopHold}
      >
        <span className="rbar" />
        <span
          className="rfill"
          style={{ left: `${pct(a)}%`, width: `${pct(b) - pct(a)}%` }}
          onPointerDown={grab('move')}
          onPointerMove={move}
          onPointerUp={drop}
          onPointerCancel={drop}
        />
        <span
          className="rkn l"
          role="slider"
          tabIndex={0}
          aria-label="Начало промежутка"
          aria-valuemin={from}
          aria-valuemax={b - gap}
          aria-valuenow={a}
          aria-valuetext={`${clockOf(a).label}, ${clockOf(a).time}`}
          style={{ left: `${pct(a)}%` }}
          onPointerDown={grab('start')}
          onPointerMove={move}
          onPointerUp={drop}
          onPointerCancel={drop}
        />
        <span
          className="rkn r"
          role="slider"
          tabIndex={0}
          aria-label="Конец промежутка"
          aria-valuemin={a + gap}
          aria-valuemax={to}
          aria-valuenow={b}
          aria-valuetext={`${clockOf(b).label}, ${clockOf(b).time}`}
          style={{ left: `${pct(b)}%` }}
          onPointerDown={grab('end')}
          onPointerMove={move}
          onPointerUp={drop}
          onPointerCancel={drop}
        />
        {cuts.map((m) => (
          <span key={m} className="rcut" style={{ left: `${pct(m)}%` }} aria-hidden="true" />
        ))}
        {ticks.map((m) => (
          <span key={m} className="rtick" style={{ left: `${pct(m)}%` }}>
            <i />
            <em>{byDay ? DAYS[Math.floor(m / DAY)].label.split(' ')[0] : clockOf(m).time}</em>
          </span>
        ))}
      </div>
    </div>
  );
}
