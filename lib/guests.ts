/* Гости мероприятия: имена появляются сами, когда человек заливает кадры, — аккаунта нет.
   Кадры гостя берутся из тех же гостевых кадров мероприятия: строка списка и лист
   с его снимками показывают одно и то же число. */

import type { Photo } from './data/base';

export type Guest = {
  id: string;
  name: string;
  initials: string;
  /** время первого кадра гостя */
  time: string;
  frames: number;
  named: boolean;
};

const NAMES = [
  'Ася С.', 'Дима К.', 'Марина Л.', 'Илья В.', 'Катя П.',
  'Серёжа М.', 'Оля Т.', 'Никита Ж.', 'Лена Б.', 'Артём Ф.',
  'Даша Н.', 'Ваня Р.', 'Соня А.', 'Митя Э.', 'Галя Ю.',
  'Паша Г.', 'Настя Х.', 'Костя Ш.', 'Вера Ц.', 'Лёша Ч.',
  'Таня Я.', 'Рома Д.', 'Юля З.', 'Гриша И.', 'Поля О.',
  'Стас У.', 'Алина Е.', 'Боря Щ.', 'Мила Ф.', 'Егор Н.',
  'Нина К.', 'Федя Л.', 'Люба М.', 'Даня О.', 'Рита П.',
  'Толя Р.', 'Зоя Т.', 'Кирилл У.', 'Ася Ф.', 'Марк Ш.',
];

const hash = (s: string) => {
  let n = 0;
  for (let i = 0; i < s.length; i++) n = (n * 31 + s.charCodeAt(i)) % 9973;
  return n;
};

const initials = (name: string) => {
  const [first, last] = name.split(' ');
  return `${first[0]}${last?.[0] ?? ''}`;
};

/* Кадры гостей делятся между ними по весу: у одного три снимка, у другого восемь.
   Сумма по строкам равна числу гостевых кадров, поэтому лист гостя не спорит
   с числом в его строке. */
export function guestFrames(frames: Photo[], count: number, seed = ''): Photo[][] {
  const n = Math.max(1, count);
  const weight = Array.from({ length: n }, (_, i) => 1 + (hash(`${seed}:${i}`) % 5));
  const total = weight.reduce((a, b) => a + b, 0) || 1;
  const exact = weight.map((w) => (frames.length * w) / total);
  const take = exact.map((x) => Math.floor(x));
  let left = frames.length - take.reduce((a, b) => a + b, 0);
  const order = exact.map((x, i) => ({ i, r: x - take[i] })).sort((a, b) => b.r - a.r);
  for (const o of order) {
    if (left <= 0) break;
    take[o.i] += 1;
    left -= 1;
  }
  const out = Array.from({ length: n }, () => [] as Photo[]);
  let k = 0;
  take.forEach((t, i) => {
    for (let j = 0; j < t; j += 1) out[i].push(frames[k++]);
  });
  return out;
}

/** Гости мероприятия: число источников задаёт список, кадры — реальные гостевые снимки.
    Шаг по именам — три, чтобы пары не повторялись. */
export function guestsOf(id: string, count: number, frames: Photo[] = []): Guest[] {
  const off = hash(id);
  const shots = guestFrames(frames, Math.max(1, count), id);
  return Array.from({ length: count }, (_, i) => {
    const k = (off + i * 3) % NAMES.length;
    const named = (off + i) % 6 !== 5;
    const name = NAMES[k];
    const own = shots[i] ?? [];
    return {
      id: `${id}-g${i}`,
      name,
      initials: named ? initials(name) : '',
      /* время — первого снимка гостя: строка и лист называют одно и то же */
      time: own.length ? own[0].time : '—',
      frames: own.length,
      named,
    };
  });
}
