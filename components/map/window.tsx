'use client';

/* Окно времени на карте: «сейчас» демо, окно по умолчанию, окно мероприятия и память возврата.
   Всё это — арифметика минут и две записи в sessionStorage, поэтому живёт вне компонента. */
import type { Win } from '@/components/TimeRail';
import { eventSpan, mapEvents, type MapEvent } from '@/lib/data';

const NOW = 1440 + 21 * 60 + 40; // 11 июля, 21:40 — «сейчас» в демо
export const START = 0; // 10 июля, 00:00
export const END = 7 * 1440; // 17 июля, 00:00
/* Окно по умолчанию — «сейчас» и шесть часов в обе стороны. Сброс возвращает к нему,
   а не к придуманному мероприятию: карта открывается на том, что идёт прямо сейчас.
   Края ставим на целый час: иначе кружки висят между делениями ленты, и выбор
   «19:40–23:40» на шкале часов читается как обрубок у полуночи. */
const hourOf = (m: number) => Math.round(m / 60) * 60;
export const OPEN: Win = [hourOf(NOW - 360), hourOf(NOW + 360)];

export const onMap = mapEvents.filter((e) => !e.hidden);

/* стрелка сброса: возвращает окно к «сейчас» ± шесть часов */
export const RST = () => (
  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4.6 9.4A8 8 0 1 1 5.2 15" />
    <path d="M4.2 4.4v5.2h5.2" />
  </svg>
);

/* окно вокруг мероприятия: за полчаса до начала и после конца */
export const winOf = (e: MapEvent): Win => {
  const { start, end } = eventSpan(e);
  return [Math.max(START, start - 30), Math.min(END, end + 30)];
};

/* вернулись из мероприятия: окно и камера те же, что были при уходе.
   Своя память, а не окно по умолчанию, иначе фильтр сбрасывался на каждом возврате. */
export const BACK = 'ep:map-back';
export const WIN_KEY = 'ep:map-win';

export const startWin = (): Win => {
  try {
    if (sessionStorage.getItem(BACK) !== '1') return OPEN;
    if (new URLSearchParams(window.location.search).get('pin')) return OPEN;
    const raw = JSON.parse(sessionStorage.getItem(WIN_KEY) ?? 'null') as unknown;
    if (!Array.isArray(raw) || raw.length !== 2) return OPEN;
    const [a, b] = raw as [number, number];
    if (![a, b].every((v) => typeof v === 'number' && Number.isFinite(v))) return OPEN;
    if (a < 0 || b > 7 * 1440 || b - a < 180) return OPEN;
    return [a, b];
  } catch {
    return OPEN;
  }
};
