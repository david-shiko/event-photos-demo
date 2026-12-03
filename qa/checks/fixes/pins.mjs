// Пины: размер под палец, удержание создаёт мероприятие в этой точке.

import { clearGuest } from './helpers.mjs';

export default [
  {
    name: 'пины: размер под палец',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin:not(.lstack)').length > 0, 45000, 'пины');
      /* пин въезжает с анимацией scale(0.4 -> 1): мерить надо после неё */
      await h.sleep(900);
      const s = await h.page.evaluate(() => {
        const pin = document.querySelector('.lpin:not(.lstack):not(.hide)');
        const circle = pin?.querySelector('.pc');
        const stack = document.querySelector('.lstack');
        const box = (el) => (el ? el.getBoundingClientRect() : null);
        return {
          pin: box(pin)?.width ?? 0,
          circle: box(circle)?.width ?? 0,
          stack: stack ? box(stack)?.width ?? 0 : -1,
        };
      });
      /* было 38 внутри и 42 под палец; на общем плане города 48, на близком 78 */
      h.ok(s.pin >= 56, `зона пина ${s.pin} px, ждали ≥56`);
      h.ok(s.circle >= 48, `круг пина ${s.circle} px, ждали ≥48`);
      /* стопка теперь того же размера, что круг пина: разный размер читался как разный предмет */
      h.ok(s.stack === -1 || s.stack >= 48, `стопка ${s.stack} px, ждали ≥48`);

      /* на близком плане пин ещё крупнее: жмём «плюс», колесо в headless даёт ползума */
      for (let i = 0; i < 5; i++) {
        await h.click(h.page, '.maplibregl-ctrl-zoom-in');
        await h.sleep(420);
      }
      await h.sleep(900);
      const near = await h.page.evaluate(() => {
        const zoom = Number(document.querySelector('.lmap')?.dataset.zoom ?? 0);
        const el = document.querySelector('.lpin, .lstack');
        return { zoom, w: el ? el.getBoundingClientRect().width : 0 };
      });
      h.ok(near.zoom >= 14.2, `зум не доехал: ${near.zoom}`);
      h.ok(near.w >= 74, `на близком плане пин ${near.w} px, ждали ≥74`);
    },
  },
  {
    name: 'карта: удержание создаёт мероприятие ровно в этой точке',
    run: async (h) => {
      await h.go('/');
      /* создание мероприятия требует входа: эта проверка не про вход, входим заранее */
      await h.page.evaluate(() =>
        localStorage.setItem('ep.auth', JSON.stringify({ phone: '+7 916 245-08-31', name: 'Давид' })),
      );
      await h.page.reload({ waitUntil: 'domcontentloaded' });
      await h.waitFor(() => document.querySelectorAll('.lpin, .lstack').length > 0, 45000, 'пины');
      /* держим пустое место карты: не пин, не шапка, не панель */
      const spot = await h.page.evaluate(() => {
        const c = document.querySelector('.maplibregl-canvas');
        if (!c) return null;
        const r = c.getBoundingClientRect();
        for (let fy = 0.2; fy <= 0.55; fy += 0.05) {
          for (let fx = 0.2; fx <= 0.85; fx += 0.06) {
            const x = Math.round(r.x + r.width * fx);
            const y = Math.round(r.y + r.height * fy);
            const el = document.elementFromPoint(x, y);
            if (el && el.classList.contains('maplibregl-canvas')) return { x, y };
          }
        }
        return null;
      });
      h.ok(!!spot, 'не нашёл пустого места на карте');
      await h.page.mouse.move(spot.x, spot.y);
      await h.page.mouse.down();
      /* кольцо появляется через 160 мс после нажатия: на медленном раннере ждём с запасом */
      await h.sleep(450);
      const hold = await h.page.evaluate(() => !!document.querySelector('.lpress'));
      await h.sleep(400);
      await h.page.mouse.up();
      await h.sleep(500);
      h.ok(hold, 'кольцо удержания не появилось — жест не видно');
      const text = await h.page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
      h.ok(/Новое мероприятие здесь/.test(text), `лист точки не открылся: ${text.slice(0, 120)}`);
      h.ok(!(await h.page.$('.pincard')), 'удержание открыло чужое мероприятие');

      await h.click(h.page, '.sheet .solo');
      await h.sleep(900);
      const s = await h.page.evaluate(() => ({ url: location.pathname + location.search, text: document.body.innerText }));
      h.ok(/\/new\//.test(s.url), `создание не открылось: ${s.url}`);
      h.ok(/at=/.test(s.url), `точка не передалась в создание: ${s.url}`);
      h.ok(/точка с карты/.test(s.text), 'в форме нет отметки, откуда точка');

      /* по умолчанию мероприятие живёт по ссылке: чтобы он встал на карту, выбираем это руками */
      await h.click(h.page, '.segm button', 1);
      await h.sleep(300);
      await h.click(h.page, '.ufoot .cta');
      await h.waitFor(() => !!document.querySelector('.sheet .okc'), 12000, 'лист с QR');
      await h.click(h.page, '.sheet a.ghost2', 0);
      await h.waitFor(() => !!document.querySelector('.pincard'), 45000, 'пин созданного мероприятия');
      const card = await h.page.$eval('.pincard .pt', (el) => el.textContent ?? '');
      h.ok(/Свадьба Маши и Кости/.test(card), `на карте не то мероприятие: ${card}`);
    },
  },
];
