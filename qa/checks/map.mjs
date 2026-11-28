// Проверки карты: лента суток, дни, точки, пины. Всё — настоящими событиями ввода.
import { sleep } from '../browser.mjs';

const PX_PER_MIN = 52 / 60;

/* Свободное место на самой карте: шапка, пины и панель перехватывают нажатие. */
const freeSpot = (page) =>
  page.evaluate(() => {
    const c = document.querySelector('.maplibregl-canvas');
    if (!c) return null;
    const r = c.getBoundingClientRect();
    for (let fy = 0.14; fy <= 0.62; fy += 0.06) {
      for (let fx = 0.18; fx <= 0.9; fx += 0.08) {
        const x = Math.round(r.x + r.width * fx);
        const y = Math.round(r.y + r.height * fy);
        const el = document.elementFromPoint(x, y);
        if (el && el.classList.contains('maplibregl-canvas')) return { x, y };
      }
    }
    return null;
  });

/* Тянем карту от свободной точки. Кнопку отпускаем всегда, иначе следующая
   проверка падает с «left is already pressed» вместо своей ошибки. */
const pan = async (page, spot, dx, dy, steps, onStep) => {
  await page.mouse.move(spot.x, spot.y);
  await page.mouse.down();
  try {
    for (let i = 1; i <= steps; i++) {
      await page.mouse.move(spot.x + (dx * i) / steps, spot.y + (dy * i) / steps);
      await sleep(70);
      if (onStep) await onStep(i);
    }
  } finally {
    await page.mouse.up();
    await sleep(400);
  }
};

/* Ждём, пока метка перестанет ездить: после загрузки карта ещё доезжает. */
const stable = async (page, sel) => {
  let prev = null;
  for (let i = 0; i < 25; i++) {
    const r = await page.evaluate((s) => {
      const el = document.querySelector(s);
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return [Math.round(b.x), Math.round(b.y)];
    }, sel);
    if (r && prev && r[0] === prev[0] && r[1] === prev[1]) return r;
    prev = r;
    await sleep(120);
  }
  throw new Error(`положение ${sel} не стабилизировалось`);
};

export const state = (page) =>
  page.evaluate(() => {
    const rail = document.querySelector('.rail');
    const el = document.querySelector('.railscroll');
    if (!rail || !el) return null;
    const pad = (x) => String(Math.floor(x)).padStart(2, '0');
    const clock = (m) => {
      const rest = ((m % 1440) + 1440) % 1440;
      return pad(rest / 60) + ':' + pad(rest % 60);
    };
    const from = Number(rail.dataset.from);
    const to = Number(rail.dataset.to);
    return {
      from,
      to,
      span: to - from,
      day: Math.floor(from / 1440),
      fromClock: clock(from),
      toClock: clock(to),
      scroll: Math.round(el.scrollLeft),
      header: document.querySelector('.mhdate')?.textContent ?? '',
      clock: document.querySelector('.mhtime')?.textContent ?? '',
      count: document.querySelector('.mhcount')?.textContent ?? '',
      pins: document.querySelectorAll('.lpin').length,
      empty: !!document.querySelector('.mempty'),
      card: document.querySelector('.pincard .pt')?.textContent ?? null,
      panelCard: !!document.querySelector('.mbottom .mcard'),
    };
  });

/* Тянем от точки: окно тянется за тело, края — за ручки. */
const dragFrom = async (page, x, y, dx, steps = 12) => {
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(x + (dx * i) / steps, y);
    await sleep(20);
  }
  await page.mouse.up();
  await sleep(600);
};

/* Точка внутри окна: там, где нет ни точки вечера, ни ручки. */
const bandPoint = (page) =>
  page.evaluate(() => {
    const b = document.querySelector('.rband')?.getBoundingClientRect();
    if (!b) return null;
    for (const dx of [0.5, 0.35, 0.65, 0.2, 0.8]) {
      for (const dy of [62, 68, 56]) {
        const x = Math.round(b.x + b.width * dx);
        const y = Math.round(b.y + dy);
        const el = document.elementFromPoint(x, y);
        if (el && el.classList.contains('rband')) return { x, y };
      }
    }
    return null;
  });

const handlePoint = async (page, side) => {
  for (let i = 0; i < 8; i++) {
    const p = await page.evaluate((s) => {
      const r = document.querySelector(`.rh.${s}`)?.getBoundingClientRect();
      if (!r) return null;
      return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
    }, side);
    if (p) return p;
    await sleep(150);
  }
  return null;
};

