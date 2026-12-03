// Страница мероприятия: 404, черновик, шапка, моменты, выбор кадров и загрузка.

import { clearGuest } from './helpers.mjs';

export default [
  {
    name: '404: по-русски и с выходом',
    run: async (h) => {
      await h.go('/e/does-not-exist/');
      await h.sleep(600);
      /* страница законно отдаёт код 404 — запись об этом в консоли не дефект */
      h.errors.length = 0;
      const s = await h.page.evaluate(() => ({
        text: document.body.innerText,
        links: [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')),
      }));
      h.ok(/не найден/i.test(s.text), `нет русского «не найден»: ${s.text.slice(0, 80)}`);
      h.ok(!/\bnot found\b/i.test(s.text), 'осталось английское «not found»');
      h.ok(s.links.length >= 2, `выходов со страницы: ${s.links.length}`);
      h.ok(s.links.includes(`${h.prefix}/`), 'нет ссылки на карту');
    },
  },
  {
    name: 'черновик: пустое мероприятие не рисует сетку',
    run: async (h) => {
      await h.go('/e/ny-tochki/');
      await h.sleep(700);
      const s = await h.page.evaluate(() => ({
        tiles: document.querySelectorAll('.th').length,
        rows: document.querySelectorAll('.eidx a').length,
        text: document.body.innerText.replace(/\s+/g, ' '),
      }));
      h.eq(s.tiles, 0, 'кадров в черновике');
      h.eq(s.rows, 0, 'моментов в черновике');
      h.ok(/ещё в обработке/i.test(s.text), `нет честного «ещё в обработке»: ${s.text.slice(0, 90)}`);
      h.ok(!/168|96/.test(s.text), 'в черновике остались числа из воздуха');
      /* ссылка и QR отдаются с первого дня: печатать карточки можно до съёмки */
      const share = await h.page.evaluate(() => ({
        link: document.querySelector('.prel span')?.textContent ?? '',
        qr: !!document.querySelector('.preq img'),
        steps: document.querySelectorAll('.steps3').length,
        head: document.querySelector('.ph3')?.textContent ?? '',
      }));
      h.ok(share.link.includes('/s/'), `в черновике нет ссылки: «${share.link}»`);
      h.ok(share.qr, 'в черновике нет QR');
      h.eq(share.steps, 0, 'в черновике остались шаги «как это работает»');
      h.eq(share.head.trim(), 'Фотографии. Ещё в обработке.', 'заголовок черновика');
    },
  },
  {
    name: 'мероприятие: шапка держит загрузку, внизу ничего не висит',
    run: async (h) => {
      await h.go('/e/7kd2qf9xm/');
      await h.waitFor(() => document.querySelectorAll('.eidx a').length > 0, 15000, 'содержание мероприятия');
      const s = await h.page.evaluate(() => {
        const up = document.querySelector('.ehead .up');
        const box = up?.getBoundingClientRect();
        return {
          up: (up?.textContent ?? '').replace(/\s+/g, ' ').trim(),
          href: up?.getAttribute('href') ?? '',
          top: box?.y ?? -1,
          tall: box?.height ?? 0,
          foot: !!document.querySelector('.foot'),
          select: [...document.querySelectorAll('button')].some((b) => b.textContent?.trim() === 'Выбрать'),
        };
      });
      h.ok(/Загрузить/.test(s.up), `в шапке не «Загрузить»: «${s.up}»`);
      h.ok(/\/u\/\?e=7kd2qf9xm$/.test(s.href), `загрузка ведёт не туда: ${s.href}`);
      h.ok(s.top >= 0 && s.top < 70, `загрузка не вверху экрана: y=${s.top.toFixed(0)}`);
      h.ok(s.tall >= 44, `кнопка загрузки ${s.tall.toFixed(0)} px, ждали ≥44`);
      h.ok(!s.foot, 'внизу снова висит панель');
      h.ok(!s.select, 'кнопка «Выбрать» вернулась');
      /* доскроллили до конца: под последней секцией нет ни текста, ни «итога» */
      const end = await h.page.evaluate(async () => {
        const list = document.querySelector('.elist');
        list.scrollTop = list.scrollHeight;
        await new Promise((r) => requestAnimationFrame(r));
        await new Promise((r) => requestAnimationFrame(r));
        return {
          eend: !!document.querySelector('.eend'),
          tail: (list.innerText ?? '').includes('этого мероприятия'),
          lastIsSection: !!document.querySelector('.eve-sec:last-of-type'),
        };
      });
      h.ok(!end.eend, 'под последней секцией снова блок с итогом');
      h.ok(!end.tail, 'в конце списка висит «кадров этого мероприятия»');
      h.ok(end.lastIsSection, 'последняя секция пропала');
    },
  },
  {
    name: 'моменты: сумма равна счётчику, вкладок нет',
    run: async (h) => {
      await h.go('/e/7kd2qf9xm/');
      await h.waitFor(() => document.querySelectorAll('.eidx a').length > 0, 15000, 'содержание мероприятия');
      const s = await h.page.evaluate(() => {
        const sum = [...document.querySelectorAll('.eidx i')].reduce(
          (a, el) => a + Number((el.textContent.match(/(\d+) кадр/) ?? [])[1] ?? 0),
          0,
        );
        const all = Number((document.querySelector('.estats b')?.textContent ?? '').match(/(\d+)/)?.[1] ?? -1);
        return { sum, all, tabs: document.querySelectorAll('.tab').length };
      });
      h.eq(s.sum, s.all, 'сумма моментов против счётчика в шапке');
      h.eq(s.tabs, 0, 'вкладки источника вернулись');
    },
  },
  {
    name: 'выбор кадров: длинное нажатие вместо кнопки',
    run: async (h) => {
      await h.go('/e/7kd2qf9xm/');
      await h.waitFor(() => document.querySelectorAll('.esgrid .th').length > 3, 15000, 'кадры мероприятия');
      /* Экран мероприятия стал выше на строку авторов: первый ряд кадров уезжает под нижнюю
         панель выбора. Прокручиваем к кадрам, иначе второй тап попадает в панель. */
      await h.page.evaluate(() => {
        const list = document.querySelector('.elist');
        const grid = document.querySelector('.esgrid');
        if (!list || !grid) return;
        list.scrollTop += grid.getBoundingClientRect().top - list.getBoundingClientRect().top - 10;
      });
      await h.sleep(300);
      const at = async (i) => {
        const b = await h.boxOf(h.page, '.esgrid .th', i);
        return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
      };
      const first = await at(0);
      await h.page.mouse.move(first.x, first.y);
      await h.page.mouse.down();
      await h.sleep(700);
      await h.page.mouse.up();
      await h.sleep(350);
      const s = await h.page.evaluate(() => ({
        selbar: !!document.querySelector('.selbar'),
        lb: !!document.querySelector('.lb'),
        picked: document.querySelectorAll('.th.picked').length,
        text: document.querySelector('.selbar')?.innerText.replace(/\s+/g, ' ').trim() ?? '',
      }));
      h.ok(!s.lb, 'длинное нажатие открыло лайтбокс вместо выбора');
      h.ok(s.selbar, 'панель выбора не появилась');
      h.eq(s.picked, 1, 'выбранных кадров после удержания');
      h.ok(/1 выбрано/.test(s.text), `в панели нет счёта: «${s.text}»`);

      const second = await at(1);
      await h.page.mouse.click(second.x, second.y);
      await h.sleep(250);
      h.eq(await h.page.$$eval('.th.picked', (els) => els.length), 2, 'кадров после обычного тапа');
      h.ok(!(await h.page.$('.lb')), 'обычный тап в режиме выбора открыл лайтбокс');

      await h.click(h.page, '.selbar .ghost2');
      await h.sleep(300);
      h.ok(!(await h.page.$('.selbar')), '«Готово» не закрыло выбор');
      h.eq(await h.page.$$eval('.th.picked', (els) => els.length), 0, 'выбор не сбросился');
    },
  },
  {
    name: 'загрузка: назад возвращает в своё мероприятие, кадры гостя видны',
    run: async (h) => {
      await h.go('/e/jazz-sol/');
      await clearGuest(h);
      await h.go('/e/jazz-sol/');
      await h.waitFor(() => !!document.querySelector('.ehead .up'), 15000, 'кнопка «Загрузить»');
      h.ok(!(await h.page.$('.efoot')), 'внизу мероприятия остался подвал с «найти себя»');

      /* загрузка принадлежит мероприятию, из которого открыта, а не записанному в код */
      await h.click(h.page, '.ehead .up');
      await h.waitFor(() => !!document.querySelector('.drop .pick'), 15000, 'экран загрузки');
      const act = await h.page.$eval('.top .act', (el) => (el.textContent ?? '').trim()).catch(() => '');
      h.ok(/Джаз/.test(act), `в шапке загрузки не то мероприятие: «${act}»`);
      await h.click(h.page, '.top .rb');
      await h.sleep(800);
      h.eq(
        await h.page.evaluate(() => location.pathname),
        `${h.prefix}/e/jazz-sol/`,
        'назад из загрузки вернул не в своё мероприятие',
      );

      await h.click(h.page, '.ehead .up');
      await h.waitFor(() => !!document.querySelector('.drop .pick'), 15000, 'экран загрузки');
      /* настоящий выбор файла: системное окно, а не подставные имена */
      await h.page.locator('input[type=file]').setInputFiles(['public/img/p1.jpg']);
      await h.waitFor(() => !!document.querySelector('.pickline .go'), 8000, 'кнопка «Загрузить»');
      await h.click(h.page, '.pickline .go');
      await h.waitFor(() => /Спасибо/.test(document.body.innerText), 30000, 'загрузка гостя');

      await h.click(h.page, '.top .rb');
      await h.waitFor(
        () => [...document.querySelectorAll('.eidx b, .esh b')].some((b) => /Ваши кадры/.test(b.textContent ?? '')),
        15000,
        'момент «Ваши кадры»',
      );
      h.ok(!(await h.page.$('.efoot')), 'после загрузки внизу мероприятия появился подвал');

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
      await clearGuest(h);
    },
  },
];
