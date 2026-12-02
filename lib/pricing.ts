/*
 * Ценовая политика демо. Живёт только в ветке `monetization`.
 *
 * Три ступени и одно правило на всех: кадр дороже момента, момент дороже вечера,
 * любая корзина упирается в цену вечера. Сумма моментов всегда дороже вечера
 * на MOMENT_STOCK — иначе вечер можно собрать по частям и он не нужен.
 */

/** Одиночный кадр вне пакета. Намеренно дорогой: он не товар, а якорь. */
export const FRAME_PRICE = 2;

/** Сумма всех моментов относительно вечера. 1.2 = вечер выгоднее на 17%. */
export const MOMENT_STOCK = 1.2;

/** Покадровая скидка в начале вечера: первый час кадр вдвое дешевле. */
export const EARLY_HOURS = 1;
export const EARLY_FACTOR = 0.5;

/** Лестница вечера: сколько кадров — за сколько. Отсюда выводится всё остальное. */
const LADDER: ReadonlyArray<readonly [limit: number, price: number]> = [
  [150, 100],
  [400, 200],
  [1200, 300],
  [Infinity, 400],
];

/** Цена вечера целиком: единственное, что назначает фотограф. */
export function eveningPrice(frames: number): number {
  for (const [limit, price] of LADDER) {
    if (frames <= limit) return price;
  }
  return LADDER[LADDER.length - 1][1];
}

/** Цена одного кадра: обычная или в окне первого часа. */
export function framePrice(early = false): number {
  return early ? FRAME_PRICE * EARLY_FACTOR : FRAME_PRICE;
}

/**
 * Цена одного момента. Моментов в вечере K, их сумма даёт MOMENT_STOCK вечера,
 * поэтому большой вечер продаёт момент дешевле — доля та же, кадров больше.
 */
export function momentPrice(frames: number, moments: number): number {
  const k = Math.max(1, moments);
  return Math.round((eveningPrice(frames) * MOMENT_STOCK) / k);
}

/** Корзина выбранных кадров: покадрово, но не дороже вечера. */
export function basketPrice(frames: number, count: number, early = false): number {
  return Math.min(framePrice(early) * count, eveningPrice(frames));
}

export type QuoteItem = {
  kind: 'frames' | 'moment' | 'evening' | 'credit';
  label: string;
  qty?: number;
  unit?: number;
  amount: number;
};

/**
 * Счёт гостя. `paid` — сколько он уже отдал за моменты этого вечера:
 * уходит отрицательной строкой, итог не опускается ниже нуля.
 */
export function quote(opts: {
  frames: number;
  moments: number;
  count?: number;
  momentIndex?: number;
  whole?: boolean;
  early?: boolean;
  paid?: number;
}): { items: QuoteItem[]; total: number } {
  const { frames, moments, count = 0, whole = false, early = false, paid = 0 } = opts;
  const items: QuoteItem[] = [];

  if (whole) {
    items.push({ kind: 'evening', label: 'Весь вечер', amount: eveningPrice(frames) });
  } else if (opts.momentIndex !== undefined) {
    items.push({
      kind: 'moment',
      label: 'Момент',
      amount: momentPrice(frames, moments),
    });
  } else {
    items.push({
      kind: 'frames',
      label: 'Кадры',
      qty: count,
      unit: framePrice(early),
      amount: framePrice(early) * count,
    });
  }

  const gross = items.reduce((sum, i) => sum + i.amount, 0);
  const capped = Math.min(gross, eveningPrice(frames));
  if (capped < gross) {
    items.push({ kind: 'evening', label: 'Не больше вечера', amount: capped - gross });
  }

  const credit = Math.min(paid, capped);
  if (credit > 0) {
    items.push({ kind: 'credit', label: 'Уже куплено', amount: -credit });
  }

  return { items, total: capped - credit };
}

/** Сколько секунд осталось от окна первого часа. Ноль — окно закрыто. */
export function earlyLeft(startedAt: number, now: number): number {
  const left = startedAt + EARLY_HOURS * 3600 - now;
  return left > 0 ? left : 0;
}
