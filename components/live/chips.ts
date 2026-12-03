import type { Marker } from 'maplibre-gl';
import type { Ref } from './mapcore';

export type LabelsEnv = {
  pins: Ref<Map<string, Marker>>;
  activeRef: Ref<string | null>;
  sides: Map<string, string>;
};

/* Подписи расставляются как text-variable-anchor в MapLibre: у каждой четыре стороны,
   берём ту, где меньше перекрытий с пинами и уже занятыми подписями. Коллизии MapLibre
   считает только для symbol-слоёв, а пины здесь — DOM-маркеры, поэтому стороны перебираем сами. */
export const SIDES = ['nm-b', 'nm-t', 'nm-r', 'nm-l'];

export const makeSides = () => new Map<string, string>();

const area = (a: DOMRect, b: DOMRect) =>
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
  Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

const overlap = (a: DOMRect, b: DOMRect) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

/* название под пином режем по символам: длинный заголовок расползается по карте */
const MAP_NAME = 40;
/* Подпись стопки перечисляет мероприятия; если места мало, остаток уходит под «ещё N»,
   а полный список открывает тап по стопке. */
export const mapName = (s: string) => (s.length > MAP_NAME ? `${s.slice(0, MAP_NAME - 1).trimEnd()}…` : s);

/* В стопке не больше пяти названий: остальное — «ещё N». Место тоже режет список,
   но потолок в пять стоит всегда, чтобы подпись не превращалась в простыню. */
export const STACK_NAMES = 5;
export const stackList = (titles: string[], n: number) =>
  titles.slice(0, n).map((t) => `<i>${mapName(t)}</i>`).join('') +
  (titles.length > n ? `<i class="more">ещё ${titles.length - n}</i>` : '');

/* Плашка по ширине самой длинной строки: у длинного названия коробка упиралась
   в max-width и оставалась шире текста — «Фотопрогулка по Бауманской» висела
   с воздухом по бокам. Меряем строки и сужаем до них. */
const SHRINK_PAD = 12; /* 4 px поля с двух сторон плюс запас на округление */
export const shrinkChip = (el: HTMLElement) => {
  const chip = el.querySelector<HTMLElement>('.nm');
  if (!chip) return;
  let want = 0;
  if (el.classList.contains('lstack')) {
    const rows = [...chip.querySelectorAll('i')];
    want = Math.max(0, ...rows.map((r) => r.scrollWidth));
  } else {
    const range = document.createRange();
    range.selectNodeContents(chip);
    want = Math.max(0, ...Array.from(range.getClientRects()).map((r) => r.width));
  }
  if (!want) return;
  const max = chip.getBoundingClientRect().width;
  const target = Math.min(max, Math.ceil(want) + SHRINK_PAD);
  if (target > 24 && target < max - 1) chip.style.width = `${target}px`;
};

/* Метка стопки пересоздаётся, когда меняется состав группы: на распаде пара «а+б»
   становится двумя метками. Плашку переносим на ту метку, где остался то же мероприятие,
   иначе в момент распаковки старая подпись гасла, а новая появлялась заново — мигала. */
export const carryChip = (el: HTMLElement, key: string, stock: Map<string, HTMLElement>) => {
  const fresh = el.querySelector<HTMLElement>('.nm');
  if (!fresh) return;
  let chip: HTMLElement | undefined;
  for (const id of key.split('+')) {
    const hit = stock.get(id);
    if (hit) {
      chip = hit;
      break;
    }
  }
  if (!chip || chip === fresh) return;
  /* одну плашку нельзя отдать двум меткам: после распада стопки пара мероприятий
     помнит один и тот же элемент */
  for (const [id, held] of stock) if (held === chip) stock.delete(id);
  /* переехавшая подпись держит место первой: соседняя появится, когда разойдутся.
     Приоритет живёт ровно одну расстановку: в кадре распада метки ещё на одном месте
     и перекрытие зашкаливает — плашка мигала именно там. Дальше решает геометрия,
     иначе подпись висела бы поверх соседа лишние кадры. */
  el.dataset.fresh = '1';
  fresh.replaceWith(chip);
  chip.className = fresh.className;
  chip.innerHTML = fresh.innerHTML;
  /* ширину и сторону считаем заново: текст и соседи другие */
  chip.style.width = '';
  /* первый кадр без плавности: плашка не проявляется из прозрачности, а просто стоит */
  chip.style.transition = 'none';
  requestAnimationFrame(() => {
    chip.style.transition = '';
  });
};

