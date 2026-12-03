// Страницы мероприятия: содержание, создание без оплаты и цена.

import { clearGuest, signIn } from './helpers.mjs';

export default [
  {
    name: 'мероприятие: содержание ведёт к секции на том же экране',
    run: async (h) => {
      await h.go('/e/7kd2qf9xm/');
      await h.waitFor(() => document.querySelectorAll('.eidx a').length > 0, 15000, 'содержание мероприятия');
      const s = await h.page.evaluate(() => ({
        rows: document.querySelectorAll('.eidx a').length,
        secs: document.querySelectorAll('.eve-sec').length,
        chips: document.querySelectorAll('.chip2').length,
        tabs: document.querySelectorAll('.tab').length,
        cover: !!document.querySelector('.cover'),
        first: document.querySelector('.eidx a')?.innerText.replace(/\s+/g, ' ').trim() ?? '',
      }));
      h.ok(s.rows >= 6, `моментов в содержании: ${s.rows}`);
      h.eq(s.rows, s.secs, 'секций в галерее столько же, сколько строк содержания');
      h.eq(s.chips, 0, 'чипсы периодов вернулись');
      h.eq(s.tabs, 0, 'вкладки вернулись');
      h.ok(!s.cover, 'обложка вернулась');
      h.ok(/кадр/.test(s.first), `строка содержания без счёта: «${s.first}»`);
      /* переход прокручивает тот же экран: ни лайтбокса, ни нового адреса.
         Едем плавно, поэтому ждём конца прокрутки, а не фиксированную паузу. */
      /* Записываем прокрутку по кадрам: телепорт даёт один скачок, плавный ход — цепочку */
      await h.page.evaluate(() => {
        const list = document.querySelector('.elist');
        window.__sc = [];
        const t0 = performance.now();
        const tick = () => {
          window.__sc.push([Math.round(performance.now() - t0), Math.round(list?.scrollTop ?? 0)]);
          window.__raf = requestAnimationFrame(tick);
        };
        tick();
      });
      await h.click(h.page, '.eidx a', 2);
      await h.page.evaluate(
        () =>
          new Promise((done) => {
            const list = document.querySelector('.elist');
            let last = -1;
            let calm = 0;
            const t0 = performance.now();
            const tick = () => {
              const now = Math.round(list?.scrollTop ?? 0);
              calm = now === last ? calm + 1 : 0;
              last = now;
              if (calm >= 3 || performance.now() - t0 > 3000) done(null);
              else requestAnimationFrame(tick);
            };
            tick();
          }),
      );
      const jump = await h.page.evaluate(() => {
        const list = document.querySelector('.elist');
        const head = document.querySelectorAll('.eve-sec .esh')[2];
        return {
          scroll: Math.round(list?.scrollTop ?? 0),
          head: Math.round((head?.getBoundingClientRect().top ?? 0) - (list?.getBoundingClientRect().top ?? 0)),
          tiles: head?.closest('.eve-sec')?.querySelectorAll('.th').length ?? 0,
          path: location.pathname,
          lightbox: !!document.querySelector('.lb'),
        };
      });
      const frames = await h.page.evaluate(() => {
        cancelAnimationFrame(window.__raf);
        return window.__sc;
      });
      const vals = [...new Set(frames.map((f) => f[1]))];
      const last = vals[vals.length - 1] ?? 0;
      const move = frames.find((f) => f[1] > 0);
      const done = frames.find((f) => f[1] >= last - 2);
      const span = move && done ? done[0] - move[0] : 0;
      h.ok(vals.length >= 4, `переход телепортирует: кадров прокрутки ${vals.length}`);
      h.ok(span >= 120, `прокрутка заняла ${span} мс — это телепорт`);
      h.ok(jump.scroll > 400, `экран не прокрутился к секции: ${jump.scroll}`);
      h.ok(Math.abs(jump.head) <= 1, `заголовок секции не встал к верху списка: ${jump.head} px`);
      h.ok(jump.tiles > 0, 'в секции нет кадров');
      h.ok(!jump.lightbox, 'переход открыл лайтбокс');
      h.eq(jump.path, `${h.prefix}/e/7kd2qf9xm/`, 'переход сменил адрес мероприятия');
    },
  },
  {
    name: 'создание: демо-мероприятие создаётся без оплаты',
    run: async (h) => {
      await h.go('/new');
      await h.waitFor(() => document.querySelectorAll('.cta').length > 0, 15000, 'шаг 1');
      await h.click(h.page, '.cta');
      await h.waitFor(() => !!document.querySelector('.okc'), 10000, 'экран «Готово»');
      const s = await h.page.evaluate(() => ({
        text: document.body.innerText.replace(/\s+/g, ' '),
        created: localStorage.getItem('ep.created'),
      }));
      h.ok(!!s.created, 'в localStorage нет созданного мероприятия');
      h.ok(!/Оплатить|оплат|₽/.test(s.text), `на экране создания снова деньги: ${s.text.slice(0, 160)}`);
      h.ok(/храним 60 дней/.test(s.text), `выбранное хранение не доехало до «Готово»: ${s.text.slice(0, 160)}`);
    },
  },
  {
    name: 'деньги: цена есть у гостя и в кабинете, но не в форме и на карте',
    run: async (h) => {
      /* платная ветка: цена кадра живёт на экране мероприятия, деньги месяца — в кабинете.
         Форма создания и карта по-прежнему не продают ничего. */
      for (const p of ['/', '/new/', '/u/']) {
        await h.go(p);
        await h.waitFor(
          () => document.body.innerText.replace(/\s+/g, ' ').length > 120,
          20000,
          `текст ${p}`,
        );
        await h.sleep(400);
        const t = await h.page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
        h.ok(!/₽/.test(t), `${p}: цена в рублях — «${(t.match(/.{0,40}₽.{0,40}/) ?? [''])[0]}»`);
        h.ok(
          !/оплат|платёж|подписк/i.test(t),
          `${p}: оплата — «${(t.match(/.{0,40}(оплат|платёж|подписк).{0,40}/i) ?? [''])[0]}»`,
        );
      }
      /* у гостя цена не висит на экране: она в счёте, который открывается кнопкой */
      await h.go('/e/7kd2qf9xm/');
      await h.waitFor(() => !!document.querySelector('.estats'), 20000, 'шапка мероприятия');
      const ev = await h.page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
      h.ok(!/К оплате/.test(ev), 'счёт открыт до нажатия');
      await h.click(h.page, '.estats .dl');
      await h.waitFor(() => !!document.querySelector('.sheet .cta'), 8000, 'счёт');
      const bill = await h.page.evaluate(() => document.querySelector('.sheet')?.innerText ?? '');
      h.ok(/₽/.test(bill), `в счёте нет цены: ${bill.replace(/\s+/g, ' ').slice(0, 120)}`);
      h.ok(/К оплате/.test(bill), 'в счёте нет строки «К оплате»');
    },
  },
];
