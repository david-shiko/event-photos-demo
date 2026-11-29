'use client';

import { useEffect, useRef } from 'react';

/* Барабан как в будильнике: крутишь список, в середине окна стоит выбранное.
   Родная прокрутка + scroll-snap: палец и колесо мыши работают сами, без своего драга. */
export const DRUM_ITEM = 34;
const VISIBLE = 3;

type Props = {
  n: number;
  value: number;
  label: string;
  fmt: (i: number) => string;
  onPick: (i: number) => void;
};

export default function Drum({ n, value, label, fmt, onPick }: Props) {
  const box = useRef<HTMLDivElement>(null);
  /* пока колесо ставим из кода, его scroll не считается выбором человека */
  const quiet = useRef(false);
  /* значение пришло от прокрутки: обратно его не докручиваем, иначе колесо
     дёргается под пальцем — на минутах это видно сильнее всего */
  const fromScroll = useRef(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => {
      if (quiet.current) return;
      const i = Math.max(0, Math.min(n - 1, Math.round(el.scrollTop / DRUM_ITEM)));
      if (i !== value) {
        fromScroll.current = true;
        onPick(i);
      }
    };
    el.addEventListener('scroll', read, { passive: true });
    return () => el.removeEventListener('scroll', read);
  }, [n, value, onPick]);

  /* значение сменили снаружи (переключили «с»/«по») — колесо встаёт на него */
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    if (fromScroll.current) {
      fromScroll.current = false;
      /* колесо уже стоит на этом значении — не трогаем его под пальцем */
      if (Math.round(el.scrollTop / DRUM_ITEM) === value) return;
    }
    const want = value * DRUM_ITEM;
    if (Math.abs(el.scrollTop - want) < 1) return;
    quiet.current = true;
    el.scrollTop = want;
    const t = window.setTimeout(() => {
      quiet.current = false;
    }, 80);
    return () => window.clearTimeout(t);
  }, [value, n]);

  return (
    <div
      className="drum"
      ref={box}
      role="listbox"
      aria-label={label}
      tabIndex={0}
      style={{ height: `${DRUM_ITEM * VISIBLE}px` }}
      onKeyDown={(e) => {
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
        e.preventDefault();
        const next = Math.max(0, Math.min(n - 1, value + (e.key === 'ArrowUp' ? -1 : 1)));
        if (next !== value) onPick(next);
      }}
    >
      <span className="dpad" aria-hidden="true" />
      {Array.from({ length: n }, (_, i) => (
        <button
          key={i}
          type="button"
          className={i === value ? 'on' : ''}
          aria-selected={i === value}
          onClick={() => {
            onPick(i);
            const el = box.current;
            if (el) el.scrollTop = i * DRUM_ITEM;
          }}
        >
          {fmt(i)}
        </button>
      ))}
      <span className="dpad" aria-hidden="true" />
    </div>
  );
}
