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
      /* пикселей на минуту ленты: она не длиннее двух суток, первая и последняя половина — дни */
      rspan: Number(rail.dataset.span),
      scale: tr.getBoundingClientRect().width / Number(rail.dataset.span),
      ticks: [...document.querySelectorAll('.rtick em')].map((e) => e.textContent).join(' '),
      listLabel: document.querySelector('.mslist')?.textContent.trim() ?? '',
      listOpen: !!document.querySelector('.mlist'),
      listRows: document.querySelectorAll('.mlist .mrow').length,
      hint: !!document.querySelector('.dhint'),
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
      h.ok(b.sumS !== wide.sumS || b.sumB !== wide.sumB, 'строка выбора не заметила, что окно переехало');
    },
  },
  {
    name: 'окно: два края двигаются кружками',
    run: async (h) => {
      /* окно в середине одних суток: слева и справа есть куда ехать, а край
         останавливается на трёх часах — это правило одного дня, не двух */
      await openDay(h, 1);
      const l0 = await knobPoint(h.page, 'l');
      h.ok(!!l0, 'нет левого кружка окна');
      await dragFrom(h.page, l0.x, l0.y, 120);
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
    name: 'лента: удержание края возвращает вторые сутки',
    run: async (h) => {
      /* одни сутки целиком: вторые приезжают удержанием, а не стоят с открытия */
      await openDay(h, 1);
      const a = await state(h.page);
      const right = await knobPoint(h.page, 'r');
      h.ok(!!right, 'нет правого кружка окна');
      await h.hold(right.x, right.y, 700);
      const b = await state(h.page);
      /* сутки приехали с той стороны, где держали: окно стало двухдневным */
      h.eq(b.dayB, a.dayB + 1, 'удержание правого края не добавило вторые сутки');
      h.eq(b.span, a.span + 1440, 'удержание растянуло окно не на сутки');
      h.eq(b.step, 360, 'на двух сутках шаг подписей не стал шестичасовым');
      h.eq(b.slots, 48, 'на двух сутках делений не 48');
      h.ok(b.sumS.includes('2 суток'), `в строке выбора «${b.sumS}»`);
    },
  },
  {
    name: 'лента: удержание края добавляет сутки без потолка',
    run: async (h) => {
      await openDay(h, 1);
      const right = await knobPoint(h.page, 'r');
      h.ok(!!right, 'нет правого кружка окна');
      await h.hold(right.x, right.y, 700);
      const two = await state(h.page);
      h.eq(two.span, 48 * 60, 'после удержания окно не стало двухдневным');
      /* потолка 48 часов больше нет: второе удержание честно приносит третьи сутки */
      const knob = await knobPoint(h.page, 'r');
      h.ok(!!knob, 'нет правого кружка на двух сутках');
      await h.hold(knob.x, knob.y, 700);
      const three = await state(h.page);
      h.eq(three.dayB, two.dayB + 1, 'второе удержание не добавило третьи сутки');
      h.eq(three.span, two.span + 1440, 'окно выросло не на сутки');
    },
  },
  {
    name: 'карта: кнопка списка над масштабом, шапки нет',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.mslist'), 15000, 'кнопка списка');
      const s = await state(h.page);
      h.eq(s.listLabel, 'Список 27', 'на кнопке не «Список 27»');
      h.ok(!s.hint, 'подсказка «проведите по дням» осталась');
      const geo = await h.page.evaluate(() => {
        const b = document.querySelector('.mslist').getBoundingClientRect();
        const z = document.querySelector('.maplibregl-ctrl-top-right').getBoundingClientRect();
        return {
          b: { x: b.x, y: b.y, w: b.width, h: b.height },
          z: { x: z.x, y: z.y },
          head: !!document.querySelector('.mhead'),
        };
      });
      h.ok(!geo.head, 'шапка карты с датой и периодом осталась');
      h.ok(geo.b.y + geo.b.h <= geo.z.y, `кнопка не над масштабом: низ ${geo.b.y + geo.b.h}, верх масштаба ${geo.z.y}`);
      h.ok(geo.b.x + geo.b.w > geo.z.x, 'кнопка не у правого края');
    },
  },
  {
    name: 'список: открывается поверх карты и возвращает',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.mslist'), 15000, 'кнопка списка');
      await h.click(h.page, '.mslist');
      await h.sleep(500);
      const s = await state(h.page);
      h.ok(s.listOpen, 'список не открылся');
      h.eq(s.listRows, 27, 'в списке не 27 событий');
      h.eq(s.listLabel, '', 'кнопка «Список» осталась поверх списка');
      const geo = await h.page.evaluate(() => {
        const l = document.querySelector('.mlist').getBoundingClientRect();
        const d = document.querySelector('.dwrap').getBoundingClientRect();
        return {
          listBottom: l.bottom,
          daysTop: d.top,
          title: document.querySelector('.mlh b')?.textContent ?? '',
          rows: [...document.querySelectorAll('.mlist .mrow .tt b')].slice(0, 3).map((b) => b.textContent),
        };
      });
      h.ok(geo.listBottom <= geo.daysTop + 1, 'список наехал на дни');
      h.eq(geo.title, 'Список 27', 'заголовок списка');
      h.ok(geo.rows.length === 3, 'в списке нет строк');
      await h.click(h.page, '.mback');
      await h.sleep(400);
      const back = await state(h.page);
      h.ok(!back.listOpen, '«Карта» не закрыла список');
      h.eq(back.listLabel, 'Список 27', 'кнопка списка не вернулась');
    },
  },
  {
    name: 'список: строка открывает вечер',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.mslist'), 15000, 'кнопка списка');
      await h.click(h.page, '.mslist');
      await h.sleep(400);
      const first = await h.page.evaluate(() => document.querySelector('.mlist .mrow .tt b')?.textContent ?? '');
      h.ok(!!first, 'в списке нет строк');
      await h.click(h.page, '.mlist .mrow');
      await h.waitFor(() => !!document.querySelector('.eh1'), 8000, 'страница вечера');
      h.eq(await h.page.$eval('.eh1', (el) => el.textContent), first, 'открылся не тот вечер');
      h.ok(!(await h.page.$('.mlist')), 'список остался открытым после выбора строки');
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
      h.ok(s.sumB.includes('12 июля'), `в строке выбора «${s.sumB}», ждали 12 июля`);
      h.ok(s.sumS.startsWith('весь день'), `в строке выбора «${s.sumS}»`);
    },
  },
  {
    name: 'дни: протяжка через неделю берёт все семь суток',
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
      const on = await h.page.$$eval('.days button.on b', (els) => els.map((e) => e.textContent).join(' '));
      h.eq(on, '10 11 12 13 14 15 16', 'протяжка через всю неделю взяла не все дни');
      const s = await state(h.page);
      h.eq(s.from, 0, 'начало окна');
      h.eq(s.to, 7 * 1440, 'конец окна: ждали всю неделю');
      /* лента часов не длиннее двух суток: первый день и последний, дни между — целиком */
      h.eq(s.rspan, 2 * 1440, 'лента на неделе длиннее двух суток');
      h.eq(s.slots, 48, 'на неделе не 48 часовых делений');
      h.eq(s.step, 360, 'на неделе шаг подписей не шесть часов');
      h.eq(s.ticks, '00:00 06:00 12:00 18:00 00:00 06:00 12:00 18:00 00:00', 'на неделе подписи не часы');
      h.eq(await h.page.$$eval('.rcut', (els) => els.length), 1, 'на неделе не одна граница суток');
      h.ok(s.sumS.includes('7 суток'), `в строке выбора «${s.sumS}»`);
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
    name: 'дни: палец по полосе берёт не больше двух суток',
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
      h.eq(on, '13 14 15', 'палец по дням взял не весь промежуток');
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
      h.eq(t[0], '16:37', 'колесо не выбрало минуту начала');
      await h.click(h.page, '.calbtns .cta');
      await h.sleep(900);
      const s = await state(h.page);
      /* часы переезжают вместе с днями: те же 16:37–04:00, но 13–14 июля */
      h.eq(s.from, 3 * 1440 + 16 * 60 + 37, 'применённое начало окна');
      h.eq(s.to, 4 * 1440 + 4 * 60, 'применённый конец окна');
      h.eq(s.sumS, '16:37–04:00 · 11 ч 23 мин', 'строка выбора после календаря');
    },
  },
  {
    name: 'календарь: окно тянется на любой день, а не на два',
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
      /* два тапа в разные концы недели: 10 и 15 июля */
      const a = await cell('10');
      const b = await cell('15');
      h.ok(!!a && !!b, 'в календаре нет 10 и 15 июля');
      await h.page.mouse.click(a.x, a.y);
      await h.sleep(300);
      await h.page.mouse.click(b.x, b.y);
      await h.sleep(400);
      const days = await h.page.evaluate(() => {
        const w = document.querySelector('.calwrap');
        return [w.dataset.dayA, w.dataset.dayB];
      });
      h.eq(days.join('-'), '0-5', 'второй тап не растянул окно на шесть дней');
      /* протяжка мышью через всю сетку тоже не должна упираться в двое суток */
      const c12 = await cell('12');
      await h.page.mouse.move(c12.x, c12.y);
      await h.page.mouse.down();
      await h.page.mouse.move(b.x, b.y, { steps: 10 });
      await h.page.mouse.up();
      await h.sleep(400);
      const drag = await h.page.evaluate(() => {
        const w = document.querySelector('.calwrap');
        return [w.dataset.dayA, w.dataset.dayB];
      });
      h.eq(drag.join('-'), '2-5', 'протяжка по календарю упёрлась в два дня');
    },
  },
  {
    name: 'календарь: месяц листается, колесо не тянет лист',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rfill'), 15000, 'окно промежутка');
      await h.click(h.page, '.days button.cal');
      await h.waitFor(() => !!document.querySelector('.calgrid'), 6000, 'календарь');
      const mon = () => h.page.evaluate(() => document.querySelector('.calmon b')?.textContent?.trim() ?? '');
      h.ok((await mon()).includes('июль'), 'календарь открылся не на июле');
      /* стрелка вперёд: август, кнопка применения гаснет, есть дорога назад */
      await h.click(h.page, '.calmon .monnav:last-child');
      await h.sleep(300);
      h.ok((await mon()).includes('август'), 'стрелка не перелистнула месяц');
      const off = await h.page.evaluate(() => ({
        cta: document.querySelector('.calbtns .cta')?.disabled,
        back: document.querySelector('.calback')?.textContent?.trim() ?? '',
      }));
      h.eq(off.cta, true, 'в пустом месяце кнопка «Показать» осталась активной');
      h.ok(off.back.includes('вернуться в июль'), `в августе нет дороги назад: «${off.back}»`);
      await h.click(h.page, '.calback');
      await h.sleep(300);
      h.ok((await mon()).includes('июль'), 'вернуться в июль не вышло');
      /* свайп по заголовку — тот же переворот, что стрелкой */
      const box = await h.boxOf(h.page, '.calmon');
      await h.touchSwipe(box, -120, Math.round(box.h / 2));
      h.ok((await mon()).includes('август'), 'свайп по заголовку не перелистнул месяц');
      await h.click(h.page, '.calback');
      await h.sleep(300);
      /* колесо минут: палец вниз не должен утащить и закрыть лист */
      const d = await h.boxOf(h.page, '.caldrums .drum', 1);
      const cdp = await h.page.context().newCDPSession(h.page);
      const x = Math.round(d.x + d.w / 2);
      const y = Math.round(d.y + d.h / 2);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
      for (let i = 1; i <= 8; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + i * 7, id: 1 }] });
        await h.sleep(30);
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await cdp.detach();
      await h.sleep(600);
      const after = await h.page.evaluate(() => ({
        sheet: !!document.querySelector('.sheet'),
        moved: document.querySelector('.sheet')?.style.transform ?? '',
        time: document.querySelector('.calval.on b')?.textContent ?? '',
      }));
      h.ok(after.sheet, 'колесо минут закрыло календарь');
      h.eq(after.moved, '', 'лист поехал под пальцем вместе с колесом');
      h.ok(after.time !== '19:40', 'колесо минут не сдвинуло время');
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
      h.ok(s.sumB.includes('13–14 июля'), `в строке выбора «${s.sumB}», ждали 13–14 июля`);
      h.ok(s.sumS.startsWith('весь срок'), `в строке выбора «${s.sumS}»`);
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
      h.ok(empty.sumB.includes('16 июля'), `в строке выбора «${empty.sumB}»`);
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
      /* влево: у вечера есть куда ехать, вправо окно уже упёрлось в конец суток */
      await h.page.keyboard.press('ArrowLeft');
      await h.sleep(500);
      const b = await state(h.page);
      h.near(a.from - b.from, 60, 6, 'шаг стрелки клавиатуры');
      h.eq(b.span, a.span, 'стрелка растянула окно');
    },
  },
  {
    name: 'строка выбора: часы, длина окна и сброс',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rfill'), 15000, 'окно промежутка');
      const a = await state(h.page);
      /* открытие и сброс — окно вокруг «сейчас»: шесть часов назад и шесть вперёд,
         края по целым часам, чтобы кружки стояли на делениях ленты */
      h.eq(a.sumB, '11–12 июля, пт–сб', 'в строке выбора нет даты');
      h.eq(a.sumS, '16:00–04:00 · 12 ч', 'в строке выбора часы и длина окна');
      h.eq(a.from % 60, 0, `левый край не на целом часе: ${a.from}`);
      h.eq(a.to % 60, 0, `правый край не на целом часе: ${a.to}`);
      h.ok(a.reset, 'в строке выбора нет сброса');
      /* три полосы снизу вверх по порядку: дни, что выбрано, лента */
      const order = await h.page.evaluate(() =>
        [...document.querySelector('.mbottom').children]
          .filter((el) => !el.classList.contains('mempty'))
          .map((el) => (el.classList.contains('dwrap') ? 'days' : el.classList.contains('msum') ? 'sum' : el.classList.contains('rail') ? 'rail' : '?'))
          .join(' '),
      );
      h.eq(order, 'days sum rail', 'полосы стоят не в том порядке');
      /* тянем правый край: строка должна сказать, что окно стало короче */
      const right = await knobPoint(h.page, 'r');
      h.ok(!!right, 'нет правого кружка окна');
      await dragFrom(h.page, right.x, right.y, -40);
      const b = await state(h.page);
      h.ok(b.sumS !== a.sumS, `длина в строке не поменялась: «${b.sumS}»`);
      await h.click(h.page, '.msum .rst');
      await h.sleep(700);
      const c = await state(h.page);
      /* сброс возвращает ровно то окно, с которым карта открылась */
      h.eq(c.from, a.from, 'сброс вернул не то начало окна');
      h.eq(c.to, a.to, 'сброс вернул не тот конец окна');
      h.eq(c.sumB, a.sumB, 'сброс вернул не ту дату');
      h.eq(c.sumS, a.sumS, 'сброс вернул не то окно');
      h.eq(c.from % 60, 0, `сброс поставил левый край не на час: ${c.from}`);
      h.eq(c.to % 60, 0, `сброс поставил правый край не на час: ${c.to}`);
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
      /* свайп по пустой части ленты, подальше от кружков: двигать тут нечего */
      const cdp = await h.page.context().newCDPSession(h.page);
      const y = Math.round(box.y + 34);
      const x = Math.round(box.x + 46);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
      for (let i = 1; i <= 8; i++) {
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: Math.round(x + i * 10), y, id: 1 }],
        });
        await h.sleep(20);
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await cdp.detach();
      await h.sleep(500);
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
      /* Мигание жило внутри уровня 13: там пара вечеров слипалась на середине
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
          /* распалась именно эта группа: вечера разошлись по разным меткам */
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
  {
    name: 'список: у каждого вечера аватар',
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
      h.eq(s.pics, s.rows, 'не у всех строк есть аватар вечера');
      /* сорок один был мелким: +25% к нему — пятьдесят один */
      h.near(s.w, 51, 1, 'ширина аватара в списке');
      h.near(s.h, 51, 1, 'высота аватара в списке');
    },
  },
  {
    name: 'лента: стык суток отмечен чертой',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rfill'), 15000, 'окно промежутка');
      await h.click(h.page, '.days button', 2);
      await h.sleep(700);
      await h.click(h.page, '.days button', 3);
      await h.sleep(700);
      const s = await h.page.evaluate(() => {
        const rail = document.querySelector('.rtrack')?.getBoundingClientRect();
        const cut = document.querySelector('.rcut')?.getBoundingClientRect();
        return {
          cuts: document.querySelectorAll('.rcut').length,
          mid: rail && cut ? Math.abs(cut.x + cut.width / 2 - (rail.x + rail.width / 2)) : 999,
        };
      });
      h.eq(s.cuts, 1, 'на двух сутках не одна граница');
      h.ok(s.mid < 3, `граница суток не по середине ленты: ${s.mid} px`);
    },
  },
  {
    name: 'лента: тап по часам ставит край, тап по краю растягивает его',
    run: async (h) => {
      await openDay(h, 2);
      const box = await h.boxOf(h.page, '.rtrack');
      /* 12 июля целиком: тап в четверти ленты ставит начало на 06:00 */
      await h.page.mouse.click(Math.round(box.x + box.w * 0.25), Math.round(box.y + 10));
      await h.sleep(600);
      const a = await state(h.page);
      h.eq(a.from, 2 * 1440 + 360, 'тап по ленте не поставил начало на 06:00');
      /* повторный тап по тому же краю растягивает его до начала суток */
      await h.page.mouse.click(Math.round(box.x + box.w * 0.25), Math.round(box.y + 10));
      await h.sleep(600);
      const b = await state(h.page);
      h.eq(b.from, 2 * 1440, 'повторный тап по краю не растянул его на сутки');
      /* на двух сутках тап по второй половине ставит конец последнего дня */
      await h.click(h.page, '.days button', 3);
      await h.sleep(700);
      const wide = await h.boxOf(h.page, '.rtrack');
      await h.page.mouse.click(Math.round(wide.x + wide.w * 0.875), Math.round(wide.y + 10));
      await h.sleep(600);
      const c = await state(h.page);
      h.eq(c.to, 3 * 1440 + 1080, 'тап по второй половине не поставил конец на 18:00');
    },
  },
  {
    name: 'дни: край диапазона снимается тапом, повторный — вся неделя',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.rfill'), 15000, 'окно промежутка');
      const tap = async (i) => {
        await h.click(h.page, '.days button', i);
        await h.sleep(600);
      };
      await tap(2);
      await tap(4);
      let s = await state(h.page);
      h.eq(`${s.dayA}-${s.dayB}`, '2-4', 'два тапа не дали диапазон 12–14 июля');
      await tap(2);
      s = await state(h.page);
      h.eq(`${s.dayA}-${s.dayB}`, '3-4', 'тап по левому краю не снял 12 июля');
      await tap(3);
      s = await state(h.page);
      h.eq(`${s.dayA}-${s.dayB}`, '4-4', 'тап по левому краю не снял 13 июля');
      await tap(4);
      s = await state(h.page);
      h.eq(`${s.dayA}-${s.dayB}`, '0-6', 'повторный тап по единственному дню не открыл всю неделю');
      h.eq(
        await h.page.$$eval('.days button.on', (els) => els.length),
        7,
        'в полосе подсвечены не все семь дней',
      );
    },
  },
  {
    /* Возврат с вечера на карту не показывает пустое полотно: прежний кадр карты
       лежит сверху, пока живая карта не отрисовала тайлы. Без этого человек видит
       полсекунды серого — «карта снова грузится». */
    name: 'карта: возврат из вечера показывает прежний кадр сразу',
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
      await h.waitFor(() => /\/e\//.test(location.pathname), 20000, 'страница вечера');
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
