// Размер пина, лист создания с адресом и столбик названий под стопкой.

import { wideSpot, hitPin, card } from './helpers.mjs';
import { sleep } from '../../browser.mjs';

export default [
  {
    name: 'карта: выбор пина не меняет его размер',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin:not(.lstack)').length > 1, 45000, 'пины');
      await sleep(900);
      const pin = await hitPin(h.page);
      h.ok(!!pin, 'ни по одному пину не попасть курсором');
      const before = await h.page.$$eval('.lpin:not(.hide) .pc', (els) => els.map((el) => Math.round(el.getBoundingClientRect().width)));
      await h.page.mouse.click(pin.x, pin.y);
      await h.waitFor(() => !!document.querySelector('.pincard'), 6000, 'карточка');
      await sleep(500);
      const after = await h.page.$$eval('.lpin:not(.hide) .pc', (els) => els.map((el) => Math.round(el.getBoundingClientRect().width)));
      h.ok(after.length === before.length, 'при открытии карточки пины пересобрались');
      const grew = after.filter((w, i) => w !== before[i]);
      h.ok(grew.length === 0, `размер пина изменился при выборе: ${before.join(',')} → ${after.join(',')}`);
    },
  },
  {
    name: 'пины: целый размер без анимации размеров',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin, .lstack').length > 0, 45000, 'пины');
      await sleep(1200);
      const s = await h.page.evaluate(() => {
        const box = (el) => Math.round(el.getBoundingClientRect().width);
        const pins = [...document.querySelectorAll('.lpin:not(.hide), .lstack:not(.hide)')];
        const circles = [...document.querySelectorAll('.lpin:not(.hide) .pc')];
        const odd = [...pins, ...circles].filter((el) => box(el) % 2 !== 0).length;
        const tr = pins[0] ? getComputedStyle(pins[0]).transitionProperty : '';
        return { odd, tr, total: pins.length };
      });
      h.ok(s.total > 0, 'на карте нет пинов');
      h.eq(s.odd, 0, 'пинов с нечётной шириной (полпикселя сдвига при панораме)');
      h.ok(!/width|height/.test(s.tr), `пин анимирует размер: ${s.tr}`);
    },
  },
  {
    name: 'лист создания: адрес и координаты, под кнопкой пусто',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin, .lstack').length > 0, 45000, 'пины');
      await sleep(900);
      const spot = await wideSpot(h.page, 40);
      h.ok(!!spot, 'на карте нет свободного места');
      await h.hold(spot.x, spot.y, 800);
      await h.waitFor(() => !!document.querySelector('.sheet'), 6000, 'лист создания');
      const s = await h.page.evaluate(() => {
        const sh = document.querySelector('.sheet');
        return {
          addr: sh?.querySelector('.addr')?.textContent?.trim() ?? '',
          coord: sh?.querySelector('.coord')?.textContent?.trim() ?? '',
          hints: sh?.querySelectorAll('.hint3').length ?? 0,
          last: sh?.innerText.trim().split('\n').filter(Boolean).pop() ?? '',
        };
      });
      h.ok(s.addr.length > 2, 'в листе нет адреса точки');
      h.ok(/^\d{2}\.\d{4,6}, \d{2}\.\d{4,6}$/.test(s.coord), `координаты не в том виде: ${s.coord}`);
      h.eq(s.hints, 0, 'под кнопкой осталась подпись');
      h.ok(/Создать мероприятие здесь/.test(s.last), `под кнопкой есть текст: ${s.last}`);
    },
  },
  {
    name: 'стопка: названия в столбик под пином',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.lstack'), 45000, 'стопка');
      /* в общем плане города под стопкой нет места: подходим ближе, как человек */
      for (let i = 0; i < 2; i++) {
        await h.click(h.page, '.maplibregl-ctrl-zoom-in');
        await sleep(1200);
      }
      const lists = await h.page.evaluate(() =>
        [...document.querySelectorAll('.lstack')]
          .map((el) => {
            const chip = el.querySelector('.nm');
            const rows = [...chip.querySelectorAll('i')].map((i) => (i.textContent ?? '').trim());
            const c = chip.getBoundingClientRect();
            const p = el.getBoundingClientRect();
            const side = [...chip.classList].filter((x) => /^nm-[blrt]$/.test(x)).join(',');
            const gap =
              side === 'nm-t' ? p.top - c.bottom : side === 'nm-r' ? c.left - p.right : side === 'nm-l' ? p.left - c.right : c.top - p.bottom;
            return {
              off: chip.classList.contains('nm-off'),
              rows,
              side,
              gap: Math.round(gap),
              w: Math.round(c.width),
            };
          })
          .filter((c) => !c.off),
      );
      h.ok(lists.length > 0, 'ни под одной стопкой нет столбика названий');
      const one = lists.find((c) => c.rows.filter((r) => !/^ещё /.test(r)).length >= 2) ?? lists[0];
      h.ok(one.rows.length >= 2, `под стопкой одна строка: ${one.rows.join(' | ')}`);
      /* в стопке не больше пяти названий, остальное — «ещё N» */
      const names = one.rows.filter((r) => !/^ещё /.test(r));
      h.ok(names.length <= 5, `названий ${names.length}: предел пять`);
      h.ok(one.rows.length <= 6, `строк ${one.rows.length}: пять названий плюс «ещё»`);
      h.ok(
        one.rows.every((r) => r.length > 1),
        `пустая строка в столбике: ${JSON.stringify(one.rows)}`,
      );
      h.eq(one.gap, 0, 'зазор между столбиком и стопкой');
      h.ok(one.w <= 162, `столбик шириной ${one.w} px — расползся по карте`);
    },
  },
];
