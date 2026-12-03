// Форма мероприятия: возврат на карту и настройки загрузки.

import { wideSpot, hitPin, card } from './helpers.mjs';
import { sleep } from '../../browser.mjs';

export default [
  {
    name: 'форма мероприятия: назад ведёт на карту',
    run: async (h) => {
      await h.go('/');
      /* создание мероприятия требует входа: эта проверка не про вход, входим заранее */
      await h.page.evaluate(() =>
        localStorage.setItem('ep.auth', JSON.stringify({ phone: '+7 916 245-08-31', name: 'Давид' })),
      );
      await h.page.reload({ waitUntil: 'domcontentloaded' });
      await h.waitFor(() => document.querySelectorAll('.lpin, .lstack').length > 0, 45000, 'пины');
      await sleep(900);
      const spot = await wideSpot(h.page, 40);
      await h.hold(spot.x, spot.y, 800);
      await h.waitFor(() => !!document.querySelector('.sheet'), 6000, 'лист создания');
      await h.click(h.page, '.sheet .solo');
      await h.waitFor(() => /\/new\//.test(location.pathname), 8000, 'форма мероприятия');
      await h.click(h.page, '.top .rb');
      /* карта после возврата поднимается не мгновенно: ждём пины, а не фиксированную паузу */
      await h.waitFor(() => document.querySelectorAll('.lpin, .lstack').length > 0, 30000, 'пины после возврата');
      const s = await h.page.evaluate(() => ({ path: location.pathname, pins: document.querySelectorAll('.lpin, .lstack').length }));
      h.ok(!/\/new\/|\/photographer\//.test(s.path), `назад увели не туда: ${s.path}`);
      h.ok(s.pins > 0, 'назад привёл не на карту: пинов нет');
    },
  },
  {
    name: 'форма мероприятия: свободная загрузка, лимит в мегабайтах, срок хранения',
    run: async (h) => {
      await h.go('/new/');
      await h.waitFor(() => !!document.querySelector('.acc'), 15000, 'список «Кто может загружать»');
      const s = await h.page.evaluate(() => {
        const on = (sel) => document.querySelector(sel)?.textContent?.trim() ?? '';
        return {
          rows: [...document.querySelectorAll('.acc .ar')].length,
          checked: on('.acc .ar[aria-checked="true"] .t'),
          limits: [...document.querySelectorAll('.alim .stp b')].map((b) => b.textContent?.trim() ?? ''),
          unit: document.querySelectorAll('.alim .segm').length,
          vis: on('.grp[aria-label="Кто видит мероприятие"] .segm button[aria-checked="true"]'),
          keep: on('.grp[aria-label="Хранение"] .keep .dwin'),
          forever: document.querySelector('.grp[aria-label="Хранение"] .forever')?.getAttribute('aria-pressed'),
          switches: document.querySelectorAll('.sw[aria-pressed]').length,
          down: on('.sw .tx b'),
        };
      });
      h.eq(s.rows, 4, 'вариантов «кто может загружать»');
      h.ok(/Свободная загрузка/.test(s.checked), `по умолчанию выбран не тот вариант: ${s.checked}`);
      h.eq(s.unit, 0, 'переключатель минут и мегабайт остался: лимит только по весу');
      h.eq(s.limits.join(' · '), '500 МБ · 25 МБ', 'лимиты по умолчанию');
      h.eq(s.vis, 'Только по ссылке', 'видимость мероприятия по умолчанию');
      h.eq(s.keep, '60 дней', 'срок хранения по умолчанию');
      h.eq(s.forever, 'false', 'бессрочно включено по умолчанию');
      h.eq(s.switches, 1, 'тумблеров осталось');
      h.ok(/Свободное скачивание/.test(s.down), `тумблер скачивания: ${s.down}`);

      /* плюс и минус считают дни и вес, подсказка называет предельный вес */
      await h.click(h.page, '[aria-label="Больше дней"]');
      await h.click(h.page, '[aria-label="Больше видео"]');
      await h.sleep(250);
      const st = await h.page.evaluate(() => ({
        keep: document.querySelector('.keep .dwin')?.textContent?.trim() ?? '',
        v: document.querySelectorAll('.alim .stp b')[0]?.textContent?.trim() ?? '',
        hint: document.querySelector('.alim .lhint')?.textContent?.trim() ?? '',
      }));
      h.eq(st.keep, '70 дней', 'шаг срока хранения');
      h.eq(st.v, '550 МБ', 'шаг веса видео');
      h.ok(/550 МБ/.test(st.hint), `подсказка про вес: ${st.hint}`);

      /* окно срока открывает колесо дней, «Готово» возвращает выбранное */
      await h.click(h.page, '.keep .dwin');
      await h.waitFor(() => !!document.querySelector('.ksheet .drum'), 4000, 'колесо срока');
      const wheel = await h.page.evaluate(() => ({
        items: document.querySelectorAll('.ksheet .drum button').length,
        cur: document.querySelector('.ksheet .drum button.on')?.textContent?.trim() ?? '',
        cta: document.querySelector('.ksheet .calbtns .cta')?.textContent?.trim() ?? '',
      }));
      h.ok(wheel.items >= 300, `в колесе мало дней: ${wheel.items}`);
      h.eq(wheel.cur, '70 дней', 'колесо встало на выбранный срок');
      h.eq(wheel.cta, 'Готово', 'кнопка колеса');
      await h.click(h.page, '.scrim');
      await h.sleep(350);

      /* «только приглашённые» раскрывает список вместо лимитов */
      await h.click(h.page, '.acc .ar', 1);
      await h.waitFor(() => !!document.querySelector('.alist'), 4000, 'список приглашённых');
      const inv = await h.page.evaluate(() => ({
        rows: [...document.querySelectorAll('.alist .lrow.p b')].map((b) => b.textContent?.trim() ?? ''),
        lim: !!document.querySelector('.alim'),
      }));
      h.eq(inv.rows.length, 3, 'строк в списке приглашённых');
      h.ok(!inv.lim, 'у приглашённых остались лимиты гостей');

      /* бессрочно — отдельной кнопкой; выбор доезжает до «Готово» */
      await h.click(h.page, '.grp[aria-label="Хранение"] .forever');
      await h.click(h.page, '.grp[aria-label="Кто видит мероприятие"] .segm button', 1);
      await h.sleep(250);
      await h.click(h.page, '.ufoot .cta');
      await h.waitFor(() => !!document.querySelector('.okc'), 10000, 'экран «Готово»');
      const made = await h.page.evaluate(() => document.querySelector('.nv .done')?.innerText ?? '');
      h.ok(/бессрочно/.test(made), `бессрочно не доехало до «Готово»: ${made}`);
      h.ok(/на карте города/.test(made), `видимость не доехала до «Готово»: ${made}`);
      h.ok(/Только приглашённые/.test(made), `кто загружает не доехал до «Готово»: ${made}`);
      const saved = await h.page.evaluate(() => localStorage.getItem('ep.created') ?? '');
      h.ok(/"onMap":true/.test(saved), `мероприятие сохранено без карты: ${saved}`);
      h.ok(/"access":"invited"/.test(saved), `в мероприятии не записан доступ: ${saved}`);
    },
  },
];
