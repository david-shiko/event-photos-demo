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
    name: 'зум: стопка раскрывается на отдельные пины',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.lstack'), 45000, 'стопка пинов');
      const count = () =>
        h.page.evaluate(() => document.querySelectorAll('.lpin:not(.hide), .lstack:not(.hide)').length);
      const before = await count();
      const box = await h.boxOf(h.page, '.lmap');
      await h.page.mouse.move(box.x + box.w / 2, box.y + box.h * 0.3);
      for (let i = 0; i < 5; i++) {
        await h.page.mouse.wheel(0, -500);
        await h.sleep(250);
      }
      await h.sleep(900);
      const after = await count();
      h.ok(after > before, `зум не раскрыл стопку: было ${before} меток, стало ${after}`);
    },
  },
  {
    /* Стопки живут по целым уровням зума: внутри уровня набор меток меняться не может.
       Раньше радиус стопки считался от дробного зума — пара слипалась на середине
       уровня и распадалась на краю, и при зуме это читалось как «кластер мигает». */
    name: 'зум: стопки не меняются посреди уровня',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin, .lstack').length > 0, 60000, 'пины');
      await sleep(1200);
      const box = await h.boxOf(h.page, '.lmap');
      await h.page.mouse.move(box.x + box.w / 2, box.y + box.h * 0.3);
      const shot = () =>
        h.page.evaluate(() => {
          const marks = [...document.querySelectorAll('.lpin, .lstack')].map(
            (el) => `${el.dataset.ids}:${el.classList.contains('lstack') ? 'стопка' : 'пин'}`,
          );
          return { z: Number(document.querySelector('.lmap').dataset.zoom), sig: marks.sort().join('|') };
        });
      /* Мигание жило внутри уровня 13: там пара мероприятий слипалась на середине
         и распадалась на краю. Подводим камеру к началу этого уровня, иначе
         проверка смотрит мимо. */
      const zoomNow = () => h.page.evaluate(() => Number(document.querySelector('.lmap').dataset.zoom));
      for (let i = 0; i < 90; i++) {
        const z = await zoomNow();
        if (Math.abs(z - 13.05) <= 0.06) break;
        await h.page.mouse.wheel(0, z < 13.05 ? -30 : 30);
        await sleep(70);
      }
      const trace = [await shot()];
      for (let i = 0; i < 26; i++) {
        await h.page.mouse.wheel(0, -60);
        await sleep(90);
        trace.push(await shot());
      }
      for (let i = 0; i < 26; i++) {
        await h.page.mouse.wheel(0, 60);
        await sleep(90);
        trace.push(await shot());
      }
      let changes = 0;
      for (let i = 1; i < trace.length; i++) {
        if (trace[i].sig === trace[i - 1].sig) continue;
        changes++;
        /* смена набора — только на границе уровня, то есть на половине зума */
        const frac = Math.abs((trace[i].z % 1) - 0.5);
        h.ok(frac < 0.2, `стопки сменились посреди уровня: z=${trace[i].z.toFixed(2)}`);
      }
      h.ok(changes >= 2, `за зум туда-обратно метки сменились ${changes} раз — проверять нечего`);
    },
  },
  {
    /* Распад стопки: подпись, которая стояла на экране, переезжает на ведущий пин,
       а не гаснет и не появляется заново. Раньше метка пересоздавалась целиком,
       старая плашка исчезала, из двух новых выживала случайная — момент распаковки
       читался как мигание. Свидетели — сам узел плашки и кадры, а не шаги колеса. */
    name: 'стопка: после распада подпись переезжает на пин',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lstack').length > 0, 60000, 'стопки');
      await sleep(1200);
      const box = await h.boxOf(h.page, '.lmap');
      await h.page.mouse.move(box.x + box.w / 2, box.y + box.h * 0.3);
      await h.page.evaluate(() => {
        const lm = document.querySelector('.lmap');
        window.__nid = 0;
        window.__st = [];
        const mark = (el) => {
          const nm = el.querySelector('.nm');
          if (!nm) return null;
          /* номер узла плашки: переехавшая подпись сохраняет свой, новая получает новый */
          if (!nm.dataset.nid) nm.dataset.nid = String(++window.__nid);
          const r = nm.getBoundingClientRect();
          const lr = lm.getBoundingClientRect();
          return {
            ids: el.dataset.ids,
            stack: el.classList.contains('lstack'),
            nid: nm.dataset.nid,
            off: nm.classList.contains('nm-off'),
            seen: r.right > lr.left && r.left < lr.right && r.bottom > lr.top && r.top < lr.bottom,
          };
        };
        const tick = () => {
          window.__st.push({
            z: Number(lm.dataset.zoom),
            marks: [...document.querySelectorAll('.lpin, .lstack')].map(mark).filter(Boolean),
          });
          window.__stRaf = requestAnimationFrame(tick);
        };
        tick();
      });
      /* идём до конца кластеров: за 14 уровнем стопок нет, значит все распались.
         Кнопка «плюс» даёт ровно уровень, а камера едет плавно — кадры распада видны. */
      for (let i = 0; i < 4; i++) {
        await h.click(h.page, '.maplibregl-ctrl-zoom-in');
        await sleep(900);
      }
      const z = await h.page.evaluate(() => Number(document.querySelector('.lmap').dataset.zoom));
      await sleep(400);
      const trace = await h.page.evaluate(() => {
        cancelAnimationFrame(window.__stRaf);
        return window.__st;
      });
      h.ok(z >= 14.2, `дошли только до z=${z.toFixed(2)}: распад не проверить`);
      const bad = [];
      let splits = 0;
      for (let i = 1; i < trace.length; i++) {
        const a = trace[i - 1];
        const b = trace[i];
        for (const st of a.marks) {
          if (!st.stack) continue;
          if (b.marks.some((m) => m.ids === st.ids)) continue;
          const parts = st.ids.split('+');
          const after = b.marks.filter((m) => parts.includes(m.ids));
          /* распалась именно эта группа: мероприятия разошлись по разным меткам */
          if (after.length !== parts.length) continue;
          splits++;
          if (st.off) continue;
          const carried = after.filter((m) => m.nid === st.nid);
          const visible = after.filter((m) => !m.off);
          if (carried.length !== 1) {
            bad.push(`z=${a.z.toFixed(2)} ${st.ids}: подпись не переехала, узлов ${carried.length}`);
          } else if (st.seen && !visible.some((m) => m.nid === st.nid)) {
            bad.push(`z=${a.z.toFixed(2)} ${st.ids}: переехавшая подпись погасла`);
          }
        }
      }
      h.ok(splits >= 2, `распадов ${splits}: проверять нечего`);
      h.ok(bad.length === 0, `подпись мигает при распаде: ${bad.slice(0, 3).join(' | ')}`);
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
          const controls = [...document.querySelectorAll('.maplibregl-ctrl')].map((c) => c.getBoundingClientRect());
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
            /* пин обязан ловить курсор хотя бы где-то: соседний пин может
               закрывать часть, но не весь */
            let hit = false;
            for (let gx = 0.15; gx <= 0.85 && !hit; gx += 0.35) {
              for (let gy = 0.15; gy <= 0.85 && !hit; gy += 0.35) {
                const top = document.elementFromPoint(r.x + r.width * gx, r.y + r.height * gy);
                if (top && el.contains(top)) hit = true;
              }
            }
            if (!hit) out.dead++;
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
      const counts = await h.page.$$eval('.lstack b', (els) => els.map((el) => Number(el.textContent)));
      const want = Math.max(...counts);
      h.ok(want >= 5, `в самой большой стопке ${want} мероприятий, ждали ≥5`);
      await h.click(h.page, '.lstack', counts.indexOf(want));
      await h.waitFor(() => !!document.querySelector('.sheet.clist'), 6000, 'лист стопки');
      const rows = await h.page.$$eval('.sheet.clist .srow', (els) => els.length);
      /* лист показывает первые 15, в заголовке — полное число */
      h.eq(rows, Math.min(want, 15), 'строк в листе стопки');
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
