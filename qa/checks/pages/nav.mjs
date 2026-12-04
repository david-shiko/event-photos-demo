// Мероприятие: адрес ведёт на карту, «‹» и история уводят с мероприятия.

import { clearGuest, signIn } from './helpers.mjs';

export default [
  {
    name: 'мероприятие: адрес ведёт на карту, счётчик — в список гостей',
    run: async (h) => {
      await h.go('/e/7kd2qf9xm/');
      await h.waitFor(() => !!document.querySelector('.evenue'), 15000, 'адрес мероприятия');
      const venue = await h.page.$eval('.evenue', (el) => el.getAttribute('href') ?? '');
      h.ok(venue.includes('pin=7kd2qf9xm'), `адрес ведёт не на пин мероприятия: «${venue}»`);
      const count = (await h.page.$eval('.plink', (el) => el.textContent ?? '')).trim();
      /* уходили с карты через строку списка: вернувшись по адресу мероприятия, список
         не должен накрыть пин, к которому ведёт ссылка */
      await h.page.evaluate(() => sessionStorage.setItem('ep:map-list', '1'));
      await h.click(h.page, '.evenue');
      await h.sleep(700);
      h.ok(h.page.url().includes('pin=7kd2qf9xm'), 'адрес мероприятия не открыл карту на этом мероприятии');
      /* и карта правда встаёт на пин: карточка мероприятия раскрыта, список её не накрывает */
      await h.waitFor(() => !!document.querySelector('.pincard'), 25000, 'карточка пина с адреса мероприятия');
      const card = await h.page.evaluate(() => ({
        title: document.querySelector('.pincard')?.textContent ?? '',
        list: !!document.querySelector('.mlist, .msheet'),
      }));
      h.ok(card.title.includes('Свадьба Ани'), `на пине не то мероприятие: «${card.title.slice(0, 40)}»`);
      h.ok(!card.list, 'список карты накрыл пин, к которому вели по адресу');
      const kept = await h.page.evaluate(() => sessionStorage.getItem('ep:map-list'));
      h.ok(!kept, 'метка «вернуться в список» пережила приход по адресу мероприятия');
      await h.go('/e/7kd2qf9xm/');
      await h.waitFor(() => !!document.querySelector('.plink'), 15000, 'счётчик людей');
      await h.click(h.page, '.plink');
      await h.waitFor(() => document.querySelectorAll('.grow').length > 0, 8000, 'список гостей');
      /* счётчика в шапке нет: число показывает вкладка «Все», одна на весь экран */
      const tab = (await h.page.$eval('.gtabs button i', (el) => el.textContent ?? '')).trim();
      /* в мероприятии счётчик пишет «24 человека», вкладка — число */
      h.eq(tab, count.replace(/[^\d]/g, ''), 'вкладка «Все» считает не то, что счётчик мероприятия');
      h.eq(await h.page.$$eval('.ghead .gcnt', (els) => els.length), 0, 'счётчик в шапке гостей вернулся');
      const named = await h.page.evaluate(() => document.querySelectorAll('.grow:not(.anon)').length);
      h.ok(named > 0, 'в списке гостей никто не представился');
    },
  },
  {
    name: 'мероприятие: «‹» и история уводят с мероприятия, а не листают секции',
    run: async (h) => {
      /* мероприятие открываем из списка на карте: иначе «назад» некуда возвращаться */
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
        await h.waitFor(() => !!document.querySelector('.eidx a'), 8000, 'содержание мероприятия');
      };

      /* ушли в секции — «‹» всё равно выводит с мероприятия: переход не добавляет шаг истории */
      await known();
      await h.click(h.page, '.eidx a', 4);
      await h.sleep(500);
      await h.click(h.page, '.ehead .rb');
      await h.sleep(900);
      const byButton = await h.page.evaluate(() => location.pathname);
      h.eq(byButton, `${h.prefix}/`, 'кнопка «‹» осталась на мероприятии после перехода к секции');

      /* то же с системной «назад»: она уводит с мероприятия, а не пролистывает секции */
      await known();
      await h.click(h.page, '.eidx a', 3);
      await h.sleep(500);
      await h.page.goBack();
      await h.sleep(900);
      const byHistory = await h.page.evaluate(() => location.pathname);
      h.eq(byHistory, `${h.prefix}/`, 'системная «назад» пролистала секции вместо ухода с мероприятия');
    },
  },
];
