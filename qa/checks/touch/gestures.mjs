// Жесты на карте: пинч, удержание и тап по пустому месту.

import { wideSpot, hitPin, card } from './helpers.mjs';
import { sleep } from '../../browser.mjs';

export default [
  {
    name: 'карта: пинч двумя пальцами не создаёт мероприятие',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin, .lstack').length > 0, 45000, 'пины');
      await sleep(900);
      const spot = await wideSpot(h.page);
      h.ok(!!spot, 'на карте нет свободного места шириной под два пальца');
      await h.pinch(spot);
      /* второй палец шёл отдельным pointerdown: его таймер не должен дожить */
      await sleep(900);
      const s = await h.page.evaluate(() => ({
        sheet: !!document.querySelector('.sheet'),
        ring: !!document.querySelector('.lring'),
        url: location.pathname,
      }));
      h.ok(!s.sheet, 'пинч открыл лист «Новое мероприятие здесь»');
      h.ok(!s.ring, 'пинч оставил точку создания на карте');
      h.ok(!/\/new\//.test(s.url), `пинч ушёл в создание мероприятия: ${s.url}`);
    },
  },
  {
    name: 'карта: удержание на пине и на кнопке зума не создаёт мероприятие',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin:not(.lstack)').length > 0, 45000, 'пины');
      await sleep(900);
      const pin = await hitPin(h.page);
      h.ok(!!pin, 'ни по одному пину не попасть курсором');
      await h.hold(pin.x, pin.y, 800);
      const afterPin = await h.page.evaluate(() => ({
        sheet: !!document.querySelector('.sheet'),
        card: document.querySelector('.pincard .pt')?.textContent ?? '',
      }));
      h.ok(!afterPin.sheet, 'долгое нажатие на пин открыло лист нового мероприятия');
      h.eq(afterPin.card, pin.name, 'удержание на пине не открыло его карточку');

      const zoom = await h.boxOf(h.page, '.maplibregl-ctrl-zoom-in');
      h.ok(!!zoom, 'нет кнопки зума');
      await h.hold(zoom.x + zoom.w / 2, zoom.y + zoom.h / 2, 800);
      const afterZoom = await h.page.evaluate(() => !!document.querySelector('.sheet'));
      h.ok(!afterZoom, 'долгое нажатие на кнопку зума открыло лист нового мероприятия');
    },
  },
  {
    name: 'карточка пина: тап по пустой карте закрывает',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin:not(.lstack)').length > 0, 45000, 'пины');
      await sleep(900);
      const pin = await hitPin(h.page);
      h.ok(!!pin, 'ни по одному пину не попасть курсором');
      await h.page.mouse.click(pin.x, pin.y);
      await h.waitFor(() => !!document.querySelector('.pincard'), 6000, 'карточка мероприятия');
      const spot = await wideSpot(h.page, 40);
      h.ok(!!spot, 'не нашёл пустого места, чтобы закрыть карточку');
      await h.page.mouse.click(spot.x, spot.y);
      await sleep(500);
      h.ok(!(await h.page.$('.pincard')), 'тап по пустой карте не закрыл карточку');
    },
  },
  {
    name: 'карточка пина: вся карточка — ссылка, кнопок нет',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin:not(.lstack)').length > 0, 45000, 'пины');
      await sleep(900);
      const pin = await hitPin(h.page);
      h.ok(!!pin, 'ни по одному пину не попасть курсором');
      await h.page.mouse.click(pin.x, pin.y);
      await h.waitFor(() => !!document.querySelector('.pincard'), 6000, 'карточка мероприятия');
      /* карточка встаёт за 140 мс, а карта после выбора ещё подъезжает к пину:
         точку тапа берём только когда прямоугольник перестал ехать */
      const rect = async () => {
        let prev = null;
        for (let i = 0; i < 20; i++) {
          const r = await h.page.evaluate(() => {
            const c = document.querySelector('.pincard');
            if (!c) return null;
            const b = c.getBoundingClientRect();
            return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)];
          });
          if (r && prev && r[0] === prev[0] && r[1] === prev[1]) return r;
          prev = r;
          await sleep(150);
        }
        return prev;
      };
      const r = await rect();
      h.ok(!!r, 'карточка не открылась');
      const c = await card(h.page);
      h.ok(!!c, 'карточка не открылась');
      h.eq(c.buttons, 0, 'кнопок в карточке (нужен только тап по самой карточке)');
      h.eq(c.tag, 'A', 'сама карточка — не ссылка');
      h.ok(/\/e\//.test(c.href ?? ''), `карточка ведёт не в мероприятие: ${c.href}`);
      /* второй тап по самой карточке — переход, как по ссылке */
      await h.page.mouse.click(r[0] + Math.round(r[2] / 2), r[1] + Math.round(r[3] / 2));
      await sleep(900);
      const s = await h.page.evaluate(() => ({ url: location.pathname, text: document.body.innerText.slice(0, 400) }));
      h.ok(/\/e\//.test(s.url), `тап по карточке не открыл мероприятие: ${s.url}`);
    },
  },
];
