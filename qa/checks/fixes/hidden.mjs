// Скрытые кадры: организатор убирает кадр из галереи и возвращает его списком.
// Сквозной путь: выбор длинным нажатием → «Скрыть» → строка скрытых → «Вернуть».

import { clearGuest } from './helpers.mjs';
import { signIn } from '../pages/helpers.mjs';

/* Экран мероприятия длинный: кадры далеко внизу. Прокручиваем к первому ряду,
   иначе палец попадает в чужой блок, а не в кадр. */
const toGrid = (h) =>
  h.page.evaluate(() => {
    const list = document.querySelector('.elist');
    const grid = document.querySelector('.esgrid');
    if (!list || !grid) return;
    list.scrollTop += grid.getBoundingClientRect().top - list.getBoundingClientRect().top - 10;
  });

const hold = async (h, i) => {
  const b = await h.boxOf(h.page, '.esgrid .th', i);
  const x = b.x + b.w / 2;
  const y = b.y + b.h / 2;
  await h.page.mouse.move(x, y);
  await h.page.mouse.down();
  await h.sleep(700);
  await h.page.mouse.up();
  await h.sleep(350);
};

export default [
  {
    name: 'скрытые кадры: организатор убирает кадр и возвращает его',
    run: async (h) => {
      await h.go('/e/jazz-sol/');
      await clearGuest(h);
      await signIn(h);
      await h.go('/e/jazz-sol/');
      await h.waitFor(() => document.querySelectorAll('.esgrid .th').length > 3, 15000, 'кадры мероприятия');
      await toGrid(h);
      await h.sleep(300);

      const before = await h.page.evaluate(() => ({
        stat: Number((document.querySelector('.estats b')?.textContent ?? '').match(/(\d+)/)?.[1] ?? -1),
        row: !!document.querySelector('.ehid'),
      }));
      h.ok(before.stat > 40, `кадров в мероприятии: ${before.stat}`);
      h.ok(!before.row, 'строка скрытых видна до того, как что-то скрыли');

      await hold(h, 0);
      const bar = await h.page.evaluate(() =>
        (document.querySelector('.selbar')?.innerText ?? '').replace(/\s+/g, ' ').trim(),
      );
      h.ok(/Скрыть/.test(bar), `в панели выбора нет «Скрыть»: «${bar}»`);
      h.ok(!/Скачать/.test(bar), `организатору предлагают покупку: «${bar}»`);

      await h.click(h.page, '.selbar .primary');
      await h.sleep(400);
      const after = await h.page.evaluate(() => ({
        stat: Number((document.querySelector('.estats b')?.textContent ?? '').match(/(\d+)/)?.[1] ?? -1),
        row: document.querySelector('.ehid')?.textContent.replace(/\s+/g, ' ').trim() ?? '',
        selbar: !!document.querySelector('.selbar'),
        tiles: document.querySelectorAll('.esgrid .th').length,
      }));
      h.eq(after.stat, before.stat - 1, 'счётчик в шапке после скрытия');
      h.ok(/Скрытые кадры/.test(after.row), `строки скрытых нет: «${after.row}»`);
      h.ok(/1 кадр/.test(after.row), `в строке не тот счёт: «${after.row}»`);
      h.ok(!after.selbar, 'панель выбора осталась после скрытия');

      /* второй кадр: строка считает оба */
      await toGrid(h);
      await hold(h, 0);
      await h.click(h.page, '.selbar .primary');
      await h.sleep(400);
      const two = await h.page.evaluate(() => ({
        row: document.querySelector('.ehid')?.textContent.replace(/\s+/g, ' ').trim() ?? '',
        stat: Number((document.querySelector('.estats b')?.textContent ?? '').match(/(\d+)/)?.[1] ?? -1),
      }));
      h.ok(/2 кадра/.test(two.row), `после второго скрытия: «${two.row}»`);
      h.eq(two.stat, before.stat - 2, 'счётчик после второго скрытия');

      /* список скрытых: две строки и возврат первой */
      await h.click(h.page, '.ehid');
      await h.waitFor(() => !!document.querySelector('.hlist'), 8000, 'список скрытых кадров');
      const scr = await h.page.evaluate(() => ({
        rows: document.querySelectorAll('.hrow').length,
        cnt: document.querySelector('.hcnt')?.textContent.trim() ?? '',
        buttons: [...document.querySelectorAll('.hrow .hback')].map((b) => b.textContent.trim()),
      }));
      h.eq(scr.rows, 2, 'строк в списке скрытых');
      h.ok(/2 кадра/.test(scr.cnt), `счёт в шапке списка: «${scr.cnt}»`);
      h.ok(scr.buttons.every((t) => t === 'Вернуть'), `кнопка возврата: ${scr.buttons.join(', ')}`);

      await h.click(h.page, '.hrow .hback');
      await h.sleep(400);
      h.eq(await h.page.$$eval('.hrow', (els) => els.length), 1, 'строк после возврата кадра');
      h.ok(/1 кадр/.test(await h.page.$eval('.hcnt', (el) => el.textContent ?? '')), 'счёт после возврата');

      /* назад в мероприятие: кадр снова в галерее, счётчик вернулся */
      await h.click(h.page, '.hhead .hrb');
      await h.sleep(700);
      const back = await h.page.evaluate(() => ({
        stat: Number((document.querySelector('.estats b')?.textContent ?? '').match(/(\d+)/)?.[1] ?? -1),
        row: /1 кадр/.test(document.querySelector('.ehid')?.textContent ?? ''),
      }));
      h.eq(back.stat, before.stat - 1, 'счётчик после возврата кадра');
      h.ok(back.row, 'строка скрытых не пересчиталась после возврата');
      await clearGuest(h);
    },
  },
  {
    name: 'скрытые кадры: гостю «Скрыть» не показывают',
    run: async (h) => {
      await h.go('/e/jazz-sol/');
      await clearGuest(h);
      await h.go('/e/jazz-sol/');
      await h.waitFor(() => document.querySelectorAll('.esgrid .th').length > 3, 15000, 'кадры мероприятия');
      await toGrid(h);
      await h.sleep(300);
      await hold(h, 0);
      const bar = await h.page.evaluate(() =>
        (document.querySelector('.selbar')?.innerText ?? '').replace(/\s+/g, ' ').trim(),
      );
      h.ok(/Скачать/.test(bar), `гостю пропала покупка: «${bar}»`);
      h.ok(!/Скрыть/.test(bar), `гостю показывают «Скрыть»: «${bar}»`);
      h.ok(!(await h.page.$('.ehid')), 'гостю видна строка скрытых кадров');
    },
  },
];
