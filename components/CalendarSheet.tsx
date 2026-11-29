'use client';

import { useRef, useState } from 'react';
import { DAYS } from '@/lib/data';
import Drum from './Drum';

/* Календарь демо: июль 2026, вечера живут с 10 по 16 июля — остальные дни не выбрать.
   Месяц считаем по-настоящему (первое июля 2026 — среда), чтобы сетка была как у людей. */
const YEAR = 2026;
const MONTH = 6; // июль
const FIRST = 0;
const LAST = DAYS.length - 1;
const MIN = 1440;

const pad = (n: number) => String(n).padStart(2, '0');
const clock = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
/* «24:00» вместо «00:00» в конце диапазона: так видно, что это конец суток */
const clockEnd = (m: number) => (m === 1440 ? '24:00' : clock(m));

type Props = {
  a: number;
  b: number;
  count: (a: number, b: number) => number;
  onApply: (a: number, b: number) => void;
  onClose: () => void;
};

export default function CalendarSheet({ a, b, count, onApply, onClose }: Props) {
  const [dayA, setDayA] = useState(() => Math.floor(a / 1440));
  const [dayB, setDayB] = useState(() => Math.floor((b - 1) / 1440));
  const [fromMin, setFromMin] = useState(() => a % 1440);
  const [toMin, setToMin] = useState(() => {
    const rest = b % 1440;
    return rest === 0 ? 1440 : rest;
  });
  /* колесо правит одно поле за раз: «с» или «по», выбранное подсвечено */
  const [active, setActive] = useState<'from' | 'to'>('from');
  /* месяц листается: стрелками и свайпом по заголовку; вечера живут только в июле */
  const [month, setMonth] = useState(MONTH);
  const drag = useRef<{ a: number; id: number; moved: boolean } | null>(null);
  const swipe = useRef<{ id: number; x: number; done: boolean } | null>(null);

  const gap = dayB > dayA ? 360 : 180;

  /* дни меняются только вместе: окно всегда подряд, без дыр */
  const putDays = (x: number, y: number) => {
    const lo = Math.min(x, y);
    /* окно не длиннее 48 часов: дальше второго дня не тянем */
    const hi = Math.min(Math.max(x, y), lo + 1);
    setDayA(lo);
    setDayB(hi);
    const g = lo === hi ? 180 : 360;
    const start = lo * MIN + fromMin;
    let end = hi * MIN + toMin;
    if (end - start >= g) return;
    /* конец не ближе шага: сперва тянем его к концу суток, потом отступаем началом */
    const wantTo = Math.min(1440, start + g - hi * MIN);
    setToMin(wantTo);
    end = hi * MIN + wantTo;
    if (end - start < g) setFromMin(Math.max(0, end - g - lo * MIN));
  };

  const tap = (i: number) => {
    if (i === dayA && i === dayB) return;
    /* второй день рядом — расширяем; далёкий тап переносит окно на этот день */
    if (i === dayB + 1) putDays(dayA, i);
    else if (i === dayA - 1) putDays(i, dayB);
    else putDays(i, i);
  };

  const setFrom = (m: number) => {
    setFromMin(m);
    const start = dayA * MIN + m;
    const end = dayB * MIN + toMin;
    if (end - start < gap) setToMin(Math.min(1440, Math.max(1, start + gap - dayB * MIN)));
  };

  const setTo = (m: number) => {
    const v = Math.max(1, Math.min(1440, m));
    setToMin(v);
    const start = dayA * MIN + fromMin;
    const end = dayB * MIN + v;
    if (end - start < gap) setFromMin(Math.max(0, end - gap - dayA * MIN));
  };

  const start = dayA * MIN + fromMin;
  const end = Math.min(Math.max(dayB * MIN + Math.max(toMin, 1), start + gap), 7 * MIN);
  const from = Math.max(0, Math.min(start, 7 * MIN - gap));
  const total = count(from, end);

  /* сетка месяца: недели с понедельника, дни вне месяца — приглушены */
  const cells: { day: number; date: number }[] = [];
  const lead = new Date(YEAR, month, 1).getDay(); // 0 = воскресенье
  const shift = (lead + 6) % 7;
  for (let i = 0; i < shift; i++) cells.push({ day: -1, date: 0 });
  const daysIn = new Date(YEAR, month + 1, 0).getDate();
  for (let d = 1; d <= daysIn; d++) cells.push({ day: d, date: d });
  while (cells.length % 7) cells.push({ day: -1, date: 0 });

  /* выбрать можно только вечера демо: они все в июле */
  const pickable = (d: number) => {
    if (month !== MONTH) return -1;
    const i = DAYS.findIndex((x) => Number(x.label.split(' ')[0]) === d);
    return i >= FIRST && i <= LAST ? i : -1;
  };

  const flip = (dir: number) => {
    const next = Math.min(11, Math.max(0, month + dir));
    if (next !== month) setMonth(next);
  };

  /* у конца есть 24:00 — это конец суток, а не полночь следующего дня */
  const hour = active === 'from' ? Math.floor(fromMin / 60) : Math.floor(toMin / 60);
  const minute = active === 'from' ? fromMin % 60 : toMin % 60;

  const idxAt = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y)?.closest('.calgrid button') as HTMLElement | null;
    const raw = el?.dataset.i;
    return raw == null ? -1 : Number(raw);
  };

  return (
    <div
      className="calwrap"
      data-from={from}
      data-to={end}
      data-day-a={dayA}
      data-day-b={dayB}
    >
      <div className="calhead">
        <b>Когда</b>
        <button onClick={onClose}>Готово</button>
      </div>

      <div
        className="calmon"
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          swipe.current = { id: e.pointerId, x: e.clientX, done: false };
        }}
        onPointerMove={(e) => {
          const s = swipe.current;
          if (!s || s.id !== e.pointerId || s.done) return;
          const dx = e.clientX - s.x;
          if (Math.abs(dx) < 36) return;
          s.done = true;
          flip(dx < 0 ? 1 : -1);
        }}
        onPointerUp={() => {
          swipe.current = null;
        }}
        onPointerCancel={() => {
          swipe.current = null;
        }}
      >
        <button
          className="monnav"
          aria-label="Предыдущий месяц"
          disabled={month === 0}
          onClick={() => flip(-1)}
        >
          ‹
        </button>
        <b>
          {new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' }).format(
            new Date(YEAR, month, 1),
          )}
        </b>
        <button
          className="monnav"
          aria-label="Следующий месяц"
          disabled={month === 11}
          onClick={() => flip(1)}
        >
          ›
        </button>
      </div>

      <div className="caldow">
        {['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'].map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>

      <div
        className="calgrid"
        onPointerDown={(e) => {
          const i = idxAt(e.clientX, e.clientY);
          if (i < 0) return;
          e.stopPropagation();
          drag.current = { a: i, id: e.pointerId, moved: false };
          /* захват сразу: палец уходит за пределы клетки, а полоса должна тянуться */
          try {
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          } catch {
            /* синтетический указатель */
          }
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || d.id !== e.pointerId) return;
          let i = idxAt(e.clientX, e.clientY);
          if (i < 0 || i === d.a && !d.moved) return;
          /* тянем только к соседнему дню: 48 часов — потолок окна */
          if (Math.abs(i - d.a) > 1) i = d.a + Math.sign(i - d.a);
          if (i === dayB && i === dayA) return;
          d.moved = true;
          putDays(d.a, i);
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
          if (!d.moved) tap(d.a);
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
      >
        {cells.map((c, i) => {
          const idx = c.date ? pickable(c.date) : -1;
          const on = idx >= dayA && idx <= dayB;
          const edge = on && idx === dayA && idx === dayB ? 's e' : on && idx === dayA ? 's' : on && idx === dayB ? 'e' : on ? 'm' : '';
          return (
            <button
              key={i}
              data-i={idx}
              className={`${on ? 'on ' : ''}${edge}`.trim()}
              disabled={idx < 0}
              aria-pressed={on}
            >
              {c.date || ''}
            </button>
          );
        })}
      </div>

      <div className="calpick">
        <button
          className={`calval ${active === 'from' ? 'on' : ''}`}
          onClick={() => setActive('from')}
          aria-pressed={active === 'from'}
        >
          <small>с</small>
          <b>{clock(fromMin)}</b>
          <i>{DAYS[dayA].label.split(' ')[0]} июля</i>
        </button>
        <span className="caldash" aria-hidden="true">—</span>
        <button
          className={`calval ${active === 'to' ? 'on' : ''}`}
          onClick={() => setActive('to')}
          aria-pressed={active === 'to'}
        >
          <small>по</small>
          <b>{clockEnd(toMin)}</b>
          <i>{DAYS[dayB].label.split(' ')[0]} июля</i>
        </button>
      </div>

      {/* время выбирается колесом: любая минута, а не сетка в четверть часа */}
      <div className="caldrums">
        <Drum
          n={active === 'to' ? 25 : 24}
          value={hour}
          label={active === 'from' ? 'час начала' : 'час конца'}
          fmt={pad}
          onPick={(h) => {
            if (active === 'from') setFrom(h * 60 + minute);
            else if (h >= 24) setTo(1440);
            else setTo(h * 60 + minute);
          }}
        />
        <span className="ccolon" aria-hidden="true">:</span>
        <Drum
          n={60}
          value={minute}
          label="минуты"
          fmt={pad}
          onPick={(m) => {
            if (active === 'from') setFrom(hour * 60 + m);
            else if (hour >= 24) setTo(23 * 60 + m);
            else setTo(hour * 60 + m);
          }}
        />
      </div>

      <div className="calbtns">
        <button
          className="ghost"
          onClick={() => {
            setFromMin(0);
            setToMin(1440);
          }}
        >
          Весь день
        </button>
        <button className="cta" disabled={month !== MONTH} onClick={() => onApply(from, end)}>
          Показать {total}
        </button>
      </div>

      {month === MONTH ? (
        <div className="calhint">тапните два дня или проведите по ним · колесо — любая минута</div>
      ) : (
        <button className="calhint calback" onClick={() => setMonth(MONTH)}>
          в этом месяце вечеров нет · вернуться в июль
        </button>
      )}
    </div>
  );
}
