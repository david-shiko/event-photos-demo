// Возврат с мероприятия на карту и карточка пина.

import { PX_PER_MIN, freeSpot, pan, stable, state, dragFrom, fillPoint, knobPoint, openDay } from './helpers.mjs';
import { sleep } from '../../browser.mjs';

export default [
  {
    /* Возврат с мероприятия на карту не показывает пустое полотно: прежний кадр карты
       лежит сверху, пока живая карта не отрисовала тайлы. Без этого человек видит
       полсекунды серого — «карта снова грузится». */
    name: 'карта: возврат из мероприятия показывает прежний кадр сразу',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin').length > 0, 60000, 'пины');
      await sleep(2000);
      /* пин целиком в свободной части полотна: у края тап достаётся панели */
      const pin = await h.page.evaluate(() => {
        for (const el of document.querySelectorAll('.lpin')) {
          const r = el.getBoundingClientRect();
          if (r.top > 140 && r.bottom < 600 && r.left > 40 && r.right < 350) {
            return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
          }
        }
        return null;
      });
      h.ok(!!pin, 'нет пина в свободной части карты');
      await h.page.mouse.click(pin.x, pin.y);
      await h.waitFor(() => !!document.querySelector('.pincard'), 20000, 'карточка пина');
      await sleep(600);
      await h.click(h.page, '.pincard');
      await h.waitFor(() => /\/e\//.test(location.pathname), 20000, 'страница мероприятия');
      await sleep(700);
      const t0 = Date.now();
      await h.page.goBack();
      await h.waitFor(
        () => !!document.querySelector('.lmap-poster') || document.querySelectorAll('.lpin, .lstack').length > 0,
        20000,
        'карта после возврата',
      );
      const firstMs = Date.now() - t0;
      const s = await h.page.evaluate(() => {
        const img = document.querySelector('.lmap-poster');
        return { poster: !!img, w: img?.naturalWidth ?? 0, h: img?.naturalHeight ?? 0 };
      });
      h.ok(s.poster, 'прежний кадр не показан: возврат открывает пустое полотно');
      h.ok(s.w >= 300 && s.h >= 300, `кадр ${s.w}×${s.h} — не карта`);
      h.ok(firstMs < 400, `карта проявилась через ${firstMs} мс`);
      await h.waitFor(() => document.querySelectorAll('.lpin, .lstack').length > 0, 30000, 'живые пины');
    },
  },
  {
    /* Карточка висит на пине: пока камера подъезжает к нему, она едет вместе с пином
       и читается как «открылась и прыгнула». Открываем после подъезда — и уже на месте. */
    name: 'карточка пина: открывается после подъезда, без прыжка',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin').length > 0, 60000, 'пины');
      await sleep(2000);
      const pick = () =>
        h.page.evaluate(() => {
          for (const el of document.querySelectorAll('.lpin')) {
            const r = el.getBoundingClientRect();
            if (r.top > 150 && r.top < 380 && r.left > 60 && r.left < 300) {
              return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
            }
          }
          return null;
        });
      const start = await pick();
      h.ok(!!start, 'нет пина, который можно утащить в нижнюю зону');
      /* тянем карту вниз: выбранный пин уезжает в нижнюю зону, где нужен подъезд камеры */
      await h.page.mouse.move(start.x, start.y);
      await h.page.mouse.down();
      await h.page.mouse.move(start.x, start.y + 260, { steps: 12 });
      await h.page.mouse.up();
      await sleep(700);
      const spot = await h.page.evaluate(() => {
        for (const el of document.querySelectorAll('.lpin')) {
          const r = el.getBoundingClientRect();
          if (r.top > 430 && r.top < 640 && r.left > 40 && r.left < 330) {
            return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
          }
        }
        return null;
      });
      h.ok(!!spot, 'пин не попал в нижнюю зону');
      await h.page.evaluate(() => {
        window.__cc = [];
        const t0 = performance.now();
        const tick = () => {
          const card = document.querySelector('.pincard');
          const pin = document.querySelector('.lpin.on');
          const r = pin?.getBoundingClientRect();
          window.__cc.push([Math.round(performance.now() - t0), !!card, r ? Math.round(r.y + r.height / 2) : -1]);
          window.__raf = requestAnimationFrame(tick);
        };
        tick();
      });
      await h.page.mouse.click(spot.x, spot.y);
      await sleep(1500);
      const tr = await h.page.evaluate(() => {
        cancelAnimationFrame(window.__raf);
        return window.__cc;
      });
      const first = tr.find((r) => r[1]);
      h.ok(!!first, 'карточка так и не открылась');
      /* кадр до тапа пин не подсвечен: старт берём там, где он уже выбран */
      const sel = tr.find((r) => r[2] > 0);
      h.ok(!!sel, 'пин не подсветился после тапа');
      const startY = sel[2];
      /* камера уже подъехала: пин стоит не там, где был при тапе */
      h.ok(Math.abs(first[2] - startY) >= 40, `карточка открылась до подъезда камеры: y=${first[2]} при ${startY}`);
      const after = tr.filter((r) => r[0] >= first[0] && r[2] > 0).map((r) => r[2]);
      const shift = Math.max(...after) - Math.min(...after);
      h.ok(shift <= 2, `после открытия карточка уехала на ${shift} px`);
      h.ok(first[2] > 260 && first[2] < 520, `пин при открытии не по центру: y=${first[2]}`);
    },
  },
];
