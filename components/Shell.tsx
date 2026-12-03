'use client';

import Link from 'next/link';
import { useState } from 'react';
import { mapEvents, evenings, frames } from '@/lib/data';

/* пример мероприятия для меню — первый из данных, а не записанный в код адрес */
const sample = mapEvents.find((e) => e.featured) ?? mapEvents[0];

const NAV = [
  { href: '/', label: 'Карта', icon: '1' },
  { href: `/e/${sample.id}/`, label: 'Мероприятие', icon: '2' },
  { href: '/u/', label: 'Загрузка', icon: '3' },
  { href: '/photographer/', label: 'Кабинет', icon: '4' },
  { href: '/new/', label: 'Новое мероприятие', icon: '5' },
  { href: '/disk/', label: 'Облако', icon: '6' },
  { href: '/account/', label: 'Мои данные', icon: '7' },
  { href: '/profile/', label: 'Портфолио', icon: '8' },
];

const total = mapEvents.reduce((s, e) => s + e.frames, 0);
const people = mapEvents.reduce((s, e) => s + e.sources, 0);

export default function Shell({
  children,
  active,
  title,
  caption,
  note,
}: {
  children: React.ReactNode;
  active: string;
  title: string;
  caption: string;
  note: React.ReactNode;
}) {
  const [menu, setMenu] = useState(false);

  return (
    <>
      <div className="demo">
        <aside className="side">
          <div className="brand">
            <span className="dot" />
            мероприятие
          </div>
          <h1 className="promise">
            Все кадры мероприятия
            <br />в одной ссылке.
          </h1>
          <div className="proof">
            <b>{total}</b> кадров · <b>{evenings(mapEvents.length)}</b> · <b>{people}</b> человек
            снимали
            <span>одна ночь в Москве, 11 июля</span>
          </div>

          <nav className="nav">
            {NAV.map((item) => (
              <Link key={item.href} href={item.href} className={item.label === active ? 'on' : ''}>
                <i>{item.icon}</i>
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="claim">{caption}</div>
          <div className="note">{note}</div>
        </aside>

        <div className="phone">
          <div className="screen">{children}</div>
        </div>
      </div>

      {/* Демо-переключатель живёт только на карте — там он как элемент слоёв карты.
          На остальных экранах он бы лежал поверх кадров и кнопок; выйти с них есть куда. */}
      {active === 'Карта' && (
        <button className="fab" onClick={() => setMenu(true)} aria-label="Экраны демо">
          ☰ Экраны
        </button>
      )}
      {menu && (
        <div className="menu" onClick={() => setMenu(false)}>
          <div className="in" onClick={(e) => e.stopPropagation()}>
            <div className="t">{title}</div>
            {NAV.map((item) => (
              <Link key={item.href} href={item.href} onClick={() => setMenu(false)}>
                {item.label}
              </Link>
            ))}
            <div className="sub">
              {frames(total)} с {mapEvents.length} мероприятий. Демо на мок-данных, фото — Unsplash, CC0.
            </div>
          </div>
        </div>
      )}
    </>
  );
}
