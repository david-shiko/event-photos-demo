// Ссылка на пин, клик по пину и аватар в списке.

import { PX_PER_MIN, freeSpot, pan, stable, state, dragFrom, fillPoint, knobPoint, openDay } from './helpers.mjs';

export default [
  {
    name: 'ссылка: ?pin= раскрывает пин',
    run: async (h) => {
      await h.go('/?pin=vinzavod');
      await h.waitFor(
        () => document.querySelector('.pincard .pt')?.textContent === 'Открытие «Винзавода»',
        45000,
        'карточка по ссылке',
      );
    },
  },
  {
    name: 'пин: клик открывает мероприятие',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin').length > 0, 45000, 'пины на карте');
      /* берём пин, по которому реально попадает курсор: шапка и панель его не закрывают */
      const pin = await h.page.evaluate(() => {
        const list = [...document.querySelectorAll('.lpin:not(.hide)')];
        for (const el of list) {
          const r = el.getBoundingClientRect();
          const x = r.x + r.width / 2;
          const y = r.y + r.height / 2;
          const top = document.elementFromPoint(x, y);
          if (!top || !el.contains(top)) continue;
          return { x, y, name: el.querySelector('.nm')?.textContent ?? '' };
        }
        return null;
      });
      h.ok(!!pin, 'ни по одному пину нельзя попасть: их закрывают шапка и панель');
      await h.page.mouse.click(pin.x, pin.y);
      await h.sleep(700);
      const s = await state(h.page);
      h.eq(s.card, pin.name, 'мероприятие, открытый кликом по пину');
    },
  },
  {
    name: 'список: у каждого мероприятия аватар',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.mslist'), 15000, 'кнопка списка');
      await h.click(h.page, '.mslist');
      await h.sleep(400);
      const s = await h.page.evaluate(() => {
        const rows = [...document.querySelectorAll('.mlist .mrow')];
        const avs = rows.map((r) => r.querySelector('.mav'));
        const first = avs[0]?.getBoundingClientRect();
        return {
          rows: rows.length,
          pics: avs.filter((a) => a && /url\(/.test(a.getAttribute('style') ?? '')).length,
          w: Math.round(first?.width ?? 0),
          h: Math.round(first?.height ?? 0),
        };
      });
      h.ok(s.rows > 0, 'в списке нет строк');
      h.eq(s.pics, s.rows, 'не у всех строк есть аватар мероприятия');
      /* сорок один был мелким: +25% к нему — пятьдесят один */
      h.near(s.w, 51, 1, 'ширина аватара в списке');
      h.near(s.h, 51, 1, 'высота аватара в списке');
    },
  },
];
