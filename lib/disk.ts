'use client';

/* Облако: чужой диск как второе место хранения.
   Лимит у каждого диска свой, квоту чужого диска нам не видно — считаем по факту записи файла. */

import { useEffect, useState } from 'react';

export type DiskId = 'yandex' | 'google' | 'mail';

export type Disk = {
  id: DiskId;
  title: string;
  account: string;
  /** папка одна на все вечера: раскладываем по подпапкам дат */
  folder: string;
  /** сколько уже отгружено, ГБ */
  used: number;
};

export const DISKS: Disk[] = [
  {
    id: 'yandex',
    title: 'Яндекс.Диск',
    account: 'david@yandex.ru',
    folder: 'event.photos / вечера',
    used: 9.8,
  },
  {
    id: 'google',
    title: 'Google Drive',
    account: 'david@gmail.com',
    folder: 'event.photos / вечера',
    used: 2.6,
  },
  {
    id: 'mail',
    title: 'Облако Mail.ru',
    account: 'david@mail.ru',
    folder: 'event.photos / вечера',
    used: 0,
  },
];

/* лимит диска: сто гигабайт — примерно десять вечеров с 4K, дальше шаг 50 */
export const DEFAULT_LIMIT = 100;
export const LIMIT_FROM = 50;
export const LIMIT_TO = 2000;
export const LIMIT_STEP = 50;

/* вечер с 4K по двум отгруженным — 10,4 ГБ: по нему считаем, на сколько ещё хватит */
export const PER_4K = 10.4;

/* настройки дисков живут в браузере: лимит из формы вечера виден на экране облака */
export type DiskSettings = Record<DiskId, { on: boolean; limit: number }>;

const KEY = 'ep.disks';

export const defaultDisks = (): DiskSettings => ({
  yandex: { on: true, limit: DEFAULT_LIMIT },
  google: { on: true, limit: DEFAULT_LIMIT },
  mail: { on: true, limit: DEFAULT_LIMIT },
});

export function readDisks(): DiskSettings {
  const base = defaultDisks();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return base;
    const saved = JSON.parse(raw) as Partial<DiskSettings>;
    for (const d of DISKS) {
      const s = saved[d.id];
      if (!s) continue;
      base[d.id] = {
        on: typeof s.on === 'boolean' ? s.on : base[d.id].on,
        limit: Number.isFinite(s.limit) ? Math.min(LIMIT_TO, Math.max(LIMIT_FROM, s.limit)) : base[d.id].limit,
      };
    }
  } catch {
    /* мусор в хранилище — работаем на умолчаниях */
  }
  return base;
}

export function saveDisks(s: DiskSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* приватный режим — настройки живут до перезагрузки */
  }
}

/* число по-русски: целое без хвоста, дробное через запятую */
export const num = (n: number, digits = 1) =>
  Number.isInteger(n) ? String(n) : n.toFixed(digits).replace('.', ',');

export const gb = (n: number) => `${num(n)} ГБ`;

/* сколько ещё вечеров с 4K влезет в остаток лимита */
export const fits4k = (limit: number, used: number) => Math.max(0, Math.floor((limit - used) / PER_4K));

/* Настройки дисков в одном месте: экран облака и форма вечера правят одно и то же,
   и правка переживает перезагрузку. */
export function useDisks() {
  const [disks, setDisks] = useState<DiskSettings>(defaultDisks);

  useEffect(() => setDisks(readDisks()), []);

  const patch = (id: DiskId, p: { on?: boolean; limit?: number }) => {
    const limit = Math.min(LIMIT_TO, Math.max(LIMIT_FROM, p.limit ?? disks[id].limit));
    const next = { ...disks, [id]: { ...disks[id], ...p, limit } };
    setDisks(next);
    saveDisks(next);
  };

  return {
    disks,
    setLimit: (id: DiskId, limit: number) => patch(id, { limit }),
    connect: (id: DiskId) => patch(id, { on: true }),
    disconnect: (id: DiskId) => patch(id, { on: false }),
  };
}
