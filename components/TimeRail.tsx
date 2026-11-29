'use client';

import { useEffect, useRef, type CSSProperties } from 'react';
import { clockOf } from '@/lib/data';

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

/* Лента часов: не длиннее двух суток. Она показывает часы начала первого дня
   и часы конца последнего; дни между ними считаются целиком, поэтому лента их
   не рисует — только часы, а стык суток отмечен чертой. Дни выбираются полосой. */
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
  const drag = useRef<null | { kind: 'start' | 'end' | 'move'; id: number; x: number; a: number; b: number; t0: number }>(null);
  /* долгое нажатие: таймер живёт здесь, чтобы pointerup его снимал */
  const hold = useRef<null | { id: number; x: number; t0: number; dir: 'left' | 'right' | null; timer: number }>(null);
  /* тап по пустой ленте: поставить край на этот час, повторный — растянуть край */
  const tap = useRef<null | { id: number; x: number; t0: number; edge: 'start' | 'end' | null }>(null);

  const [d1, d2] = days;
  /* двое суток и больше: лента — первый и последний день, между ними ничего */
  const two = d2 > d1;
  const span = two ? 2 * DAY : DAY;
  const gap = gapOf(days);

  /* минуты ленты → минуты недели и обратно: вторая половина — последний день */
  const realOf = (t: number) =>
    two ? (t < DAY ? d1 * DAY + t : d2 * DAY + (t - DAY)) : d1 * DAY + t;
  const railOf = (m: number) => (two && m >= d2 * DAY ? DAY + (m - d2 * DAY) : m - d1 * DAY);

  const a = clamp(win[0], d1 * DAY, (d1 + 1) * DAY);
  const b = clamp(win[1], d2 * DAY, (d2 + 1) * DAY);

  const aMin = d1 * DAY;
  const aMax = Math.max(aMin, Math.min((d1 + 1) * DAY, b - gap));
  const bMin = Math.min((d2 + 1) * DAY, Math.max(d2 * DAY, a + gap));
  const bMax = (d2 + 1) * DAY;

  const pct = (m: number) => ((railOf(m) / span) * 100);

  /* экранная точка → минуты ленты */
  const railAt = (clientX: number) => {
    const el = track.current;
    if (!el) return 0;
    const r = el.getBoundingClientRect();
    return clamp(((clientX - r.left) / r.width) * span, 0, span);
  };

  const setA = (v: number) => {
    const next = clamp(snap(v), aMin, aMax);
    if (next !== a) onWin(next, b);
  };

  const setB = (v: number) => {
    const next = clamp(snap(v), bMin, bMax);
    if (next !== b) onWin(a, next);
  };

  const apply = (clientX: number) => {
    const d = drag.current;
    if (!d) return;
    const t = railAt(clientX);
    if (d.kind === 'start') {
      setA(realOf(Math.min(t, DAY)));
    } else if (d.kind === 'end') {
      setB(realOf(two ? Math.max(t, DAY) : t));
    } else if (!two) {
      const w = d.b - d.a;
      const start = clamp(snap(d.a + (t - railAt(d.x))), aMin, bMax - w);
      if (start !== a) onWin(start, start + w);
    }
  };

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
    tap.current = null;
    window.clearTimeout(h.timer);
    drag.current = null;
    const side = h.dir ?? (h.x < track.current!.getBoundingClientRect().left + track.current!.clientWidth / 2 ? 'left' : 'right');
    if (side === 'left') {
      if (a > 0) onWin(Math.max(0, a - DAY), b);
    } else if (b < ALL) {
      onWin(a, Math.min(ALL, b + DAY));
    }
  };

  const holdDown = (e: React.PointerEvent, dir: 'left' | 'right' | null = null, edge: 'start' | 'end' | null = null) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const x = e.clientX;
    const id = e.pointerId;
    stopHold();
    /* тап засчитываем только на пустой ленте: на кружке это уже перенос края */
    const empty = !(e.target as HTMLElement).closest('.rfill, .rkn');
    /* палец ушёл — это не удержание и не тап, а жест по ленте */
    const timer = window.setTimeout(fireHold, HOLD);
    hold.current = { id, x, t0: Date.now(), dir, timer };
    tap.current = { id, x, t0: Date.now(), edge: empty ? null : edge };
  };

  const holdMove = (e: React.PointerEvent) => {
    const h = hold.current;
    if (h && (h.id !== e.pointerId || Math.abs(e.clientX - h.x) > 8)) stopHold();
    const t = tap.current;
    if (t && (t.id !== e.pointerId || Math.abs(e.clientX - t.x) > 8)) tap.current = null;
  };

  /* тап по часам: ближайший край встаёт на этот час; тап по самому краю растягивает его */
  const tapAt = (x: number) => {
    const t = snap(railAt(x));
    let edge: 'start' | 'end';
    let cur: number;
    if (two) {
      edge = t < DAY ? 'start' : 'end';
      cur = edge === 'start' ? railOf(a) : railOf(b);
    } else {
      const da = Math.abs(t - railOf(a));
      const db = Math.abs(t - railOf(b));
      edge = da <= db ? 'start' : 'end';
      cur = edge === 'start' ? railOf(a) : railOf(b);
    }
    if (Math.abs(t - cur) < 30) {
      if (edge === 'start') setA(aMin);
      else setB(bMax);
      return;
    }
    if (edge === 'start') setA(realOf(Math.min(t, DAY)));
    else setB(realOf(two ? Math.max(t, DAY) : t));
  };

  const drop = (e: React.PointerEvent) => {
    /* таймер мог не успеть под нагрузкой: досчитываем удержание по часам */
    if (hold.current && Date.now() - hold.current.t0 >= HOLD) fireHold();
    stopHold();
    const t = tap.current;
    if (t && t.id === e.pointerId) {
      tap.current = null;
      if (Date.now() - t.t0 < HOLD && Math.abs(e.clientX - t.x) <= 8) {
        /* тап по кружку — растянуть этот край до суток; тап по пустой ленте — поставить край */
        if (t.edge === 'start') setA(aMin);
        else if (t.edge === 'end') setB(bMax);
        else tapAt(t.x);
      }
    }
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      /* уже отпущено */
    }
    /* нажали заливку и не сдвинули — это тап по часам, а не перенос окна */
    if (d.kind === 'move' && Date.now() - d.t0 < HOLD && Math.abs(e.clientX - d.x) <= 6) tapAt(e.clientX);
  };

  const grab = (kind: 'start' | 'end' | 'move') => (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    drag.current = { kind, id: e.pointerId, x: e.clientX, a, b, t0: Date.now() };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    /* держим кружок — так и зовутся соседние сутки */
    stopHold();
    if (kind !== 'move') holdDown(e, kind === 'start' ? 'left' : 'right', kind);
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

  const ticks: number[] = [];
  const step = two ? 360 : 180;
  for (let t = 0; t <= span; t += step) ticks.push(t);
  /* часовые деления рисует сам трек: их может быть 24 или 48, тэгами это мусор */
  const slots = span / 60;

  return (
    <div
      className="rail"
      data-from={a}
      data-to={b}
      data-day-a={d1}
      data-day-b={d2}
      data-span={span}
      data-step={step}
      data-slot={60}
      data-slots={slots}
      data-scale="hour"
      tabIndex={0}
      aria-label={`Промежуток ${clockOf(a).label}, ${clockOf(a).time} — ${clockOf(b).time}`}
      aria-description="Тап по ленте ставит край на час, удержание края добавляет сутки"
      onKeyDown={(e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        const dir = e.key === 'ArrowLeft' ? -1 : 1;
        const shift = (e.shiftKey ? 180 : 60) * dir;
        const w = b - a;
        if (w >= span) return;
        const start = clamp(a + shift, aMin, Math.max(aMin, Math.min(aMax, bMax - w)));
        onWin(start, start + w);
      }}
    >
      <div
        className="rtrack"
        ref={track}
        style={{ '--h': `${100 / slots}%` } as CSSProperties}
        onPointerDown={holdDown}
        onPointerMove={holdMove}
        onPointerUp={drop}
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
          aria-valuemin={aMin}
          aria-valuemax={aMax}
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
          aria-valuemin={bMin}
          aria-valuemax={bMax}
          aria-valuenow={b}
          aria-valuetext={`${clockOf(b).label}, ${clockOf(b).time}`}
          style={{ left: `${pct(b)}%` }}
          onPointerDown={grab('end')}
          onPointerMove={move}
          onPointerUp={drop}
          onPointerCancel={drop}
        />
        {two && <span className="rcut" style={{ left: '50%' }} aria-hidden="true" />}
        {ticks.map((t) => (
          <span key={t} className="rtick" style={{ left: `${(t / span) * 100}%` }}>
            <i />
            <em>{clockOf(realOf(t)).time}</em>
          </span>
        ))}
      </div>
    </div>
  );
}
