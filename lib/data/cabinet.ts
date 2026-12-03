import { asset, guestsOf } from './base';

export const cabinet = {
  name: 'Аня Смирнова',
  month: 'ноябрь',
  shot: 252,
  downloaded: 88,
  events: [
    {
      id: '7kd2qf9xm',
      title: 'Свадьба Ани',
      date: '11 июля',
      state: 'опубликован',
      frames: 168,
      sources: 24,
      views: 214,
      downloads: 61,
      note: '',
      /** заказы гостей за кадры этого мероприятия; выручка ≤ заказы × цена мероприятия */
      orders: 12,
      revenue: 1380,
      img: asset('/img/vp2.jpg'),
    },
    {
      id: 'jazz-sol',
      title: 'Джаз в «Соли»',
      date: '3 ноября',
      state: 'опубликован',
      frames: 84,
      sources: 11,
      views: 95,
      downloads: 27,
      note: '',
      orders: 33,
      revenue: 2880,
      img: asset('/img/vl3.jpg'),
    },
    {
      id: 'ny-tochki',
      title: 'Новогодний корпоратив',
      date: '31 декабря',
      state: 'черновик',
      frames: 0,
      sources: 0,
      views: 0,
      downloads: 0,
      note: 'ссылка ещё не создана',
      orders: 0,
      revenue: 0,
      img: asset('/img/p4.jpg'),
    },
  ],
};

/** Итоги месяца считаются из мероприятий, а не пишутся руками: иначе цифры расходятся с экраном мероприятия. */
export const cabinetTotals = {
  views: cabinet.events.reduce((s, e) => s + e.views, 0),
  downloads: cabinet.events.reduce((s, e) => s + e.downloads, 0),
  guests: cabinet.events.reduce((s, e) => s + guestsOf(e.frames), 0),
  frames: cabinet.events.reduce((s, e) => s + e.frames, 0),
};

/**
 * Деньги по месяцам: выручка с гостей и число заказов. Кабинет начал считать с марта.
 * Сумма долей девяти месяцев — «заработано всего», без единой цифры в разметке.
 */
export const moneyMonths = [
  { id: 'март', revenue: 3400, orders: 36, pay: '2 апреля', done: true },
  { id: 'апрель', revenue: 3600, orders: 38, pay: '2 мая', done: true },
  { id: 'май', revenue: 3800, orders: 40, pay: '2 июня', done: true },
  { id: 'июнь', revenue: 3400, orders: 36, pay: '2 июля', done: true },
  { id: 'июль', revenue: 3500, orders: 37, pay: '2 августа', done: true },
  { id: 'август', revenue: 3600, orders: 38, pay: '2 сентября', done: true },
  { id: 'сентябрь', revenue: 3300, orders: 35, pay: '2 октября', done: true },
  { id: 'октябрь', revenue: 3490, orders: 37, pay: '2 ноября', done: true },
  { id: 'ноябрь', revenue: 4260, orders: 45, pay: '2 декабря', done: false },
];

/** Все двенадцать месяцев года: в выборе видны и те, за которые денег ещё нет. */
export const MONTHS = [
  'январь', 'февраль', 'март', 'апрель', 'май', 'июнь',
  'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь',
];
