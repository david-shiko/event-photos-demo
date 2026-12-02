// Окно промежутка: тяга за тело и кружки, предел трёх часов, сутки и удержание края.

import { PX_PER_MIN, freeSpot, pan, stable, state, dragFrom, fillPoint, knobPoint, openDay } from './helpers.mjs';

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
];
