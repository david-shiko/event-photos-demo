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
    name: 'вечер: содержание ведёт к секции на том же экране',
    run: async (h) => {
      await h.go('/e/7kd2qf9xm/');
      await h.waitFor(() => document.querySelectorAll('.eidx a').length > 0, 15000, 'содержание вечера');
      const s = await h.page.evaluate(() => ({
        rows: document.querySelectorAll('.eidx a').length,
        secs: document.querySelectorAll('.eve-sec').length,
        chips: document.querySelectorAll('.chip2').length,
        tabs: document.querySelectorAll('.tab').length,
        cover: !!document.querySelector('.cover'),
        first: document.querySelector('.eidx a')?.innerText.replace(/\s+/g, ' ').trim() ?? '',
      }));
      h.ok(s.rows >= 6, `моментов в содержании: ${s.rows}`);
      h.eq(s.rows, s.secs, 'секций в галерее столько же, сколько строк содержания');
      h.eq(s.chips, 0, 'чипсы периодов вернулись');
      h.eq(s.tabs, 0, 'вкладки вернулись');
      h.ok(!s.cover, 'обложка вернулась');
      h.ok(/кадр/.test(s.first), `строка содержания без счёта: «${s.first}»`);
      /* переход прокручивает тот же экран: ни лайтбокса, ни нового адреса.
         Едем плавно, поэтому ждём конца прокрутки, а не фиксированную паузу. */
      /* Записываем прокрутку по кадрам: телепорт даёт один скачок, плавный ход — цепочку */
      await h.page.evaluate(() => {
        const list = document.querySelector('.elist');
        window.__sc = [];
        const t0 = performance.now();
        const tick = () => {
          window.__sc.push([Math.round(performance.now() - t0), Math.round(list?.scrollTop ?? 0)]);
          window.__raf = requestAnimationFrame(tick);
        };
        tick();
      });
      await h.click(h.page, '.eidx a', 2);
      await h.page.evaluate(
        () =>
          new Promise((done) => {
            const list = document.querySelector('.elist');
            let last = -1;
            let calm = 0;
            const t0 = performance.now();
            const tick = () => {
              const now = Math.round(list?.scrollTop ?? 0);
              calm = now === last ? calm + 1 : 0;
              last = now;
              if (calm >= 3 || performance.now() - t0 > 3000) done(null);
              else requestAnimationFrame(tick);
            };
            tick();
          }),
      );
      const jump = await h.page.evaluate(() => {
        const list = document.querySelector('.elist');
        const head = document.querySelectorAll('.eve-sec .esh')[2];
        return {
          scroll: Math.round(list?.scrollTop ?? 0),
          head: Math.round((head?.getBoundingClientRect().top ?? 0) - (list?.getBoundingClientRect().top ?? 0)),
          tiles: head?.closest('.eve-sec')?.querySelectorAll('.th').length ?? 0,
          path: location.pathname,
          lightbox: !!document.querySelector('.lb'),
        };
      });
      const frames = await h.page.evaluate(() => {
        cancelAnimationFrame(window.__raf);
        return window.__sc;
      });
      const vals = [...new Set(frames.map((f) => f[1]))];
      const last = vals[vals.length - 1] ?? 0;
      const move = frames.find((f) => f[1] > 0);
      const done = frames.find((f) => f[1] >= last - 2);
      const span = move && done ? done[0] - move[0] : 0;
      h.ok(vals.length >= 4, `переход телепортирует: кадров прокрутки ${vals.length}`);
      h.ok(span >= 120, `прокрутка заняла ${span} мс — это телепорт`);
      h.ok(jump.scroll > 400, `экран не прокрутился к секции: ${jump.scroll}`);
      h.ok(Math.abs(jump.head) <= 1, `заголовок секции не встал к верху списка: ${jump.head} px`);
      h.ok(jump.tiles > 0, 'в секции нет кадров');
      h.ok(!jump.lightbox, 'переход открыл лайтбокс');
      h.eq(jump.path, `${h.prefix}/e/7kd2qf9xm/`, 'переход сменил адрес вечера');
    },
  },
  {
    name: 'создание: демо-вечер создаётся без оплаты',
    run: async (h) => {
      await h.go('/new');
      await h.waitFor(() => document.querySelectorAll('.cta').length > 0, 15000, 'шаг 1');
      await h.click(h.page, '.cta');
      await h.waitFor(() => !!document.querySelector('.okc'), 10000, 'экран «Готово»');
      const s = await h.page.evaluate(() => ({
        text: document.body.innerText.replace(/\s+/g, ' '),
        created: localStorage.getItem('ep.created'),
      }));
      h.ok(!!s.created, 'в localStorage нет созданного вечера');
      h.ok(!/Оплатить|оплат|₽/.test(s.text), `на экране создания снова деньги: ${s.text.slice(0, 160)}`);
      h.ok(/храним 60 дней/.test(s.text), `выбранное хранение не доехало до «Готово»: ${s.text.slice(0, 160)}`);
    },
  },
  {
    name: 'деньги: цена есть у гостя и в кабинете, но не в форме и не на карте',
    run: async (h) => {
      /* платная ветка: цена кадра живёт на экране вечера, деньги месяца — в кабинете.
         Форма создания и карта по-прежнему не продают ничего. */
      for (const p of ['/', '/new/', '/u/']) {
        await h.go(p);
        await h.waitFor(
          () => document.body.innerText.replace(/\s+/g, ' ').length > 120,
          20000,
          `текст ${p}`,
        );
        await h.sleep(400);
        const t = await h.page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
        h.ok(!/₽/.test(t), `${p}: цена в рублях — «${(t.match(/.{0,40}₽.{0,40}/) ?? [''])[0]}»`);
        h.ok(
          !/оплат|платёж|подписк/i.test(t),
          `${p}: оплата — «${(t.match(/.{0,40}(оплат|платёж|подписк).{0,40}/i) ?? [''])[0]}»`,
        );
      }
      /* у гостя цена не висит на экране: она в счёте, который открывается кнопкой */
      await h.go('/e/7kd2qf9xm/');
      await h.waitFor(() => !!document.querySelector('.estats'), 20000, 'шапка вечера');
      const ev = await h.page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
      h.ok(!/К оплате/.test(ev), 'счёт открыт до нажатия');
      await h.click(h.page, '.estats .dl');
      await h.waitFor(() => !!document.querySelector('.sheet .cta'), 8000, 'счёт');
      const bill = await h.page.evaluate(() => document.querySelector('.sheet')?.innerText ?? '');
      h.ok(/₽/.test(bill), `в счёте нет цены: ${bill.replace(/\s+/g, ' ').slice(0, 120)}`);
      h.ok(/К оплате/.test(bill), 'в счёте нет строки «К оплате»');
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
    name: 'загрузка: под рамкой свои кадры, дальше весь вечер',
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
      h.eq(before.heads.join('|'), 'В вечере уже 168 кадров', 'заголовок галереи');
      h.eq(before.tiles, 12, 'в галерее не двенадцать кадров');
      h.ok(!!before.foot, 'под галереей нет подписи');
      h.ok(before.words < 45, `на экране ${before.words} слов — текст снова разросся`);
      h.ok(before.tail < 80, `под контентом пусто ${before.tail} px`);

      /* залили два файла: они идут первыми, дальше — весь вечер */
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
      h.ok(/^Весь вечер/.test(after.heads[1] ?? ''), `нет границы с кадрами вечера: ${after.heads.join(' | ')}`);
      h.ok(after.first.length === 2 && after.first.every(Boolean), 'свои кадры не из хранилища');
      h.eq(after.tiles, 12, 'свои кадры не встали в общую сетку');
      await clearGuest(h);
    },
  },
  {
    name: 'кабинет: прокручивается до плашки «Создать вечер»',
    run: async (h) => {
      /* созданный вечер добавляет карточку: контент перестаёт влезать в экран,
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
      h.ok(after.plate <= after.bottom + 1, `плашка «Новый вечер» осталась под краем: ${after.plate} > ${after.bottom}`);
      await clearGuest(h);
    },
  },
  {
    name: 'вечер: сумма моментов равна счётчику',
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
      h.eq(secs.reduce((a, x) => a + x.tiles, 0), s.all, 'все кадры вечера против счётчика');
    },
  },
  {
    name: 'вечер: назад возвращает на тот экран, откуда пришли',
    run: async (h) => {
      /* пришли из списка вечеров: назад — карта со списком, а не голая карта.
         Проверяем и вход по адресу пина: пин стоит в адресе, но список с него
         открывают так же, и «‹» должна вернуть в список, а не к пину */
      const viaList = async (entry) => {
        await h.go(entry);
        await h.waitFor(() => !!document.querySelector('.mslist'), 15000, 'кнопка списка');
        await h.click(h.page, '.mslist');
        await h.sleep(500);
        await h.click(h.page, '.mlist .mrow');
        await h.waitFor(() => !!document.querySelector('.ehead .rb'), 8000, 'вечер');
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
    name: 'карта: возврат из вечера держит окно и камеру',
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
      await h.waitFor(() => !!document.querySelector('.ehead .rb'), 8000, 'вечер');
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
  {
    name: 'лайтбокс: скачивание и лайк',
    run: async (h) => {
      await h.go('/e/7kd2qf9xm/');
      await h.waitFor(() => document.querySelectorAll('.esgrid .th').length > 0, 15000, 'кадры вечера');
      await h.click(h.page, '.esgrid .th', 0);
      await h.waitFor(() => !!document.querySelector('.lb'), 6000, 'лайтбокс');
      /* кадр платный: вместо прямой ссылки на файл — кнопка со ценой и счёт */
      const save = await h.page.$eval('.lb .acts .save', (el) => ({
        tag: el.tagName,
        text: el.textContent?.trim() ?? '',
      }));
      h.eq(save.tag, 'BUTTON', 'скачивание кадра — кнопка, а не ссылка на файл');
      h.ok(/1 ₽/.test(save.text), `на кнопке нет цены: ${save.text}`);
      await h.click(h.page, '.lb .acts .save');
      await h.waitFor(() => !!document.querySelector('.sheet.pay'), 6000, 'счёт за кадр');
      const bill = await h.page.$eval('.sheet.pay', (el) => el.innerText.replace(/\s+/g, ' ').trim());
      h.ok(/Кадры/.test(bill) && /К оплате 1 ₽/.test(bill), `счёт за один кадр: ${bill}`);
      await h.page.evaluate(() => document.querySelector('.scrim')?.click());
      await h.sleep(300);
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
        const txt = document.body.innerText;
        return {
          who: !!document.querySelector('.upl .who'),
          anya: /Аня|Ани\b/.test(txt),
          evlink: !!document.querySelector('.top .act a'),
          accept: inp?.getAttribute('accept') ?? '',
          multiple: !!inp?.multiple,
          picks: document.querySelectorAll('.upl .pick').length,
        };
      });
      h.ok(!s.who, 'на экране остался выбор «телефон / компьютер»');
      h.eq(s.accept, 'image/*,video/*', 'выбор принимает не фото и видео');
      h.eq(s.multiple, true, 'нельзя выбрать пачку файлов');
      h.eq(s.picks, 1, 'кнопка выбора не одна');
      h.ok(!s.anya, 'на загрузке без вечера стоит чужой вечер');
      h.ok(!s.evlink, 'загрузка без ?e= ссылается на конкретный вечер');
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
      /* уходили с карты через строку списка: вернувшись по адресу вечера, список
         не должен накрыть пин, к которому ведёт ссылка */
      await h.page.evaluate(() => sessionStorage.setItem('ep:map-list', '1'));
      await h.click(h.page, '.evenue');
      await h.sleep(700);
      h.ok(h.page.url().includes('pin=7kd2qf9xm'), 'адрес вечера не открыл карту на этом вечере');
      /* и карта правда встаёт на пин: карточка вечера раскрыта, список её не накрывает */
      await h.waitFor(() => !!document.querySelector('.pincard'), 25000, 'карточка пина с адреса вечера');
      const card = await h.page.evaluate(() => ({
        title: document.querySelector('.pincard')?.textContent ?? '',
        list: !!document.querySelector('.mlist, .msheet'),
      }));
      h.ok(card.title.includes('Свадьба Ани'), `на пине не тот вечер: «${card.title.slice(0, 40)}»`);
      h.ok(!card.list, 'список карты накрыл пин, к которому вели по адресу');
      const kept = await h.page.evaluate(() => sessionStorage.getItem('ep:map-list'));
      h.ok(!kept, 'метка «вернуться в список» пережила приход по адресу вечера');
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
  {
    name: 'вечер: «‹» и история уводят с вечера, а не листают секции',
    run: async (h) => {
      /* вечер открываем из списка на карте: иначе «назад» некуда возвращаться */
      const known = async () => {
        await h.go('/');
        await h.waitFor(() => !!document.querySelector('.mslist'), 15000, 'кнопка списка');
        await h.click(h.page, '.mslist');
        await h.sleep(400);
        const hit = await h.page.evaluate(() => {
          const row = [...document.querySelectorAll('.mlist .mrow')].find((a) =>
            (a.getAttribute('href') || '').includes('/e/7kd2qf9xm/'),
          );
          if (!row) return false;
          row.click();
          return true;
        });
        if (!hit) await h.page.goto(h.base + '/e/7kd2qf9xm/', { waitUntil: 'domcontentloaded' });
        await h.waitFor(() => !!document.querySelector('.eidx a'), 8000, 'содержание вечера');
      };

      /* ушли в секции — «‹» всё равно выводит с вечера: переход не добавляет шаг истории */
      await known();
      await h.click(h.page, '.eidx a', 4);
      await h.sleep(500);
      await h.click(h.page, '.ehead .rb');
      await h.sleep(900);
      const byButton = await h.page.evaluate(() => location.pathname);
      h.eq(byButton, `${h.prefix}/`, 'кнопка «‹» осталась на вечере после перехода к секции');

      /* то же с системной «назад»: она уводит с вечера, а не пролистывает секции */
      await known();
      await h.click(h.page, '.eidx a', 3);
      await h.sleep(500);
      await h.page.goBack();
      await h.sleep(900);
      const byHistory = await h.page.evaluate(() => location.pathname);
      h.eq(byHistory, `${h.prefix}/`, 'системная «назад» пролистала секции вместо ухода с вечера');
    },
  },
  {
    name: 'проверка: очередь из кабинета, строка открывает кадры',
    run: async (h) => {
      await h.go('/photographer/');
      await h.waitFor(() => !!document.querySelector('.cab .rev'), 15000, 'вход в очередь проверки');
      const entry = await h.page.$eval('.cab .rev', (el) => ({
        href: el.getAttribute('href') ?? '',
        text: el.innerText.replace(/\s+/g, ' '),
      }));
      h.eq(entry.href, `${h.prefix}/photographer/review/`, 'вход в очередь ведёт не туда');
      h.ok(/На проверке/.test(entry.text), `на карточке нет «На проверке»: «${entry.text}»`);
      await h.click(h.page, '.cab .rev');
      await h.waitFor(() => document.querySelectorAll('.rwho').length > 0, 8000, 'строки очереди');
      const list = await h.page.evaluate(() => ({
        rows: document.querySelectorAll('.rwho').length,
        ttl: document.querySelector('.top .ttl')?.textContent ?? '',
        first: document.querySelector('.rwho')?.innerText.replace(/\s+/g, ' ') ?? '',
        strips: [...document.querySelectorAll('.rwho .strip')].every((s) => s.children.length > 0),
        counts: [...document.querySelectorAll('.rwho .mt')].map((m) => m.textContent.trim()),
        marks: document.querySelectorAll('.rwho .strip i.pv').length,
      }));
      h.ok(list.rows >= 4, `гостей в очереди: ${list.rows}`);
      h.eq(list.ttl, 'На проверке', 'заголовок очереди');
      h.ok(/\d{2}:\d{2}/.test(list.first), `в строке нет времени: «${list.first}»`);
      h.ok(/кадр/.test(list.first), `в строке нет счёта кадров: «${list.first}»`);
      h.ok(list.strips, 'у строки нет превью');
      /* видео называется в счёте словами, а на превью не выделяется */
      h.ok(list.counts.some((t) => /\/\s*\d+ видео/.test(t)), `видео нет в счёте: ${list.counts.join(' | ')}`);
      h.eq(list.marks, 0, 'видео снова выделено значком на превью');
      /* короткое имя — одна строка текста, длинное — две: имя со статусом, под ним время и счёт */
      const lines = await h.page.$$eval('.rwho .hd', (els) =>
        els.map((el) => Math.round(el.getBoundingClientRect().height)),
      );
      h.ok(lines.some((n) => n < 24), `короткое имя не уложилось в одну строку: ${lines.join(', ')}`);
      h.ok(lines.some((n) => n > 28), `длинное имя не переносится: ${lines.join(', ')}`);
      /* по умолчанию отмечено всё: чаще всего пачка принимается целиком */
      await h.click(h.page, '.rwho', 0);
      await h.waitFor(() => document.querySelectorAll('.gt').length > 0, 8000, 'кадры гостя');
      const person = await h.page.evaluate(() => ({
        boxes: document.querySelectorAll('.gt').length,
        checked: document.querySelectorAll('.gt input:checked').length,
        native: [...document.querySelectorAll('.gt input')].every((i) => i.type === 'checkbox'),
        yes: document.querySelector('.rf .yes')?.textContent.trim() ?? '',
        cross: !!document.querySelector('.rh .ic button[aria-label="Снять все"]'),
        check: !!document.querySelector('.rh .ic button[aria-label="Выбрать все"]'),
      }));
      h.ok(person.boxes > 0, 'кадры гостя не нарисовались');
      h.eq(person.checked, person.boxes, 'по умолчанию отмечено не всё');
      h.ok(person.native, 'квадраты — не настоящие checkbox');
      h.ok(person.cross && person.check, 'нет кнопок «снять все» и «выбрать все»');
      h.ok(new RegExp(`Принять ${person.boxes}`).test(person.yes), `кнопка приёма считает не всё: «${person.yes}»`);
    },
  },
  {
    name: 'проверка: крестик снимает всё, галочка возвращает, приём убирает гостя',
    run: async (h) => {
      await h.go('/photographer/review/');
      await h.waitFor(() => document.querySelectorAll('.rwho').length > 0, 15000, 'строки очереди');
      const rows = await h.page.$$eval('.rwho', (els) => els.length);
      await h.click(h.page, '.rwho', 0);
      await h.waitFor(() => document.querySelectorAll('.gt').length > 0, 8000, 'кадры гостя');
      await h.click(h.page, '.rh .ic button[aria-label="Снять все"]');
      await h.sleep(300);
      const empty = await h.page.evaluate(() => ({
        checked: document.querySelectorAll('.gt input:checked').length,
        off: document.querySelector('.rf .yes')?.disabled ?? false,
      }));
      h.eq(empty.checked, 0, 'крестик не снял выделение');
      h.ok(empty.off, '«Принять» остаётся доступным без выбранных кадров');
      await h.click(h.page, '.rh .ic button[aria-label="Выбрать все"]');
      await h.sleep(300);
      const full = await h.page.evaluate(() => ({
        checked: document.querySelectorAll('.gt input:checked').length,
        boxes: document.querySelectorAll('.gt').length,
      }));
      h.eq(full.checked, full.boxes, 'галочка не отметила всё');
      /* снимаем один кадр: кнопка сама пересчитывается */
      await h.click(h.page, '.gt input', 6);
      await h.sleep(300);
      const one = await h.page.evaluate(() => {
        const yes = document.querySelector('.rf .yes');
        return {
          checked: document.querySelectorAll('.gt input:checked').length,
          text: yes?.textContent.trim() ?? '',
        };
      });
      h.eq(one.checked, full.boxes - 1, 'один кадр не снялся');
      h.ok(new RegExp(`Принять ${full.boxes - 1}$`).test(one.text), `кнопка не пересчиталась: «${one.text}»`);
      await h.click(h.page, '.rf .yes');
      await h.sleep(600);
      const after = await h.page.evaluate(() => ({
        rows: document.querySelectorAll('.rwho').length,
        note: document.querySelector('.rvdone')?.textContent ?? '',
      }));
      h.eq(after.rows, rows - 1, 'гость остался в очереди после приёма');
      h.ok(/Принято/.test(after.note), `нет сообщения о приёме: «${after.note}»`);
    },
  },
  {
    name: 'гости: вкладки делят список на представившихся и безымянных',
    run: async (h) => {
      await h.go('/e/7kd2qf9xm/guests/');
      await h.waitFor(() => document.querySelectorAll('.grow').length > 0, 15000, 'список гостей');
      const tabs = await h.page.$$eval('.gtabs button', (els) => els.map((e) => e.textContent.trim()));
      h.eq(tabs.length, 3, `вкладок ${tabs.length}: ждали три`);
      h.ok(!(await h.page.$('.gsum')), 'над списком осталась строка «представились сами»');
      const all = await h.page.$$eval('.grow', (els) => els.length);
      const named = await h.page.$$eval('.grow:not(.anon)', (els) => els.length);
      h.eq(Number((tabs[1].match(/(\d+)/) ?? [])[1]), named, 'во вкладке «Представились» не то число');
      h.eq(Number((tabs[2].match(/(\d+)/) ?? [])[1]), all - named, 'во вкладке «Без имени» не то число');
      /* вкладки плоские: подложки и тени нет, выбор виден по черте под активной */
      const look = await h.page.evaluate(() => {
        const bar = document.querySelector('.gtabs');
        const on = document.querySelector('.gtabs button.on');
        const cs = getComputedStyle(bar);
        const co = getComputedStyle(on);
        return {
          bg: cs.backgroundColor,
          shadow: co.boxShadow,
          line: getComputedStyle(on, '::after').height,
        };
      });
      h.ok(/rgba\(0, 0, 0, 0\)|transparent/.test(look.bg), `у вкладок осталась подложка: ${look.bg}`);
      h.ok(look.shadow === 'none', `у активной вкладки осталась тень: ${look.shadow}`);
      h.eq(look.line, '2px', 'у активной вкладки нет черты');
      await h.click(h.page, '.gtabs button', 2);
      await h.sleep(300);
      const anon = await h.page.evaluate(() => ({
        rows: document.querySelectorAll('.grow').length,
        clean: document.querySelectorAll('.grow:not(.anon)').length,
      }));
      h.eq(anon.rows, all - named, 'вкладка «Без имени» показала не всех безымянных');
      h.eq(anon.clean, 0, 'во вкладке «Без имени» есть именованные гости');
      await h.click(h.page, '.gtabs button', 1);
      await h.sleep(300);
      const only = await h.page.evaluate(() => ({
        rows: document.querySelectorAll('.grow').length,
        anon: document.querySelectorAll('.grow.anon').length,
      }));
      h.eq(only.rows, named, 'вкладка «Представились» показала не всех');
      h.eq(only.anon, 0, 'во вкладке «Представились» есть безымянные');
      await h.click(h.page, '.gtabs button', 0);
      await h.sleep(300);
      h.eq(await h.page.$$eval('.grow', (els) => els.length), all, 'вкладка «Все» не вернула весь список');
    },
  },
];
