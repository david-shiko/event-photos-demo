// Подписи стопок, «ещё N» и сторона подписи при зуме.

import { wideSpot, hitPin, card } from './helpers.mjs';
import { sleep } from '../../browser.mjs';

export default [
  {
    name: 'подпись: тёмная плашка и «ещё» по центру',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lstack .nm i.more').length > 0, 45000, 'стопка с «ещё»');
      await sleep(900);
      const s = await h.page.evaluate(() => {
        const more = document.querySelector('.lstack .nm i.more');
        const chip = more.closest('.nm');
        const pinChip = document.querySelector('.lpin .nm');
        const cs = getComputedStyle(chip);
        const pm = getComputedStyle(more);
        const pc = pinChip ? getComputedStyle(pinChip) : null;
        /* строки столбика — по центру плашки: короткая строка, прижатая к краю,
           читалась как обрезанная. Меряем сами буквы, а не блок строки. */
        const range = document.createRange();
        const shifts = [];
        for (const el of document.querySelectorAll('.lstack')) {
          const c = el.querySelector('.nm');
          if (!c || c.classList.contains('nm-off')) continue;
          const cr = c.getBoundingClientRect();
          const cx = cr.left + cr.width / 2;
          for (const row of c.querySelectorAll('i')) {
            /* многоточие режет строку: у неё центр букв не совпадает с центром плашки */
            if (row.scrollWidth > row.clientWidth + 1) continue;
            range.selectNodeContents(row);
            const r = range.getBoundingClientRect();
            if (!r.width) continue;
            shifts.push(Math.round(Math.abs(r.left + r.width / 2 - cx)));
          }
        }
        return {
          align: getComputedStyle(chip.querySelector('i')).textAlign,
          rowShift: shifts.length ? Math.max(...shifts) : -1,
          rowCount: shifts.length,
          moreAlign: pm.textAlign,
          moreColor: pm.color,
          bg: cs.backgroundColor,
          color: cs.color,
          radius: cs.borderTopLeftRadius,
          pinBg: pc?.backgroundColor ?? '',
          pinColor: pc?.color ?? '',
        };
      });
      h.eq(s.align, 'center', 'строки столбика стоят не по центру');
      h.ok(s.rowCount >= 2, `строк для замера ${s.rowCount}: судить не о чем`);
      h.ok(s.rowShift <= 2, `строка сдвинута от центра плашки на ${s.rowShift} px`);
      h.eq(s.moreAlign, 'center', '«ещё N» стоит не по центру');
      h.eq(s.bg, 'rgba(26, 24, 20, 0.86)', 'подложка подписи стопки');
      h.eq(s.pinBg, 'rgba(26, 24, 20, 0.86)', 'подложка подписи пина');
      h.eq(s.color, 'rgb(255, 255, 255)', 'цвет текста на тёмной плашке');
      h.eq(s.radius, '7px', 'скругление плашки');
      h.ok(/rgba\(255, 255, 255, 0\.62\)/.test(s.moreColor), `«ещё N» слишком яркое: ${s.moreColor}`);
    },
  },
  {
    /* «ещё N» только разворачивает список под стопкой, а лист стопки открывает
       тап по названию. До правки любая строка открывала лист. */
    name: 'стопка: «ещё N» разворачивает список, лист не открывает',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lstack .nm i.more').length > 0, 45000, 'стопка с «ещё»');
      await sleep(1000);
      const find = () =>
        h.page.evaluate(() => {
          for (const more of document.querySelectorAll('.lstack .nm i.more')) {
            const r = more.getBoundingClientRect();
            const x = Math.round(r.left + r.width / 2);
            const y = Math.round(r.top + r.height / 2);
            const hit = document.elementFromPoint(x, y);
            if (hit === more || more.contains(hit)) {
              const stack = more.closest('.lstack');
              return { x, y, titles: JSON.parse(stack.dataset.titles ?? '[]') };
            }
          }
          return null;
        });
      let spot = await find();
      /* «ещё» бывает за краем полотна или под лентой времени: возим карту, пока
         строка не окажется на свободном месте, — так же ведёт себя человек */
      for (let i = 0; i < 3 && !spot; i++) {
        const want = await h.page.evaluate(() => {
          const more = document.querySelector('.lstack .nm i.more');
          if (!more) return null;
          const r = more.getBoundingClientRect();
          const c = document.querySelector('.lmap').getBoundingClientRect();
          return {
            dx: Math.round(c.x + c.width / 2 - (r.left + r.width / 2)),
            dy: Math.round(c.y + c.height * 0.4 - (r.top + r.height / 2)),
          };
        });
        if (!want) break;
        const free = await wideSpot(h.page);
        if (!free) break;
        await h.page.mouse.move(free.x, free.y);
        await h.page.mouse.down();
        await h.page.mouse.move(free.x + want.dx, free.y + want.dy, { steps: 12 });
        await h.page.mouse.up();
        await sleep(800);
        spot = await find();
      }
      h.ok(!!spot, '«ещё N» не поймать: строка закрыта или за экраном');
      h.ok(spot.titles.length > 5, `в стопке ${spot.titles.length} мероприятий: «ещё» не появится`);
      const before = await h.page.evaluate(() => document.querySelectorAll('.sheet').length);
      await h.page.mouse.click(spot.x, spot.y);
      await sleep(700);
      const s = await h.page.evaluate(() => {
        const el = document.querySelector('.lstack[data-expanded="1"]');
        return {
          sheets: document.querySelectorAll('.sheet').length,
          expanded: !!el,
          rows: el ? [...el.querySelectorAll('.nm i')].map((i) => (i.textContent ?? '').trim()) : [],
          more: el ? el.querySelectorAll('.nm i.more').length : -1,
        };
      });
      h.eq(s.sheets, before, '«ещё N» открыло лист вместо раскрытия списка');
      h.ok(s.expanded, 'список не раскрылся: метка не помечена раскрытой');
      h.eq(s.more, 0, 'в раскрытом списке осталась строка «ещё»');
      h.eq(s.rows.length, spot.titles.length, `строк ${s.rows.length}, а мероприятий ${spot.titles.length}`);
      for (const t of spot.titles) {
        h.ok(s.rows.some((r) => t.startsWith(r.replace(/…$/, ''))), `в раскрытом списке нет «${t}»`);
      }
      /* название нажимается как раньше: открывает лист стопки */
      await h.click(h.page, '.lstack[data-expanded="1"] .nm i');
      await h.waitFor(() => !!document.querySelector('.sheet.clist'), 6000, 'лист стопки по тапу на название');
    },
  },
  {
    name: 'подпись: при зуме сторона стоит, зазор ноль',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin .nm').length > 1, 45000, 'пины');
      await sleep(1200);
      const snap = () =>
        h.page.evaluate(() => {
          const out = {};
          for (const el of document.querySelectorAll('.lpin, .lstack')) {
            const chip = el.querySelector('.nm');
            if (!chip || getComputedStyle(chip).opacity === '0') continue;
            const circle = el.querySelector('.pc') ?? el;
            const c = circle.getBoundingClientRect();
            const r = chip.getBoundingClientRect();
            const side = [...chip.classList].filter((x) => x.startsWith('nm-')).join(',');
            const gap =
              side === 'nm-b' ? r.top - c.bottom : side === 'nm-t' ? c.top - r.bottom : side === 'nm-r' ? r.left - c.right : c.left - r.right;
            const key = (chip.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 24);
            out[key] = { side, gap: Math.round(gap) };
          }
          return out;
        });
      const before = await snap();
      await h.click(h.page, '.maplibregl-ctrl-zoom-in');
      await sleep(1000);
      await h.click(h.page, '.maplibregl-ctrl-zoom-in');
      await sleep(1400);
      const after = await snap();
      const shared = Object.keys(after).filter((k) => before[k]);
      h.ok(shared.length > 0, 'после зума не осталось ни одной прежней подписи');
      for (const k of shared) {
        h.eq(after[k].gap, 0, `зазор у подписи «${k}» после зума`);
        h.eq(after[k].side, before[k].side, `подпись «${k}» перескочила на другую сторону при зуме`);
      }
    },
  },
];
