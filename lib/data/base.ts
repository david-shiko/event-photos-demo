export const BASE = process.env.NEXT_PUBLIC_BASE_PATH || '';
export const asset = (path: string) => `${BASE}${path}`;

const RU = new Intl.PluralRules('ru');
/** Склонения считает Intl: свой разбор десятков путался на 11 и 21. */
export const plural = (n: number, one: string, few: string, many: string) =>
  RU.select(n) === 'one' ? one : RU.select(n) === 'few' ? few : many;

export const frames = (n: number) => `${n} ${plural(n, 'кадр', 'кадра', 'кадров')}`;
export const evenings = (n: number) => `${n} ${plural(n, 'мероприятие', 'мероприятия', 'мероприятий')}`;
export const sources = (n: number) => `${n} ${plural(n, 'источник', 'источника', 'источников')}`;

export type Period = { id: string; label: string; count: number; from: number; to: number };
export type Photo = {
  id: number;
  img: string;
  time: string;
  hour: number;
  source: 'photo' | 'guest';
  /** подпись автора: имя есть только у кадра, который подписали при загрузке.
      Кадр без подписи попадает в «Гости» — это не «аноним», а «не назвался». */
  author?: string;
  likes: number;
  pos: string;
  period: string;
  /** кадр — видео: img хранит blob-ссылку, показываем проигрыватель, а не картинку */
  video?: boolean;
};

/** «11 июля, 19:00–02:00» → минуты от полуночи, конец переезжает через полночь. */
export const parseWindow = (when: string) => {
  const m = when.match(/(\d{1,2}):(\d{2})\D+(\d{1,2}):(\d{2})/);
  if (!m) return { from: 19 * 60, to: 26 * 60 };
  const from = Number(m[1]) * 60 + Number(m[2]);
  let to = Number(m[3]) * 60 + Number(m[4]);
  while (to <= from) to += 24 * 60;
  return { from, to };
};

/** «19:00–02:00» → минуты от полуночи; конец переезжает через полночь. */
export const windowMinutes = (when: string) => parseWindow(when);

/** «21:40» → минуты, после полуночи продолжает счёт. */
export const clockMinutes = (t: string) => {
  const h = Number(t.slice(0, 2));
  const m = Number(t.slice(3, 5));
  return (h < 12 ? h + 24 : h) * 60 + m;
};

export type MapEvent = {
  id: string;
  title: string;
  venue: string;
  when: string;
  frames: number;
  sources: number;
  img: string;
  lat: number;
  lng: number;
  locked?: boolean;
  soon?: boolean;
  featured?: boolean;
  /** кто снимал — первая строка карточки над пином */
  by?: string;
  /** есть страница, но на карте и в ленте его нет */
  hidden?: boolean;
  /** свой адрес страницы: у созданного в демо мероприятия он /e/demo/?id=… */
  href?: string;
  /** обложка мероприятия, если она не равна картинке пина */
  cover?: string;
};

export type Ev = {
  id: string;
  title: string;
  venue: string;
  date: string;
  window: string;
  counts: { all: number; photographer: number; guests: number };
  sources: number;
  cover: string;
  city: string;
  /** время гостя на мероприятии: только если он сам залил кадр (EXIF). Иначе undefined —
      «вы были в 21:40» из воздуха было бы выдумкой. */
  wasThere?: string;
  photos: Photo[];
  periods: Period[];
  /** опубликован — ссылка показывает кадры; draft — кадров ещё нет, отдаём «готовится» */
  state: 'published' | 'draft';
};

/** Доля гостевых кадров: остальное снял фотограф. */
export const guestsOf = (n: number) => n - Math.round((n * 4) / 7);

export const people = (n: number) => `${n} ${plural(n, 'человек', 'человека', 'человек')}`;

/** Момент мероприятия: что происходило. Время вторично — считается из кадров, а не задаётся чипсом. */
export type Moment = {
  id: string;
  label: string;
  from: number;
  to: number;
  count: number;
  photos: Photo[];
  /** «Остальное»: кадры вне названных моментов, время не имеет смысла */
  rest?: boolean;
  /** кадры, которые только что принёс сам гость */
  mine?: boolean;
};
