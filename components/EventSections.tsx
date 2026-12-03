'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import Tile from './Tile';
import { frames, type Moment } from '@/lib/data';

/* Часы на общей шкале: 25:20 показываем как 01:20 — гость видит время мероприятия, не сутки. */
const clock = (m: number) => {
  const rest = ((Math.round(m) % 1440) + 1440) % 1440;
  return `${String(Math.floor(rest / 60)).padStart(2, '0')}:${String(rest % 60).padStart(2, '0')}`;
};

/* тихая ссылка не показывает часы: счётчик кадров остаётся, время уходит */
const metaOf = (m: Moment, hideTime: boolean) =>
  `${frames(m.count)}${
    m.rest || hideTime ? '' : ` · ${m.mine ? 'только что' : `${clock(m.from)}–${clock(m.to)}`}`
  }`;

/* Содержание и секции — один экран: строка содержания не открывает новый экран,
   а прокручивает к своей секции. Заголовок секции липнет к верху списка, поэтому
   после перехода название на месте, а кадры идут сразу под ним. */
export default function EventSections({
  moments,
  box,
  picked,
  onTap,
  onLong,
  onBuy,
  hideTime = false,
}: {
  moments: Moment[];
  box: RefObject<HTMLDivElement | null>;
  picked: number[];
  onTap: (id: number) => void;
  onLong: (id: number) => void;
  /* белая кнопка у названия секции: покупается этот момент, а не всё мероприятие */
  onBuy: (i: number) => void;
  /* у тихой ссылки часы моментов не показываем */
  hideTime?: boolean;
}) {
  const [stuck, setStuck] = useState(-1);
  const heads = useRef<(HTMLDivElement | null)[]>([]);
  const secs = useRef<(HTMLElement | null)[]>([]);

  /* «↑» есть только у прилипшего заголовка: у каждой секции она повторялась бы
     восемь раз и читалась как часть названия */
  useEffect(() => {
    const sc = box.current;
    if (!sc) return;
    let raf = 0;
    const paint = () => {
      raf = 0;
      const edge = sc.getBoundingClientRect().top + 3;
      let at = -1;
      heads.current.forEach((h, i) => {
        if (!h) return;
        const r = h.getBoundingClientRect();
        if (r.top <= edge && r.bottom > edge) at = i;
      });
      setStuck(at);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(paint);
    };
    paint();
    sc.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      sc.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [box, moments.length]);

  /* Переход без шага истории: «назад» в браузере уводит с мероприятия, а не листает
     секции — иначе кнопка «‹» в шапке ведёт себя неожиданно. Возврат — «↑».
     Едем плавно: телепорт через пол-экрана читался как «страница перезагрузилась». */
  const jump = (e: React.MouseEvent<HTMLAnchorElement>, i: number) => {
    const sc = box.current;
    const sec = secs.current[i];
    if (!sc || !sec) return;
    e.preventDefault();
    const top = sc.scrollTop + sec.getBoundingClientRect().top - sc.getBoundingClientRect().top;
    sc.scrollTo({ top, behavior: 'smooth' });
    try {
      history.replaceState(null, '', `${location.pathname}${location.search}#m-${i}`);
    } catch {
      /* история недоступна — переход всё равно работает */
    }
  };

  const toIndex = () => {
    const sc = box.current;
    if (!sc) return;
    sc.scrollTo({ top: 0, behavior: 'smooth' });
    try {
      history.replaceState(null, '', `${location.pathname}${location.search}`);
    } catch {
      /* история недоступна — просто вернулись наверх */
    }
  };

  return (
    <>
      <div className="eidx">
        <div className="cap">Моменты · {moments.length}</div>
        <div className="rows">
          {moments.map((m, i) => (
            <a key={m.id} href={`#m-${i}`} onClick={(e) => jump(e, i)}>
              <span
                className="cv"
                style={{ backgroundImage: `url(${m.photos[0]?.img})` }}
                aria-hidden="true"
              />
              <span className="tx">
                <b>{m.label}</b>
              </span>
              <i>{metaOf(m, hideTime)}</i>
              <span className="ch" aria-hidden="true">
                ›
              </span>
            </a>
          ))}
        </div>
      </div>

      {moments.map((m, i) => (
        <section
          className="eve-sec"
          id={`m-${i}`}
          key={m.id}
          ref={(el) => {
            secs.current[i] = el;
          }}
        >
          <div
            className={`esh${stuck === i ? ' on' : ''}`}
            ref={(el) => {
              heads.current[i] = el;
            }}
          >
            <b>{m.label}</b>
            <button className="dl" onClick={() => onBuy(i)}>
              Скачать
            </button>
            <span>{metaOf(m, hideTime)}</span>
            <button className="toidx" onClick={toIndex} aria-label="К содержанию">
              ↑
            </button>
          </div>
          <div className="esgrid">
            {m.photos.map((p) => (
              <Tile
                key={p.id}
                photo={p}
                picked={picked.includes(p.id)}
                onTap={onTap}
                onLong={onLong}
              />
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
