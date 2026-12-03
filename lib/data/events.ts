import {
  asset,
  clockMinutes,
  parseWindow,
  type Ev,
  type Moment,
  type Period,
  type Photo,
} from './base';
import { mapEvents } from './map';

const IMGS = [
  'p1', 'p3', 'vp2', 'p5', 'vl1', 'p2', 'vp5', 'p7',
  'vl3', 'p4', 'vp1', 'p6', 'vl5', 'p8', 'vp7', 'vl2',
  'p3', 'vp4', 'vl7', 'p1', 'vp8', 'vl4', 'p5', 'vl8',
];

const fmt = (minutes: number) => {
  const m = Math.round(minutes) % (24 * 60);
  const h = Math.floor(m / 60);
  return `${String(h).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

/** Мероприятие режется на двухчасовые куски, последний — до конца. */
const bucketsOf = (from: number, to: number) => {
  const out: { from: number; to: number }[] = [];
  for (let b = from; b < to; b += 120) out.push({ from: b, to: Math.min(b + 120, to) });
  return out;
};

const splitByTime = (n: number, from: number, to: number) => {
  const list = bucketsOf(from, to);
  const total = to - from;
  let acc = 0;
  return list.map((b, i) => {
    const count =
      i === list.length - 1
        ? n - acc
        : Math.round((n * (b.to - b.from)) / total);
    acc += count;
    return { ...b, count: Math.max(0, count) };
  });
};

/** Как гуляет мероприятие: тише в начале, пик к полуночи, всплеск на тосте в час. */
const weight = (minute: number) => {
  const h = Math.floor(minute / 60);
  if (h < 20) return 0.55;
  if (h < 21) return 1.05;
  if (h < 23) return 1.4;
  if (h < 24) return 1.05;
  if (h < 25) return 1.2;
  return 1.95;
};

/** Раскладывает n кадров по 15-минутным слотам так, чтобы сумма сошлась. */
const spread = (n: number, from: number, to: number) => {
  const step = 15;
  const slots: { from: number; to: number; count: number }[] = [];
  for (let t = from; t < to; t += step) slots.push({ from: t, to: Math.min(t + step, to), count: 0 });
  const weights = slots.map((s) => weight(s.from) * (s.to - s.from));
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  const exact = weights.map((w) => (n * w) / total);
  const base = exact.map((x) => Math.floor(x));
  let left = n - base.reduce((a, b) => a + b, 0);
  const order = exact.map((x, i) => ({ i, r: x - base[i] })).sort((a, b) => b.r - a.r);
  order.forEach((o) => {
    if (left <= 0) return;
    base[o.i] += 1;
    left -= 1;
  });
  return slots.map((s, i) => ({ from: s.from, to: s.to, count: Math.max(0, base[i]) }));
};

type Bucket = { from: number; to: number; count: number };

/* Кто снимал это мероприятие: фотограф и гость, который подписал кадры при загрузке.
   Остальные гостевые кадры подписи не имеют — в фильтре они идут как «Гости». */
export const PRO = 'Анна Смирнова';
const SIGNED_GUEST = 'Игорь Петров';

export const makePhotos = (buckets: Bucket[], from: number): Photo[] => {
  const out: Photo[] = [];
  buckets.forEach((b, bi) => {
    for (let k = 0; k < b.count; k += 1) {
      const i = out.length;
      const minute = b.from + ((k + 0.5) * (b.to - b.from)) / b.count;
      const isGuest = i % 7 === 2 || i % 7 === 4 || i % 7 === 6;
      out.push({
        id: i,
        img: asset(`/img/${IMGS[i % IMGS.length]}.jpg`),
        time: fmt(minute),
        hour: Math.floor(minute / 60),
        source: isGuest ? 'guest' : 'photo',
        /* фотограф подписан всегда: его имя и есть название мероприятия в профиле.
           гость подписан, только если поставил галочку «Показать моё авторство» */
        author: isGuest ? (i % 7 === 2 ? SIGNED_GUEST : undefined) : PRO,
        likes: (i * 37) % 47,
        pos: `${20 + ((i * 13) % 60)}% ${25 + ((i * 17) % 50)}%`,
        period: `p${Math.floor((minute - from) / 120)}`,
      });
    }
  });
  return out;
};

/** Авторы кадров по числу кадров: имя фотографа первым, дальше по убыванию.
    Кадры без подписи в список не входят — они считаются гостями. */
export const authorsOf = (photos: Photo[]) => {
  const by = new Map<string, number>();
  photos.forEach((p) => {
    if (!p.author) return;
    by.set(p.author, (by.get(p.author) ?? 0) + 1);
  });
  return [...by.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => (a.name === PRO ? -1 : b.name === PRO ? 1 : b.count - a.count));
};

/* куски по два часа: чипс и лента считаются из одного и того же поля period.
   source сужает счётчик: под «фотограф» чипс обязан показывать 19, а не 32. */
export const periodsOf = (
  photos: Photo[],
  from: number,
  to: number,
  source?: 'photo' | 'guest',
): Period[] => {
  const out: Period[] = [];
  for (let i = 0; from + i * 120 < to; i += 1) {
    const id = `p${i}`;
    const count = photos.filter((p) => p.period === id && (!source || p.source === source)).length;
    if (!count) continue;
    out.push({ id, label: `${fmt(from + i * 120)}–${fmt(Math.min(from + (i + 1) * 120, to))}`, count, from: from + i * 120, to: Math.min(from + (i + 1) * 120, to) });
  }
  return out;
};

/** Названные моменты: только там, где фотограф их разметил. Остальным мероприятиям — три равные части. */
const MOMENT_SETS: Record<string, { label: string; from: string; to: string }[]> = {
  '7kd2qf9xm': [
    { label: 'Сборы', from: '19:00', to: '19:40' },
    { label: 'Церемония', from: '19:40', to: '20:15' },
    { label: 'Буфет', from: '20:15', to: '21:00' },
    { label: 'Первый танец', from: '21:00', to: '21:40' },
    { label: 'Речи и подарки', from: '21:40', to: '22:40' },
    { label: 'Фото с обезьянкой', from: '22:40', to: '23:05' },
    { label: 'Букет', from: '23:05', to: '23:30' },
    { label: 'Танцы', from: '23:30', to: '02:00' },
  ],
};

const thirdParts = (from: number, to: number) => {
  const step = (to - from) / 3;
  return ['Начало', 'Разгар', 'Финал'].map((label, i) => ({
    label,
    from: fmt(from + step * i),
    to: fmt(from + step * (i + 1)),
  }));
};

/** Кадры мероприятия, разложенные по моментам. Всё, что не попало, — «Остальное». */
export function momentsOf(id: string, photos: Photo[], from: number, to: number): Moment[] {
  const defs = MOMENT_SETS[id] ?? thirdParts(from, to);
  const used = new Set<number>();
  const out: Moment[] = [];
  defs.forEach((d, i) => {
    const a = clockMinutes(d.from);
    let b = clockMinutes(d.to);
    if (b <= a) b += 1440;
    const ps = photos.filter((p) => {
      const t = clockMinutes(p.time);
      const hit = t >= a && t < b;
      if (hit) used.add(p.id);
      return hit;
    });
    if (ps.length) out.push({ id: `m${i}`, label: d.label, from: a, to: b, count: ps.length, photos: ps });
  });
  const rest = photos.filter((p) => !used.has(p.id));
  if (rest.length) {
    out.push({ id: 'rest', label: 'Остальное', from: 0, to: 0, count: rest.length, photos: rest, rest: true });
  }
  return out;
}

/** Данные мероприятия по id: счётчики, куски мероприятия и кадры под них. Черновик кадров не выдумывает. */
export function eventFor(id: string): Ev {
  const m = mapEvents.find((e) => e.id === id) ?? mapEvents[0];
  const n = m.frames;
  const { from, to } = parseWindow(m.when);
  const [datePart, timePart] = m.when.split(', ');
  const photos = n > 0 ? makePhotos(spread(n, from, to), from) : [];
  const photographer = Math.round((n * 4) / 7);
  return {
    id: m.id,
    title: m.title,
    venue: m.venue,
    date: datePart,
    window: timePart,
    counts: { all: n, photographer, guests: n - photographer },
    sources: m.sources,
    cover: m.cover ?? m.img,
    city: 'Москва',
    photos,
    periods: photos.length ? periodsOf(photos, from, to) : [],
    state: n > 0 ? 'published' : 'draft',
  };
}

/** Моменты мероприятия: подпись к самому запомнившемуся часу. */
export const moments: Record<string, { time: string; text: string }> = {
  '7kd2qf9xm': { time: '01:00', text: 'тот самый тост' },
  'jazz-sol': { time: '22:00', text: 'соло на саксофоне' },
  'vinzavod': { time: '20:00', text: 'первый зал' },
  'kassety': { time: '23:00', text: 'вышли на бис' },
  'mark-bday': { time: '23:00', text: 'торт на крыше' },
};
