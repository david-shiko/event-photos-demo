// Цена на экране мероприятия: чёрная кнопка — всё мероприятие, белая у секции — момент,
// выбор кадров — корзина. Лист считает и доводит до «оплачено».
const read = (page) =>
  page.evaluate(() => {
    const sheet = document.querySelector('.sheet.pay');
    if (!sheet) return null;
    const rows = [...sheet.querySelectorAll('.r')].map((r) => ({
      n: r.querySelector('.n')?.textContent?.trim() ?? '',
      q: r.querySelector('.q')?.textContent?.trim() ?? '',
      p: r.querySelector('.p')?.textContent?.trim() ?? '',
    }));
    return {
      title: sheet.querySelector('h3')?.textContent?.trim() ?? '',
      rows,
      total: sheet.querySelector('.tot .p')?.textContent?.trim() ?? '',
      cta: sheet.querySelector('.cta')?.textContent?.trim() ?? '',
      done: /Оплачено/.test(sheet.innerText),
      hint: sheet.querySelector('.recv')?.textContent?.trim() ?? '',
    };
  });

const closeSheet = async (h) => {
  await h.page.evaluate(() => {
    const scrim = document.querySelector('.scrim');
    if (scrim) scrim.click();
  });
  await h.sleep(260);
};

export default [
  {
    name: 'цены: чёрная кнопка у счётчиков продаёт всё мероприятие',
    run: async (h) => {
      await h.go('/e/jazz-sol/');
      await h.waitFor(() => !!document.querySelector('.estats .dl'), 15000, 'кнопка у счётчиков');
      await h.click(h.page, '.estats .dl');
      await h.waitFor(() => !!document.querySelector('.sheet.pay'), 8000, 'лист оплаты');

      const bill = await read(h.page);
      h.ok(bill, 'лист не открылся');
      h.eq(bill.title, 'Скачать кадры', 'заголовок листа');
      h.eq(bill.rows[0].n, 'Всё мероприятие', 'первая строка счёта');
      h.eq(bill.total, '100 ₽', 'цена мероприятия на 84 кадрах');
      h.eq(bill.cta, 'Оплатить 100 ₽', 'кнопка оплаты');

      await h.click(h.page, '.sheet.pay .cta');
      await h.waitFor(
        () => /Оплачено/.test(document.querySelector('.sheet.pay')?.innerText ?? ''),
        6000,
        'оплачено',
      );
      const done = await read(h.page);
      h.ok(done.done, 'нет состояния «оплачено»');
      h.ok(/Скачать 84 файла/.test(done.cta), `кнопка скачивания: ${done.cta}`);
    },
  },
  {
    name: 'цены: белая кнопка у названия секции продаёт момент',
    run: async (h) => {
      await h.go('/e/jazz-sol/');
      await h.waitFor(() => !!document.querySelector('.esh .dl'), 15000, 'кнопка у секции');
      await h.click(h.page, '.esh .dl');
      await h.waitFor(() => !!document.querySelector('.sheet.pay'), 8000, 'лист оплаты');

      const bill = await read(h.page);
      h.eq(bill.title, 'Скачать момент', 'заголовок листа момента');
      h.ok(/^Момент «/.test(bill.rows[0].n), `строка счёта: ${bill.rows[0].n}`);
      h.eq(bill.total, '40 ₽', 'цена момента: четверть мероприятия с запасом');

      await closeSheet(h);
      h.ok(!(await read(h.page)), 'лист не закрылся тапом по затемнению');
    },
  },
  {
    name: 'цены: выбранные кадры считаются корзиной',
    run: async (h) => {
      await h.go('/e/jazz-sol/');
      await h.waitFor(() => document.querySelectorAll('.esgrid .th').length > 0, 15000, 'сетка');
      /* долгое нажатие включает выбор, второй кадр добирается тапом */
      const spot = await h.page.evaluate(() => {
        const t = document.querySelector('.esgrid .th');
        const r = t.getBoundingClientRect();
        return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
      });
      await h.hold(spot.x, spot.y, 620);
      await h.waitFor(() => !!document.querySelector('.selbar'), 5000, 'строка выбора');
      await h.click(h.page, '.esgrid .th', 1);
      await h.waitFor(
        () => /2 выбрано/.test(document.querySelector('.selbar')?.innerText ?? ''),
        4000,
        'два кадра выбраны',
      );
      await h.click(h.page, '.selbar .primary');
      await h.waitFor(() => !!document.querySelector('.sheet.pay'), 8000, 'лист оплаты');

      const bill = await read(h.page);
      h.eq(bill.rows[0].n, 'Кадры', 'строка корзины');
      h.eq(bill.rows[0].q, '2 × 1 ₽', 'цена кадра в окне первого часа');
      h.eq(bill.total, '2 ₽', 'корзина из двух кадров');
    },
  },
  {
    name: 'цены: банк отказал — счёт не изменился, можно повторить',
    run: async (h) => {
      await h.go('/e/jazz-sol/?pay=fail');
      await h.waitFor(() => !!document.querySelector('.estats .dl'), 15000, 'кнопка у счётчиков');
      await h.click(h.page, '.estats .dl');
      await h.waitFor(() => !!document.querySelector('.sheet.pay'), 8000, 'лист оплаты');
      await h.click(h.page, '.sheet.pay .cta');
      await h.waitFor(
        () => /Платёж не прошёл/.test(document.querySelector('.sheet.pay')?.innerText ?? ''),
        6000,
        'отказ банка',
      );
      const fail = await h.page.$eval('.sheet.pay', (el) => el.innerText.replace(/\s+/g, ' ').trim());
      h.ok(/Деньги не списаны/.test(fail), `в отказе нет строки про списание: ${fail}`);
      h.ok(/Попробовать снова/.test(fail), 'нет кнопки повтора');

      await h.click(h.page, '.sheet.pay .cta');
      await h.waitFor(
        () => /К оплате/.test(document.querySelector('.sheet.pay')?.innerText ?? ''),
        4000,
        'возврат к счёту',
      );
      const back = await h.page.$eval('.sheet.pay .tot .p', (el) => el.textContent?.trim() ?? '');
      h.eq(back, '100 ₽', 'счёт после отказа не изменился');
    },
  },
];
