// Форма мероприятия: дата и время листом «Когда».

import { wideSpot, hitPin, card } from './helpers.mjs';
import { sleep } from '../../browser.mjs';

export default [
  {
    name: 'форма мероприятия: дата и время — листом «Когда», как на карте',
    run: async (h) => {
      await h.go('/new/');
      await h.waitFor(() => !!document.querySelector('.nv .when'), 15000, 'строка «Когда»');
      const row = await h.page.evaluate(() => document.querySelector('.nv .when')?.innerText ?? '');
      h.ok(/12 июля/.test(row), `в строке нет даты: ${row}`);
      h.ok(/19:00–02:00/.test(row), `в строке нет времени: ${row}`);

      await h.click(h.page, '.nv .when');
      await h.waitFor(() => !!document.querySelector('.calwrap'), 6000, 'лист «Когда»');
      const mono = await h.page.evaluate(() => ({
        month: document.querySelector('.calmon b')?.textContent ?? '',
        days: document.querySelectorAll('.calgrid button:not(:disabled)').length,
        cta: document.querySelector('.calbtns .cta')?.textContent ?? '',
      }));
      h.ok(/июль 2026/.test(mono.month), `месяц в листе: ${mono.month}`);
      h.eq(mono.days, 31, 'дней в июле');
      h.ok(/7 ч/.test(mono.cta), `сколько длится в кнопке: ${mono.cta}`);

      /* день один, час конца — колесом: 15 июля, 22:00 */
      const idx = await h.page.evaluate(() =>
        [...document.querySelectorAll('.calgrid button')].findIndex((b) => b.textContent === '15'),
      );
      h.ok(idx >= 0, 'нет дня 15 в сетке');
      await h.click(h.page, '.calgrid button', idx);
      /* колесо правит выбранное поле: сперва переводим его на конец */
      await h.click(h.page, '.calpick .calval', 1);
      await h.waitFor(() => !!document.querySelector('.drum[aria-label="час конца"]'), 4000, 'колесо конца');
      await h.click(h.page, '.drum[aria-label="час конца"] button', 22);
      await sleep(250);
      const pick = await h.page.evaluate(() => ({
        from: document.querySelectorAll('.calval b')[0]?.textContent ?? '',
        to: document.querySelectorAll('.calval b')[1]?.textContent ?? '',
        cta: document.querySelector('.calbtns .cta')?.textContent ?? '',
      }));
      h.eq(pick.from, '19:00', 'начало отдало не 19:00');
      h.eq(pick.to, '22:00', 'колесо конца не отдало 22:00');
      h.ok(/3 ч/.test(pick.cta), `длительность не пересчиталась: ${pick.cta}`);

      await h.click(h.page, '.calbtns .cta');
      await h.waitFor(() => !document.querySelector('.calwrap'), 6000, 'лист закрылся');
      const after = await h.page.evaluate(() => document.querySelector('.nv .when')?.innerText ?? '');
      h.ok(/15 июля/.test(after) && /19:00–22:00/.test(after), `выбор не вернулся в форму: ${after}`);

      await h.click(h.page, '.ufoot .cta');
      await h.waitFor(() => !!document.querySelector('.sheet .okc'), 10000, 'лист с QR');
      const done = await h.page.evaluate(() => document.querySelector('.sheet .done')?.innerText ?? '');
      h.ok(/15 июля/.test(done), `в созданном мероприятии другой день: ${done}`);
      h.ok(/19:00–22:00/.test(done), `в созданном мероприятии другое время: ${done}`);
    },
  },
];
