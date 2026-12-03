/* Гости мероприятия: имена появляются сами, когда человек заливает кадры, — аккаунта нет.
   Список мок-данных, но он всегда совпадает со счётчиком источников мероприятия. */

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

const pad = (n: number) => String(n).padStart(2, '0');
const clock = (m: number) => {
  const rest = ((Math.round(m) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(rest / 60))}:${pad(rest % 60)}`;
};

const hash = (s: string) => {
  let n = 0;
  for (let i = 0; i < s.length; i++) n = (n * 31 + s.charCodeAt(i)) % 9973;
  return n;
};

const initials = (name: string) => {
  const [first, last] = name.split(' ');
  return `${first[0]}${last?.[0] ?? ''}`;
};

/** Гости мероприятия по числу источников: шаг по списку — три, чтобы пары не повторялись. */
export function guestsOf(id: string, count: number): Guest[] {
  const off = hash(id);
  return Array.from({ length: count }, (_, i) => {
    const k = (off + i * 3) % NAMES.length;
    const named = (off + i) % 6 !== 5;
    const name = NAMES[k];
    /* первый кадр — от начала мероприятия с разбросом; после полуночи часы переходят в 00:xx */
    const at = 19 * 60 + 5 + i * 11 + (off % 7);
    return {
      id: `${id}-g${i}`,
      name,
      initials: named ? initials(name) : '',
      time: clock(at),
      frames: 2 + ((i * 7 + off) % 15),
      named,
    };
  });
}
