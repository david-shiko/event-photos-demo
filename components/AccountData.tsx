'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Shell from './Shell';
import Back from './Nav';
import MessengerSheet, { type MsgApp } from './MessengerSheet';
import { readAuth } from '@/lib/auth';

/* Мои данные — один экран для всех. Фотографские поля открываются тумблером
   «Я — фотограф»: без него город и приём заказов не нужны. */

const TG = (
  <span className="ic tg">
    <svg width="14" height="14" viewBox="0 0 24 24" fill="#fff" aria-hidden="true">
      <path d="M21.6 3.4 2.9 10.5c-.9.3-.9 1.5.1 1.8l4.4 1.3 1.7 5.1c.2.7 1.1.9 1.6.3l2.4-2.2 4.5 3.3c.6.4 1.4.1 1.6-.6l3.3-14.5c.2-.9-.7-1.7-1.5-1.4z" />
    </svg>
  </span>
);

const WA = (
  <span className="ic wa">
    <svg width="15" height="15" viewBox="0 0 24 24" fill="#fff" aria-hidden="true">
      <path d="M8.6 7.2c.4-.4 1-.3 1.3.2l1.3 2.3c.2.4.1.9-.2 1.2l-.9.7c.6 1.5 1.7 2.6 3.2 3.2l.7-.9c.3-.3.8-.4 1.2-.2l2.3 1.3c.5.3.6.9.2 1.3l-.8 1c-.4.4-1 .6-1.5.5-3.9-.9-6.8-3.8-7.7-7.7-.1-.5.1-1.1.5-1.5z" />
    </svg>
  </span>
);

const KEY = 'ep.photographer';

/* строка мессенджера: приложение и то, что человек в нём указал */
type Msg = { app: MsgApp; value: string };

export default function AccountData() {
  const [name, setName] = useState('Анна');
  const [phone, setPhone] = useState('+7 916 204-18-33');
  const [mail, setMail] = useState('anna@smirnova.ru');
  const [city, setCity] = useState('Москва');
  /* по умолчанию человек не фотограф: витрина и заказы — его собственный выбор */
  const [ph, setPh] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([
    { app: 'tg', value: '@anna' },
    { app: 'wa', value: '+7 916 204-18-33' },
  ]);
  /* фото профиля: выбранный файл показываем сразу, без загрузки на сервер */
  const [photo, setPhoto] = useState<string | null>(null);
  /* витрина и каталог: строки выглядят как тумблеры и должны ими быть,
     иначе нажатие уходит в пустоту */
  const [open, setOpen] = useState(true);
  const [order, setOrder] = useState(true);
  const [addMsg, setAddMsg] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const a = readAuth();
    if (a?.name) setName(a.name);
    setPh(localStorage.getItem(KEY) === '1');
  }, []);

  const togglePh = () => {
    const next = !ph;
    setPh(next);
    try {
      localStorage.setItem(KEY, next ? '1' : '0');
    } catch {
      /* приватный режим — флаг живёт до перезагрузки */
    }
  };

  return (
    <Shell
      active="Мои данные"
      title="Мои данные"
      caption="Одно место для имени, города и контактов. Заказчики видят их, только если фотограф включил профиль."
      note={
        <>
          <b>Контакты живут здесь, а не в витрине.</b> Витрина решает, что показать; этот экран —
          что о человеке известно.
        </>
      }
    >
      <div className="top">
        <Back className="rb" fallback="/" label="Назад" />
        <span className="ttl">Мои данные</span>
        <span className="act" />
      </div>

      <div className="nv">
        <div className="pad">
          <div className="accav">
            <button
              className={`av${photo ? ' pic' : ''}`}
              aria-label="Загрузить фото профиля"
              onClick={() => file.current?.click()}
              style={photo ? { backgroundImage: `url(${photo})` } : undefined}
            >
              {photo ? '' : name.slice(0, 1).toUpperCase()}
            </button>
            <div>
              <b>Фото профиля</b>
              <button onClick={() => file.current?.click()}>Загрузить другое</button>
            </div>
            <input
              ref={file}
              className="afile"
              type="file"
              accept="image/*"
              aria-label="Выбрать фото профиля"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) setPhoto(URL.createObjectURL(f));
                e.target.value = '';
              }}
            />
          </div>

          <div className="row">
            <span className="l">Имя</span>
            <input value={name} onChange={(e) => setName(e.target.value)} aria-label="Имя" />
          </div>
          <div className="row">
            <span className="l">Телефон</span>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} aria-label="Телефон" />
          </div>
          <div className="row">
            <span className="l">Почта</span>
            <input value={mail} onChange={(e) => setMail(e.target.value)} aria-label="Почта" />
          </div>

          <div className="fld">
            <div className="flb">Мессенджеры</div>
            <div className="msgr">
              {msgs.map((m, i) => (
                <div className="mr" key={`${m.app}-${m.value}`}>
                  {m.app === 'tg' ? TG : WA}
                  <span className="v">{m.value}</span>
                  <button
                    className="x"
                    aria-label={`Убрать ${m.app === 'tg' ? 'Telegram' : 'WhatsApp'}`}
                    onClick={() => setMsgs((prev) => prev.filter((_, k) => k !== i))}
                  >
                    ×
                  </button>
                </div>
              ))}
              <button className="mr addrow" onClick={() => setAddMsg(true)}>
                <span className="ic add">+</span>
                <span className="v">Добавить мессенджер</span>
              </button>
            </div>
          </div>

          <button className="accsw" onClick={togglePh} aria-pressed={ph}>
            <span className="l">
              <b>Я — фотограф</b>
              <span>открывает витрину, город и приём заказов</span>
            </span>
            <span className={`tg ${ph ? 'on' : ''}`}>
              <i />
            </span>
          </button>

          {ph && (
            <>
              <button
                type="button"
                className="accsw"
                aria-pressed={open}
                onClick={() => setOpen(!open)}
              >
                <span className="l">
                  <b>Профиль открыт</b>
                  <span>по ссылке увидят ваши съёмки</span>
                </span>
                <span className={`tg${open ? ' on' : ''}`}>
                  <i />
                </span>
              </button>
              <button
                type="button"
                className="accsw"
                aria-pressed={order}
                onClick={() => setOrder(!order)}
              >
                <span className="l">
                  <b>Снимаю на заказ</b>
                  <span>Добавим вас в каталог фотографов</span>
                </span>
                <span className={`tg${order ? ' on' : ''}`}>
                  <i />
                </span>
              </button>
              <div className="fld">
                <div className="flb">
                  Город<span className="h"> · так вас найдут заказчики</span>
                </div>
                <input value={city} onChange={(e) => setCity(e.target.value)} aria-label="Город" />
              </div>
              <p className="fh" style={{ marginTop: 14 }}>
                Витрина:{' '}
                <Link href="/profile/" style={{ color: 'var(--mint-dark)', fontWeight: 650 }}>
                  портфолио и съёмки ›
                </Link>
              </p>
            </>
          )}
        </div>
      </div>

      {addMsg && (
        <MessengerSheet
          onClose={() => setAddMsg(false)}
          onAdd={(app, value) => {
            setMsgs((prev) => [...prev, { app, value }]);
            setAddMsg(false);
          }}
        />
      )}
    </Shell>
  );
}
