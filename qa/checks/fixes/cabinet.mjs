// Кабинет и QR, цифры, имена плиток и кириллица.

import { clearGuest } from './helpers.mjs';

export default [
  {
    name: 'кабинет: созданное мероприятие открывает себя',
    run: async (h) => {
      await h.go('/photographer/');
      await h.waitFor(() => document.querySelectorAll('.cab .ev').length > 0, 15000, 'карточки');
      const href = await h.page.$eval('.cab .ev', (el) => el.getAttribute('href'));
      h.ok(href.includes('/e/demo/?id='), `карточка созданного мероприятия ведёт не туда: ${href}`);
      await h.click(h.page, '.cab .ev');
      await h.sleep(900);
      const s = await h.page.evaluate(() => ({
        url: location.pathname + location.search,
        text: document.body.innerText.replace(/\s+/g, ' '),
        tiles: document.querySelectorAll('.th').length,
      }));
      h.ok(s.url.includes('/e/demo/'), `адрес созданного мероприятия: ${s.url}`);
      h.eq(s.tiles, 0, 'в новом мероприятии сразу 168 кадров');
      h.ok(/Свадьба Маши и Кости/.test(s.text), 'созданное мероприятие открылось без своего названия');
      h.ok(!/Свадьба Ани/.test(s.text), 'созданное мероприятие открылось как чужое');
      h.ok(/кадров пока нет|ещё в обработке/i.test(s.text), 'нет честного «кадров ещё нет»');
    },
  },
  {
    name: 'Esc закрывает лайтбокс и лист',
    run: async (h) => {
      await h.go('/e/7kd2qf9xm/');
      await h.waitFor(() => document.querySelectorAll('.esgrid .th').length > 0, 15000, 'кадры мероприятия');
      await h.click(h.page, '.esgrid .th', 0);
      await h.waitFor(() => !!document.querySelector('.lb'), 6000, 'лайтбокс');
      await h.page.keyboard.press('Escape');
      await h.sleep(400);
      h.ok(!(await h.page.$('.lb')), 'Esc не закрыл лайтбокс');
      await h.click(h.page, '.ehead .qr');
      await h.waitFor(() => !!document.querySelector('.sheet'), 5000, 'лист «Ссылка и QR»');
      await h.page.keyboard.press('Escape');
      await h.sleep(400);
      h.ok(!(await h.page.$('.sheet')), 'Esc не закрыл лист «Ссылка и QR»');
    },
  },
  {
    /* Один файл QR на все мероприятия уже был: в нём лежал чужой адрес. Теперь код рисуется
       из ссылки этого мероприятия, а data-url показывает, куда он ведёт. */
    name: 'QR: у каждого мероприятия свой адрес',
    run: async (h) => {
      const qrOf = async (id) => {
        await h.go(`/e/${id}/`);
        await h.waitFor(() => !!document.querySelector('.ehead .qr'), 20000, 'кнопка QR');
        await h.click(h.page, '.ehead .qr');
        await h.waitFor(() => !!document.querySelector('.sheet .qrw img[data-url]'), 15000, 'QR в листе');
        const img = await h.page.$eval('.sheet .qrw img', (el) => ({
          url: el.getAttribute('data-url') ?? '',
          src: el.getAttribute('src') ?? '',
          w: el.getBoundingClientRect().width,
        }));
        await h.page.keyboard.press('Escape');
        await h.sleep(300);
        return img;
      };
      const a = await qrOf('7kd2qf9xm');
      const b = await qrOf('jazz-sol');
      h.ok(a.url.includes('/e/7kd2qf9xm/'), `QR первого мероприятия ведёт в ${a.url}`);
      h.ok(b.url.includes('/e/jazz-sol/'), `QR второго мероприятия ведёт в ${b.url}`);
      h.ok(a.url !== b.url, 'у двух мероприятий одинаковый адрес в QR');
      h.ok(a.src.startsWith('data:image/png'), 'QR — не готовый PNG');
      /* лист «Ссылка и QR» переделан: код 232 под вертикальные строки площадки и имени */
      h.near(a.w, 232, 2, 'ширина QR в листе');
    },
  },
  {
    name: 'цифры: гостевые кадры кабинета и мероприятия согласны',
    run: async (h) => {
      await h.go('/e/7kd2qf9xm/');
      await h.waitFor(() => !!document.querySelector('.estats'), 15000, 'шапка мероприятия');
      const eventGuests = await h.page.evaluate(() => {
        const t = document.querySelector('.estats')?.textContent ?? '';
        return Number((t.match(/(\d+) принесли гости/) ?? [])[1] ?? -1);
      });
      await h.go('/photographer/');
      await h.waitFor(() => document.querySelectorAll('.cab .ev').length > 0, 15000, 'карточки');
      const cards = await h.page.$$eval('.cab .ev', (els) =>
        els.map((el) => el.innerText.replace(/\s+/g, ' ')).filter((t) => /кадр/.test(t)),
      );
      const sum = cards.reduce((acc, t) => {
        const n = Number((t.match(/(\d+) кадр/) ?? [])[1] ?? 0);
        return acc + n - Math.round((n * 4) / 7);
      }, 0);
      await h.click(h.page, '.cab .new .s');
      await h.waitFor(() => !!document.querySelector('.sheet .rep'), 5000, 'отчёт');
      const report = await h.page.evaluate(() => {
        const rows = [...document.querySelectorAll('.sheet .rep div')];
        const row = rows.find((r) => /принесли гости/.test(r.textContent));
        return Number(row?.querySelector('b')?.textContent ?? -1);
      });
      h.ok(eventGuests > 0, `не прочитал гостевые кадры мероприятия: ${eventGuests}`);
      h.eq(report, sum, 'гостевые кадры в отчёте против суммы по карточкам кабинета');
      h.ok(report >= eventGuests, `в отчёте ${report} гостевых кадров, а в одном мероприятии ${eventGuests}`);
    },
  },
  {
    name: 'плитка кадров: у каждого есть имя',
    run: async (h) => {
      await h.go('/e/7kd2qf9xm/');
      await h.waitFor(() => document.querySelectorAll('.esgrid .th').length > 0, 15000, 'кадры мероприятия');
      const s = await h.page.evaluate(() => {
        const all = [...document.querySelectorAll('.esgrid .th')];
        const named = all.filter((t) => (t.getAttribute('aria-label') || '').trim().length > 4);
        return { all: all.length, named: named.length, sample: named[0]?.getAttribute('aria-label') ?? '' };
      });
      h.ok(s.all > 0, 'плитки не нарисовались');
      h.eq(s.named, s.all, 'плиток с доступным именем');
      h.ok(/\d{2}:\d{2}/.test(s.sample), `имя плитки без времени: ${s.sample}`);
    },
  },
  {
    name: 'кириллица: подписи без «заглушек» и падежей-ошибок',
    run: async (h) => {
      await h.go('/');
      await h.sleep(900);
      const text = await h.page.evaluate(() =>
        [document.body.innerText, document.querySelector('.menu')?.innerText ?? ''].join(' ').replace(/\s+/g, ' '),
      );
      h.ok(!/заглушк/i.test(text), 'в сборке осталось «фото — заглушки»');
      h.ok(!/1 мероприятий|2 мероприятий|3 мероприятий|4 мероприятий|31 мероприятий/i.test(text), 'падеж у числа мероприятий сломан');
    },
  },
];
