'use client';

import Link from 'next/link';
import { useState } from 'react';
import Shell from './Shell';
import Back from './Nav';
import { asset, frames, mapEvents, plural } from '@/lib/data';

/* Публичная страница фотографа: что видит клиент по ссылке vecher.ru/p/smirnova.
   Контакты не написаны на странице — их открывают кнопкой, и это считаем. */
export default function PublicProfile({ handle }: { handle: string }) {
  const [contacts, setContacts] = useState(false);
  const shows = mapEvents.slice(0, 3);
  const total = shows.reduce((s, e) => s + e.frames, 0);

  return (
    <Shell
      active="Портфолио"
      title="Профиль фотографа"
      caption="Страница, которую видит клиент: съёмки, контакты по нажатию и ничего лишнего."
      note={
        <>
          <b>Контакты за кнопкой.</b> Клик считается метрикой: видно, сколько людей дошли до
          телефона, а не только открыли профиль.
        </>
      }
    >
      <div className="top">
        <Back className="rb" fallback="/profile/" label="Назад" />
        <span className="ttl">Профиль</span>
        <span className="act">{handle}</span>
      </div>

      <div className="cab nv"><div className="pad">
        <div className="pub">
          <div className="av">АС</div>
          <div className="nm">Анна Смирнова</div>
          <div className="rl">фотограф · снимает на заказ · Москва</div>
          <button className="cta" onClick={() => setContacts(!contacts)}>
            {contacts ? '+7 916 204-18-33 · anna@smirnova.ru' : 'Показать контакты'}
          </button>
          <div className="cnt">
            <b>{shows.length}</b> съёмки · <b>{total}</b> {plural(total, 'кадр', 'кадра', 'кадров')}
          </div>
        </div>

        <div className="pcap">Съёмки</div>
        <div className="plist">
          {shows.map((ev) => (
            <Link key={ev.id} href={`/e/${ev.id}/`}>
              <span className="cv" style={{ backgroundImage: `url(${asset(ev.cover ?? '/img/p1.jpg')})` }} aria-hidden />
              <span className="tx">
                <b>{ev.title}</b>
                <span>
                  {ev.when.replace(/,.*$/, '')} · {frames(ev.frames)}
                </span>
              </span>
              <span className="ch">›</span>
            </Link>
          ))}
        </div>
        </div>
      </div>
    </Shell>
  );
}
