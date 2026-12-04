// Гости: вкладки списка.

import { clearGuest, signIn } from './helpers.mjs';

export default [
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
  {
    name: 'гость: строка открывает его кадры сеткой, без подписи и без счётчика в шапке',
    run: async (h) => {
      await h.go('/e/7kd2qf9xm/guests/');
      await h.waitFor(() => document.querySelectorAll('.grow').length > 0, 15000, 'список гостей');
      /* счётчика в шапке нет: число живёт во вкладке «Все» */
      h.eq(await h.page.$$eval('.ghead .gcnt', (els) => els.length), 0, 'счётчик в шапке гостей вернулся');
      const row = await h.page.$eval('.grow', (el) => ({
        title: el.querySelector('.gt b')?.textContent?.trim() ?? '',
        n: el.querySelector('.gt i')?.textContent?.trim() ?? '',
      }));
      await h.click(h.page, '.grow', 0);
      await h.waitFor(() => !!document.querySelector('.gsheet'), 6000, 'лист кадров гостя');
      await h.sleep(400);
      const sheet = await h.page.evaluate((title) => ({
        title: document.querySelector('.gsheet .rh .nm b')?.textContent?.trim() ?? '',
        meta: document.querySelector('.gsheet .rh .mt')?.textContent?.trim() ?? '',
        shots: document.querySelectorAll('.gsheet .grid .gt').length,
        hint: document.querySelectorAll('.ghint').length,
        caption: document.querySelectorAll('.gst, .gshots').length,
      }), row.title);
      h.eq(sheet.title, row.title, 'в листе не тот гость');
      /* число кадров в листе — то же, что в строке: «5 кадров» и пять плиток */
      const n = Number(row.n.match(/(\d+)\s*кадр/)?.[1] ?? -1);
      h.eq(sheet.shots, n, 'в листе не столько кадров, сколько обещала строка');
      h.eq(sheet.hint, 0, 'подпись «все кадры гостя — в ленте» вернулась');
      h.eq(sheet.caption, 0, 'вернулась старая вёрстка листа с подписью');
      h.ok(sheet.meta.includes('кадр'), `в листе нет времени и числа кадров: «${sheet.meta}»`);
    },
  },
];
