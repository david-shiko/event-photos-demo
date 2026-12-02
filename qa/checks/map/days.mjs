// Полоса дней, протяжка, лента часов и календарь.

import { PX_PER_MIN, freeSpot, pan, stable, state, dragFrom, fillPoint, knobPoint, openDay } from './helpers.mjs';

export default [
  {
    name: 'день: выбор дня ставит окно на сутки',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rfill'), 15000, 'окно промежутка');
      await h.click(h.page, '.days button', 2);
      await h.sleep(900);
      const s = await state(h.page);
      h.eq(s.from, 2 * 1440, 'начало суток в окне');
      h.eq(s.to, 3 * 1440, 'конец суток в окне');
      h.ok(s.sumB.includes('12 июля'), `в строке выбора «${s.sumB}», ждали 12 июля`);
      h.ok(s.sumS.startsWith('весь день'), `в строке выбора «${s.sumS}»`);
    },
  },
  {
    name: 'дни: протяжка через неделю берёт все семь суток',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rfill'), 15000, 'окно промежутка');
      const first = await h.boxOf(h.page, '.days button', 0);
      const last = await h.boxOf(h.page, '.days button', 6);
      const y = Math.round(first.y + first.h / 2);
      await h.page.mouse.move(Math.round(first.x + first.w / 2), y);
      await h.page.mouse.down();
      await h.page.mouse.move(Math.round(last.x + last.w / 2), y, { steps: 10 });
      await h.page.mouse.up();
      await h.sleep(900);
      const on = await h.page.$$eval('.days button.on b', (els) => els.map((e) => e.textContent).join(' '));
      h.eq(on, '10 11 12 13 14 15 16', 'протяжка через всю неделю взяла не все дни');
      const s = await state(h.page);
      h.eq(s.from, 0, 'начало окна');
      h.eq(s.to, 7 * 1440, 'конец окна: ждали всю неделю');
      /* лента часов не длиннее двух суток: первый день и последний, дни между — целиком */
      h.eq(s.rspan, 2 * 1440, 'лента на неделе длиннее двух суток');
      h.eq(s.slots, 48, 'на неделе не 48 часовых делений');
      h.eq(s.step, 360, 'на неделе шаг подписей не шесть часов');
      h.eq(s.ticks, '00:00 06:00 12:00 18:00 00:00 06:00 12:00 18:00 00:00', 'на неделе подписи не часы');
      h.eq(await h.page.$$eval('.rcut', (els) => els.length), 1, 'на неделе не одна граница суток');
      h.ok(s.sumS.includes('7 суток'), `в строке выбора «${s.sumS}»`);
    },
  },
  {
    name: 'лента: деление — час, подписи редеют с двумя сутками',
    run: async (h) => {
      await openDay(h, 0);
      const one = await state(h.page);
      h.eq(one.step, 180, 'на одном дне шаг подписей');
      h.eq(one.slots, 24, 'на одном дне часовых делений');
      h.eq(one.ticks, '00:00 03:00 06:00 09:00 12:00 15:00 18:00 21:00 00:00', 'подписи часов одного дня');
      const a = await h.boxOf(h.page, '.days button', 0);
      const b = await h.boxOf(h.page, '.days button', 1);
      const y = Math.round(a.y + a.h / 2);
      await h.page.mouse.move(Math.round(a.x + a.w / 2), y);
      await h.page.mouse.down();
      await h.page.mouse.move(Math.round(b.x + b.w / 2), y, { steps: 8 });
      await h.page.mouse.up();
      await h.sleep(800);
      const two = await state(h.page);
      h.eq(two.step, 360, 'на двух сутках шаг подписей');
      h.eq(two.slots, 48, 'на двух сутках часовых делений');
      h.eq(two.ticks, '00:00 06:00 12:00 18:00 00:00 06:00 12:00 18:00 00:00', 'подписи часов двух суток');
    },
  },
  {
    name: 'дни: палец по полосе берёт не больше двух суток',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rfill'), 15000, 'окно промежутка');
      const a = await h.boxOf(h.page, '.days button', 3);
      const b = await h.boxOf(h.page, '.days button', 5);
      const y = Math.round(a.y + a.h / 2);
      const x0 = Math.round(a.x + a.w / 2);
      const cdp = await h.page.context().newCDPSession(h.page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y }] });
      for (let i = 1; i <= 8; i++) {
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: Math.round(x0 + ((b.x + b.w / 2 - x0) * i) / 8), y }],
        });
        await h.sleep(30);
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await cdp.detach();
      await h.sleep(900);
      const on = await h.page.$$eval('.days button.on b', (els) => els.map((e) => e.textContent).join(' '));
      h.eq(on, '13 14 15', 'палец по дням взял не весь промежуток');
    },
  },
  {
    name: 'календарь: полоса по дням и колесо минут',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rfill'), 15000, 'окно промежутка');
      await h.click(h.page, '.days button.cal');
      await h.waitFor(() => !!document.querySelector('.calgrid'), 6000, 'календарь');
      const cell = (t) =>
        h.page.evaluate((txt) => {
          const el = [...document.querySelectorAll('.calgrid button')].find((b) => b.textContent.trim() === txt);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        }, t);
      const c13 = await cell('13');
      const c14 = await cell('14');
      h.ok(!!c13 && !!c14, 'в календаре нет 13 и 14 июля');
      /* полоса по клеткам: две даты одним движением, без второго тапа */
      await h.page.mouse.move(c13.x, c13.y);
      await h.page.mouse.down();
      await h.page.mouse.move(c14.x, c14.y, { steps: 8 });
      await h.page.mouse.up();
      await h.sleep(500);
      const days = await h.page.evaluate(() => {
        const w = document.querySelector('.calwrap');
        return [w.dataset.dayA, w.dataset.dayB];
      });
      h.eq(days.join('-'), '3-4', 'полоса по календарю отметила не те дни');
      /* колесо минут: любая минута, а не сетка в четверть часа */
      await h.click(h.page, '.caldrums .drum:last-child button', 37);
      await h.sleep(400);
      const t = await h.page.evaluate(() => [...document.querySelectorAll('.calval b')].map((b) => b.textContent));
      h.eq(t[0], '16:37', 'колесо не выбрало минуту начала');
      await h.click(h.page, '.calbtns .cta');
      await h.sleep(900);
      const s = await state(h.page);
      /* часы переезжают вместе с днями: те же 16:37–04:00, но 13–14 июля */
      h.eq(s.from, 3 * 1440 + 16 * 60 + 37, 'применённое начало окна');
      h.eq(s.to, 4 * 1440 + 4 * 60, 'применённый конец окна');
      h.eq(s.sumS, '16:37–04:00 · 11 ч 23 мин', 'строка выбора после календаря');
    },
  },
  {
    name: 'календарь: окно тянется на любой день, а не на два',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rfill'), 15000, 'окно промежутка');
      await h.click(h.page, '.days button.cal');
      await h.waitFor(() => !!document.querySelector('.calgrid'), 6000, 'календарь');
      const cell = (t) =>
        h.page.evaluate((txt) => {
          const el = [...document.querySelectorAll('.calgrid button')].find((b) => b.textContent.trim() === txt);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        }, t);
      /* два тапа в разные концы недели: 10 и 15 июля */
      const a = await cell('10');
      const b = await cell('15');
      h.ok(!!a && !!b, 'в календаре нет 10 и 15 июля');
      await h.page.mouse.click(a.x, a.y);
      await h.sleep(300);
      await h.page.mouse.click(b.x, b.y);
      await h.sleep(400);
      const days = await h.page.evaluate(() => {
        const w = document.querySelector('.calwrap');
        return [w.dataset.dayA, w.dataset.dayB];
      });
      h.eq(days.join('-'), '0-5', 'второй тап не растянул окно на шесть дней');
      /* протяжка мышью через всю сетку тоже не должна упираться в двое суток */
      const c12 = await cell('12');
      await h.page.mouse.move(c12.x, c12.y);
      await h.page.mouse.down();
      await h.page.mouse.move(b.x, b.y, { steps: 10 });
      await h.page.mouse.up();
      await h.sleep(400);
      const drag = await h.page.evaluate(() => {
        const w = document.querySelector('.calwrap');
        return [w.dataset.dayA, w.dataset.dayB];
      });
      h.eq(drag.join('-'), '2-5', 'протяжка по календарю упёрлась в два дня');
    },
  },
  {
    name: 'календарь: месяц листается, колесо не тянет лист',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rfill'), 15000, 'окно промежутка');
      await h.click(h.page, '.days button.cal');
      await h.waitFor(() => !!document.querySelector('.calgrid'), 6000, 'календарь');
      const mon = () => h.page.evaluate(() => document.querySelector('.calmon b')?.textContent?.trim() ?? '');
      h.ok((await mon()).includes('июль'), 'календарь открылся не на июле');
      /* стрелка вперёд: август, кнопка применения гаснет, есть дорога назад */
      await h.click(h.page, '.calmon .monnav:last-child');
      await h.sleep(300);
      h.ok((await mon()).includes('август'), 'стрелка не перелистнула месяц');
      const off = await h.page.evaluate(() => ({
        cta: document.querySelector('.calbtns .cta')?.disabled,
        back: document.querySelector('.calback')?.textContent?.trim() ?? '',
      }));
      h.eq(off.cta, true, 'в пустом месяце кнопка «Показать» осталась активной');
      h.ok(off.back.includes('вернуться в июль'), `в августе нет дороги назад: «${off.back}»`);
      await h.click(h.page, '.calback');
      await h.sleep(300);
      h.ok((await mon()).includes('июль'), 'вернуться в июль не вышло');
      /* свайп по заголовку — тот же переворот, что стрелкой */
      const box = await h.boxOf(h.page, '.calmon');
      await h.touchSwipe(box, -120, Math.round(box.h / 2));
      h.ok((await mon()).includes('август'), 'свайп по заголовку не перелистнул месяц');
      await h.click(h.page, '.calback');
      await h.sleep(300);
      /* колесо минут: палец вниз не должен утащить и закрыть лист */
      const d = await h.boxOf(h.page, '.caldrums .drum', 1);
      const cdp = await h.page.context().newCDPSession(h.page);
      const x = Math.round(d.x + d.w / 2);
      const y = Math.round(d.y + d.h / 2);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
      for (let i = 1; i <= 8; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + i * 7, id: 1 }] });
        await h.sleep(30);
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await cdp.detach();
      await h.sleep(600);
      const after = await h.page.evaluate(() => ({
        sheet: !!document.querySelector('.sheet'),
        moved: document.querySelector('.sheet')?.style.transform ?? '',
        time: document.querySelector('.calval.on b')?.textContent ?? '',
      }));
      h.ok(after.sheet, 'колесо минут закрыло календарь');
      h.eq(after.moved, '', 'лист поехал под пальцем вместе с колесом');
      h.ok(after.time !== '19:40', 'колесо минут не сдвинуло время');
    },
  },
];
