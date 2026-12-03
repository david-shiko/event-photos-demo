'use client';

import { useEffect, useRef, useState } from 'react';

/** Мероприятие, созданный в демо: живёт в localStorage, чтобы кабинет и карта его увидели. */
export type Created = {
  id: string;
  code: string;
  title: string;
  venue: string;
  when: string;
  cover?: string;
  /** мероприятие видно на карте города: выбор из формы, по умолчанию только по ссылке */
  onMap?: boolean;
  /** точка создания: мероприятие встаёт на карту ровно туда, где держали палец */
  lat?: number;
  lng?: number;
  /** окно мероприятия «19:00–02:00» — без него пину нечего показывать на ленте */
  window?: string;
  /** кто загружает: гости / только приглашённые / по заявке / только вы и фотограф */
  access?: string;
  /** лимит на файл словами: «видео до 500 МБ» */
  limits?: string;
};

const KEY = 'ep.created';

export function readCreated(): Created[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? (arr as Created[]) : [];
  } catch {
    return [];
  }
}

export function saveCreated(ev: Created) {
  if (typeof window === 'undefined') return;
  try {
    const all = [ev, ...readCreated().filter((e) => e.id !== ev.id)].slice(0, 4);
    window.localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* приватный режим — демо переживёт */
  }
}

/** Время гостя на мероприятии. Появляется, когда гость сам залил кадр: EXIF знает время съёмки.
 *  Без загрузки время брать неоткуда — «вы были в 21:40» иначе выдумка. */
const WAS = 'ep.wasThere';

export function markUploaded(eventId: string, time: string) {
  if (typeof window === 'undefined') return;
  try {
    const all = JSON.parse(window.localStorage.getItem(WAS) ?? '{}') as Record<string, string>;
    all[eventId] = time;
    window.localStorage.setItem(WAS, JSON.stringify(all));
  } catch {
    /* приватный режим — кадры гостя просто получат время по умолчанию */
  }
}

export function readUploaded(eventId: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const all = JSON.parse(window.localStorage.getItem(WAS) ?? '{}') as Record<string, string>;
    return all[eventId] ?? null;
  } catch {
    return null;
  }
}

/** Скрытые организатором кадры: в демо живут в браузере, в бою — флаг кадра на сервере.
 *  Список один на мероприятие: кадр либо в галерее, либо в скрытых, третьего состояния нет. */
const HIDDEN = 'ep.hidden.';

export function readHidden(eventId: string): number[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(HIDDEN + eventId);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter((n) => typeof n === 'number') : [];
  } catch {
    return [];
  }
}

export function saveHidden(eventId: string, ids: number[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(HIDDEN + eventId, JSON.stringify(ids));
  } catch {
    /* приватный режим — скрытие живёт до перезагрузки */
  }
}

/** Куда вернуться с мероприятия: метку ставит строка списка на карте, снимает адрес мероприятия.
 *  Ссылка «?pin=…» сама по себе метку не отменяет — с пина тоже открывают строку списка,
 *  и «‹» должна вернуть туда, откуда пришли. */
const LIST_BACK = 'ep:map-list';

export function markListBack(on: boolean) {
  try {
    if (on) window.sessionStorage.setItem(LIST_BACK, '1');
    else window.sessionStorage.removeItem(LIST_BACK);
  } catch {
    /* приватный режим: «назад» откроет карту */
  }
}

/** Прочитать метку и сразу снять: возврат случается один раз. */
export function takeListBack(): boolean {
  try {
    const on = window.sessionStorage.getItem(LIST_BACK) === '1';
    window.sessionStorage.removeItem(LIST_BACK);
    return on;
  } catch {
    return false;
  }
}

async function write(text: string) {  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

/** Копирование ссылки с подтверждением на 1,6 с. */
export function useCopy(ms = 1600) {
  const [done, setDone] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const copy = async (text: string) => {
    const ok = await write(text);
    if (!ok) return false;
    setDone(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setDone(false), ms);
    return true;
  };

  return { done, copy };
}

/** Скачивание кадров: по файлу на кадр, без сервера. Серия длинная, поэтому 120 мс
    между файлами — иначе браузер режет очередь и часть кадров теряется. */
export function saveFrames(list: { id: number; img: string; video?: boolean }[], eventId: string) {
  list.forEach((p, i) => {
    setTimeout(() => {
      const a = document.createElement('a');
      a.href = p.img;
      a.download = `vecher-${eventId}-${p.id + 1}.${p.video ? 'mp4' : 'jpg'}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    }, i * 120);
  });
}
