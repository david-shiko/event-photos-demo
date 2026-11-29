// Проверки страниц: вечер, создание с оплатой, загрузка кадров.
const clearGuest = (h) =>
  h.page.evaluate(async () => {
    localStorage.clear();
    await new Promise((r) => {
      const q = indexedDB.deleteDatabase('ep-uploads');
      q.onsuccess = q.onerror = q.onblocked = r;
    });
  });

export default [
  {
    name: 'вечер: список моментов открывает сетку',
    run: async (h) => {
      await h.go('/e/7kd2qf9xm/');
      await h.waitFor(() => document.querySelectorAll('.erow').length > 0, 15000, 'список моментов');
      const s = await h.page.evaluate(() => ({
        rows: document.querySelectorAll('.erow').length,
        chips: document.querySelectorAll('.chip2').length,
        tabs: document.querySelectorAll('.tab').length,
        cover: !!document.querySelector('.cover'),
        first: document.querySelector('.erow')?.innerText.replace(/\s+/g, ' ').trim() ?? '',
        count: Number(document.querySelector('.erow .etx span')?.textContent?.match(/(\d+) кадр/)?.[1] ?? -1),
      }));
      h.ok(s.rows >= 6, `моментов в списке: ${s.rows}`);
      h.eq(s.chips, 0, 'чипсы периодов вернулись');
      h.eq(s.tabs, 0, 'вкладки вернулись');
      h.ok(!s.cover, 'обложка вернулась');
      h.ok(/кадр/.test(s.first), `строка момента без счёта: «${s.first}»`);
      await h.click(h.page, '.erow', 0);
      await h.waitFor(() => document.querySelectorAll('.feed .th').length > 0, 8000, 'сетка момента');
      const grid = await h.page.evaluate(() => ({
        tiles: document.querySelectorAll('.feed .th').length,
        head: document.querySelector('.eghead b')?.textContent ?? '',
      }));
      h.eq(grid.tiles, s.count, 'кадров в сетке против числа в строке');
      h.ok(grid.head.length > 2, `в сетке нет названия момента: «${grid.head}»`);
      await h.click(h.page, '.grb');
      await h.waitFor(() => document.querySelectorAll('.erow').length > 0, 5000, 'возврат к моментам');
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
      await clearGuest(h);
    },
  },
  {
    name: 'вечер: сумма моментов равна счётчику',
    run: async (h) => {
      await h.go('/e/7kd2qf9xm/');
      await h.waitFor(() => document.querySelectorAll('.erow').length > 0, 15000, 'моменты');
      const s = await h.page.evaluate(() => {
        const sum = [...document.querySelectorAll('.erow .etx span')].reduce(
          (a, el) => a + Number((el.textContent.match(/(\d+) кадр/) ?? [])[1] ?? 0),
          0,
        );
        const all = Number((document.querySelector('.estats b')?.textContent ?? '').match(/(\d+)/)?.[1] ?? -1);
        return { sum, all };
      });
      h.eq(s.sum, s.all, 'сумма моментов против счётчика в шапке');
      /* подвала «все кадры» нет: сетка открывается моментом, и в ней ровно его кадры */
      const first = await h.page.evaluate(() => {
        const row = document.querySelector('.erow');
        return {
          count: Number((row?.querySelector('.etx span')?.textContent ?? '').match(/(\d+) кадр/)?.[1] ?? 0),
          label: row?.querySelector('.etx b')?.textContent ?? '',
        };
      });
      await h.click(h.page, '.erow');
      await h.waitFor(() => document.querySelectorAll('.feed .th').length > 0, 8000, 'сетка момента');
      h.eq(await h.page.$$eval('.feed .th', (els) => els.length), first.count, `в сетке «${first.label}» не все кадры`);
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
      await h.waitFor(() => document.querySelectorAll('.erow').length > 0, 15000, 'моменты');
      await h.click(h.page, '.erow', 0);
      await h.waitFor(() => document.querySelectorAll('.feed .th').length > 0, 8000, 'сетка кадров');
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
  {
    name: 'вечер: адрес ведёт на карту, счётчик — в список гостей',
    run: async (h) => {
      await h.go('/e/7kd2qf9xm/');
      await h.waitFor(() => !!document.querySelector('.evenue'), 15000, 'адрес вечера');
      const venue = await h.page.$eval('.evenue', (el) => el.getAttribute('href') ?? '');
      h.ok(venue.includes('pin=7kd2qf9xm'), `адрес ведёт не на пин вечера: «${venue}»`);
      const count = (await h.page.$eval('.plink', (el) => el.textContent ?? '')).trim();
      await h.click(h.page, '.evenue');
      await h.sleep(700);
      h.ok(h.page.url().includes('pin=7kd2qf9xm'), 'адрес вечера не открыл карту на этом вечере');
      await h.go('/e/7kd2qf9xm/');
      await h.waitFor(() => !!document.querySelector('.plink'), 15000, 'счётчик людей');
      await h.click(h.page, '.plink');
      await h.waitFor(() => document.querySelectorAll('.grow').length > 0, 8000, 'список гостей');
      const head = (await h.page.$eval('.ghead .gcnt', (el) => el.textContent ?? '')).trim();
      h.eq(head, count, 'в шапке гостей другое число, чем на вечере');
      const named = await h.page.evaluate(() => document.querySelectorAll('.grow:not(.anon)').length);
      h.ok(named > 0, 'в списке гостей никто не представился');
    },
  },
];
