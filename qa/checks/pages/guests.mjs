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
];
