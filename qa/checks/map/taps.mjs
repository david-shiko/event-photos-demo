// Тапы по ленте часов и по полосе дней.

import { PX_PER_MIN, freeSpot, pan, stable, state, dragFrom, fillPoint, knobPoint, openDay } from './helpers.mjs';

export default [
  {
    name: 'лента: стык суток отмечен чертой',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rfill'), 15000, 'окно промежутка');
      await h.click(h.page, '.days button', 2);
      await h.sleep(700);
      await h.click(h.page, '.days button', 3);
      await h.sleep(700);
      const s = await h.page.evaluate(() => {
        const rail = document.querySelector('.rtrack')?.getBoundingClientRect();
        const cut = document.querySelector('.rcut')?.getBoundingClientRect();
        return {
          cuts: document.querySelectorAll('.rcut').length,
          mid: rail && cut ? Math.abs(cut.x + cut.width / 2 - (rail.x + rail.width / 2)) : 999,
        };
      });
      h.eq(s.cuts, 1, 'на двух сутках не одна граница');
      h.ok(s.mid < 3, `граница суток не по середине ленты: ${s.mid} px`);
    },
  },
  {
    name: 'лента: тап по часам ставит край, тап по краю растягивает его',
    run: async (h) => {
      await openDay(h, 2);
      const box = await h.boxOf(h.page, '.rtrack');
      /* 12 июля целиком: тап в четверти ленты ставит начало на 06:00 */
      await h.page.mouse.click(Math.round(box.x + box.w * 0.25), Math.round(box.y + 10));
      await h.sleep(600);
      const a = await state(h.page);
      h.eq(a.from, 2 * 1440 + 360, 'тап по ленте не поставил начало на 06:00');
      /* повторный тап по тому же краю растягивает его до начала суток */
      await h.page.mouse.click(Math.round(box.x + box.w * 0.25), Math.round(box.y + 10));
      await h.sleep(600);
      const b = await state(h.page);
      h.eq(b.from, 2 * 1440, 'повторный тап по краю не растянул его на сутки');
      /* на двух сутках тап по второй половине ставит конец последнего дня */
      await h.click(h.page, '.days button', 3);
      await h.sleep(700);
      const wide = await h.boxOf(h.page, '.rtrack');
      await h.page.mouse.click(Math.round(wide.x + wide.w * 0.875), Math.round(wide.y + 10));
      await h.sleep(600);
      const c = await state(h.page);
      h.eq(c.to, 3 * 1440 + 1080, 'тап по второй половине не поставил конец на 18:00');
    },
  },
  {
    name: 'дни: край диапазона снимается тапом, повторный — вся неделя',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rfill'), 15000, 'окно промежутка');
      const tap = async (i) => {
        await h.click(h.page, '.days button', i);
        await h.sleep(600);
      };
      await tap(2);
      await tap(4);
      let s = await state(h.page);
      h.eq(`${s.dayA}-${s.dayB}`, '2-4', 'два тапа не дали диапазон 12–14 июля');
      await tap(2);
      s = await state(h.page);
      h.eq(`${s.dayA}-${s.dayB}`, '3-4', 'тап по левому краю не снял 12 июля');
      await tap(3);
      s = await state(h.page);
      h.eq(`${s.dayA}-${s.dayB}`, '4-4', 'тап по левому краю не снял 13 июля');
      await tap(4);
      s = await state(h.page);
      h.eq(`${s.dayA}-${s.dayB}`, '0-6', 'повторный тап по единственному дню не открыл всю неделю');
      h.eq(
        await h.page.$$eval('.days button.on', (els) => els.length),
        7,
        'в полосе подсвечены не все семь дней',
      );
    },
  },
];