export const placeNames = (env: LabelsEnv) => {
  const marks = [...env.pins.current.values()].map((mk) => mk.getElement());
  if (!marks.length) return;
  const sel = env.activeRef.current;
  const circles = new Map(marks.map((el) => [el, el.getBoundingClientRect()]));
  const isStack = (el: HTMLElement) => el.classList.contains('lstack');
  /* порядок: стопки, потом только что переехавшие подписи, потом экранная геометрия.
     Один и тот же набор пинов даёт те же стороны и после панорамы, и после смены фокуса;
     приоритет переехавшей подписи живёт только пока идёт разъезд, иначе он перебивает
     обычный порядок и соседняя подпись гаснет без причины. */
  marks.sort((a, b) => {
    const ea = a.dataset.expanded === '1' ? 0 : 1;
    const eb = b.dataset.expanded === '1' ? 0 : 1;
    if (ea !== eb) return ea - eb;
    if (isStack(a) !== isStack(b)) return isStack(a) ? -1 : 1;
    const ka = a.dataset.fresh === '1' ? 0 : 1;
    const kb = b.dataset.fresh === '1' ? 0 : 1;
    if (ka !== kb) return ka - kb;
    const ra = circles.get(a)!;
    const rb = circles.get(b)!;
    return ra.top - rb.top || ra.left - rb.left;
  });
  const taken: DOMRect[] = [];
  /* раскрытый список читается один: соседние плашки под ним уступают место —
     иначе они рисуются поверх и режут названия, ради которых нажали «ещё» */
  const opened = marks
    .filter((el) => el.dataset.expanded === '1')
    .map((el) => el.querySelector<HTMLElement>('.nm')?.getBoundingClientRect())
    .filter((r): r is DOMRect => !!r);

  for (const el of marks) {
    const chip = el.querySelector<HTMLElement>('.nm');
    if (!chip) continue;
    const others = [...circles.entries()].filter(([o]) => o !== el).map(([, r]) => r);
    /* открытая карточка называет мероприятие сама: её подпись под пином не нужна */
    if (!isStack(el) && sel && el.dataset.ids?.split('+').includes(sel)) {
      chip.classList.add('nm-off');
      delete el.dataset.fresh;
      continue;
    }
    if (!el.dataset.fitted) {
      el.dataset.fitted = '1';
      shrinkChip(el);
    }
    if (el.dataset.expanded !== '1' && opened.some((r) => area(r, chip.getBoundingClientRect()) > 0)) {
      chip.classList.add('nm-off');
      delete el.dataset.fresh;
      continue;
    }
    const scores: Record<string, number> = {};
    const rects: Record<string, DOMRect> = {};
    const pins: Record<string, number> = {};
    const labels: Record<string, number> = {};
    for (const side of SIDES) {
      chip.className = `nm ${side}`;
      const r = chip.getBoundingClientRect();
      /* накрыть чужой пин хуже, чем другую подпись: пины важнее */
      const overPin = others.reduce((n, o) => n + area(r, o), 0) * 3;
      const overLabel = taken.reduce((n, t) => n + area(r, t), 0);
      /* порядок сторон — это и есть приоритет: вниз, вверх, вправо, влево */
      rects[side] = r;
      pins[side] = overPin;
      labels[side] = overLabel;
      scores[side] = overPin + overLabel + SIDES.indexOf(side) * 120;
    }
    const best = SIDES.reduce((a, b) => (scores[b] < scores[a] ? b : a), SIDES[0]);
    /* Сторона не перескакивает от лёгкого выигрыша соседней: при зуме размеры меняются
       каждый кадр, и без запаса подпись прыгала с боку на бок. Меняем только тогда,
       когда новая сторона заметно свободнее — примерно пятая часть площади плашки. */
    /* помним сторону за ведущим мероприятием группы: состав стопки при зуме меняется,
       а подпись должна остаться на своей стороне */
    const group = el.dataset.ids?.split('+')[0] ?? '';
    const prevSide = el.dataset.side ?? env.sides.get(group);
    /* Сторона не меняется никогда, как только выбрана: при зуме размеры пинов и состав
       стопок меняются каждый кадр, и перескок читался как «подпись прыгает». Если на своей
       стороне плашка не читается — она уступает место, а не переезжает. */
    const side = prevSide && rects[prevSide] ? prevSide : best;
    const size = rects[side].width * rects[side].height;
    chip.className = `nm ${side}`;
    el.dataset.side = side;
    env.sides.set(group, side);
    /* Подпись, которую почти целиком закрыли пин или соседняя подпись, не читается.
       Уход и возврат идут по разным порогам: площадь перекрытия меняется каждый кадр
       (пин растёт непрерывно), и на одной границе подпись гасла и возвращалась через
       кадр — при зуме это читалось как мигание. Обратно подпись выходит, только когда
       стало заметно свободнее: перекрытие меньше 0.7 от порога ухода. */
    const cover = Math.max(pins[side] / (size * 0.55), labels[side] / (size * 0.85));
    const hidden = el.dataset.nmoff === '1';
    /* в кадре переезда подпись не гаснет: метки ещё на одном месте */
    const grace = el.dataset.fresh === '1' || el.dataset.expanded === '1';
    delete el.dataset.fresh;
    if (!grace && cover > (hidden ? 0.7 : 1)) {
      el.dataset.nmoff = '1';
      chip.classList.add('nm-off');
    } else {
      delete el.dataset.nmoff;
      chip.classList.remove('nm-off');
      taken.push(rects[side]);
    }
  }
};
