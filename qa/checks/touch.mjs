// Разбор жестов на карте: чужой палец, пин и кнопка под пальцем, приклеенная
// карточка, закрытие тапом и свайпом, размер стопки.
import { sleep } from '../browser.mjs';

/* Пустое место на карте с запасом в стороны: пинч ставит два пальца на ±95 px. */
const wideSpot = (page, half = 100) =>
  page.evaluate((h) => {
    const c = document.querySelector('.maplibregl-canvas');
    if (!c) return null;
    const r = c.getBoundingClientRect();
    const free = (x, y) => {
      const el = document.elementFromPoint(x, y);
      return !!el && el.classList.contains('maplibregl-canvas');
    };
    for (let fy = 0.2; fy <= 0.6; fy += 0.04) {
      for (let fx = 0.34; fx <= 0.78; fx += 0.04) {
        const x = Math.round(r.x + r.width * fx);
        const y = Math.round(r.y + r.height * fy);
        if (free(x - h, y) && free(x, y) && free(x + h, y)) return { x, y };
      }
    }
    return null;
  }, half);

/* Пин, по которому курсор реально попадает: шапка и панель его не закрывают. */
const hitPin = (page) =>
  page.evaluate(() => {
    for (const el of document.querySelectorAll('.lpin:not(.hide)')) {
      const r = el.getBoundingClientRect();
      const x = r.x + r.width / 2;
      const y = r.y + r.height / 2;
      const top = document.elementFromPoint(x, y);
      if (top && el.contains(top)) return { x, y, name: el.querySelector('.nm')?.textContent ?? '' };
    }
    return null;
  });

const card = (page) =>
  page.evaluate(() => {
    const c = document.querySelector('.pincard');
    if (!c) return null;
    const r = c.getBoundingClientRect();
    return {
      text: c.querySelector('.pt')?.textContent ?? '',
      href: c.getAttribute('href'),
      marker: !!c.closest('.maplibregl-marker'),
      /* карточка сама — ссылка: второй тап по ней ведёт в вечер */
      tag: c.tagName,
      buttons: c.querySelectorAll('button').length,
      x: Math.round(r.x + r.width / 2),
      y: Math.round(r.y + r.height),
    };
  });

