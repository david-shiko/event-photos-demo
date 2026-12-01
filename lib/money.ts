/*
 * Деньги кабинета. Одна арифметика на все экраны: выручка с гостей делится
 * 40 / 40 / 20 — фотограф, организатор, сервис. Ни одна цифра не пишется руками:
 * карточка месяца, итог за всё время и остаток к выплате считаются из месяцев.
 */

import { plural } from './data';

export const SPLIT = { author: 0.4, organizer: 0.4, service: 0.2 } as const;

/** 4 260 ₽: разряды через пробел, иначе в кабинете читаются только тысячи. */
export function rub(n: number): string {
  return `${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} ₽`;
}

export const authorShare = (revenue: number) => Math.round(revenue * SPLIT.author);
export const organizerShare = (revenue: number) => Math.round(revenue * SPLIT.organizer);

/** Остаток, а не процент: доли округляются до рубля, и сумма трёх строк должна сойтись. */
export const serviceShare = (revenue: number) =>
  revenue - authorShare(revenue) - organizerShare(revenue);

export type MoneyMonth = {
  id: string;
  revenue: number;
  orders: number;
  /** дата выплаты за этот месяц */
  pay: string;
  /** выплата уже прошла */
  done: boolean;
};

/** Карточка одного месяца: четыре строки и три доли, всё от одной выручки. */
export function monthMoney(m: MoneyMonth) {
  return {
    revenue: m.revenue,
    orders: m.orders,
    author: authorShare(m.revenue),
    organizer: organizerShare(m.revenue),
    service: serviceShare(m.revenue),
    /** Средний чек: одна цифра, по которой видно, сколько приносит гость. */
    avg: m.orders ? Math.round(m.revenue / m.orders) : 0,
  };
}

/** Месяц, за который выплата ещё не пришла. */
export const currentMonth = (months: ReadonlyArray<MoneyMonth>) =>
  months[months.length - 1];

/** Заработано — сумма долей всех месяцев; выплачено — всех, кроме последнего. */
export function lifetime(months: ReadonlyArray<MoneyMonth>) {
  const shares = months.map((m) => authorShare(m.revenue));
  const earned = shares.reduce((s, v) => s + v, 0);
  return { earned, paidOut: earned - authorShare(currentMonth(months).revenue) };
}

/** К выплате — доля последнего месяца, а не отдельная цифра из воздуха. */
export const payoutLeft = (months: ReadonlyArray<MoneyMonth>) =>
  authorShare(currentMonth(months).revenue);

/** Реквизиты выплаты: одна карта на все месяцы. */
export const CARD = { card: '•• 4417', bank: 'Т-Банк' } as const;

export const orders = (n: number) => `${n} ${plural(n, 'заказ', 'заказа', 'заказов')}`;
export const months = (n: number) => `${n} ${plural(n, 'месяц', 'месяца', 'месяцев')}`;
