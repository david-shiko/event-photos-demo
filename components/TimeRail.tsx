'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { clockOf, eventSpan, type MapEvent } from '@/lib/data';

const PX_PER_HOUR = 52;
const PX_PER_MIN = PX_PER_HOUR / 60;
const SNAP = 5;
/* уже часа окно не нужно: «за промежуток» — это хотя бы один час */
const MIN_SPAN = 60;
const EDGE = 48;

export type Win = [number, number];

const snap = (v: number) => Math.round(v / SNAP) * SNAP;
const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);

export default function TimeRail({
  from,
  to,
  win,
  now,
  events,
  onWin,
  onEvent,
}: {
  from: number;
  to: number;
  win: Win;
  now: number;
  events: MapEvent[];
  onWin: (a: number, b: number) => void;
  onEvent?: (id: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  /* половина ширины ленты: столько отступа с двух сторон, чтобы любое время
     можно было поставить под ручку — иначе вечер 16 июля упирается в край */
  const [pad, setPad] = useState(0);
  /* окно, которое лента выставила сама: чужое движение лента не перебивает */
  const sent = useRef<Win>(win);
  const animating = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const raf = useRef(0);
  const drag = useRef<null | { kind: 'start' | 'end' | 'move'; id: number; x: number; a: number; b: number }>(null);
  const pointerX = useRef(0);
  const scroll = useRef<{ x: number; left: number; id: number; grabbed: boolean } | null>(null);
  const moved = useRef(false);

  const center = useCallback((m: number) => (m - from) * PX_PER_MIN, [from]);

  const winRef = useRef<Win>(win);
  winRef.current = win;

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    setPad(el.clientWidth / 2);
    el.scrollLeft = center((win[0] + win[1]) / 2);
    const ro = new ResizeObserver(() => setPad(el.clientWidth / 2));
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* окно пришло снаружи (день, точка вечера, «к нему»): лента едет к нему сама */
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    if (sent.current[0] === win[0] && sent.current[1] === win[1]) return;
    sent.current = win;
    animating.current = true;
    /* окно шире экрана — встаём на его начало: иначе ручки обе за кадром
       и непонятно, где выбранный промежуток начинается */
    const wide = (win[1] - win[0]) * PX_PER_MIN > el.clientWidth - 40;
    const target = Math.max(0, wide ? at(win[0]) - 20 : center((win[0] + win[1]) / 2));
    el.scrollTo({ left: target, behavior: 'smooth' });
    if (timer.current) clearTimeout(timer.current);
    const started = Date.now();
    const settle = () => {
      if (Math.abs(el.scrollLeft - target) > 2 && Date.now() - started < 1400) {
        timer.current = setTimeout(settle, 60);
        return;
      }
      animating.current = false;
    };
    timer.current = setTimeout(settle, 60);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [win, center]);

  useEffect(
    () => () => {
      cancelAnimationFrame(raf.current);
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const width = (to - from) * PX_PER_MIN + pad * 2;
  const at = (m: number) => pad + (m - from) * PX_PER_MIN;

  /* экранная точка → минуты в ленте */
  const timeAt = (clientX: number) => {
    const el = box.current;
    if (!el) return from;
    const r = el.getBoundingClientRect();
    return from + (clientX - r.left + el.scrollLeft - pad) / PX_PER_MIN;
  };

  const emit = (a: number, b: number) => {
    sent.current = [a, b];
    onWin(a, b);
  };

  /* применяем текущее положение пальца: край окна или всё окно целиком */
  const apply = () => {
    const d = drag.current;
    if (!d) return;
    const [a, b] = winRef.current;
    const t = timeAt(pointerX.current);
    if (d.kind === 'start') {
      const next = clamp(snap(t), from, b - MIN_SPAN);
      if (next !== a) emit(next, b);
    } else if (d.kind === 'end') {
      const next = clamp(snap(t), a + MIN_SPAN, to);
      if (next !== b) emit(a, next);
    } else {
      const span = d.b - d.a;
      const start = clamp(d.a + t - timeAt(d.x), from, to - span);
      const snapped = snap(start);
      if (snapped !== a) emit(snapped, snapped + span);
    }
  };

  /* у края экрана лента сама подкручивается, иначе окно за двое суток не выставить */
  const tick = () => {
    const el = box.current;
    if (!el || !drag.current) return;
    const r = el.getBoundingClientRect();
    const x = pointerX.current;
    let dx = 0;
    if (x < r.left + EDGE) dx = -Math.min(14, (r.left + EDGE - x) / 3);
    else if (x > r.right - EDGE) dx = Math.min(14, (x - (r.right - EDGE)) / 3);
    if (dx) {
      el.scrollLeft += dx;
      apply();
    }
    raf.current = requestAnimationFrame(tick);
  };

  const startDrag = (kind: 'start' | 'end' | 'move') => (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    const [a, b] = winRef.current;
    drag.current = { kind, id: e.pointerId, x: e.clientX, a, b };
    pointerX.current = e.clientX;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(tick);
  };

  const dragMove = (e: React.PointerEvent) => {
    if (!drag.current || drag.current.id !== e.pointerId) return;
    e.stopPropagation();
    pointerX.current = e.clientX;
    apply();
  };

  const dragEnd = (e: React.PointerEvent) => {
    if (!drag.current || drag.current.id !== e.pointerId) return;
    drag.current = null;
    cancelAnimationFrame(raf.current);
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      /* уже отпущено */
    }
  };

  const hours: number[] = [];
  for (let m = Math.ceil(from / 60) * 60; m <= to; m += 60) hours.push(m);

  const marks: { start: number; items: MapEvent[] }[] = [];
  for (const e of events) {
    const { start } = eventSpan(e);
    if (start < from || start > to) continue;
    const same = marks.find((m) => m.start === start);
    if (same) same.items.push(e);
    else marks.push({ start, items: [e] });
  }

  const a = clamp(win[0], from, to);
  const b = clamp(win[1], from, to);

  return (
    <div
      className="rail"
      data-from={a}
      data-to={b}
      aria-label={`Промежуток ${clockOf(a).label}, ${clockOf(a).time} — ${clockOf(b).time}`}
    >
      <div className="railline" />
      <div
        className="railscroll"
        ref={box}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
          e.preventDefault();
          const step = (e.shiftKey ? 60 : 15) * (e.key === 'ArrowLeft' ? -1 : 1);
          const a2 = clamp(a + step, from, to - MIN_SPAN);
          emit(a2, Math.min(b + step, to));
        }}
        onWheel={(e) => {
          if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
          const el = box.current;
          if (el) el.scrollLeft += e.deltaY;
        }}
        onPointerDown={(e) => {
          if (e.pointerType !== 'mouse' || e.button !== 0) return;
          const el = box.current;
          if (!el) return;
          moved.current = false;
          scroll.current = { x: e.clientX, left: el.scrollLeft, id: e.pointerId, grabbed: false };
        }}
        onPointerMove={(e) => {
          const s = scroll.current;
          if (!s || s.id !== e.pointerId) return;
          const el = box.current;
          if (!el) return;
          const dx = e.clientX - s.x;
          if (Math.abs(dx) <= 4) return;
          if (!s.grabbed) {
            s.grabbed = true;
            moved.current = true;
            el.setPointerCapture(e.pointerId);
            el.classList.add('drag');
          }
          el.scrollLeft = s.left - dx;
        }}
        onPointerUp={(e) => {
          const s = scroll.current;
          if (!s || s.id !== e.pointerId) return;
          const el = box.current;
          scroll.current = null;
          el?.classList.remove('drag');
          if (!s.grabbed) return;
          try {
            el?.releasePointerCapture(e.pointerId);
          } catch {
            /* уже отпущено */
          }
        }}
        onPointerCancel={() => {
          scroll.current = null;
          box.current?.classList.remove('drag');
        }}
      >
        <div className="railtrack" style={{ width }}>
          {/* окно: тянется целиком за тело, края — ручками */}
          <div
            className="rband"
            style={{ left: at(a), width: Math.max(10, at(b) - at(a)) }}
            onPointerDown={startDrag('move')}
            onPointerMove={dragMove}
            onPointerUp={dragEnd}
            onPointerCancel={dragEnd}
          >
            <span
              className="rh l"
              role="slider"
              tabIndex={0}
              aria-label="Начало промежутка"
              aria-valuemin={from}
              aria-valuemax={b - MIN_SPAN}
              aria-valuenow={a}
              aria-valuetext={`${clockOf(a).label}, ${clockOf(a).time}`}
              onPointerDown={startDrag('start')}
              onPointerMove={dragMove}
              onPointerUp={dragEnd}
              onPointerCancel={dragEnd}
            />
            <span
              className="rh r"
              role="slider"
              tabIndex={0}
              aria-label="Конец промежутка"
              aria-valuemin={a + MIN_SPAN}
              aria-valuemax={to}
              aria-valuenow={b}
              aria-valuetext={`${clockOf(b).label}, ${clockOf(b).time}`}
              onPointerDown={startDrag('end')}
              onPointerMove={dragMove}
              onPointerUp={dragEnd}
              onPointerCancel={dragEnd}
            />
          </div>

          {hours.map((m) => {
            const c = clockOf(m);
            const two = Number(c.time.slice(0, 2)) % 2 === 0 && c.time.endsWith(':00');
            return (
              <span key={m} className={`railhour ${two ? 'two' : ''}`} style={{ left: at(m) }}>
                <i />
                {two && <em>{c.time}</em>}
              </span>
            );
          })}

          {Array.from({ length: Math.ceil((to - from) / 1440) }, (_, i) => {
            const m = Math.ceil(from / 1440) * 1440 + i * 1440;
            if (m > to) return null;
            const c = clockOf(m);
            return (
              <span key={`d${m}`} className="railday" style={{ left: at(m) }}>
                <b>{c.label}</b>
              </span>
            );
          })}

          {marks.map(({ start, items }) => {
            const lead = items.find((i) => i.frames > 0) ?? items[0];
            return (
              <button
                key={start}
                className={`raildot ${items.some((i) => i.frames > 0) ? 'on' : ''} ${items.length > 1 ? 'multi' : ''}`}
                style={{ left: at(start) }}
                onClick={() => {
                  if (moved.current) return;
                  onEvent?.(lead.id);
                }}
                aria-label={lead.title}
                title={items.map((i) => i.title).join(' · ')}
              />
            );
          })}

          <span className="railnow" style={{ left: at(now) }} />
        </div>
      </div>
    </div>
  );
}
