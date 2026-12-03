// Лайтбокс, карточка вечера в кабинете и загрузка без ?e=.

import { clearGuest, signIn } from './helpers.mjs';

export default [
  {
    name: 'лайтбокс: скачивание и лайк',
    run: async (h) => {
      await h.go('/e/7kd2qf9xm/');
      await h.waitFor(() => document.querySelectorAll('.esgrid .th').length > 0, 15000, 'кадры вечера');
      await h.click(h.page, '.esgrid .th', 0);
      await h.waitFor(() => !!document.querySelector('.lb'), 6000, 'лайтбокс');
      const save = await h.page.$eval('.lb .acts .save', (el) => ({
        tag: el.tagName,
        href: el.getAttribute('href'),
        download: el.getAttribute('download'),
      }));
      h.eq(save.tag, 'A', 'кнопка скачивания — ссылка на файл');
      h.ok(!!save.href && /\.(png|jpe?g)$/i.test(save.href), `href у скачивания: ${save.href}`);
      h.ok(!!save.download, 'у ссылки нет атрибута download');
      /* лайк живёт в кнопке ♥, а не в строке времени: там имя автора и номер кадра */
      const likes = () => h.page.$eval('.lb .acts button', (el) => el.textContent ?? '');
      const before = Number((await likes()).match(/(\d+)/)?.[1] ?? -1);
      await h.click(h.page, '.lb .acts button', 0);
      await h.sleep(300);
      const after = Number((await likes()).match(/(\d+)/)?.[1] ?? -1);
      h.eq(after, before + 1, 'кнопка ♥ не прибавила лайк');
    },
  },
  {
    name: 'кабинет: карточка вечера открывается',
    run: async (h) => {
      await h.go('/');
      await signIn(h);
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
];
