// Лайтбокс, карточка мероприятия в кабинете и загрузка без ?e=.

import { clearGuest, signIn } from './helpers.mjs';

export default [
  {
    name: 'лайтбокс: скачивание и лайк',
    run: async (h) => {
      await h.go('/e/7kd2qf9xm/');
      await h.waitFor(() => document.querySelectorAll('.esgrid .th').length > 0, 15000, 'кадры мероприятия');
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
      /* Продукт: подпись под кадром заняла строку под кадром, лайк живёт кнопкой.
         Проверяем ту же вещь — что счётчик в интерфейсе обновился. */
      const like = await h.page.$eval('.lb .acts button', (el) => el.textContent);
      h.ok(/♥\s*1\b/.test(like), `кнопка лайка не обновилась: ${like}`);
    },
  },
  {
    name: 'кабинет: карточка мероприятия открывается',
    run: async (h) => {
      await h.go('/');
      await signIn(h);
      await h.go('/photographer/');
      await h.waitFor(() => document.querySelectorAll('.cab .ev').length > 0, 15000, 'карточки мероприятий');
      const id = await h.page.$eval('.cab .ev', (el) => el.getAttribute('href'));
      h.ok(!!id && id.startsWith(`${h.prefix}/e/`), `карточка мероприятия не ссылка: ${id}`);
      await h.click(h.page, '.cab .ev');
      await h.sleep(900);
      /* у демо-мероприятия адрес с параметром ?id=, поэтому сверяем путь вместе с запросом */
      const path = await h.page.evaluate(() => location.pathname + location.search);
      h.eq(path, id, 'адрес после клика по карточке мероприятия');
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
      h.ok(!s.anya, 'на загрузке без мероприятия стоит чужое мероприятие');
      h.ok(!s.evlink, 'загрузка без ?e= ссылается на конкретное мероприятие');
    },
  },
];
