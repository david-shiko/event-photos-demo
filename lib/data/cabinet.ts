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