export default [
  {
    name: 'карта: пинч двумя пальцами не создаёт вечер',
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
      h.ok(!s.sheet, 'пинч открыл лист «Новый вечер здесь»');
      h.ok(!s.ring, 'пинч оставил точку создания на карте');
      h.ok(!/\/new\//.test(s.url), `пинч ушёл в создание вечера: ${s.url}`);
    },
  },
  {
    name: 'карта: удержание на пине и на кнопке зума не создаёт вечер',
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
      h.ok(!afterPin.sheet, 'долгое нажатие на пин открыло лист нового вечера');
      h.eq(afterPin.card, pin.name, 'удержание на пине не открыло его карточку');

      const zoom = await h.boxOf(h.page, '.maplibregl-ctrl-zoom-in');
      h.ok(!!zoom, 'нет кнопки зума');
      await h.hold(zoom.x + zoom.w / 2, zoom.y + zoom.h / 2, 800);
      const afterZoom = await h.page.evaluate(() => !!document.querySelector('.sheet'));
      h.ok(!afterZoom, 'долгое нажатие на кнопку зума открыло лист нового вечера');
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
      await h.waitFor(() => !!document.querySelector('.pincard'), 6000, 'карточка вечера');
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
      await h.waitFor(() => !!document.querySelector('.pincard'), 6000, 'карточка вечера');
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
      h.ok(/\/e\//.test(c.href ?? ''), `карточка ведёт не в вечер: ${c.href}`);
      /* второй тап по самой карточке — переход, как по ссылке */
      await h.page.mouse.click(r[0] + Math.round(r[2] / 2), r[1] + Math.round(r[3] / 2));
      await sleep(900);
      const s = await h.page.evaluate(() => ({ url: location.pathname, text: document.body.innerText.slice(0, 400) }));
      h.ok(/\/e\//.test(s.url), `тап по карточке не открыл вечер: ${s.url}`);
    },
  },
  {
    name: 'пин: название вплотную с любой стороны и не расползается',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin:not(.lstack)').length > 1, 45000, 'пины');
      await sleep(1100);
      /* сторона выбирается по месту: подпись может висеть снизу, сверху, справа или слева —
         важно, что она не накрывает свой пин и держится к нему вплотную */
      const s = await h.page.evaluate(() => {
        const out = [];
        for (const el of document.querySelectorAll('.lpin:not(.lstack):not(.hide)')) {
          const chip = el.querySelector('.nm');
          const circle = el.querySelector('.pc');
          if (!chip || !circle) continue;
          if (getComputedStyle(chip).opacity === '0') continue;
          const c = chip.getBoundingClientRect();
          const p = circle.getBoundingClientRect();
          const side = [...chip.classList].find((x) => /^nm-[blrt]$/.test(x)) ?? 'nm-b';
          const gap = {
            'nm-b': c.top - p.bottom,
            'nm-t': p.top - c.bottom,
            'nm-r': c.left - p.right,
            'nm-l': p.left - c.right,
          }[side];
          const overlap = c.left < p.right && c.right > p.left && c.top < p.bottom && c.bottom > p.top;
          /* плашка по ширине самой длинной строки: воздуха по бокам быть не должно */
          const range = document.createRange();
          range.selectNodeContents(chip);
          const lines = [...range.getClientRects()].map((r) => r.width);
          const slack = Math.round(c.width - Math.max(0, ...lines));
          out.push({
            side,
            gap: Math.round(gap),
            slack,
            overlap,
            w: Math.round(c.width),
            h: Math.round(c.height),
            text: chip.textContent ?? '',
          });
        }
        return out;
      });
      h.ok(s.length > 0, 'ни на одном пине нет названия');
      for (const l of s) {
        h.ok(!l.overlap, `подпись «${l.text}» накрыла свой пин`);
        h.eq(l.gap, 0, `зазор между подписью «${l.text}» и пином (${l.side})`);
        h.ok(l.slack <= 14, `плашка «${l.text}» шире текста на ${l.slack} px`);
        h.ok(l.w <= 162, `подпись «${l.text}» шириной ${l.w} px — расползлась по карте`);
        h.ok(l.text.length <= 41, `название в ${l.text.length} символов — не ограничили`);
        h.ok(l.h <= 52, `подпись «${l.text}» высотой ${l.h} px — строк больше трёх`);
      }
    },
  },
  {
    name: 'карточка пина: название не повторяется под пином',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin:not(.lstack)').length > 0, 45000, 'пины');
      await sleep(1100);
      const pin = await hitPin(h.page);
      h.ok(!!pin, 'ни по одному пину не попасть курсором');
      await h.page.mouse.click(pin.x, pin.y);
      await h.waitFor(() => !!document.querySelector('.pincard'), 6000, 'карточка вечера');
      await sleep(500);
      const s = await h.page.evaluate(() => {
        const card = document.querySelector('.pincard');
        const title = card?.querySelector('.pt')?.textContent ?? '';
        const chip = document.querySelector('.lpin.on .nm');
        /* все видимые места с названием: карточка и подписи пинов */
        const seen = [...document.querySelectorAll('.pincard .pt, .lpin .nm')].filter(
          (el) => el.textContent === title && getComputedStyle(el).opacity !== '0',
        ).length;
        return { title, seen, chip: chip ? getComputedStyle(chip).opacity : null };
      });
      h.ok(s.title.length > 2, 'в карточке нет названия вечера');
      h.eq(s.seen, 1, 'название вечера видно сразу в нескольких местах');
      h.eq(s.chip, '0', 'подпись под выбранным пином осталась — дубль названия');
    },
  },
  {
    name: 'карточка пина: приклеена к пину и едет вместе с картой',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin:not(.lstack)').length > 0, 45000, 'пины');
      await sleep(900);
      const pin = await hitPin(h.page);
      h.ok(!!pin, 'ни по одному пину не попасть курсором');
      await h.page.mouse.click(pin.x, pin.y);
      await h.waitFor(() => !!document.querySelector('.pincard'), 6000, 'карточка вечера');
      /* карточка встаёт за 140 мс и доезжает до пина: раньше этого её прямоугольник врёт */
      await sleep(400);
      const c = await card(h.page);
      /* карточка живёт в слое маркеров: её двигает та же трансформация, что пин */
      h.ok(c.marker, 'карточка не маркер карты — она неизбежно отстаёт от пина');

      const spot = await wideSpot(h.page, 40);
      h.ok(!!spot, 'негде взяться за карту');
      /* меряем хвостик карточки против пина: он обязан стоять на пине всю панораму */
      const geo = () =>
        h.page.evaluate(() => {
          const p = document.querySelector('.lpin.on')?.getBoundingClientRect();
          const t = document.querySelector('.pincard .tail')?.getBoundingClientRect();
          const c = document.querySelector('.pincard')?.getBoundingClientRect();
          if (!p || !t || !c) return null;
          return {
            pin: p.x + p.width / 2,
            tail: t.x + t.width / 2,
            left: Math.round(c.x),
            right: Math.round(c.right),
            w: innerWidth,
          };
        });
      const before = await geo();
      h.ok(!!before, 'не нашёл открытый пин или хвостик карточки');
      let drift = Math.abs(before.tail - before.pin);
      let edge = 0;
      await h.page.mouse.move(spot.x, spot.y);
      await h.page.mouse.down();
      try {
        for (let i = 1; i <= 8; i++) {
          await h.page.mouse.move(spot.x - (96 * i) / 8, spot.y);
          await sleep(70);
          const now = await geo();
          if (!now) {
            h.ok(false, `карточка исчезла на шаге ${i} панорамы`);
            return;
          }
          drift = Math.max(drift, Math.abs(now.tail - now.pin));
          edge = Math.max(edge, -now.left, now.right - now.w);
        }
      } finally {
        await h.page.mouse.up();
        await sleep(400);
      }
      h.ok(drift <= 2, `хвостик карточки ушёл от пина на ${drift.toFixed(1)} px во время панорамы`);
      h.ok(edge <= 1, `карточка вылезла за край экрана на ${edge} px`);
    },
  },
  {
    name: 'лист создания: без кнопки отмены, закрывается свайпом вниз',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin, .lstack').length > 0, 45000, 'пины');
      await sleep(900);
      const spot = await wideSpot(h.page, 40);
      h.ok(!!spot, 'на карте нет свободного места');
      await h.hold(spot.x, spot.y, 800);
      await h.waitFor(() => !!document.querySelector('.sheet'), 6000, 'лист создания');
      const s = await h.page.evaluate(() => ({
        text: document.querySelector('.sheet')?.innerText ?? '',
        ghost: document.querySelectorAll('.sheet .ghost2').length,
        buttons: document.querySelectorAll('.sheet button').length,
      }));
      h.ok(/Новый вечер здесь/.test(s.text), `лист создания не тот: ${s.text.slice(0, 80)}`);
      h.ok(!/Отмена/.test(s.text), 'в листе осталась кнопка «Отмена»');
      h.eq(s.ghost, 0, 'лишних кнопок в листе создания');
      h.eq(s.buttons, 1, 'кнопок в листе создания (нужна одна — создать)');

      /* закрытие — пальцем вниз по листу */
      const box = await h.boxOf(h.page, '.sheet');
      h.ok(!!box, 'лист не измеряется');
      const x = Math.round(box.x + box.w / 2);
      const y0 = Math.round(box.y + 20);
      await h.page.mouse.move(x, y0);
      await h.page.mouse.down();
      for (let i = 1; i <= 10; i++) {
        await h.page.mouse.move(x, y0 + (150 * i) / 10);
        await sleep(16);
      }
      await h.page.mouse.up();
      await sleep(700);
      h.ok(!(await h.page.$('.sheet')), 'свайп вниз не закрыл лист создания');
    },
  },
  {
    name: 'стопка: размер как у пина',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.lstack'), 45000, 'стопка пинов');
      await h.waitFor(() => !!document.querySelector('.lpin:not(.lstack):not(.hide)'), 45000, 'одиночный пин');
      await sleep(900);
      const s = await h.page.evaluate(() => {
        const box = (sel) => {
          const el = document.querySelector(sel);
          if (!el) return 0;
          const r = el.getBoundingClientRect();
          return Math.round(r.width);
        };
        return { pin: box('.lpin:not(.lstack):not(.hide) .pc'), stack: box('.lstack') };
      });
      h.ok(s.pin > 0 && s.stack > 0, `не измерить: пин ${s.pin}, стопка ${s.stack}`);
      h.near(s.stack, s.pin, 1, 'стопка и пин разного размера');
    },
  },
  {
    name: 'карта: короткий тап не рисует кольцо удержания',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin, .lstack').length > 0, 45000, 'пины');
      await sleep(900);
      const spot = await wideSpot(h.page, 40);
      h.ok(!!spot, 'на карте нет свободного места');
      await h.page.mouse.move(spot.x, spot.y);
      await h.page.mouse.down();
      await sleep(120);
      const during = await h.page.evaluate(() => !!document.querySelector('.lpress'));
      await h.page.mouse.up();
      await sleep(800);
      const after = await h.page.evaluate(() => ({
        ring: !!document.querySelector('.lpress'),
        point: !!document.querySelector('.lring'),
        sheet: !!document.querySelector('.sheet'),
      }));
      h.ok(!during, 'кольцо вспыхнуло на коротком нажатии');
      h.ok(!after.ring && !after.point, 'после тапа осталось кольцо или точка');
      h.ok(!after.sheet, 'короткий тап открыл лист создания');
    },
  },
  {
    name: 'карта: выбор пина не меняет его размер',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin:not(.lstack)').length > 1, 45000, 'пины');
      await sleep(900);
      const pin = await hitPin(h.page);
      h.ok(!!pin, 'ни по одному пину не попасть курсором');
      const before = await h.page.$$eval('.lpin:not(.hide) .pc', (els) => els.map((el) => Math.round(el.getBoundingClientRect().width)));
      await h.page.mouse.click(pin.x, pin.y);
      await h.waitFor(() => !!document.querySelector('.pincard'), 6000, 'карточка');
      await sleep(500);
      const after = await h.page.$$eval('.lpin:not(.hide) .pc', (els) => els.map((el) => Math.round(el.getBoundingClientRect().width)));
      h.ok(after.length === before.length, 'при открытии карточки пины пересобрались');
      const grew = after.filter((w, i) => w !== before[i]);
      h.ok(grew.length === 0, `размер пина изменился при выборе: ${before.join(',')} → ${after.join(',')}`);
    },
  },
  {
    name: 'пины: целый размер без анимации размеров',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin, .lstack').length > 0, 45000, 'пины');
      await sleep(1200);
      const s = await h.page.evaluate(() => {
        const box = (el) => Math.round(el.getBoundingClientRect().width);
        const pins = [...document.querySelectorAll('.lpin:not(.hide), .lstack:not(.hide)')];
        const circles = [...document.querySelectorAll('.lpin:not(.hide) .pc')];
        const odd = [...pins, ...circles].filter((el) => box(el) % 2 !== 0).length;
        const tr = pins[0] ? getComputedStyle(pins[0]).transitionProperty : '';
        return { odd, tr, total: pins.length };
      });
      h.ok(s.total > 0, 'на карте нет пинов');
      h.eq(s.odd, 0, 'пинов с нечётной шириной (полпикселя сдвига при панораме)');
      h.ok(!/width|height/.test(s.tr), `пин анимирует размер: ${s.tr}`);
    },
  },
  {
    name: 'лист создания: адрес и координаты, под кнопкой пусто',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin, .lstack').length > 0, 45000, 'пины');
      await sleep(900);
      const spot = await wideSpot(h.page, 40);
      h.ok(!!spot, 'на карте нет свободного места');
      await h.hold(spot.x, spot.y, 800);
      await h.waitFor(() => !!document.querySelector('.sheet'), 6000, 'лист создания');
      const s = await h.page.evaluate(() => {
        const sh = document.querySelector('.sheet');
        return {
          addr: sh?.querySelector('.addr')?.textContent?.trim() ?? '',
          coord: sh?.querySelector('.coord')?.textContent?.trim() ?? '',
          hints: sh?.querySelectorAll('.hint3').length ?? 0,
          last: sh?.innerText.trim().split('\n').filter(Boolean).pop() ?? '',
        };
      });
      h.ok(s.addr.length > 2, 'в листе нет адреса точки');
      h.ok(/^\d{2}\.\d{4,6}, \d{2}\.\d{4,6}$/.test(s.coord), `координаты не в том виде: ${s.coord}`);
      h.eq(s.hints, 0, 'под кнопкой осталась подпись');
      h.ok(/Создать вечер здесь/.test(s.last), `под кнопкой есть текст: ${s.last}`);
    },
  },
  {
    name: 'стопка: названия в столбик под пином',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.lstack'), 45000, 'стопка');
      /* в общем плане города под стопкой нет места: подходим ближе, как человек */
      for (let i = 0; i < 2; i++) {
        await h.click(h.page, '.maplibregl-ctrl-zoom-in');
        await sleep(1200);
      }
      const lists = await h.page.evaluate(() =>
        [...document.querySelectorAll('.lstack')]
          .map((el) => {
            const chip = el.querySelector('.nm');
            const rows = [...chip.querySelectorAll('i')].map((i) => (i.textContent ?? '').trim());
            const c = chip.getBoundingClientRect();
            const p = el.getBoundingClientRect();
            const side = [...chip.classList].filter((x) => /^nm-[blrt]$/.test(x)).join(',');
            const gap =
              side === 'nm-t' ? p.top - c.bottom : side === 'nm-r' ? c.left - p.right : side === 'nm-l' ? p.left - c.right : c.top - p.bottom;
            return {
              off: chip.classList.contains('nm-off'),
              rows,
              side,
              gap: Math.round(gap),
              w: Math.round(c.width),
            };
          })
          .filter((c) => !c.off),
      );
      h.ok(lists.length > 0, 'ни под одной стопкой нет столбика названий');
      const one = lists.find((c) => c.rows.filter((r) => !/^ещё /.test(r)).length >= 2) ?? lists[0];
      h.ok(one.rows.length >= 2, `под стопкой одна строка: ${one.rows.join(' | ')}`);
      /* в стопке не больше пяти названий, остальное — «ещё N» */
      const names = one.rows.filter((r) => !/^ещё /.test(r));
      h.ok(names.length <= 5, `названий ${names.length}: предел пять`);
      h.ok(one.rows.length <= 6, `строк ${one.rows.length}: пять названий плюс «ещё»`);
      h.ok(
        one.rows.every((r) => r.length > 1),
        `пустая строка в столбике: ${JSON.stringify(one.rows)}`,
      );
      h.eq(one.gap, 0, 'зазор между столбиком и стопкой');
      h.ok(one.w <= 162, `столбик шириной ${one.w} px — расползся по карте`);
    },
  },
  {
    name: 'стопки: раскладываются прямо в жесте',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin, .lstack').length > 0, 45000, 'пины');
      await sleep(900);
      const spot = await wideSpot(h.page);
      h.ok(!!spot, 'на карте нет свободного места');
      const sig = () =>
        h.page.evaluate(() => {
          const marks = [...document.querySelectorAll('.lpin, .lstack')];
          const w = Math.round(marks[0]?.querySelector('.pc')?.getBoundingClientRect().width ?? 0);
          return marks.map((el) => (el.classList.contains('lstack') ? 'S' + el.querySelector('b')?.textContent : 'P')).join(',') + '|' + w;
        });
      const before = await sig();
      const cdp = await h.page.context().newCDPSession(h.page);
      const pts = (d) => [
        { x: Math.round(spot.x - d / 2), y: spot.y, id: 1 },
        { x: Math.round(spot.x + d / 2), y: spot.y, id: 2 },
      ];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(60) });
      const during = [];
      for (let i = 1; i <= 6; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(60 + i * 55) });
        await sleep(240);
        during.push(await sig());
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await cdp.detach();
      await sleep(700);
      const changed = during.filter((x) => x !== before).length;
      h.ok(changed >= 2, `пока пальцы на карте, ничего не пересчиталось: ${before} → ${during.join(' / ')}`);
    },
  },
  {
    name: 'карта: с пальцами и без — одно и то же',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin, .lstack').length > 0, 45000, 'пины');
      await sleep(1600);
      const spot = await wideSpot(h.page);
      h.ok(!!spot, 'на карте нет места для пинча');
      const sig = () =>
        h.page.evaluate(() =>
          [...document.querySelectorAll('.lpin, .lstack')]
            .map((el) => {
              const chip = el.querySelector('.nm');
              const side = [...chip.classList].filter((c) => /^nm-(b|r|l|t|off)$/.test(c)).join(',');
              const r = el.getBoundingClientRect();
              return [chip.textContent.trim(), side, Math.round(r.x), Math.round(r.y)];
            })
            .sort((a, b) => a[0].localeCompare(b[0])),
        );
      const cdp = await h.page.context().newCDPSession(h.page);
      const pts = (d) => [
        { x: Math.round(spot.x - d / 2), y: spot.y, id: 1 },
        { x: Math.round(spot.x + d / 2), y: spot.y, id: 2 },
      ];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(60) });
      for (let i = 1; i <= 6; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(60 + i * 20) });
        await sleep(120);
      }
      /* кадр снят, пока пальцы ещё на экране: ровно это видит человек */
      await sleep(400);
      const mid = await sig();
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await cdp.detach();
      await sleep(900);
      const after = await sig();
      h.eq(mid.length, after.length, 'пока пальцы на карте, пинов другое число');
      for (let i = 0; i < after.length; i++) {
        h.eq(mid[i][0], after[i][0], `подпись №${i} пропала в жесте`);
        h.eq(mid[i][1], after[i][1], `подпись «${after[i][0]}» в жесте стоит не с той стороны`);
        /* ни пикселя: маркеры больше не округляются на moveend */
        h.eq(mid[i][2], after[i][2], `подпись «${after[i][0]}» уехала по x после отпускания`);
        h.eq(mid[i][3], after[i][3], `подпись «${after[i][0]}» уехала по y после отпускания`);
      }
    },
  },
  {
    name: 'форма вечера: назад ведёт на карту',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin, .lstack').length > 0, 45000, 'пины');
      await sleep(900);
      const spot = await wideSpot(h.page, 40);
      await h.hold(spot.x, spot.y, 800);
      await h.waitFor(() => !!document.querySelector('.sheet'), 6000, 'лист создания');
      await h.click(h.page, '.sheet .solo');
      await h.waitFor(() => /\/new\//.test(location.pathname), 8000, 'форма вечера');
      await h.click(h.page, '.top .rb');
      /* карта после возврата поднимается не мгновенно: ждём пины, а не фиксированную паузу */
      await h.waitFor(() => document.querySelectorAll('.lpin, .lstack').length > 0, 30000, 'пины после возврата');
      const s = await h.page.evaluate(() => ({ path: location.pathname, pins: document.querySelectorAll('.lpin, .lstack').length }));
      h.ok(!/\/new\/|\/photographer\//.test(s.path), `назад увели не туда: ${s.path}`);
      h.ok(s.pins > 0, 'назад привёл не на карту: пинов нет');
    },
  },
  {
    name: 'форма вечера: свободная загрузка, лимит в мегабайтах, срок хранения',
    run: async (h) => {
      await h.go('/new/');
      await h.waitFor(() => !!document.querySelector('.acc'), 15000, 'список «Кто может загружать»');
      const s = await h.page.evaluate(() => {
        const on = (sel) => document.querySelector(sel)?.textContent?.trim() ?? '';
        return {
          rows: [...document.querySelectorAll('.acc .ar')].length,
          checked: on('.acc .ar[aria-checked="true"] .t'),
          limits: [...document.querySelectorAll('.alim .stp b')].map((b) => b.textContent?.trim() ?? ''),
          unit: document.querySelectorAll('.alim .segm').length,
          vis: on('.grp[aria-label="Кто видит вечер"] .segm button[aria-checked="true"]'),
          keep: on('.grp[aria-label="Хранение"] .keep .dwin'),
          forever: document.querySelector('.grp[aria-label="Хранение"] .forever')?.getAttribute('aria-pressed'),
          switches: document.querySelectorAll('.sw[aria-pressed]').length,
          down: on('.sw .tx b'),
        };
      });
      h.eq(s.rows, 4, 'вариантов «кто может загружать»');
      h.ok(/Свободная загрузка/.test(s.checked), `по умолчанию выбран не тот вариант: ${s.checked}`);
      h.eq(s.unit, 0, 'переключатель минут и мегабайт остался: лимит только по весу');
      h.eq(s.limits.join(' · '), '500 МБ · 25 МБ', 'лимиты по умолчанию');
      h.eq(s.vis, 'Только по ссылке', 'видимость вечера по умолчанию');
      h.eq(s.keep, '60 дней', 'срок хранения по умолчанию');
      h.eq(s.forever, 'false', 'бессрочно включено по умолчанию');
      h.eq(s.switches, 1, 'тумблеров осталось');
      h.ok(/Свободное скачивание/.test(s.down), `тумблер скачивания: ${s.down}`);

      /* плюс и минус считают дни и вес, подсказка называет предельный вес */
      await h.click(h.page, '[aria-label="Больше дней"]');
      await h.click(h.page, '[aria-label="Больше видео"]');
      await h.sleep(250);
      const st = await h.page.evaluate(() => ({
        keep: document.querySelector('.keep .dwin')?.textContent?.trim() ?? '',
        v: document.querySelectorAll('.alim .stp b')[0]?.textContent?.trim() ?? '',
        hint: document.querySelector('.alim .lhint')?.textContent?.trim() ?? '',
      }));
      h.eq(st.keep, '70 дней', 'шаг срока хранения');
      h.eq(st.v, '550 МБ', 'шаг веса видео');
      h.ok(/550 МБ/.test(st.hint), `подсказка про вес: ${st.hint}`);

      /* окно срока открывает колесо дней, «Готово» возвращает выбранное */
      await h.click(h.page, '.keep .dwin');
      await h.waitFor(() => !!document.querySelector('.ksheet .drum'), 4000, 'колесо срока');
      const wheel = await h.page.evaluate(() => ({
        items: document.querySelectorAll('.ksheet .drum button').length,
        cur: document.querySelector('.ksheet .drum button.on')?.textContent?.trim() ?? '',
        cta: document.querySelector('.ksheet .calbtns .cta')?.textContent?.trim() ?? '',
      }));
      h.ok(wheel.items >= 300, `в колесе мало дней: ${wheel.items}`);
      h.eq(wheel.cur, '70 дней', 'колесо встало на выбранный срок');
      h.ok(/Готово · 70 дней/.test(wheel.cta), `кнопка колеса: ${wheel.cta}`);
      await h.click(h.page, '.scrim');
      await h.sleep(350);

      /* «только приглашённые» раскрывает список вместо лимитов */
      await h.click(h.page, '.acc .ar', 1);
      await h.waitFor(() => !!document.querySelector('.alist'), 4000, 'список приглашённых');
      const inv = await h.page.evaluate(() => ({
        rows: [...document.querySelectorAll('.alist .lrow.p b')].map((b) => b.textContent?.trim() ?? ''),
        lim: !!document.querySelector('.alim'),
      }));
      h.eq(inv.rows.length, 3, 'строк в списке приглашённых');
      h.ok(!inv.lim, 'у приглашённых остались лимиты гостей');

      /* бессрочно — отдельной кнопкой; выбор доезжает до «Готово» */
      await h.click(h.page, '.grp[aria-label="Хранение"] .forever');
      await h.click(h.page, '.grp[aria-label="Кто видит вечер"] .segm button', 1);
      await h.sleep(250);
      await h.click(h.page, '.ufoot .cta');
      await h.waitFor(() => !!document.querySelector('.okc'), 10000, 'экран «Готово»');
      const made = await h.page.evaluate(() => document.querySelector('.nv .done')?.innerText ?? '');
      h.ok(/бессрочно/.test(made), `бессрочно не доехало до «Готово»: ${made}`);
      h.ok(/на карте города/.test(made), `видимость не доехала до «Готово»: ${made}`);
      h.ok(/Только приглашённые/.test(made), `кто загружает не доехал до «Готово»: ${made}`);
      const saved = await h.page.evaluate(() => localStorage.getItem('ep.created') ?? '');
      h.ok(/"onMap":true/.test(saved), `вечер сохранён без карты: ${saved}`);
      h.ok(/"access":"invited"/.test(saved), `в вечере не записан доступ: ${saved}`);
    },
  },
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
      h.ok(spot.titles.length > 5, `в стопке ${spot.titles.length} вечеров: «ещё» не появится`);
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
      h.eq(s.rows.length, spot.titles.length, `строк ${s.rows.length}, а вечеров ${spot.titles.length}`);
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
  {
    name: 'форма вечера: дата и время — листом «Когда», как на карте',
    run: async (h) => {
      await h.go('/new/');
      await h.waitFor(() => !!document.querySelector('.nv .when'), 15000, 'строка «Когда»');
      const row = await h.page.evaluate(() => document.querySelector('.nv .when')?.innerText ?? '');
      h.ok(/12 июля/.test(row), `в строке нет даты: ${row}`);
      h.ok(/19:00–02:00/.test(row), `в строке нет времени: ${row}`);

      await h.click(h.page, '.nv .when');
      await h.waitFor(() => !!document.querySelector('.calwrap'), 6000, 'лист «Когда»');
      const mono = await h.page.evaluate(() => ({
        month: document.querySelector('.calmon b')?.textContent ?? '',
        days: document.querySelectorAll('.calgrid button:not(:disabled)').length,
        cta: document.querySelector('.calbtns .cta')?.textContent ?? '',
      }));
      h.ok(/июль 2026/.test(mono.month), `месяц в листе: ${mono.month}`);
      h.eq(mono.days, 31, 'дней в июле');
      h.ok(/7 ч/.test(mono.cta), `сколько длится в кнопке: ${mono.cta}`);

      /* день один, час конца — колесом: 15 июля, 22:00 */
      const idx = await h.page.evaluate(() =>
        [...document.querySelectorAll('.calgrid button')].findIndex((b) => b.textContent === '15'),
      );
      h.ok(idx >= 0, 'нет дня 15 в сетке');
      await h.click(h.page, '.calgrid button', idx);
      /* колесо правит выбранное поле: сперва переводим его на конец */
      await h.click(h.page, '.calpick .calval', 1);
      await h.waitFor(() => !!document.querySelector('.drum[aria-label="час конца"]'), 4000, 'колесо конца');
      await h.click(h.page, '.drum[aria-label="час конца"] button', 22);
      await sleep(250);
      const pick = await h.page.evaluate(() => ({
        from: document.querySelectorAll('.calval b')[0]?.textContent ?? '',
        to: document.querySelectorAll('.calval b')[1]?.textContent ?? '',
        cta: document.querySelector('.calbtns .cta')?.textContent ?? '',
      }));
      h.eq(pick.from, '19:00', 'начало отдало не 19:00');
      h.eq(pick.to, '22:00', 'колесо конца не отдало 22:00');
      h.ok(/3 ч/.test(pick.cta), `длительность не пересчиталась: ${pick.cta}`);

      await h.click(h.page, '.calbtns .cta');
      await h.waitFor(() => !document.querySelector('.calwrap'), 6000, 'лист закрылся');
      const after = await h.page.evaluate(() => document.querySelector('.nv .when')?.innerText ?? '');
      h.ok(/15 июля/.test(after) && /19:00–22:00/.test(after), `выбор не вернулся в форму: ${after}`);

      await h.click(h.page, '.ufoot .cta');
      await h.waitFor(() => !!document.querySelector('.okc'), 10000, 'экран «Готово»');
      const done = await h.page.evaluate(() => document.querySelector('.nv .done')?.innerText ?? '');
      h.ok(/15 июля/.test(done), `в созданном вечере другой день: ${done}`);
      h.ok(/19:00–22:00/.test(done), `в созданном вечере другое время: ${done}`);
    },
  },
];
