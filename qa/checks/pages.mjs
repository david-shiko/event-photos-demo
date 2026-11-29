// Проверки страниц: вечер, создание с оплатой, загрузка кадров.
export default [
  {
    name: 'вечер: чипсы периодов и лента кадров',
    run: async (h) => {
      await h.go('/e/7kd2qf9xm/');
      await h.waitFor(() => document.querySelectorAll('.chip2').length > 0, 15000, 'чипсы периодов');
      const n = await h.page.evaluate(() => document.querySelectorAll('.chip2').length);
      h.eq(n, 4, 'количество чипсов периода');
      const tl = await h.page.evaluate(() => !!document.querySelector('.tl'));
      h.ok(!tl, 'на странице вечера снова появился таймлайн, его быть не должно');
      await h.click(h.page, '.chip2', 1);
      await h.sleep(500);
      const s = await h.page.evaluate(() => ({
        on: [...document.querySelectorAll('.chip2')].findIndex((x) => x.classList.contains('on')),
        feed: document.querySelectorAll('.glab').length,
      }));
      h.eq(s.on, 1, 'выбранный чипс после клика');
      h.ok(s.feed > 0, 'в ленте вечера нет кадров');
    },
  },
  {
    name: 'оплата: демо-вечер создаётся',
    run: async (h) => {
      await h.go('/new');
      await h.waitFor(() => document.querySelectorAll('.cta').length > 0, 15000, 'шаг 1');
      await h.click(h.page, '.cta');
      await h.waitFor(() => /Оплатить/.test(document.body.innerText), 8000, 'шаг 2 «Оплата»');
      await h.click(h.page, '.cta');
      await h.waitFor(() => !!document.querySelector('.okc'), 10000, 'экран «Готово»');
      const created = await h.page.evaluate(() => localStorage.getItem('ep.created'));
      h.ok(!!created, 'в localStorage нет созданного вечера');
    },
  },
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
    },
  },
  {
    name: 'вечер: чипс периода совпадает с лентой',
    run: async (h) => {
      await h.go('/e/7kd2qf9xm/');
      await h.waitFor(() => document.querySelectorAll('.chip2').length > 0, 15000, 'чипсы');
      const all = await h.page.$$eval('.feed .th', (els) => els.length);
      const want = await h.page.$eval('.chip2 b', (el) => Number(el.textContent));
      await h.click(h.page, '.chip2', 0);
      await h.sleep(500);
      const got = await h.page.$$eval('.feed .th', (els) => els.length);
      h.eq(got, want, 'кадров в ленте против числа на чипсе');
      h.ok(want < all, `чипс не сузил ленту: было ${all}, стало ${got}`);
      /* строки «весь вечер» больше нет: фильтр снимается повторным тапом по чипсу */
      await h.click(h.page, '.chip2', 0);
      await h.sleep(500);
      const back = await h.page.$$eval('.feed .th', (els) => els.length);
      h.eq(back, all, 'лента после снятия фильтра');
    },
  },
  {
    name: 'вечер: назад на карту',
    run: async (h) => {
      await h.go('/e/7kd2qf9xm/');
      await h.waitFor(() => !!document.querySelector('.ehead .rb'), 15000, 'стрелка назад');
      await h.click(h.page, '.ehead .rb');
      await h.sleep(900);
      const href = await h.page.evaluate(() => location.pathname);
      h.eq(href, `${h.prefix}/`, 'адрес после «назад»');
    },
  },
  {
    name: 'лайтбокс: скачивание и лайк',
    run: async (h) => {
      await h.go('/e/7kd2qf9xm/');
      await h.waitFor(() => document.querySelectorAll('.feed .th').length > 0, 15000, 'лента кадров');
      await h.click(h.page, '.feed .th', 0);
      await h.waitFor(() => !!document.querySelector('.lb'), 6000, 'лайтбокс');
      const save = await h.page.$eval('.lb .acts .save', (el) => ({
        tag: el.tagName,
        href: el.getAttribute('href'),
        download: el.getAttribute('download'),
      }));
      h.eq(save.tag, 'A', 'кнопка скачивания — ссылка на файл');
      h.ok(!!save.href && /\.(png|jpe?g)$/i.test(save.href), `href у скачивания: ${save.href}`);
      h.ok(!!save.download, 'у ссылки нет атрибута download');
      await h.click(h.page, '.lb .acts button', 0);
      await h.sleep(300);
      const meta = await h.page.$eval('.lb .meta .s', (el) => el.textContent);
      h.ok(/1 ♥/.test(meta), `в строке кадра не обновился лайк: ${meta}`);
    },
  },
  {
    name: 'кабинет: карточка вечера открывается',
    run: async (h) => {
      await h.go('/photographer/');
      await h.waitFor(() => document.querySelectorAll('.cab .ev').length > 0, 15000, 'карточки вечеров');
      const id = await h.page.$eval('.cab .ev', (el) => el.getAttribute('href'));
      h.ok(!!id && id.startsWith(`${h.prefix}/e/`), `карточка вечера не ссылка: ${id}`);
      await h.click(h.page, '.cab .ev');
      await h.sleep(900);
      /* у демо-вечера адрес с параметром ?id=, поэтому сверяем путь вместе с запросом */
      const path = await h.page.evaluate(() => location.pathname + location.search);
      h.eq(path, id, 'адрес после клика по карточке вечера');
    },
  },
  {
    name: 'загрузка: один источник вместо «телефон / компьютер»',
    run: async (h) => {
      await h.go('/u/');
      await h.waitFor(() => !!document.querySelector('.pick'), 15000, 'кнопка выбора файлов');
      const s = await h.page.evaluate(() => {
        const inp = document.querySelector('input[type=file]');
        return {
          who: !!document.querySelector('.upl .who'),
          accept: inp?.getAttribute('accept') ?? '',
          multiple: !!inp?.multiple,
          picks: document.querySelectorAll('.upl .pick').length,
        };
      });
      h.ok(!s.who, 'на экране остался выбор «телефон / компьютер»');
      h.eq(s.accept, 'image/*,video/*', 'выбор принимает не фото и видео');
      h.eq(s.multiple, true, 'нельзя выбрать пачку файлов');
      h.eq(s.picks, 1, 'кнопка выбора не одна');
    },
  },
];
