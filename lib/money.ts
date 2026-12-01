/*
 * Деньги кабинета. Одна арифметика на все экраны: выручка с гостей делится
 * 40 / 40 / 20 — фотограф, организатор, сервис. Ни одна цифра не пишется руками:
 * карточка вечера, итог месяца и остаток к выплате считаются из одного источника.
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

/** Заработано за всё время и уже выплачено. Остаток к выплате — их разность. */
export const lifetime = { earned: 12_940, paidOut: 11_236 } as const;

/** Ближайшая выплата: раз в месяц на карту. Реквизиты стоят в строке выплаты. */
export const payout = { date: '2 декабря', card: '•• 4417', bank: 'Т-Банк' } as const;

export const payoutLeft = lifetime.earned - lifetime.paidOut;

export const orders = (n: number) => `${n} ${plural(n, 'заказ', 'заказа', 'заказов')}`;

export type EventMoney = { orders: number; revenue: number };

/** Итог месяца: заказы и выручка складываются по вечерам, доли считаются от суммы. */
export function monthMoney(events: ReadonlyArray<EventMoney>) {
  const revenue = events.reduce((s, e) => s + e.revenue, 0);
  const count = events.reduce((s, e) => s + e.orders, 0);
  return {
    revenue,
    orders: count,
    author: authorShare(revenue),
    organizer: organizerShare(revenue),
    service: serviceShare(revenue),
    /** Средний чек: одна цифра, по которой видно, сколько приносит гость. */
    avg: count ? Math.round(revenue / count) : 0,
  };
}
