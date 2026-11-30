/* Очередь проверки: гостевые кадры ждут одобрения организатора или фотографа.
   Мок: пачки, будто их только что принесли по ссылке. */

export type PendingFile = { img: string; video?: boolean };

export type GuestPack = {
  id: string;
  name: string;
  status: string;
  time: string;
  files: PendingFile[];
};

const POOL = [
  '/img/p1.jpg', '/img/p3.jpg', '/img/vp2.jpg', '/img/p5.jpg', '/img/vl1.jpg',
  '/img/p2.jpg', '/img/p7.jpg', '/img/vp5.jpg', '/img/p4.jpg', '/img/vl2.jpg',
  '/img/p6.jpg', '/img/vp1.jpg', '/img/p8.jpg', '/img/vl3.jpg',
];

let at = 0;
const take = (n: number, videoAt: number[]): PendingFile[] =>
  Array.from({ length: n }, (_, i) => {
    const img = POOL[(at + i) % POOL.length];
    return { img, video: videoAt.includes(i) };
  });

const pack = (
  id: string,
  name: string,
  status: string,
  time: string,
  n: number,
  videoAt: number[] = [],
): GuestPack => {
  const files = take(n, videoAt);
  at += n + 3;
  return { id, name, status, time, files };
};

export const pending: GuestPack[] = [
  pack('g1', 'Аноним', 'без имени', '20:41', 14, [2, 5]),
  pack('g2', 'Марина', 'представилась сама', '20:47', 9, [4]),
  pack('g3', 'Олег', 'представился сам', '21:02', 3),
  pack('g4', 'Аноним', 'без имени', '21:14', 7, [1]),
  pack('g5', 'Костя', 'представился сам', '21:38', 4, [0, 2]),
  pack('g6', 'Анна-Мария Александровская-Романовская', 'представилась сама', '22:19', 5, [3]),
];

/** Сколько видео в пачке: считаем здесь, чтобы строка и счётчик не расходились. */
export const videos = (p: GuestPack) => p.files.filter((f) => f.video).length;
