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
    const tr = document.querySelector('.rtrack');
    if (!rail || !tr) return null;
    const pad = (x) => String(Math.floor(x)).padStart(2, '0');
    const clock = (m) => {
      const rest = ((m % 1440) + 1440) % 1440;
      return pad(rest / 60) + ':' + pad(rest % 60);
    };
    const from = Number(rail.dataset.from);
    const to = Number(rail.dataset.to);
    const dayA = Number(rail.dataset.dayA);
    const dayB = Number(rail.dataset.dayB);
    return {
      from,
      to,
      span: to - from,
      day: Math.floor(from / 1440),
      dayA,
      dayB,
      step: Number(rail.dataset.step),
      slots: Number(rail.dataset.slots),
      sumB: document.querySelector('.msum b')?.textContent ?? '',
      sumS: document.querySelector('.msum span')?.textContent ?? '',
      reset: !!document.querySelector('.msum .rst'),
      /* пикселей на минуту: лента вжата в экран, масштаб меняется от дней */
      scale: tr.getBoundingClientRect().width / ((dayB - dayA + 1) * 1440),
      ticks: [...document.querySelectorAll('.rtick em')].map((e) => e.textContent).join(' '),
      header: document.querySelector('.mhdate')?.textContent ?? '',
      clock: document.querySelector('.mhtime')?.textContent ?? '',
      count: document.querySelector('.mhcount')?.textContent ?? '',
      pins: document.querySelectorAll('.lpin').length,
      empty: !!document.querySelector('.mempty'),
      card: document.querySelector('.pincard .pt')?.textContent ?? null,
      panelCard: !!document.querySelector('.mbottom .mcard'),
    };
  });

/* Тянем от точки: окно тянется за заливку, края — за кружки. */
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

/* Точка посреди заливки: за неё окно едет целиком. */
const fillPoint = (page) =>
  page.evaluate(() => {
    const r = document.querySelector('.rfill')?.getBoundingClientRect();
    if (!r || r.width < 60) return null;
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
  });

const knobPoint = async (page, side) => {
  for (let i = 0; i < 8; i++) {
    const p = await page.evaluate((s) => {
      const r = document.querySelector(`.rkn.${s}`)?.getBoundingClientRect();
      if (!r) return null;
      return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
    }, side);
    if (p) return p;
    await sleep(150);
  }
  return null;
};

/* Открыть сутки целиком: так у окна есть место в обе стороны. */
const openDay = async (h, i) => {
  await h.go('/');
  await h.waitFor(() => !!document.querySelector('.rfill'), 15000, 'окно промежутка');
  await h.click(h.page, '.days button', i);
  await h.sleep(700);
};

