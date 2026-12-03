'use client';

import { useEffect, useRef, useState } from 'react';

/* Строка авторов над моментами: кто снимал это мероприятие.
   Первый чипс — все кадры, второй — автор с выпадающим «Кто снимал», третий — гости без подписи.
   Один кадр попадает ровно в одну группу: числа в списке и в сетке ниже сходятся. */

export type Who = 'all' | 'guests' | string;

type Author = { name: string; count: number };

export default function WhoChips({
  authors,
  all,
  guests,
  who,
  onPick,
}: {
  authors: Author[];
  all: number;
  guests: number;
  who: Who;
  onPick: (w: Who) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement | null>(null);

  /* тап мимо закрывает список: он висит над кадрами, а не забирает экран */
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);

  const named = authors.find((a) => a.name === who);
  const mine = who !== 'all' && who !== 'guests';
  /* По умолчанию чипс называет роль, а не человека: «Фотограф: Анна Смирнова»
     читалась как заранее выбранный автор, хотя открыт фильтр «Все».
     Имя появляется, только когда автора выбрали руками. */
  const label = mine
    ? `Фотограф: ${named?.name ?? ''}`
    : authors.length > 1
      ? 'Фотографы'
      : 'Фотограф';

  const pick = (w: Who) => {
    setOpen(false);
    onPick(w);
  };

  return (
    <div className="ewho" ref={box}>
      <button className={`c${who === 'all' ? ' on' : ''}`} onClick={() => pick('all')}>
        Все
      </button>
      <button
        className={`c${mine ? ' on' : ''}`}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={`Кто снимал: ${label}`}
      >
        {label}
        <i className="ar" aria-hidden="true">
          ▼
        </i>
      </button>
      <button className={`c${who === 'guests' ? ' on' : ''}`} onClick={() => pick('guests')}>
        Гости · {guests}
      </button>

      {open && (
        <div className="wpop" role="dialog" aria-label="Кто снимал">
          <div className="cap">Кто снимал</div>
          <button onClick={() => pick('all')}>
            <i className="ck" aria-hidden="true">
              {who === 'all' ? '✓' : ''}
            </i>
            Все кадры
            <b className="n">{all}</b>
          </button>
          {authors.map((a) => (
            <button key={a.name} onClick={() => pick(a.name)}>
              <i className="ck" aria-hidden="true">
                {who === a.name ? '✓' : ''}
              </i>
              {a.name}
              <b className="n">{a.count}</b>
            </button>
          ))}
          <button onClick={() => pick('guests')}>
            <i className="ck" aria-hidden="true">
              {who === 'guests' ? '✓' : ''}
            </i>
            Гости
            <b className="n">{guests}</b>
          </button>
        </div>
      )}
    </div>
  );
}
