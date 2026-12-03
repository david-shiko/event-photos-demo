// Подписи пинов и карточка мероприятия на карте.

import { wideSpot, hitPin, card } from './helpers.mjs';
import { sleep } from '../../browser.mjs';

export default [
  {
    name: 'пин: название вплотную с любой стороны и не расползается',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin:not(.lstack)').length > 1, 45000, 'пины');
      await sleep(1100);
      /* сторона выбирается по месту: подпись может висеть снизу, сверху, справа или слева —
         важно, что она не накрывает свой пин и держится к нему вплотную */
      const s = await h.page.evaluate(() => {
        const out = [];
        for (const el of document.querySelectorAll('.lpin:not(.lstack):not(.hide)')) {
          const chip = el.querySelector('.nm');
          const circle = el.querySelector('.pc');
          if (!chip || !circle) continue;
          if (getComputedStyle(chip).opacity === '0') continue;
          const c = chip.getBoundingClientRect();
          const p = circle.getBoundingClientRect();
          const side = [...chip.classList].find((x) => /^nm-[blrt]$/.test(x)) ?? 'nm-b';
          const gap = {
            'nm-b': c.top - p.bottom,
            'nm-t': p.top - c.bottom,
            'nm-r': c.left - p.right,
            'nm-l': p.left - c.right,
          }[side];
          const overlap = c.left < p.right && c.right > p.left && c.top < p.bottom && c.bottom > p.top;
          /* плашка по ширине самой длинной строки: воздуха по бокам быть не должно */
          const range = document.createRange();
          range.selectNodeContents(chip);
          const lines = [...range.getClientRects()].map((r) => r.width);
          const slack = Math.round(c.width - Math.max(0, ...lines));
          out.push({
            side,
            gap: Math.round(gap),
            slack,
            overlap,
            w: Math.round(c.width),
            h: Math.round(c.height),
            text: chip.textContent ?? '',
          });
        }
        return out;
      });
      h.ok(s.length > 0, 'ни на одном пине нет названия');
      for (const l of s) {
        h.ok(!l.overlap, `подпись «${l.text}» накрыла свой пин`);
        h.eq(l.gap, 0, `зазор между подписью «${l.text}» и пином (${l.side})`);
        h.ok(l.slack <= 14, `плашка «${l.text}» шире текста на ${l.slack} px`);
        h.ok(l.w <= 162, `подпись «${l.text}» шириной ${l.w} px — расползлась по карте`);
        h.ok(l.text.length <= 41, `название в ${l.text.length} символов — не ограничили`);
        h.ok(l.h <= 52, `подпись «${l.text}» высотой ${l.h} px — строк больше трёх`);
      }
    },
  },
  {
    name: 'карточка пина: название не повторяется под пином',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin:not(.lstack)').length > 0, 45000, 'пины');
      await sleep(1100);
      const pin = await hitPin(h.page);
      h.ok(!!pin, 'ни по одному пину не попасть курсором');
      await h.page.mouse.click(pin.x, pin.y);
      await h.waitFor(() => !!document.querySelector('.pincard'), 6000, 'карточка мероприятия');
      await sleep(500);
      const s = await h.page.evaluate(() => {
        const card = document.querySelector('.pincard');
        const title = card?.querySelector('.pt')?.textContent ?? '';
        const chip = document.querySelector('.lpin.on .nm');
        /* все видимые места с названием: карточка и подписи пинов */
        const seen = [...document.querySelectorAll('.pincard .pt, .lpin .nm')].filter(
          (el) => el.textContent === title && getComputedStyle(el).opacity !== '0',
        ).length;
        return { title, seen, chip: chip ? getComputedStyle(chip).opacity : null };
      });
      h.ok(s.title.length > 2, 'в карточке нет названия мероприятия');
      h.eq(s.seen, 1, 'название мероприятия видно сразу в нескольких местах');
      h.eq(s.chip, '0', 'подпись под выбранным пином осталась — дубль названия');
    },
  },
  {
    name: 'карточка пина: приклеена к пину и едет вместе с картой',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin:not(.lstack)').length > 0, 45000, 'пины');
      await sleep(900);
      const pin = await hitPin(h.page);
      h.ok(!!pin, 'ни по одному пину не попасть курсором');
      await h.page.mouse.click(pin.x, pin.y);
      await h.waitFor(() => !!document.querySelector('.pincard'), 6000, 'карточка мероприятия');
      /* карточка встаёт за 140 мс и доезжает до пина: раньше этого её прямоугольник врёт */
      await sleep(400);
      const c = await card(h.page);
      /* карточка живёт в слое маркеров: её двигает та же трансформация, что пин */
      h.ok(c.marker, 'карточка не маркер карты — она неизбежно отстаёт от пина');

      const spot = await wideSpot(h.page, 40);
      h.ok(!!spot, 'негде взяться за карту');
      /* меряем хвостик карточки против пина: он обязан стоять на пине всю панораму */
      const geo = () =>
        h.page.evaluate(() => {
          const p = document.querySelector('.lpin.on')?.getBoundingClientRect();
          const t = document.querySelector('.pincard .tail')?.getBoundingClientRect();
          const c = document.querySelector('.pincard')?.getBoundingClientRect();
          if (!p || !t || !c) return null;
          return {
            pin: p.x + p.width / 2,
            tail: t.x + t.width / 2,
            left: Math.round(c.x),
            right: Math.round(c.right),
            w: innerWidth,
          };
        });
      const before = await geo();
      h.ok(!!before, 'не нашёл открытый пин или хвостик карточки');
      let drift = Math.abs(before.tail - before.pin);
      let edge = 0;
      await h.page.mouse.move(spot.x, spot.y);
      await h.page.mouse.down();
      try {
        for (let i = 1; i <= 8; i++) {
          await h.page.mouse.move(spot.x - (96 * i) / 8, spot.y);
          await sleep(70);
          const now = await geo();
          if (!now) {
            h.ok(false, `карточка исчезла на шаге ${i} панорамы`);
            return;
          }
          drift = Math.max(drift, Math.abs(now.tail - now.pin));
          edge = Math.max(edge, -now.left, now.right - now.w);
        }
      } finally {
        await h.page.mouse.up();
        await sleep(400);
      }
      h.ok(drift <= 2, `хвостик карточки ушёл от пина на ${drift.toFixed(1)} px во время панорамы`);
      h.ok(edge <= 1, `карточка вылезла за край экрана на ${edge} px`);
    },
  },
];
