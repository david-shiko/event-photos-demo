'use client';

import Link from 'next/link';
import { useState } from 'react';
import Shell from './Shell';
import Back from './Nav';
import { asset, frames, mapEvents, plural } from '@/lib/data';

/* Портфолио: список съёмок. Тумблер «Отображать» показывает съёмку в витрине,
   строка под ним говорит правду о кадрах — сколько в портфолио и сколько забрал организатор. */

/* какие съёмки взяты в витрину и сколько кадров у каждой спрятал организатор */
const HIDDEN = [2, 0, 0];

export default function Profile() {
  const [on, setOn] = useState<boolean[]>(HIDDEN.map(() => true));
  const [contacts, setContacts] = useState(true);
  const shows = mapEvents.slice(0, HIDDEN.length);
  const total = shows.reduce((s, e) => s + e.frames, 0);

  return (
    <Shell
      active="Портфолио"
      title="Портфолио"
      caption="Витрина — это съёмки, а не стена кадров. Съёмку видно, только если тумблер включён."
      note={
        <>
          <b>Портфолио не наполняется само.</b> Каждая съёмка появляется в витрине отдельным
          решением, и его видно в списке.
        </>
      }
    >
      <div className="top">
        <Back className="rb" fallback="/" label="Назад" />
        <span className="ttl">Портфолио</span>
        <span className="act">{on.some(Boolean) ? 'открыт по ссылке' : 'закрыт'}</span>
      </div>

      <div className="cab nv"><div className="pad">
        <div className="purl">
          <b>vecher.ru/p/smirnova</b>
          <Link href="/p/smirnova/">Открыть как гость</Link>
        </div>
        <div className="pnum">
          <b>{shows.length}</b> съёмки · <b>{total}</b> {plural(total, 'кадр', 'кадра', 'кадров')}
        </div>

        <button className="accsw" onClick={() => setContacts(!contacts)} aria-pressed={contacts}>
          <span className="l">
            <b>Показать контакты</b>
            <span>телефон и почту из «Моих данных»</span>
          </span>
          <span className={`tg ${contacts ? 'on' : ''}`}>
            <i />
          </span>
        </button>

        <div className="pcap">Съёмки</div>

        {shows.map((ev, i) => {
          const hidden = HIDDEN[i];
          const inPortfolio = Math.max(0, ev.frames - hidden);
          const n = `${inPortfolio} ${plural(inPortfolio, 'кадр', 'кадра', 'кадров')}`;
          const line = on[i] ? (hidden > 0 ? `${n} в портфолио` : n) : 'скрыто из портфолио';
          return (
            <div className={`evc${on[i] ? '' : ' off'}`} key={ev.id}>
              <div className="r">
                <span className="cv" style={{ backgroundImage: `url(${asset(ev.cover ?? '/img/p1.jpg')})` }} aria-hidden />
                <Link className="tx" href={`/e/${ev.id}/`}>
                  <b>{ev.title}</b>
                  <span>
                    {ev.when.replace(/,.*$/, '')} · {frames(ev.frames)}
                  </span>
                </Link>
                <button
                  className="tgw"
                  onClick={() => setOn(on.map((v, k) => (k === i ? !v : v)))}
                  role="switch"
                  aria-checked={on[i]}
                  aria-label={`Показывать «${ev.title}» в портфолио`}
                >
                  <span className="l">Отображать</span>
                  <span className={`sww${on[i] ? ' on' : ''}`}>
                    <i />
                  </span>
                </button>
              </div>
              <div className="p">
                <span>{line}</span>
                {on[i] && hidden > 0 && (
                  <>
                    <span className="sep">·</span>
                    <span>{hidden} скрыто организатором</span>
                  </>
                )}
              </div>
            </div>
          );
        })}

        <div className="pfoot2">
          Портфолио видят все, у кого есть ссылка. Галереи мероприятий это не открывает: кадры
          смотрит только тот, у кого есть ссылка на мероприятие.
        </div>
        </div>
      </div>
    </Shell>
  );
}
