// Пины, зум, стопки и панель над картой.

import { PX_PER_MIN, freeSpot, pan, stable, state, dragFrom, fillPoint, knobPoint, openDay } from './helpers.mjs';
import { sleep } from '../../browser.mjs';

export default [
  {
    name: 'карта: пины едут вместе с картой',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin:not(.lstack)').length > 0, 45000, 'пины');
      const spots = () =>
        h.page.evaluate(() =>
          [...document.querySelectorAll('.lpin:not(.lstack):not(.hide)')]
            .map((el) => {
              const r = el.getBoundingClientRect();
              return { name: el.querySelector('.nm')?.textContent ?? '', x: Math.round(r.x + r.width / 2), w: r.width };
            })
            /* пин нулевого размера — это уже поломка, её ловит проверка про шапку */
            .filter((p) => p.w > 0)
            .map((p) => [p.name, p.x]),
        );
      const spot = await freeSpot(h.page);
      h.ok(!!spot, 'на карте нет свободного места: всё занято шапкой и панелью');
      const before = Object.fromEntries(await spots());
      const names = Object.keys(before).slice(0, 3);
      h.ok(names.length >= 2, `на карте ${names.length} пинов — не на чем мерить`);
      let prev = before;
      await pan(h.page, spot, -96, 0, 8, async (i) => {
        const now = Object.fromEntries(await spots());
        for (const n of names) {
          h.ok(n in now, `пин «${n}» исчез на шаге ${i}`);
          h.near(now[n] - prev[n], -12, 2, `сдвиг пина «${n}» на шаге ${i} против хода мыши`);
        }
        prev = now;
      });
    },
  },
  {
    /* Площадки рядом больше не сливаются в стопку: у Зарядья и на Солянке
       пять разных адресов стояли одной меткой «5», и четыре пина исчезали. */
    name: 'зум: соседние площадки не слипаются в стопку',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin, .lstack').length > 0, 60000, 'пины');
      await sleep(1200);
      /* На общем плане города пины накрывают друг друга — там стопка честна.
         Проверяем тот зум, на котором человек рассматривает район: площадки
         в паре сотен метров обязаны стоять отдельными пинами. */
      for (let i = 0; i < 2; i++) {
        await h.click(h.page, '.maplibregl-ctrl-zoom-in');
        await sleep(900);
      }
      const ids = ['zaryadye', 'streletc', 'jazz-sol', 'mark-bday', 'liza-bday'];
      const found = await h.page.evaluate((want) => {
        const out = {};
        for (const el of document.querySelectorAll('.lpin, .lstack')) {
          for (const id of (el.dataset.ids ?? '').split('+')) {
            if (!want.includes(id)) continue;
            out[id] = { mark: el.dataset.ids, own: (el.dataset.ids ?? '').split('+').length === 1 };
          }
        }
        return out;
      }, ids);
      for (const id of ids) {
        h.ok(!!found[id], `пин «${id}» пропал с карты`);
        h.ok(found[id].own, `«${id}» заперт в чужой стопке: ${found[id].mark}`);
      }
    },
  },

  {
    name: 'панель закрывает пины, но не стирает их',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin, .lstack').length > 0, 45000, 'пины');
      const stat = () =>
        h.page.evaluate(() => {
          const foot = document.querySelector('.mbottom').getBoundingClientRect();
          /* кнопки зума и меню тоже закрывают карту — это нормальный слой интерфейса */
          /* поверх карты лежат ещё «Экраны», «Список» и круг входа: пин под ними
             тоже не поймать курсором, и это не поломка пина */
          const controls = [...document.querySelectorAll('.maplibregl-ctrl, .mslist, .macc, .fab')].map((c) =>
            c.getBoundingClientRect(),
          );
          const out = { total: 0, zero: 0, coveredHeader: 0, coveredControls: 0, dead: 0, outside: 0 };
          /* маркер за пределами экрана: он не спрятан, он вне поля зрения */
          const vp = { top: 0, left: 0, right: innerWidth, bottom: innerHeight };
          for (const el of document.querySelectorAll('.lpin:not(.hide), .lstack:not(.hide)')) {
            const r = el.getBoundingClientRect();
            out.total++;
            if (!r.width || !r.height) {
              out.zero++;
              continue;
            }
            const hits = (b) => r.bottom > b.top && r.top < b.bottom && r.right > b.left && r.left < b.right;
            if (!hits(vp)) {
              out.outside++;
              continue;
            }
            if (hits(foot)) {
              out.coveredHeader++;
              continue;
            }
            if (controls.some(hits)) {
              out.coveredControls++;
              continue;
            }
            /* пин обязан ловить курсор хотя бы где-то внутри своего круга:
               соседний пин может накрыть часть, но не весь. Точки за краем
               экрана не считаем — там не «закрыто», а «не видно» */
            const cx = r.x + r.width / 2;
            const cy = r.y + r.height / 2;
            const rad = Math.min(r.width, r.height) / 2;
            let hit = false;
            let seen = 0;
            for (let k = 0; k < 9 && !hit; k++) {
              const a = (k * Math.PI) / 4;
              const px = k === 8 ? cx : cx + Math.cos(a) * rad * 0.55;
              const py = k === 8 ? cy : cy + Math.sin(a) * rad * 0.55;
              if (px < 1 || py < 1 || px > innerWidth - 1 || py > innerHeight - 1) continue;
              seen++;
              const top = document.elementFromPoint(px, py);
              if (top && el.contains(top)) hit = true;
            }
            if (!seen) out.outside++;
            else if (!hit) out.dead++;
          }
          return out;
        });
      let s = await stat();
      for (let i = 0; i < 3 && s.coveredHeader === 0; i++) {
        const spot = await freeSpot(h.page);
        h.ok(!!spot, 'на карте нет свободного места для драга');
        await pan(h.page, spot, 0, 260, 10);
        s = await stat();
      }
      h.ok(s.total > 0, 'на карте нет ни одного пина');
      h.eq(s.zero, 0, 'пинов нулевого размера (спрятаны стилями, а не закрыты панелью)');
      h.eq(s.dead, 0, 'видимых пинов, по которым не попасть курсором');
      h.ok(s.coveredHeader > 0, 'не удалось завести пин под панель — проверка ничего не проверила');
    },
  },
  {
    name: 'стопка: пять мероприятий в одном адресе',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.lstack'), 45000, 'стопка пинов');
      await stable(h.page, '.lstack');
      /* стопок теперь много (2+ в пятне): берём самую большую и сверяем её же число */
      const want = await h.page.evaluate(() => {
        const map = document.querySelector('.lmap').getBoundingClientRect();
        let big = null;
        for (const el of document.querySelectorAll('.lstack')) {
          const n = Number(el.querySelector('b')?.textContent);
          if (big && n <= big.n) continue;
          const r = el.getBoundingClientRect();
          big = {
            n,
            x: Math.round(r.x + r.width / 2),
            y: Math.round(r.y + r.height / 2),
            map: { x: map.x, y: map.y, w: map.width, h: map.height },
          };
        }
        return big;
      });
      h.ok(want && want.n >= 5, `в самой большой стопке ${want?.n} мероприятий, ждали ≥5`);
      /* стопка бывает за краем полотна: подводим её к середине свободной части, как человек */
      const target = { x: Math.round(want.map.x + want.map.w / 2), y: Math.round(want.map.y + want.map.h * 0.34) };
      for (let i = 0; i < 2 && (Math.abs(want.x - target.x) > 40 || Math.abs(want.y - target.y) > 40); i++) {
        const spot = await freeSpot(h.page);
        h.ok(!!spot, 'негде взяться за карту, чтобы подвинуть стопку');
        await pan(h.page, spot, target.x - want.x, target.y - want.y, 10);
        await sleep(700);
        const now = await h.page.evaluate((n) => {
          for (const el of document.querySelectorAll('.lstack')) {
            if (Number(el.querySelector('b')?.textContent) !== n) continue;
            const r = el.getBoundingClientRect();
            return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
          }
          return null;
        }, want.n);
        if (!now) break;
        want.x = now.x;
        want.y = now.y;
      }
      await h.page.mouse.click(want.x, want.y);
      await h.waitFor(() => !!document.querySelector('.sheet.clist'), 6000, 'лист стопки');
      const rows = await h.page.$$eval('.sheet.clist .srow', (els) => els.length);
      /* лист показывает первые 15, в заголовке — полное число */
      h.eq(rows, Math.min(want.n, 15), 'строк в листе стопки');
      const title = await h.page.$eval('.sheet.clist .srow b', (el) => el.textContent);
      await h.click(h.page, '.sheet.clist .srow');
      await h.sleep(900);
      const s = await state(h.page);
      h.eq(s.card, title, 'карточка мероприятия из стопки');
      h.ok(!(await h.page.$('.sheet.clist')), 'лист стопки не закрылся');
    },
  },
  {
    name: 'дальний зум: кластер привязан к городу',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin, .lstack').length > 0, 45000, 'пины');
      /* настоящий клик по кнопке «минус»: колесо зависит от мыши и системы */
      for (let i = 0; i < 5; i++) {
        await h.click(h.page, '.maplibregl-ctrl-zoom-out');
        await h.sleep(400);
      }
      await h.sleep(900);
      h.eq(await h.page.$$eval('.lhero', (els) => els.length), 0, 'шар поверх карты вместо кластера');
      const stacks = () =>
        h.page.evaluate(() =>
          [...document.querySelectorAll('.lstack:not(.hide)')].map((el) => {
            const r = el.getBoundingClientRect();
            return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
          }),
        );
      const before = await stacks();
      h.ok(before.length >= 1, 'на дальнем зуме нет ни одного кластера');
      const spot = await freeSpot(h.page);
      h.ok(!!spot, 'негде взяться за карту');
      await pan(h.page, spot, -96, 0, 8);
      const after = await stacks();
      h.ok(after.length >= 1, 'кластер исчез после пана');
      h.near(after[0].x - before[0].x, -96, 3, 'сдвиг кластера против хода карты');
    },
  },
];
