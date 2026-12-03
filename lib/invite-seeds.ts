/* Демо-приглашения: постоянные секреты нужны и сборке, и браузеру — по ним
   статический экспорт создаёт страницы /i/…/ для макетных гостей.
   Файл без 'use client': его читает серверный маршрут. */

export type SeedRow = {
  name: string;
  secret: string;
  /** «11 июля, 19:42»: когда ссылку открыли, null — ещё нет */
  opened: string | null;
  frames: number;
};

/** Имя в адрес: кириллица и цифры, всё остальное — дефис. */
export const nameSlug = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^а-яa-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    /* длинный адрес рвём по дефису, а не посреди слова */
    .split('-')
    .reduce((acc, part) => (acc.length + part.length > 28 ? acc : `${acc}${acc ? '-' : ''}${part}`), '');

export const SEEDS: Record<string, SeedRow[]> = {
  'jazz-sol': [
    { name: 'Марина Котова', secret: 'б7г4я9', opened: '11 июля, 19:42', frames: 3 },
    { name: 'Игорь Петров', secret: 'к3п8р2', opened: '11 июля, 20:10', frames: 12 },
    { name: 'Анна Смирнова', secret: 'м6т1в4', opened: null, frames: 0 },
  ],
};

/** Адреса, которые демо отдаёт статикой. */
export const seedPaths = () =>
  Object.entries(SEEDS).flatMap(([base, rows]) =>
    rows.map((r) => ({ base, target: `${nameSlug(r.name)}-${r.secret}` })),
  );
