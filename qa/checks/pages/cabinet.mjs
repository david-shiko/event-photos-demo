// Кабинет, счётчики мероприятия и возврат на карту.

import { clearGuest, signIn } from './helpers.mjs';

export default [
  {
    name: 'кабинет: прокручивается до плашки «Создать мероприятие»',
    run: async (h) => {
      /* созданное мероприятие добавляет карточку: контент перестаёт влезать в экран,
         и без прокрутки нижняя плашка просто недоступна */
      await h.go('/u/');
      await clearGuest(h);
      await h.page.evaluate(() =>
        localStorage.setItem(
          'ep.created',
          JSON.stringify([
            { id: 'mk7f2q', code: 'K7-42-19', title: 'Юбилей Пети', venue: 'Крыша на Пресне', when: '13 июля, 19:00–23:00', onMap: false },
          ]),
        ),
      );
      await signIn(h);
      await h.go('/photographer/');
      await h.waitFor(() => !!document.querySelector('.cab .pay'), 15000, 'кабинет');
      const before = await h.page.evaluate(() => {
        const c = document.querySelector('.cab');
        return {
          over: c.scrollHeight - c.clientHeight,
          overflow: getComputedStyle(c).overflowY,
        };
      });
      h.ok(before.over > 20, `кабинет не переполнен: ${before.over} px — проверять нечего`);
      h.ok(/auto|scroll/.test(before.overflow), `колонка кабинета не прокручивается: overflow ${before.overflow}`);
      const box = await h.boxOf(h.page, '.cab');
      await h.page.mouse.move(Math.round(box.x + box.w / 2), Math.round(box.y + box.h / 2));
      await h.page.mouse.wheel(0, 700);
      await h.sleep(700);
      const after = await h.page.evaluate(() => {
        const c = document.querySelector('.cab');
        const cr = c.getBoundingClientRect();
        const plate = document.querySelector('.cab .pay').getBoundingClientRect();
        return { top: Math.round(c.scrollTop), plate: Math.round(plate.bottom), bottom: Math.round(cr.bottom) };
      });
      h.ok(after.top > 0, 'колесо не прокрутило кабинет');
      h.ok(after.plate <= after.bottom + 1, `плашка «Новое мероприятие» осталась под краем: ${after.plate} > ${after.bottom}`);
      await clearGuest(h);
    },
  },
  {
    name: 'мероприятие: сумма моментов равна счётчику',
    run: async (h) => {
      await h.go('/e/7kd2qf9xm/');
      await h.waitFor(() => document.querySelectorAll('.eidx a').length > 0, 15000, 'содержание');
      const s = await h.page.evaluate(() => {
        const sum = [...document.querySelectorAll('.eidx i')].reduce(
          (a, el) => a + Number((el.textContent.match(/(\d+) кадр/) ?? [])[1] ?? 0),
          0,
        );
        const all = Number((document.querySelector('.estats b')?.textContent ?? '').match(/(\d+)/)?.[1] ?? -1);
        return { sum, all };
      });
      h.eq(s.sum, s.all, 'сумма моментов против счётчика в шапке');
      /* в каждой секции ровно столько кадров, сколько обещает её строка содержания */
      const secs = await h.page.evaluate(() =>
        [...document.querySelectorAll('.eve-sec')].map((sec) => ({
          label: sec.querySelector('.esh b')?.textContent ?? '',
          count: Number((sec.querySelector('.esh span')?.textContent ?? '').match(/(\d+) кадр/)?.[1] ?? 0),
          tiles: sec.querySelectorAll('.th').length,
        })),
      );
      const off = secs.filter((x) => x.count !== x.tiles);
      h.eq(off.length, 0, `в секциях кадров не как в строке: ${off.map((x) => x.label + ' ' + x.tiles + '/' + x.count).join(', ')}`);
      h.eq(secs.reduce((a, x) => a + x.tiles, 0), s.all, 'все кадры мероприятия против счётчика');
    },
  },
  {
    name: 'мероприятие: назад возвращает на тот экран, откуда пришли',
    run: async (h) => {
      /* пришли из списка мероприятий: назад — карта со списком, а не голая карта.
         Проверяем и вход по адресу пина: пин стоит в адресе, но список с него
         открывают так же, и «‹» должна вернуть в список, а не к пину */
      const viaList = async (entry) => {
        await h.go(entry);
        await h.waitFor(() => !!document.querySelector('.mslist'), 15000, 'кнопка списка');
        await h.click(h.page, '.mslist');
        await h.sleep(500);
        await h.click(h.page, '.mlist .mrow');
        await h.waitFor(() => !!document.querySelector('.ehead .rb'), 8000, 'мероприятие');
        await h.click(h.page, '.ehead .rb');
        await h.sleep(1200);
        return h.page.evaluate(() => ({
          path: location.pathname,
          search: location.search,
          list: !!document.querySelector('.mlist'),
        }));
      };
      const plain = await viaList('/');
      h.eq(plain.path, `${h.prefix}/`, 'адрес после «назад»');
      h.ok(plain.list, 'назад вернул на карту без списка, хотя пришли из списка');
      const pinned = await viaList('/?pin=artplay');
      h.eq(pinned.path, `${h.prefix}/`, 'адрес после «назад» с пина');
      h.ok(pinned.search.includes('pin=artplay'), `вернулись не на тот адрес: «${pinned.search}»`);
      h.ok(pinned.list, 'назад с пина вернул к карте, а не в список, откуда уходили');
    },
  },
  {
    name: 'карта: возврат из мероприятия держит окно и камеру',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin, .lstack').length > 0, 45000, 'пины');
      await h.sleep(1200);
      /* выбираем 13–14 июля и подходим ближе: это и должно вернуться */
      await h.click(h.page, '.days button', 3);
      await h.sleep(400);
      await h.click(h.page, '.days button', 4);
      await h.sleep(600);
      await h.click(h.page, '.maplibregl-ctrl-zoom-in');
      await h.sleep(1100);
      await h.click(h.page, '.maplibregl-ctrl-zoom-in');
      await h.sleep(1300);
      const before = await h.page.evaluate(() => ({
        from: Number(document.querySelector('.rail').dataset.from),
        to: Number(document.querySelector('.rail').dataset.to),
        zoom: Number(document.querySelector('.lmap').dataset.zoom),
      }));
      await h.click(h.page, '.mslist');
      await h.sleep(400);
      await h.click(h.page, '.mlist .mrow');
      await h.waitFor(() => !!document.querySelector('.ehead .rb'), 8000, 'мероприятие');
      await h.click(h.page, '.ehead .rb');
      await h.waitFor(() => document.querySelectorAll('.lpin, .lstack').length > 0, 45000, 'пины после возврата');
      await h.sleep(1200);
      const after = await h.page.evaluate(() => ({
        from: Number(document.querySelector('.rail').dataset.from),
        to: Number(document.querySelector('.rail').dataset.to),
        zoom: Number(document.querySelector('.lmap').dataset.zoom),
      }));
      h.eq(after.from, before.from, 'окно сбросилось на возврате: начало');
      h.eq(after.to, before.to, 'окно сбросилось на возврате: конец');
      h.near(after.zoom, before.zoom, 0.3, 'камера вернулась не туда, откуда уходили');
    },
  },
];
