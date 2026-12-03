// Лист создания точки, размер стопки и короткий тап.

import { wideSpot, hitPin, card } from './helpers.mjs';
import { sleep } from '../../browser.mjs';

export default [
  {
    name: 'лист создания: без кнопки отмены, закрывается свайпом вниз',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin, .lstack').length > 0, 45000, 'пины');
      await sleep(900);
      const spot = await wideSpot(h.page, 40);
      h.ok(!!spot, 'на карте нет свободного места');
      await h.hold(spot.x, spot.y, 800);
      await h.waitFor(() => !!document.querySelector('.sheet'), 6000, 'лист создания');
      const s = await h.page.evaluate(() => ({
        text: document.querySelector('.sheet')?.innerText ?? '',
        ghost: document.querySelectorAll('.sheet .ghost2').length,
        buttons: document.querySelectorAll('.sheet button').length,
      }));
      h.ok(/Новое мероприятие здесь/.test(s.text), `лист создания не тот: ${s.text.slice(0, 80)}`);
      h.ok(!/Отмена/.test(s.text), 'в листе осталась кнопка «Отмена»');
      h.eq(s.ghost, 0, 'лишних кнопок в листе создания');
      h.eq(s.buttons, 1, 'кнопок в листе создания (нужна одна — создать)');

      /* закрытие — пальцем вниз по листу */
      const box = await h.boxOf(h.page, '.sheet');
      h.ok(!!box, 'лист не измеряется');
      const x = Math.round(box.x + box.w / 2);
      const y0 = Math.round(box.y + 20);
      await h.page.mouse.move(x, y0);
      await h.page.mouse.down();
      for (let i = 1; i <= 10; i++) {
        await h.page.mouse.move(x, y0 + (150 * i) / 10);
        await sleep(16);
      }
      await h.page.mouse.up();
      await sleep(700);
      h.ok(!(await h.page.$('.sheet')), 'свайп вниз не закрыл лист создания');
    },
  },
  {
    name: 'стопка: размер как у пина',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.lstack'), 45000, 'стопка пинов');
      await h.waitFor(() => !!document.querySelector('.lpin:not(.lstack):not(.hide)'), 45000, 'одиночный пин');
      await sleep(900);
      const s = await h.page.evaluate(() => {
        const box = (sel) => {
          const el = document.querySelector(sel);
          if (!el) return 0;
          const r = el.getBoundingClientRect();
          return Math.round(r.width);
        };
        return { pin: box('.lpin:not(.lstack):not(.hide) .pc'), stack: box('.lstack') };
      });
      h.ok(s.pin > 0 && s.stack > 0, `не измерить: пин ${s.pin}, стопка ${s.stack}`);
      h.near(s.stack, s.pin, 1, 'стопка и пин разного размера');
    },
  },
  {
    name: 'карта: короткий тап не рисует кольцо удержания',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin, .lstack').length > 0, 45000, 'пины');
      await sleep(900);
      const spot = await wideSpot(h.page, 40);
      h.ok(!!spot, 'на карте нет свободного места');
      await h.page.mouse.move(spot.x, spot.y);
      await h.page.mouse.down();
      await sleep(120);
      const during = await h.page.evaluate(() => !!document.querySelector('.lpress'));
      await h.page.mouse.up();
      await sleep(800);
      const after = await h.page.evaluate(() => ({
        ring: !!document.querySelector('.lpress'),
        point: !!document.querySelector('.lring'),
        sheet: !!document.querySelector('.sheet'),
      }));
      h.ok(!during, 'кольцо вспыхнуло на коротком нажатии');
      h.ok(!after.ring && !after.point, 'после тапа осталось кольцо или точка');
      h.ok(!after.sheet, 'короткий тап открыл лист создания');
    },
  },
];
