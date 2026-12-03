/*
 * Кабинет: деньги. Проверяем не «цифра нарисовалась», а что она выведена из мероприятий:
 * доли дают выручку, карточки мероприятий складываются в месяц, остаток — разность.
 */

/** кабинет открыт только вошедшему: этим проверкам вход не по теме, входим заранее */
const openCabinet = async (h) => {
  /* без захода на карту: она тянет тайлы и держит загрузку, а нужен только кабинет */
  await h.go('/photographer/');
  await h.page.evaluate(() =>
    localStorage.setItem('ep.auth', JSON.stringify({ via: 'phone', name: 'Давид' })),
  );
  await h.page.reload({ waitUntil: 'domcontentloaded' });
  await h.waitFor(() => !!document.querySelector('.cab .mpick'), 20000, 'кабинет под деньгами');
};

const num = (s) => Number(String(s ?? '').replace(/[^\d]/g, ''));

/** Строки карточки «Деньги · месяц»: подпись без хвоста и значение. */
const moneyRows = (h) =>
  h.page.evaluate(() =>
    [...document.querySelectorAll('.cab .money .mr')].map((r) => ({
      /* подпись — только текстовые узлы: <small> с реквизитами в неё не входит */
      label: [...(r.querySelector('span')?.childNodes ?? [])]
        .filter((n) => n.nodeType === 3)
        .map((n) => n.textContent)
        .join('')
        .replace(/\s+/g, ' ')
        .trim(),
      value: (r.querySelector('b')?.textContent ?? '').trim(),
    })),
  );

/** Карточки мероприятий: заказы, выручка и доля фотографа из нижней строки. */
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
      await openCabinet(h);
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
    name: 'деньги: мероприятия складываются в итог месяца',
    run: async (h) => {
      await openCabinet(h);
      await h.waitFor(() => document.querySelectorAll('.cab .ev .r3').length > 0, 15000, 'мероприятия');
      const rows = await moneyRows(h);
      const value = (re) => num(rows.find((r) => re.test(r.label))?.value);
      const cards = await eveningMoney(h);
      h.ok(cards.length > 0, 'ни у одного мероприятия нет денег');
      const orders = cards.reduce((s, c) => s + c.orders, 0);
      const revenue = cards.reduce((s, c) => s + c.revenue, 0);
      h.eq(orders, value(/Заказов от гостей/), 'заказы в карточках не дают «Заказов от гостей»');
      h.eq(revenue, value(/Выручка с гостей/), 'выручка мероприятий не даёт «Выручку с гостей»');
      for (const c of cards) {
        h.near((c.share / c.revenue) * 100, 40, 1, `доля мероприятия на ${c.revenue} ₽ не 40 %`);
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
      await openCabinet(h);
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
    name: 'деньги: плашка «Создать мероприятие» без цены, гигабайт и сроков',
    run: async (h) => {
      await openCabinet(h);
      await h.waitFor(() => !!document.querySelector('.cab .pay'), 15000, 'плашка нового мероприятия');
      const plate = await h.page.$eval('.cab .pay', (el) => el.innerText.replace(/\s+/g, ' ').trim());
      h.ok(/Создать мероприятие/.test(plate), `нет кнопки создания мероприятия: ${plate}`);
      h.ok(!/₽/.test(plate), `в плашке осталась цена: ${plate}`);
      h.ok(!/ГБ|дней/.test(plate), `в плашке остались гигабайты и сроки: ${plate}`);
      const cab = await h.page.$eval('.cab', (el) => el.innerText.replace(/\s+/g, ' '));
      h.ok(!/оплачено/.test(cab), 'в кабинете осталось «690 ₽ оплачено» за мероприятие');
    },
  },
  {
    name: 'деньги: пилюля месяца меняет карточку и плитку',
    run: async (h) => {
      await openCabinet(h);
      await h.waitFor(() => !!document.querySelector('.cab .mpick'), 15000, 'пилюля месяца');
      const first = await h.page.$eval('.cab .mpick', (el) => el.innerText.trim());
      h.eq(first, 'ноябрь', 'по умолчанию открыт не тот месяц, за который не заплатили');
      await h.click(h.page, '.cab .mpick');
      await h.waitFor(() => !!document.querySelector('.sheet .mgrid'), 6000, 'сетка месяцев');
      const grid = await h.page.$eval('.sheet .mgrid', (el) => ({
        all: el.querySelectorAll('.mcell').length,
        enabled: el.querySelectorAll('.mcell:not([disabled])').length,
      }));
      h.eq(grid.all, 12, 'в календаре не двенадцать месяцев');
      h.eq(grid.enabled, 9, 'выбираемых месяцев не девять');
      /* октябрь — десятый в году и девятый по счёту с марта */
      await h.click(h.page, '.sheet .mcell', 9);
      await h.waitFor(() => !document.querySelector('.sheet .mgrid'), 6000, 'лист не закрылся');
      const rows = await moneyRows(h);
      const value = (re) => num(rows.find((r) => re.test(r.label))?.value);
      h.eq(value(/Выручка с гостей/), 3490, 'у октября не своя выручка');
      const tile = num(await h.page.$eval('.cab .nums .c .v', (el) => el.textContent ?? ''));
      h.eq(tile, 3490, 'плитка не переключилась вместе с карточкой');
      const label = rows.find((r) => /Выплач/.test(r.label))?.label ?? '';
      h.ok(/^Выплачено 2 ноября/.test(label), `у прошедшего месяца выплата не помечена как сделанная: ${label}`);
      h.eq(value(/^Выплачено/), 1396, 'выплата октября не равна доле октября');
    },
  },
  {
    name: 'деньги: месяцы без денег не выбираются',
    run: async (h) => {
      await openCabinet(h);
      await h.waitFor(() => !!document.querySelector('.cab .mpick'), 15000, 'пилюля месяца');
      await h.click(h.page, '.cab .mpick');
      await h.waitFor(() => !!document.querySelector('.sheet .mgrid'), 6000, 'сетка месяцев');
      const off = await h.page.$$eval('.sheet .mcell[disabled]', (els) =>
        els.map((el) => el.textContent?.trim() ?? ''),
      );
      h.eq(off.join(','), 'январь,февраль,декабрь', 'погашены не те месяцы');
      const sum = await h.page.$eval('.sheet .msum', (el) => el.innerText.replace(/\s+/g, ' '));
      h.ok(/9 месяцев, 12 940 ₽/.test(sum), `подпись под календарём: ${sum}`);
    },
  },
];
