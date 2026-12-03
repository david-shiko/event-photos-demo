// Загрузка кадров: системный выбор файлов и свои кадры под рамкой.

import { clearGuest, signIn } from './helpers.mjs';

export default [
  {
    name: 'загрузка: файлы выбираются системным окном и грузятся',
    run: async (h) => {
      await h.go('/u');
      await h.waitFor(() => !!document.querySelector('.pick'), 15000, 'кнопка выбора файлов');
      /* системный выбор файлов: на телефоне это галерея, на компьютере — диалог */
      await h.page.locator('input[type=file]').setInputFiles([
        'public/img/p1.jpg',
        'public/img/p3.jpg',
      ]);
      await h.waitFor(() => document.querySelectorAll('.upl .f').length === 2, 8000, 'список файлов');
      const s = await h.page.evaluate(() => ({
        names: [...document.querySelectorAll('.upl .f .nm')].map((e) => e.textContent.trim()),
        blobs: [...document.querySelectorAll('.upl .f .th')].map((e) =>
          getComputedStyle(e).backgroundImage.startsWith('url("blob:'),
        ),
        line: document.querySelector('.pickline')?.innerText ?? '',
      }));
      h.eq(s.names.join('|'), 'p1.jpg|p3.jpg', 'в списке не те имена файлов');
      h.ok(s.blobs.length === 2 && s.blobs.every(Boolean), 'у выбранных файлов нет настоящих превью');
      h.ok(/2 файла/.test(s.line), `в строке выбора «${s.line}»`);
      await h.click(h.page, '.pickline .go');
      await h.waitFor(
        () => /готово/.test(document.querySelector('.pickline')?.innerText ?? ''),
        30000,
        'загрузка завершилась',
      );
      const done = await h.page.evaluate(() =>
        [...document.querySelectorAll('.upl .f .st')].every((e) => /готово/.test(e.textContent ?? '')),
      );
      h.ok(done, 'не все выбранные файлы дошли до «готово»');
      await clearGuest(h);
    },
  },
  {
    name: 'загрузка: под рамкой свои кадры, дальше всё мероприятие',
    run: async (h) => {
      await h.go('/u/?e=7kd2qf9xm');
      await clearGuest(h);
      await h.go('/u/?e=7kd2qf9xm');
      await h.waitFor(() => !!document.querySelector('.gal .t'), 15000, 'галерея под рамкой');
      const before = await h.page.evaluate(() => {
        const init = document.querySelector('.uinit');
        return {
          steps: document.querySelectorAll('.steps').length,
          heads: [...document.querySelectorAll('.gsec b')].map((b) => b.textContent.trim()),
          tiles: document.querySelectorAll('.gal .t').length,
          foot: (document.querySelector('.gfoot')?.textContent ?? '').trim(),
          words: (document.querySelector('.upl').innerText.match(/[\p{L}\p{N}]+/gu) ?? []).length,
          tail: Math.round(init.getBoundingClientRect().bottom - init.lastElementChild.getBoundingClientRect().bottom),
        };
      });
      h.eq(before.steps, 0, 'под рамкой остались шаги «как это работает»');
      h.eq(before.heads.join('|'), 'В мероприятии уже 168 кадров', 'заголовок галереи');
      h.eq(before.tiles, 12, 'в галерее не двенадцать кадров');
      h.ok(!!before.foot, 'под галереей нет подписи');
      h.ok(before.words < 45, `на экране ${before.words} слов — текст снова разросся`);
      h.ok(before.tail < 80, `под контентом пусто ${before.tail} px`);

      /* залили два файла: они идут первыми, дальше — всё мероприятие */
      await h.page.locator('input[type=file]').setInputFiles(['public/img/p1.jpg', 'public/img/p3.jpg']);
      await h.waitFor(() => !!document.querySelector('.pickline .go'), 8000, 'кнопка «Загрузить»');
      await h.click(h.page, '.pickline .go');
      await h.waitFor(
        () => /готово/.test(document.querySelector('.pickline')?.innerText ?? ''),
        30000,
        'загрузка завершилась',
      );
      await h.go('/u/?e=7kd2qf9xm');
      await h.waitFor(
        () => [...document.querySelectorAll('.gsec b')].some((b) => /принесли/.test(b.textContent ?? '')),
        15000,
        'свои кадры в галерее',
      );
      const after = await h.page.evaluate(() => ({
        heads: [...document.querySelectorAll('.gsec b')].map((b) => b.textContent.trim()),
        first: [...document.querySelectorAll('.gal .t')].slice(0, 2).map((e) =>
          getComputedStyle(e).backgroundImage.startsWith('url("blob:'),
        ),
        tiles: document.querySelectorAll('.gal .t').length,
      }));
      h.eq(after.heads[0], 'Вы уже принесли · 2 кадра', 'свои кадры не подписаны');
      h.ok(/^Всё мероприятие/.test(after.heads[1] ?? ''), `нет границы с кадрами мероприятия: ${after.heads.join(' | ')}`);
      h.ok(after.first.length === 2 && after.first.every(Boolean), 'свои кадры не из хранилища');
      h.eq(after.tiles, 12, 'свои кадры не встали в общую сетку');
      await clearGuest(h);
    },
  },
];
