'use client';

import { useState } from 'react';
import { DAYS } from '@/lib/data';

/* Календарь демо: июль 2026, вечера живут с 10 по 16 июля — остальные дни не выбрать.
   Месяц считаем по-настоящему (первое июля 2026 — среда), чтобы сетка была как у людей. */
const YEAR = 2026;
const MONTH = 6; // июль
const FIRST = 0;
const LAST = DAYS.length - 1;

/* четверти часа: другим шагом окно всё равно не двигается */
const TIMES = Array.from({ length: 96 }, (_, i) => i * 15);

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

  const tap = (day: number) => {
    if (day === dayA && day === dayB) return;
    /* первый тап — начало, второй — конец; тап раньше начала тянет начало назад */
    if (day >= dayA) setDayB(day);
    else setDayA(day);
  };

  const start = dayA * 1440 + fromMin;
  const endRaw = dayB * 1440 + Math.max(toMin, 1);
  const gap = dayB > dayA ? 360 : 180;
  const end = Math.min(Math.max(endRaw, start + gap), 7 * 1440);
  const from = Math.max(0, Math.min(start, 7 * 1440 - gap));
  const total = count(from, end);

  /* сетка месяца: недели с понедельника, дни вне июля — приглушены */
  const cells: { day: number; date: number }[] = [];
  const lead = new Date(YEAR, MONTH, 1).getDay(); // 0 = воскресенье
  const shift = (lead + 6) % 7;
  for (let i = 0; i < shift; i++) cells.push({ day: 0, date: 0 });
  const daysIn = new Date(YEAR, MONTH + 1, 0).getDate();
  for (let d = 1; d <= daysIn; d++) cells.push({ day: d, date: d });
  while (cells.length % 7) cells.push({ day: 0, date: 0 });

  const pickable = (d: number) => {
    const i = DAYS.findIndex((x) => Number(x.label.split(' ')[0]) === d);
    return i >= FIRST && i <= LAST ? i : -1;
  };

  return (
    <div className="calwrap">
      <div className="calhead">
        <b>Когда</b>
        <button onClick={onClose}>Готово</button>
      </div>

      <div className="calmon">
        <span className="off" aria-hidden="true">‹</span>
        <b>
          {new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' }).format(
            new Date(YEAR, MONTH, 1),
          )}
        </b>
        <span className="off" aria-hidden="true">›</span>
      </div>

      <div className="caldow">
        {['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'].map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>

      <div className="calgrid">
        {cells.map((c, i) => {
          const idx = c.date ? pickable(c.date) : -1;
          const on = idx >= dayA && idx <= dayB;
          const edge = on && idx === dayA ? 's' : on && idx === dayB ? 'e' : on ? 'm' : '';
          return (
            <button
              key={i}
              className={`${on ? 'on ' : ''}${edge}`.trim()}
              disabled={idx < 0}
              aria-pressed={on}
              onClick={() => idx >= 0 && tap(idx)}
            >
              {c.date || ''}
            </button>
          );
        })}
      </div>

      <div className="calflds">
        <label className="calfld">
          <small>с</small>
          <b>{DAYS[dayA].label.split(' ')[0]} июля</b>
          <select value={fromMin} onChange={(e) => setFromMin(Number(e.target.value))}>
            {TIMES.map((m) => (
              <option key={m} value={m}>
                {clock(m)}
              </option>
            ))}
          </select>
        </label>
        <label className="calfld">
          <small>по</small>
          <b>{DAYS[dayB].label.split(' ')[0]} июля</b>
          <select value={toMin} onChange={(e) => setToMin(Number(e.target.value))}>
            {[...TIMES.slice(1), 1440].map((m) => (
              <option key={m} value={m}>
                {clockEnd(m)}
              </option>
            ))}
          </select>
        </label>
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
        <button className="cta" onClick={() => onApply(from, end)}>
          Показать {total}
        </button>
      </div>

      <div className="calhint">первый тап — начало, второй — конец</div>
    </div>
  );
}
