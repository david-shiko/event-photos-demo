// Общие хелперы проверок карты: свободное место, состояние ленты, перетаскивания.

import { sleep } from "../../browser.mjs";


export const PX_PER_MIN = 52 / 60;

/* Свободное место на самой карте: шапка, пины и панель перехватывают нажатие. */
export const freeSpot = (page) =>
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
export const pan = async (page, spot, dx, dy, steps, onStep) => {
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
export const stable = async (page, sel) => {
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
export const dragFrom = async (page, x, y, dx, steps = 12) => {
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
export const fillPoint = (page) =>
  page.evaluate(() => {
    const r = document.querySelector('.rfill')?.getBoundingClientRect();
    if (!r || r.width < 60) return null;
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
  });

export const knobPoint = async (page, side) => {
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
export const openDay = async (h, i) => {
  await h.go('/');
  await h.waitFor(() => !!document.querySelector('.rfill'), 15000, 'окно промежутка');
  await h.click(h.page, '.days button', i);
  await h.sleep(700);
};
