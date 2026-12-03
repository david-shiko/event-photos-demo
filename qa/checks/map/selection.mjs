// Промежуток, пустой день, клавиатура, строка выбора и прокрутка ленты.

import { PX_PER_MIN, freeSpot, pan, stable, state, dragFrom, fillPoint, knobPoint, openDay } from './helpers.mjs';

export default [
  {
    name: 'промежуток: 13–14 июля одним движением',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rfill'), 15000, 'окно промежутка');
      const d13 = await h.boxOf(h.page, '.days button', 3);
      const d14 = await h.boxOf(h.page, '.days button', 4);
      const y = Math.round(d13.y + d13.h / 2);
      await h.page.mouse.move(Math.round(d13.x + d13.w / 2), y);
      await h.page.mouse.down();
      await h.page.mouse.move(Math.round(d14.x + d14.w / 2), y, { steps: 8 });
      await h.page.mouse.up();
      await h.sleep(900);
      const s = await state(h.page);
      h.eq(s.from, 3 * 1440, 'начало промежутка');
      h.eq(s.to, 5 * 1440, 'конец промежутка');
      h.ok(s.sumB.includes('13–14 июля'), `в строке выбора «${s.sumB}», ждали 13–14 июля`);
      h.ok(s.sumS.startsWith('весь срок'), `в строке выбора «${s.sumS}»`);
    },
  },
  {
    name: 'пустое окно: «к нему» возвращает на мероприятие',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rfill'), 15000, 'окно промежутка');
      await h.click(h.page, '.days button', 6);
      await h.sleep(900);
      const empty = await state(h.page);
      h.ok(empty.empty, 'на пустом дне показана карточка мероприятия, а не «пока пусто»');
      h.ok(empty.sumB.includes('16 июля'), `в строке выбора «${empty.sumB}»`);
      await h.click(h.page, '.mempty button');
      await h.sleep(1100);
      const s = await state(h.page);
      h.ok(!s.empty, 'после «к нему» пустое состояние не ушло');
      h.ok(s.from !== 6 * 1440, 'окно осталось на пустом дне');
      h.ok(s.span >= 60, `окно после «к нему» короче часа: ${s.span}`);
      h.ok(s.dayA !== 6, 'лента осталась на пустом дне');
    },
  },
  {
    name: 'окно: стрелка клавиатуры двигает на час',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rfill'), 15000, 'окно промежутка');
      await h.page.evaluate(() => document.querySelector('.rail').focus());
      const a = await state(h.page);
      /* влево: у мероприятия есть куда ехать, вправо окно уже упёрлось в конец суток */
      await h.page.keyboard.press('ArrowLeft');
      await h.sleep(500);
      const b = await state(h.page);
      h.near(a.from - b.from, 60, 6, 'шаг стрелки клавиатуры');
      h.eq(b.span, a.span, 'стрелка растянула окно');
    },
  },
  {
    name: 'строка выбора: часы, длина окна и сброс',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rfill'), 15000, 'окно промежутка');
      const a = await state(h.page);
      /* открытие и сброс — окно вокруг «сейчас»: шесть часов назад и шесть вперёд,
         края по целым часам, чтобы кружки стояли на делениях ленты */
      h.eq(a.sumB, '11–12 июля, пт–сб', 'в строке выбора нет даты');
      h.eq(a.sumS, '16:00–04:00 · 12 ч', 'в строке выбора часы и длина окна');
      h.eq(a.from % 60, 0, `левый край не на целом часе: ${a.from}`);
      h.eq(a.to % 60, 0, `правый край не на целом часе: ${a.to}`);
      h.ok(a.reset, 'в строке выбора нет сброса');
      /* три полосы снизу вверх по порядку: дни, что выбрано, лента */
      const order = await h.page.evaluate(() =>
        [...document.querySelector('.mbottom').children]
          .filter((el) => !el.classList.contains('mempty'))
          .map((el) => (el.classList.contains('dwrap') ? 'days' : el.classList.contains('msum') ? 'sum' : el.classList.contains('rail') ? 'rail' : '?'))
          .join(' '),
      );
      h.eq(order, 'days sum rail', 'полосы стоят не в том порядке');
      /* тянем правый край: строка должна сказать, что окно стало короче */
      const right = await knobPoint(h.page, 'r');
      h.ok(!!right, 'нет правого кружка окна');
      await dragFrom(h.page, right.x, right.y, -40);
      const b = await state(h.page);
      h.ok(b.sumS !== a.sumS, `длина в строке не поменялась: «${b.sumS}»`);
      await h.click(h.page, '.msum .rst');
      await h.sleep(700);
      const c = await state(h.page);
      /* сброс возвращает ровно то окно, с которым карта открылась */
      h.eq(c.from, a.from, 'сброс вернул не то начало окна');
      h.eq(c.to, a.to, 'сброс вернул не тот конец окна');
      h.eq(c.sumB, a.sumB, 'сброс вернул не ту дату');
      h.eq(c.sumS, a.sumS, 'сброс вернул не то окно');
      h.eq(c.from % 60, 0, `сброс поставил левый край не на час: ${c.from}`);
      h.eq(c.to % 60, 0, `сброс поставил правый край не на час: ${c.to}`);
    },
  },
  {
    name: 'лента: ничего не прокручивается',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rfill'), 15000, 'окно промежутка');
      const a = await state(h.page);
      const width = await h.page.evaluate(() => {
        const el = document.querySelector('.rail');
        return { sw: el.scrollWidth, cw: el.clientWidth, doc: document.documentElement.scrollWidth };
      });
      h.ok(width.sw <= width.cw + 1, `лента шире экрана: ${width.sw} против ${width.cw}`);
      const box = await h.boxOf(h.page, '.rail');
      /* свайп по пустой части ленты, подальше от кружков: двигать тут нечего */
      const cdp = await h.page.context().newCDPSession(h.page);
      const y = Math.round(box.y + 34);
      const x = Math.round(box.x + 46);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
      for (let i = 1; i <= 8; i++) {
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: Math.round(x + i * 10), y, id: 1 }],
        });
        await h.sleep(20);
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await cdp.detach();
      await h.sleep(500);
      const b = await state(h.page);
      h.eq(b.from, a.from, 'свайп по ленте утащил окно');
      h.eq(b.to, a.to, 'свайп по ленте утащил окно');
    },
  },
];
