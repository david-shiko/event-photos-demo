// Кнопка списка, сам список поверх карты и переход в мероприятие.

import { PX_PER_MIN, freeSpot, pan, stable, state, dragFrom, fillPoint, knobPoint, openDay } from './helpers.mjs';

export default [
  {
    name: 'карта: кнопка списка над масштабом, шапки нет',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.mslist'), 15000, 'кнопка списка');
      const s = await state(h.page);
      h.eq(s.listLabel, 'Список 27', 'на кнопке не «Список 27»');
      h.ok(!s.hint, 'подсказка «проведите по дням» осталась');
      const geo = await h.page.evaluate(() => {
        const b = document.querySelector('.mslist').getBoundingClientRect();
        const z = document.querySelector('.maplibregl-ctrl-top-right').getBoundingClientRect();
        const g = document.querySelector('.maplibregl-ctrl-top-right .maplibregl-ctrl-group')?.getBoundingClientRect();
        const a = document.querySelector('.macc').getBoundingClientRect();
        return {
          b: { x: b.x, y: b.y, w: b.width, h: b.height },
          z: { x: z.x, y: z.y },
          zoomRight: g ? g.right : null,
          acc: { x: a.x, right: a.right },
          head: !!document.querySelector('.mhead'),
        };
      });
      h.ok(!geo.head, 'шапка карты с датой и периодом осталась');
      h.ok(geo.b.y + geo.b.h <= geo.z.y, `кнопка не над масштабом: низ ${geo.b.y + geo.b.h}, верх масштаба ${geo.z.y}`);
      /* зум и круг входа — одна колонка: правые края совпадают, иначе круг висит правее */
      h.ok(
        geo.zoomRight !== null && Math.abs(geo.zoomRight - geo.acc.right) <= 1,
        `зум и круг входа не в одной колонке: ${geo.zoomRight} против ${geo.acc.right}`,
      );
      /* правый край занял круг аккаунта (30 px): кнопка списка стоит слева от него,
         но всё ещё над масштабом и в верхнем ряду — это и проверяем */
      h.ok(geo.b.x + geo.b.w <= geo.acc.x, `кнопка списка наехала на круг аккаунта: ${geo.b.x + geo.b.w} против ${geo.acc.x}`);
      h.ok(390 - geo.acc.right <= 5, `круг аккаунта не у правого края: отступ ${390 - geo.acc.right}`);
    },
  },
  {
    name: 'список: открывается поверх карты и возвращает',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.mslist'), 15000, 'кнопка списка');
      await h.click(h.page, '.mslist');
      await h.sleep(500);
      const s = await state(h.page);
      h.ok(s.listOpen, 'список не открылся');
      h.eq(s.listRows, 27, 'в списке не 27 событий');
      h.eq(s.listLabel, '', 'кнопка «Список» осталась поверх списка');
      const geo = await h.page.evaluate(() => {
        const l = document.querySelector('.mlist').getBoundingClientRect();
        const d = document.querySelector('.dwrap').getBoundingClientRect();
        return {
          listBottom: l.bottom,
          daysTop: d.top,
          title: document.querySelector('.mlh b')?.textContent ?? '',
          rows: [...document.querySelectorAll('.mlist .mrow .tt b')].slice(0, 3).map((b) => b.textContent),
        };
      });
      h.ok(geo.listBottom <= geo.daysTop + 1, 'список наехал на дни');
      h.eq(geo.title, 'Список 27', 'заголовок списка');
      h.ok(geo.rows.length === 3, 'в списке нет строк');
      await h.click(h.page, '.mback');
      await h.sleep(400);
      const back = await state(h.page);
      h.ok(!back.listOpen, '«Карта» не закрыла список');
      h.eq(back.listLabel, 'Список 27', 'кнопка списка не вернулась');
    },
  },
  {
    name: 'список: строка открывает мероприятие',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.mslist'), 15000, 'кнопка списка');
      await h.click(h.page, '.mslist');
      await h.sleep(400);
      const first = await h.page.evaluate(() => document.querySelector('.mlist .mrow .tt b')?.textContent ?? '');
      h.ok(!!first, 'в списке нет строк');
      await h.click(h.page, '.mlist .mrow');
      await h.waitFor(() => !!document.querySelector('.eh1'), 8000, 'страница мероприятия');
      h.eq(await h.page.$eval('.eh1', (el) => el.textContent), first, 'открылся не то мероприятие');
      h.ok(!(await h.page.$('.mlist')), 'список остался открытым после выбора строки');
    },
  },
];
