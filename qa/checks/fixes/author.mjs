// Автор кадра: строка «кто снимал» над моментами и галочка подписи в очереди загрузки.
// Числа берём из макета 15/16: чипс «Гости» и список авторов считают одни и те же кадры.

import { clearGuest } from './helpers.mjs';

export default [
  {
    name: 'автор: чипсы режут кадры, список считает те же числа',
    run: async (h) => {
      await h.go('/e/jazz-sol/');
      await h.waitFor(() => document.querySelectorAll('.esgrid .th').length > 3, 15000, 'кадры мероприятия');
      const chips = await h.page.$$eval('.ewho .c', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
      h.eq(chips.length, 3, `чипсов автора: ${chips.join(' | ')}`);
      h.ok(/^Все$/.test(chips[0]), `первый чипс не «Все»: «${chips[0]}»`);
      /* по умолчанию чипс называет роль, а не человека: имя стояло в нём всегда,
         и «Все» с именем фотографа читалось как заранее выбранный автор */
      h.ok(/^(Фотограф|Фотографы)\s*▼?$/.test(chips[1]), `второй чипс не называет роль: «${chips[1]}»`);
      h.ok(/^Гости · \d+$/.test(chips[2]), `третий чипс без числа: «${chips[2]}»`);

      const all = await h.page.evaluate(() => ({
        stat: Number((document.querySelector('.estats b')?.textContent ?? '').match(/(\d+)/)?.[1] ?? -1),
        tiles: document.querySelectorAll('.esgrid .th').length,
      }));
      h.ok(all.stat > 40, `кадров в шапке: ${all.stat}`);

      /* список «Кто снимал» открывается вторым чипсом и считает те же кадры */
      await h.click(h.page, '.ewho .c', 1);
      await h.waitFor(() => !!document.querySelector('.wpop'), 5000, 'список «Кто снимал»');
      const pop = await h.page.$$eval('.wpop button', (els) =>
        els.map((e) => ({
          text: e.textContent.replace(/\s+/g, ' ').trim(),
          n: Number((e.querySelector('.n')?.textContent ?? '').match(/(\d+)/)?.[1] ?? -1),
        })),
      );
      const total = pop.find((r) => /Все кадры/.test(r.text));
      const guestsRow = pop.find((r) => /^Гости/.test(r.text));
      const authors = pop.filter((r) => !/Все кадры|^Гости/.test(r.text));
      h.eq(total?.n, all.stat, '«Все кадры» против счётчика в шапке');
      h.ok(authors.length >= 1, 'в списке нет ни одного автора по имени');
      /* один кадр — ровно одна группа: авторы и гости вместе дают все кадры */
      const sum = authors.reduce((a, r) => a + r.n, 0) + (guestsRow?.n ?? 0);
      h.eq(sum, total?.n, 'авторы и гости вместе против «Все кадры»');

      /* фильтр на авторе: чипс темнеет, счётчик и сетка показывают его кадры */
      const pro = authors[0];
      await h.click(h.page, '.wpop button', 1);
      await h.sleep(250);
      const s = await h.page.evaluate(() => ({
        pop: !!document.querySelector('.wpop'),
        on: document.querySelector('.ewho .c.on')?.textContent.replace(/\s+/g, ' ').trim() ?? '',
        stat: Number((document.querySelector('.estats b')?.textContent ?? '').match(/(\d+)/)?.[1] ?? -1),
        text: document.querySelector('.estats')?.textContent.replace(/\s+/g, ' ').trim() ?? '',
        sum: [...document.querySelectorAll('.eidx i')].reduce(
          (a, el) => a + Number((el.textContent.match(/(\d+) кадр/) ?? [])[1] ?? 0),
          0,
        ),
      }));
      h.ok(!s.pop, 'список остался открытым после выбора автора');
      h.ok(/Фотограф: /.test(s.on), `выбранный автор не в чипсе: «${s.on}»`);
      h.eq(s.stat, pro.n, 'счётчик в шапке против числа кадров автора');
      h.ok(/всего \d+/.test(s.text), `в фильтре нет «всего»: «${s.text}»`);
      h.eq(s.sum, s.stat, 'сумма моментов в фильтре против счётчика');

      /* гости: только кадры без подписи */
      await h.click(h.page, '.ewho .c', 2);
      await h.sleep(250);
      const g = await h.page.evaluate(() => ({
        on: document.querySelector('.ewho .c.on')?.textContent.replace(/\s+/g, ' ').trim() ?? '',
        stat: Number((document.querySelector('.estats b')?.textContent ?? '').match(/(\d+)/)?.[1] ?? -1),
      }));
      h.ok(/^Гости/.test(g.on), `чипс гостей не выбран: «${g.on}»`);
      h.eq(g.stat, guestsRow?.n, 'кадров гостей против числа в списке');

      /* «Все» возвращает мероприятие целиком */
      await h.click(h.page, '.ewho .c', 0);
      await h.sleep(250);
      h.eq(
        await h.page.evaluate(
          () => Number((document.querySelector('.estats b')?.textContent ?? '').match(/(\d+)/)?.[1] ?? -1),
        ),
        all.stat,
        '«Все» не вернуло все кадры',
      );
    },
  },
  {
    name: 'подпись: имя под кадром в сетке и в большом формате',
    run: async (h) => {
      await h.go('/e/jazz-sol/');
      await h.waitFor(() => document.querySelectorAll('.esgrid .th').length > 3, 15000, 'кадры мероприятия');
      const tile = await h.page.evaluate(() => {
        const els = [...document.querySelectorAll('.esgrid .th .au span')];
        const box = els[0]?.getBoundingClientRect();
        const th = els[0]?.closest('.th')?.getBoundingClientRect();
        const st = els[0] ? getComputedStyle(els[0]) : null;
        return {
          n: els.length,
          text: els[0]?.textContent ?? '',
          center: box && th ? Math.abs(box.left + box.width / 2 - (th.left + th.width / 2)) : -1,
          bg: st?.backgroundColor ?? '',
          size: st ? parseFloat(st.fontSize) : -1,
        };
      });
      h.ok(tile.n > 3, `подписей в сетке: ${tile.n}`);
      h.ok(tile.center >= 0 && tile.center < 4, `подпись не по центру кадра: сдвиг ${tile.center}`);
      h.ok(/rgba\(18, 16, 13, 0\.32\)/.test(tile.bg), `подложка не 32 %: ${tile.bg}`);
      h.ok(tile.size > 0 && tile.size <= 9, `кегль подписи ${tile.size} px`);

      /* неподписанный кадр гостя — «Гость», подписанный — имя */
      const texts = await h.page.$$eval('.esgrid .th .au span', (els) => [
        ...new Set(els.map((e) => e.textContent)),
      ]);
      h.ok(texts.includes('Анна Смирнова'), `нет подписи фотографа: ${texts.join(', ')}`);
      h.ok(texts.includes('Гость'), `нет «Гость» у неподписанного кадра: ${texts.join(', ')}`);

      /* большой формат: имя под кадром, время и размер — второй строкой */
      await h.click(h.page, '.esgrid .th', 0);
      await h.waitFor(() => !!document.querySelector('.lb'), 6000, 'лайтбокс');
      const lb = await h.page.evaluate(() => ({
        name: document.querySelector('.lb .meta .t')?.textContent.trim() ?? '',
        sub: document.querySelector('.lb .meta .s')?.textContent.replace(/\s+/g, ' ').trim() ?? '',
        center: getComputedStyle(document.querySelector('.lb .meta')).textAlign,
      }));
      h.ok(/^[А-ЯЁ][а-яё]+ [А-ЯЁ][а-яё]+$/.test(lb.name), `в большом формате нет имени: «${lb.name}»`);
      h.ok(/\d{2}:\d{2} · \d+ из \d+/.test(lb.sub), `вторая строка подписи: «${lb.sub}»`);
      h.eq(lb.center, 'center', 'подпись в большом формате');
    },
  },
  {
    name: 'подпись: галочка в очереди, анониму — лист входа',
    run: async (h) => {
      await h.go('/u/?e=jazz-sol');
      await clearGuest(h);
      await h.go('/u/?e=jazz-sol');
      await h.waitFor(() => !!document.querySelector('.drop .pick'), 15000, 'экран загрузки');
      await h.page.locator('input[type=file]').setInputFiles(['public/img/p1.jpg']);
      await h.waitFor(() => !!document.querySelector('.pickline .go'), 8000, 'очередь файлов');
      const box = await h.page.evaluate(() => {
        const l = document.querySelector('.aul');
        const r = l?.getBoundingClientRect();
        return {
          there: !!l,
          text: l?.textContent.replace(/\s+/g, ' ').trim() ?? '',
          checked: l?.querySelector('input')?.checked ?? null,
          w: r?.width ?? 0,
          side: r ? Math.round(r.left) : -1,
        };
      });
      h.ok(box.there, 'галочки «Показать моё авторство» нет в очереди');
      h.ok(/Показать моё авторство/.test(box.text), `подпись галочки: «${box.text}»`);
      h.ok(/добавим подпись к фотографии/.test(box.text), `нет подсказки: «${box.text}»`);
      h.eq(box.checked, false, 'галочка включена по умолчанию');
      h.ok(box.w > 280, `галочка растянута на ${box.w} px`);

      /* анониму подписывать нечем: тап открывает вход, галочка сама не встаёт */
      await h.click(h.page, '.aul .aub');
      await h.waitFor(() => !!document.querySelector('.sheet'), 5000, 'лист входа');
      h.eq(
        await h.page.evaluate(() => document.querySelector('.aul input')?.checked ?? null),
        false,
        'галочка встала без входа',
      );
      /* лист снизу закрывается затемнением: Esc ему не назначен */
      await h.click(h.page, '.scrim');
      await h.sleep(400);
      h.ok(!(await h.page.$('.sheet')), 'затемнение не закрыло лист входа');
      await clearGuest(h);
    },
  },
];
