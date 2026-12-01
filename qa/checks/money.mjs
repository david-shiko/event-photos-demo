/*
 * Кабинет: деньги. Проверяем не «цифра нарисовалась», а что она выведена из вечеров:
 * доли дают выручку, карточки вечеров складываются в месяц, остаток — разность.
 */

const num = (s) => Number(String(s ?? '').replace(/[^\d]/g, ''));

/** Строки карточки «Деньги · месяц»: подпись без хвоста и значение. */
const moneyRows = (h) =>
  h.page.evaluate(() =>
    [...document.querySelectorAll('.cab .money .mr')].map((r) => ({
      label: (r.querySelector('span')?.childNodes[0]?.textContent ?? '').trim(),
      value: (r.querySelector('b')?.textContent ?? '').trim(),
    })),
  );

/** Карточки вечеров: заказы, выручка и доля фотографа из нижней строки. */
const eveningMoney = (h) =>
  h.page.$$eval('.cab .ev .r3', (els) =>
    els
      .map((el) => el.textContent.replace(/\s+/g, ' ').trim())
      .filter((t) => /₽/.test(t))
      .map((t) => {
        const orders = Number((t.match(/^(\d+) заказ/) ?? [])[1] ?? 0);
        const revenue = Number((t.match(/·\s([\d\s]+)\s₽/) ?? [])[1]?.replace(/\s/g, '') ?? 0);
        const share = Number((t.match(/вам\s([\d\s]+)\s₽/) ?? [])[1]?.replace(/\s/g, '') ?? 0);
        return { orders, revenue, share };
      }),
  );

export default [
  {
    name: 'деньги: доли и сервис дают выручку',
    run: async (h) => {
      await h.go('/photographer/');
      await h.waitFor(() => !!document.querySelector('.cab .money'), 15000, 'карточка денег');
      const rows = await moneyRows(h);
      const value = (re) => num(rows.find((r) => re.test(r.label))?.value);
      const revenue = value(/Выручка с гостей/);
      h.ok(revenue > 0, 'выручка с гостей не показана');
      h.eq(
        value(/Сервис/) + value(/Ваша доля/) + value(/Организатору/),
        revenue,
        'сервис и две доли не складываются в выручку',
      );
      h.near((value(/Ваша доля/) / revenue) * 100, 40, 1, 'доля фотографа не 40 %');
      h.near((value(/Организатору/) / revenue) * 100, 40, 1, 'доля организатора не 40 %');
    },
  },
  {
    name: 'деньги: вечера складываются в итог месяца',
    run: async (h) => {
      await h.go('/photographer/');
      await h.waitFor(() => document.querySelectorAll('.cab .ev .r3').length > 0, 15000, 'вечера');
      const rows = await moneyRows(h);
      const value = (re) => num(rows.find((r) => re.test(r.label))?.value);
      const cards = await eveningMoney(h);
      h.ok(cards.length > 0, 'ни у одного вечера нет денег');
      const orders = cards.reduce((s, c) => s + c.orders, 0);
      const revenue = cards.reduce((s, c) => s + c.revenue, 0);
      h.eq(orders, value(/Заказов от гостей/), 'заказы в карточках не дают «Заказов от гостей»');
      h.eq(revenue, value(/Выручка с гостей/), 'выручка вечеров не даёт «Выручку с гостей»');
      for (const c of cards) {
        h.near((c.share / c.revenue) * 100, 40, 1, `доля вечера на ${c.revenue} ₽ не 40 %`);
      }
      const tile = num(
        await h.page.evaluate(
          () => document.querySelector('.cab .nums .c .v')?.textContent ?? '',
        ),
      );
      h.eq(tile, revenue, 'плитка сверху живёт отдельно от карточки денег');
    },
  },
  {
    name: 'деньги: остаток к выплате — разность, а не вторая цифра',
    run: async (h) => {
      await h.go('/photographer/');
      await h.waitFor(() => !!document.querySelector('.cab .money'), 15000, 'карточка денег');
      const rows = await moneyRows(h);
      const value = (re) => num(rows.find((r) => re.test(r.label))?.value);
      const earned = value(/Заработано всего/);
      const paid = value(/Выплачено за это время/);
      const left = value(/^Выплата/);
      h.ok(earned > paid, `заработано ${earned} не больше выплаченного ${paid}`);
      h.eq(left, earned - paid, 'остаток к выплате не равен разности');
      const sub = await h.page.$eval('.cab .money .mr.payout small', (el) => el.textContent ?? '');
      h.ok(/на карту/.test(sub), `у выплаты нет реквизитов: ${sub}`);
    },
  },
  {
    name: 'деньги: «оплачено за вечер» ушло, цена нового вечера — одна на двух экранах',
    run: async (h) => {
      await h.go('/photographer/');
      await h.waitFor(() => !!document.querySelector('.cab .pay'), 15000, 'плашка нового вечера');
      const cab = await h.page.evaluate(() => ({
        text: document.querySelector('.cab')?.innerText.replace(/\s+/g, ' ') ?? '',
        plate: document.querySelector('.cab .pay .t')?.textContent ?? '',
      }));
      h.ok(!/оплачено/.test(cab.text), 'в кабинете осталось «690 ₽ оплачено» за вечер');
      const onPlate = num(cab.plate);
      h.ok(onPlate > 0, `в плашке нет цены вечера: ${cab.plate}`);
      /* цена вечера — одно число на весь продукт: кабинет не может продавать по одной,
         а форма брать другую */
      await h.go('/new/');
      await h.waitFor(() => !!document.querySelector('.cta'), 15000, 'форма вечера');
      const onForm = num(await h.page.$eval('.cta', (el) => el.textContent ?? ''));
      h.eq(onForm, onPlate, 'кабинет и форма называют разную цену вечера');
    },
  },
];