export default [
  {
    name: 'окно: тянется за тело и не меняет длину',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rband'), 15000, 'окно промежутка');
      const a = await state(h.page);
      h.ok(!a.panelCard, 'над лентой снова висит карточка вечера — по дизайну её там нет');
      const pt = await bandPoint(h.page);
      h.ok(!!pt, 'на окне нет места, за которое можно взяться');
      await dragFrom(h.page, pt.x, pt.y, 120);
      const b = await state(h.page);
      h.near(b.from - a.from, 120 / (52 / 60), 12, 'окно не поехало за пальцем');
      h.eq(b.span, a.span, 'длина окна изменилась от переноса');
      h.ok(b.clock !== a.clock || b.header !== a.header, 'шапка не заметила, что окно переехало');
    },
  },
  {
    name: 'окно: два края двигаются ручками',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rband .rh.r'), 15000, 'ручки окна');
      /* отступ ленты меряется на первом кадре: даём ему встать, иначе ручка уедет из-под пальца */
      await sleep(700);
      const a = await state(h.page);
      const right = await handlePoint(h.page, 'r');
      const dump = await h.page.evaluate(() => ({
        body: document.body.innerHTML.length,
        text: document.body.innerText.slice(0, 60),
        url: location.href,
      }));
      h.ok(!!right, `нет правой ручки окна ${JSON.stringify(dump)}`);
      await dragFrom(h.page, right.x, right.y, 60);
      const b = await state(h.page);
      h.near(b.to - a.to, 60 / (52 / 60), 10, 'правый край не поехал за ручкой');
      h.eq(b.from, a.from, 'перенос правого края сдвинул левый');
      const left = await handlePoint(h.page, 'l');
      h.ok(!!left, 'нет левой ручки окна');
      await dragFrom(h.page, left.x, left.y, -45);
      const c = await state(h.page);
      h.near(c.from - b.from, -45 / (52 / 60), 10, 'левый край не поехал за ручкой');
      h.eq(c.to, b.to, 'перенос левого края сдвинул правый');
    },
  },
  {
    name: 'окно: короче часа не бывает',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rband .rh.r'), 15000, 'ручки окна');
      await sleep(700);
      const a = await state(h.page);
      const right = await handlePoint(h.page, 'r');
      const dump = await h.page.evaluate(() => ({
        body: document.body.innerHTML.length,
        text: document.body.innerText.slice(0, 60),
        url: location.href,
      }));
      h.ok(!!right, `нет правой ручки окна ${JSON.stringify(dump)}`);
      await dragFrom(h.page, right.x, right.y, -600);
      const b = await state(h.page);
      h.ok(b.span >= 60, `окно сжалось до ${b.span} мин, ждали минимум 60`);
      h.ok(b.to <= a.to, 'правый край уехал вправо, когда его тянули влево');
    },
  },
  {
    name: 'день: выбор дня ставит окно на сутки',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rband'), 15000, 'окно промежутка');
      await h.click(h.page, '.days button', 2);
      await h.sleep(900);
      const s = await state(h.page);
      h.eq(s.from, 2 * 1440, 'начало суток в окне');
      h.eq(s.to, 3 * 1440, 'конец суток в окне');
      h.ok(s.header.includes('12 июля'), `в шапке «${s.header}», ждали 12 июля`);
      h.eq(s.clock, 'весь день', 'в шапке не «весь день»');
    },
  },
  {
    name: 'промежуток: 13–14 июля одним движением',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rband'), 15000, 'окно промежутка');
      const d13 = await h.boxOf(h.page, '.days button', 3);
      const d14 = await h.boxOf(h.page, '.days button', 4);
      const y = Math.round(d13.y + d13.h / 2);
      await h.page.mouse.move(Math.round(d13.x + d13.w / 2), y);
      await h.page.mouse.down();
      await h.page.mouse.move(Math.round(d14.x + d14.w / 2), y, { steps: 8 });
      await h.page.mouse.up();
      await h.sleep(900);
      const s = await state(h.page);
      h.eq(s.from, 3 * 1440, 'начало промежутка');
      h.eq(s.to, 5 * 1440, 'конец промежутка');
      h.ok(s.header.includes('13–14 июля'), `в шапке «${s.header}», ждали 13–14 июля`);
      h.eq(s.clock, 'весь день', 'в шапке не «весь день»');
    },
  },
  {
    name: 'точка вечера: клик ставит окно на вечер',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.raildot'), 15000, 'лента суток');
      const dot = await h.page.evaluate(() => {
        const box = document.querySelector('.railscroll').getBoundingClientRect();
        const hits = [...document.querySelectorAll('.raildot')]
          .map((el) => ({ el, r: el.getBoundingClientRect() }))
          .filter(({ r }) => r.x > box.x + 30 && r.x < box.x + box.width - 30);
        const hit = hits[0];
        if (!hit) return null;
        return {
          x: hit.r.x + hit.r.width / 2,
          y: hit.r.y + hit.r.height / 2,
          label: hit.el.getAttribute('aria-label'),
        };
      });
      h.ok(!!dot, 'в поле зрения нет ни одной точки вечера');
      await h.page.mouse.click(dot.x, dot.y);
      await h.sleep(1100);
      const s = await state(h.page);
      h.eq(s.card, dot.label, 'карточка открытого вечера');
      h.ok(s.span >= 60, `окно после точки короче часа: ${s.span}`);
    },
  },
  {
    name: 'пустое окно: «к нему» возвращает на вечер',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rband'), 15000, 'окно промежутка');
      await h.click(h.page, '.days button', 6);
      await h.sleep(900);
      const empty = await state(h.page);
      h.ok(empty.empty, 'на пустом дне показана карточка вечера, а не «пока пусто»');
      h.ok(empty.header.includes('16 июля'), `в шапке «${empty.header}»`);
      await h.click(h.page, '.mempty button');
      await h.sleep(1100);
      const s = await state(h.page);
      h.ok(!s.empty, 'после «к нему» пустое состояние не ушло');
      h.ok(s.from !== 6 * 1440, 'окно осталось на пустом дне');
      h.ok(s.span >= 60, `окно после «к нему» короче часа: ${s.span}`);
    },
  },
  {
    name: 'окно: стрелка клавиатуры двигает на 15 минут',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rband'), 15000, 'окно промежутка');
      const box = await h.boxOf(h.page, '.railscroll');
      await h.page.mouse.click(box.x + 6, box.y + 62);
      const a = await state(h.page);
      await h.page.keyboard.press('ArrowRight');
      await h.sleep(700);
      const b = await state(h.page);
      h.near(b.from - a.from, 15, 6, 'шаг стрелки клавиатуры');
    },
  },
  {
    name: 'лента: свайп пальцем едет, окно стоит',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rband'), 15000, 'окно промежутка');
      const a = await state(h.page);
      const box = await h.boxOf(h.page, '.railscroll');
      await h.touchSwipe(box, -220);
      const b = await state(h.page);
      h.ok(b.scroll - a.scroll >= 150, `палец сдвинул ленту на ${b.scroll - a.scroll} px, ждали ≥150`);
      h.eq(b.from, a.from, 'свайп ленты утащил окно');
      h.eq(b.to, a.to, 'свайп ленты утащил окно');
    },
  },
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
    name: 'шапка и панель закрывают пины, но не стирают их',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin, .lstack').length > 0, 45000, 'пины');
      const stat = () =>
        h.page.evaluate(() => {
          const head = document.querySelector('.mhead').getBoundingClientRect();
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
            if (hits(head) || hits(foot)) {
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
      h.ok(s.coveredHeader > 0, 'не удалось завести пин под шапку или панель — проверка ничего не проверила');
    },
  },
  {
    name: 'стопка: пять вечеров в одном адресе',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.lstack'), 45000, 'стопка пинов');
      await stable(h.page, '.lstack');
      /* стопок теперь много (2+ в пятне): берём самую большую и сверяем её же число */
      const counts = await h.page.$$eval('.lstack b', (els) => els.map((el) => Number(el.textContent)));
      const want = Math.max(...counts);
      h.ok(want >= 5, `в самой большой стопке ${want} вечеров, ждали ≥5`);
      await h.click(h.page, '.lstack', counts.indexOf(want));
      await h.waitFor(() => !!document.querySelector('.sheet.clist'), 6000, 'лист стопки');
      const rows = await h.page.$$eval('.sheet.clist .srow', (els) => els.length);
      /* лист показывает первые 15, в заголовке — полное число */
      h.eq(rows, Math.min(want, 15), 'строк в листе стопки');
      const title = await h.page.$eval('.sheet.clist .srow b', (el) => el.textContent);
      await h.click(h.page, '.sheet.clist .srow');
      await h.sleep(900);
      const s = await state(h.page);
      h.eq(s.card, title, 'карточка вечера из стопки');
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
    name: 'пин: клик открывает вечер',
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
      h.eq(s.card, pin.name, 'вечер, открытый кликом по пину');
    },
  },
];
