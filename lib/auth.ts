'use client';

/* Аккаунт: фотограф и площадка. Гостю вход не нужен — у него пропуск кукой и имя при загрузке.
   Здесь только состояние демо в браузере; в бою это серверная сессия в куке httpOnly,
   и «новый или свой» решает сервер, а не браузер. */

import { useEffect, useState } from 'react';

export type Auth = { via: string; name: string };

const KEY = 'ep.auth';

/* имя для круга в углу: в демо одно на всех, в бою придёт из профиля */
const DEMO_NAME = 'Давид';

export function readAuth(): Auth | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const a = JSON.parse(raw) as Partial<Auth> & { phone?: string };
    const via = a.via ?? a.phone;
    if (!via) return null;
    return { via: String(via), name: String(a.name || DEMO_NAME) };
  } catch {
    return null;
  }
}

export function saveAuth(via: string): Auth {
  const a: Auth = { via, name: DEMO_NAME };
  try {
    localStorage.setItem(KEY, JSON.stringify(a));
  } catch {
    /* приватный режим — вход живёт до перезагрузки */
  }
  return a;
}

export function clearAuth() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* нечего чистить */
  }
}

/* телефон в маску +7 916 245-08-31: ввод идёт цифрами, показываем как в СМС */
export function maskPhone(raw: string): string {
  let d = raw.replace(/\D/g, '');
  if (d.startsWith('8')) d = '7' + d.slice(1);
  if (d && !d.startsWith('7')) d = '7' + d;
  const p = d.slice(1, 11);
  let out = '+7';
  if (p.length) out += ' ' + p.slice(0, 3);
  if (p.length > 3) out += ' ' + p.slice(3, 6);
  if (p.length > 6) out += '-' + p.slice(6, 8);
  if (p.length > 8) out += '-' + p.slice(8, 10);
  return out;
}

export const phoneOk = (v: string) => v.replace(/\D/g, '').length === 11;

/* Состояние входа в одном месте: карта показывает круг, лист входа пишет в него. */
export function useAuth() {
  const [auth, setAuth] = useState<Auth | null>(null);

  useEffect(() => setAuth(readAuth()), []);

  return {
    auth,
    signIn: (via: string) => setAuth(saveAuth(via)),
    signOut: () => {
      clearAuth();
      setAuth(null);
    },
  };
}
