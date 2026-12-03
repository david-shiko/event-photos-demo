'use client';

import { useRef, useState } from 'react';
import Drum from './Drum';

/* Лист «Когда» формы мероприятия: тот же месяц сеткой и то же колесо, что на карте.
   Здесь выбирается одно мероприятие, поэтому день один, а конец раньше начала значит
   «после полуночи»: 19:00 → 02:00 — это семь часов, а не минус семнадцать. */
const YEAR = 2026;
const MONTH = 6; // июль — как на карте
const DOW = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];

const pad = (n: number) => String(n).padStart(2, '0');
const clock = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;

export const dayLabel = (day: number) => {
  const d = new Date(YEAR, MONTH, day);
  return `${day} июля, ${DOW[d.getDay()]}`;
};

/* «сколько длится»: 19:00–02:00 → 7 ч */
export const spanLabel = (from: number, to: number) => {
  const span = (to <= from ? to + 1440 : to) - from;
  const h = Math.floor(span / 60);
  const m = span % 60;
  return m ? `${h} ч ${m} мин` : `${h} ч`;
};

export const timeLabel = (from: number, to: number) => `${clock(from)}–${clock(to)}`;

type Props = {
  day: number;
  from: number;
  to: number;
  onApply: (day: number, from: number, to: number) => void;
};

export default function WhenSheet({ day, from, to, onApply }: Props) {
  const [d, setD] = useState(day);
  const [a, setA] = useState(from);
  const [b, setB] = useState(to);
  /* колесо правит одно поле за раз: «с» или «по», выбранное и подсвечено */
  const [active, setActive] = useState<'from' | 'to'>('from');
  /* месяц листается стрелками и свайпом по заголовку, как на карте */
  const [month, setMonth] = useState(MONTH);
  const swipe = useRef<{ id: number; x: number; done: boolean } | null>(null);

  const after = b <= a; // конец на следующих сутках
  const hour = active === 'from' ? Math.floor(a / 60) : Math.floor(b / 60);
  const minute = active === 'from' ? a % 60 : b % 60;

  const cells: (number | null)[] = [];
  const lead = new Date(YEAR, month, 1).getDay(); // 0 — воскресенье
  for (let i = 0; i < (lead + 6) % 7; i++) cells.push(null);
  const daysIn = new Date(YEAR, month + 1, 0).getDate();
  for (let i = 1; i <= daysIn; i++) cells.push(i);
  while (cells.length % 7) cells.push(null);

  const flip = (dir: number) => {
    const next = Math.min(11, Math.max(0, month + dir));
    if (next !== month) setMonth(next);
  };

  const putHour = (h: number) => {
    if (active === 'from') setA(h * 60 + minute);
    else setB(h * 60 + minute);
  };
  const putMinute = (m: number) => {
    if (active === 'from') setA(hour * 60 + m);
    else setB(hour * 60 + m);
  };

  return (
    <div className="calwrap" data-day={d} data-from={a} data-to={b} data-after={after ? '1' : '0'}>
      <div className="calhead">
        <b>Когда</b>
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
        {['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'].map((x) => (
          <span key={x}>{x}</span>
        ))}
      </div>

      <div className="calgrid">
        {cells.map((c, i) => {
          /* день мероприятия один и только в июле: остальные месяцы листаются, но пусты */
          const on = month === MONTH && c === d;
          return (
            <button
              key={i}
              className={on ? 'on s e' : ''}
              disabled={month !== MONTH || !c}
              aria-pressed={on}
              onClick={() => c && setD(c)}
            >
              {c ?? ''}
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
          <b>{clock(a)}</b>
          <i>{dayLabel(d).split(',')[0]}</i>
        </button>
        <span className="caldash" aria-hidden="true">
          —
        </span>
        <button
          className={`calval ${active === 'to' ? 'on' : ''}`}
          onClick={() => setActive('to')}
          aria-pressed={active === 'to'}
        >
          <small>по</small>
          <b>{clock(b)}</b>
          <i>{after ? 'на следующий день' : dayLabel(d).split(',')[0]}</i>
        </button>
      </div>

      <div className="caldrums">
        <Drum
          n={24}
          value={hour}
          label={active === 'from' ? 'час начала' : 'час конца'}
          fmt={pad}
          onPick={putHour}
        />
        <span className="ccolon" aria-hidden="true">
          :
        </span>
        <Drum n={60} value={minute} label="минуты" fmt={pad} onPick={putMinute} />
      </div>

      <div className="calbtns">
        <button className="cta" onClick={() => onApply(d, a, b)}>
          Готово · {spanLabel(a, b)}
        </button>
      </div>
    </div>
  );
}