export default [
  {
    name: 'окно: тянется за тело и не меняет длину',
    run: async (h) => {
      await openDay(h, 1);
      /* сначала сужаем: у окна на целые сутки заливка во весь экран */
      const l = await knobPoint(h.page, 'l');
      h.ok(!!l, 'нет левой ручки окна');
      await dragFrom(h.page, l.x, l.y, 120);
      const wide = await state(h.page);
      const pt = await fillPoint(h.page);
      h.ok(!!pt, 'заливка уже, чем ручки: за тело не взяться');
      await dragFrom(h.page, pt.x, pt.y, -40);
      const b = await state(h.page);
      h.near(b.from - wide.from, -40 / wide.scale, 16, 'окно не поехало за пальцем');
      h.eq(b.span, wide.span, 'длина окна изменилась от переноса');
      h.ok(b.clock !== wide.clock || b.header !== wide.header, 'шапка не заметила, что окно переехало');
    },
  },
  {
    name: 'окно: два края двигаются кружками',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rkn.r'), 15000, 'кружки окна');
      const a = await state(h.page);
      const right = await knobPoint(h.page, 'r');
      h.ok(!!right, 'нет правого кружка окна');
      /* окно ходит часом и не сжимается короче трёх часов */
      await dragFrom(h.page, right.x, right.y, -400);
      const b = await state(h.page);
      h.eq(b.span, 180, 'правый край остановился не на трёх часах');
      h.eq((a.to - b.to) % 60, 0, 'правый край встал не на час');
      h.eq(b.from, a.from, 'перенос правого края сдвинул левый');
      const left = await knobPoint(h.page, 'l');
      h.ok(!!left, 'нет левого кружка окна');
      await dragFrom(h.page, left.x, left.y, -100);
      const c = await state(h.page);
      h.ok(b.from - c.from >= 60, `левый край не поехал за кружком: ${c.from - b.from} мин`);
      h.near(c.from - b.from, -100 / a.scale, 90, 'левый край не поехал за кружком');
      h.eq(c.to, b.to, 'перенос левого края сдвинул правый');
    },
  },
  {
    name: 'окно: короче трёх часов не бывает',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rkn.r'), 15000, 'кружки окна');
      const a = await state(h.page);
      const right = await knobPoint(h.page, 'r');
      h.ok(!!right, 'нет правого кружка окна');
      await dragFrom(h.page, right.x, right.y, -600);
      const b = await state(h.page);
      h.ok(b.span >= 180, `окно сжалось до ${b.span} мин, ждали минимум 180`);
      h.ok(b.to <= a.to, 'правый край уехал вправо, когда его тянули влево');
    },
  },
  {
    name: 'окно: за выбранные сутки не выходит',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rkn.r'), 15000, 'кружки окна');
      const a = await state(h.page);
      const right = await knobPoint(h.page, 'r');
      await dragFrom(h.page, right.x, right.y, 200);
      const b = await state(h.page);
      h.eq(b.to, (a.dayB + 1) * 1440, 'правый край ушёл за конец суток');
      const left = await knobPoint(h.page, 'l');
      await dragFrom(h.page, left.x, left.y, -400);
      const c = await state(h.page);
      h.eq(c.from, a.dayA * 1440, 'левый край ушёл за начало суток');
    },
  },
  {
    name: 'день: выбор дня ставит окно на сутки',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rfill'), 15000, 'окно промежутка');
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
    name: 'дни: протяжка отмечает все сутки подряд',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rfill'), 15000, 'окно промежутка');
      const first = await h.boxOf(h.page, '.days button', 0);
      const last = await h.boxOf(h.page, '.days button', 6);
      const y = Math.round(first.y + first.h / 2);
      await h.page.mouse.move(Math.round(first.x + first.w / 2), y);
      await h.page.mouse.down();
      await h.page.mouse.move(Math.round(last.x + last.w / 2), y, { steps: 10 });
      await h.page.mouse.up();
      await h.sleep(900);
      /* с трёх суток час на ленте — два пикселя: ползунок уступает место строке периода */
      const many = await h.page.evaluate(() => ({
        days: [...document.querySelectorAll('.days button.on b')].map((b) => b.textContent),
        rail: !!document.querySelector('.rail'),
        line: document.querySelector('.mline')?.textContent ?? '',
        clock: document.querySelector('.mhtime')?.textContent ?? '',
      }));
      h.eq(many.days.join(' '), '10 11 12 13 14 15 16', 'отметились не все сутки');
      h.ok(!many.rail, 'на семи сутках остался ползунок часов');
      h.ok(many.line.includes('7 суток'), `в строке периода «${many.line}»`);
      h.eq(many.clock, 'весь день', 'в шапке не «весь день»');
    },
  },
  {
    name: 'лента: деление — час, подписи редеют с двумя сутками',
    run: async (h) => {
      await openDay(h, 0);
      const one = await state(h.page);
      h.eq(one.step, 180, 'на одном дне шаг подписей');
      h.eq(one.slots, 24, 'на одном дне часовых делений');
      h.eq(one.ticks, '00:00 03:00 06:00 09:00 12:00 15:00 18:00 21:00 00:00', 'подписи часов одного дня');
      const a = await h.boxOf(h.page, '.days button', 0);
      const b = await h.boxOf(h.page, '.days button', 1);
      const y = Math.round(a.y + a.h / 2);
      await h.page.mouse.move(Math.round(a.x + a.w / 2), y);
      await h.page.mouse.down();
      await h.page.mouse.move(Math.round(b.x + b.w / 2), y, { steps: 8 });
      await h.page.mouse.up();
      await h.sleep(800);
      const two = await state(h.page);
      h.eq(two.step, 360, 'на двух сутках шаг подписей');
      h.eq(two.slots, 48, 'на двух сутках часовых делений');
      h.eq(two.ticks, '00:00 06:00 12:00 18:00 00:00 06:00 12:00 18:00 00:00', 'подписи часов двух суток');
    },
  },
  {
    name: 'дни: палец по полосе берёт несколько суток',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rfill'), 15000, 'окно промежутка');
      const a = await h.boxOf(h.page, '.days button', 3);
      const b = await h.boxOf(h.page, '.days button', 5);
      const y = Math.round(a.y + a.h / 2);
      const x0 = Math.round(a.x + a.w / 2);
      const cdp = await h.page.context().newCDPSession(h.page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y }] });
      for (let i = 1; i <= 8; i++) {
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: Math.round(x0 + ((b.x + b.w / 2 - x0) * i) / 8), y }],
        });
        await h.sleep(30);
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await cdp.detach();
      await h.sleep(900);
      const on = await h.page.$$eval('.days button.on b', (els) => els.map((e) => e.textContent).join(' '));
      h.eq(on, '13 14 15', 'палец по дням отметил не те сутки');
    },
  },
  {
    name: 'календарь: полоса по дням и колесо минут',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rfill'), 15000, 'окно промежутка');
      await h.click(h.page, '.days button.cal');
      await h.waitFor(() => !!document.querySelector('.calgrid'), 6000, 'календарь');
      const cell = (t) =>
        h.page.evaluate((txt) => {
          const el = [...document.querySelectorAll('.calgrid button')].find((b) => b.textContent.trim() === txt);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        }, t);
      const c13 = await cell('13');
      const c14 = await cell('14');
      h.ok(!!c13 && !!c14, 'в календаре нет 13 и 14 июля');
      /* полоса по клеткам: две даты одним движением, без второго тапа */
      await h.page.mouse.move(c13.x, c13.y);
      await h.page.mouse.down();
      await h.page.mouse.move(c14.x, c14.y, { steps: 8 });
      await h.page.mouse.up();
      await h.sleep(500);
      const days = await h.page.evaluate(() => {
        const w = document.querySelector('.calwrap');
        return [w.dataset.dayA, w.dataset.dayB];
      });
      h.eq(days.join('-'), '3-4', 'полоса по календарю отметила не те дни');
      /* колесо минут: любая минута, а не сетка в четверть часа */
      await h.click(h.page, '.caldrums .drum:last-child button', 37);
      await h.sleep(400);
      const t = await h.page.evaluate(() => [...document.querySelectorAll('.calval b')].map((b) => b.textContent));
      h.eq(t[0], '18:37', 'колесо не выбрало минуту начала');
      await h.click(h.page, '.calbtns .cta');
      await h.sleep(900);
      const s = await state(h.page);
      /* часы переезжают вместе с днями: те же 18:37–23:00, но 13–14 июля */
      h.eq(s.from, 3 * 1440 + 18 * 60 + 37, 'применённое начало окна');
      h.eq(s.to, 4 * 1440 + 23 * 60, 'применённый конец окна');
      h.eq(s.sumB, '18:37–23:00', 'строка выбора после календаря');
    },
  },
  {
    name: 'промежуток: 13–14 июля одним движением',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rfill'), 15000, 'окно промежутка');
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
    name: 'пустое окно: «к нему» возвращает на вечер',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rfill'), 15000, 'окно промежутка');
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
      h.ok(s.dayA !== 6, 'лента осталась на пустом дне');
    },
  },
  {
    name: 'окно: стрелка клавиатуры двигает на час',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rfill'), 15000, 'окно промежутка');
      await h.page.evaluate(() => document.querySelector('.rail').focus());
      const a = await state(h.page);
      await h.page.keyboard.press('ArrowRight');
      await h.sleep(500);
      const b = await state(h.page);
      h.near(b.from - a.from, 60, 6, 'шаг стрелки клавиатуры');
      h.eq(b.span, a.span, 'стрелка растянула окно');
    },
  },
  {
    name: 'строка выбора: часы, длина окна и сброс',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rfill'), 15000, 'окно промежутка');
      const a = await state(h.page);
      h.eq(a.sumB, '18:00–23:00', 'в строке выбора начало и конец');
      h.eq(a.sumS, '5 ч', 'в строке выбора длина окна');
      h.ok(a.reset, 'в строке выбора нет сброса');
      /* тянем правый край: строка должна сказать, что окно стало короче */
      const right = await knobPoint(h.page, 'r');
      h.ok(!!right, 'нет правого кружка окна');
      await dragFrom(h.page, right.x, right.y, -40);
      const b = await state(h.page);
      h.ok(b.sumS !== a.sumS, `длина в строке не поменялась: «${b.sumS}»`);
      if (b.clock !== 'весь день') h.eq(b.sumB, b.clock, 'строка выбора разошлась с шапкой');
      await h.click(h.page, '.msum .rst');
      await h.sleep(700);
      const c = await state(h.page);
      h.eq(c.sumB, '18:00–23:00', 'сброс вернул не тот вечер');
      h.eq(c.sumS, '5 ч', 'сброс вернул не то окно');
      h.eq(c.header.includes('11 июля'), true, `сброс вернул не 11 июля: «${c.header}»`);
    },
  },
  {
    name: 'лента: ничего не прокручивается',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rfill'), 15000, 'окно промежутка');
      const a = await state(h.page);
      const width = await h.page.evaluate(() => {
        const el = document.querySelector('.rail');
        return { sw: el.scrollWidth, cw: el.clientWidth, doc: document.documentElement.scrollWidth };
      });
      h.ok(width.sw <= width.cw + 1, `лента шире экрана: ${width.sw} против ${width.cw}`);
      const box = await h.boxOf(h.page, '.rail');
      /* свайп по подписям часов: двигать тут нечего, окно должно стоять */
      await h.touchSwipe(box, -200, 34);
      const b = await state(h.page);
      h.eq(b.from, a.from, 'свайп по ленте утащил окно');
      h.eq(b.to, a.to, 'свайп по ленте утащил окно');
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
