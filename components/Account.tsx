'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { Auth } from '@/lib/auth';

/* Круг в углу карты: 30×30, высотой с «Список». Без входа — силуэт человека,
   после входа — буква имени и меню. Слово «Войти» тут не стоит: оно обещает кабинет,
   которого у нового человека нет; за новых отвечает гейт на действии. */
const PERSON = (
  <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">
    <circle cx="8" cy="5.1" r="2.7" fill="currentColor" />
    <path d="M2.8 13.5c0-2.7 2.3-4.3 5.2-4.3s5.2 1.6 5.2 4.3z" fill="currentColor" />
  </svg>
);

export default function Account({
  auth,
  onSignIn,
  onSignOut,
}: {
  auth: Auth | null;
  onSignIn: () => void;
  onSignOut: () => void;
}) {
  const [open, setOpen] = useState(false);

  if (!auth) {
    return (
      <button className="macc" onClick={onSignIn} aria-label="Вход и кабинет">
        {PERSON}
      </button>
    );
  }

  return (
    <>
      <button
        className="macc on"
        onClick={() => setOpen(!open)}
        aria-label="Кабинет"
        aria-expanded={open}
      >
        {auth.name.slice(0, 1).toUpperCase()}
      </button>
      {open && (
        <>
          <button className="mcloser" onClick={() => setOpen(false)} aria-label="Закрыть меню" />
          <div className="amenu">
            <Link href="/account/" onClick={() => setOpen(false)}>
              Мои данные
            </Link>
            <Link href="/photographer/" onClick={() => setOpen(false)}>
              Кабинет
            </Link>
            <Link href="/disk/" onClick={() => setOpen(false)}>
              Облако
            </Link>
            <button
              className="out"
              onClick={() => {
                setOpen(false);
                onSignOut();
              }}
            >
              Выйти
            </button>
          </div>
        </>
      )}
    </>
  );
}
