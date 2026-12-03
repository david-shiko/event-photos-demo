// Проверки облака: три диска, лимит и расход у каждого свои, подключение, выбор диска в мероприятии.
const reset = async (h) => {
  await h.page.evaluate(() => localStorage.removeItem('ep.disks'));
  await h.page.reload({ waitUntil: 'domcontentloaded' });
  await h.sleep(500);
};

export default [
  {
    name: 'облако: три диска, у каждого свой расход и свой лимит',
    run: async (h) => {
      await h.go('/disk/');
      await h.waitFor(() => !!document.querySelector('.dk .prov'), 15000, 'экран «Облако»');
      await reset(h);

      const s = await h.page.evaluate(() => {
        const t = (sel) => document.querySelector(sel)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
        const cards = [...document.querySelectorAll('.dk .prov')];
        const centre = [...document.querySelectorAll('.dwin')].map((el) => {
          const b = el.getBoundingClientRect();
          const r = document.createRange();
          r.selectNodeContents(el);
          const x = r.getBoundingClientRect();
          return Math.round((x.left + x.right) / 2 - (b.left + b.right) / 2);
        });
        return {
          act: t('.top .act'),
          lead: t('.dk .lead'),
          cards: cards.length,
          states: document.querySelectorAll('.dk .prov .pstate').length,
          names: cards.map((c) => c.querySelector('.pinfo b')?.textContent?.trim() ?? ''),
          used: cards.map((c) => c.querySelector('.puse')?.textContent?.replace(/\s+/g, ' ').trim() ?? ''),
          free: cards.map((c) => c.querySelector('.pfree')?.textContent?.replace(/\s+/g, ' ').trim() ?? ''),
          pnote: document.querySelectorAll('.dk .pnote').length,
          limits: [...document.querySelectorAll('.dk .plim .dwin')].map((el) => el.textContent?.trim() ?? ''),
          bars: document.querySelectorAll('.dk .bar').length,
          centre,
          off: document.querySelectorAll('.dk .poff').length,
          erow: document.querySelectorAll('.dk .erow').length,
        };
      });
      h.eq(s.cards, 3, 'дисков на экране');
      h.eq(s.act, '3 диска', 'счётчик в шапке');
      h.eq(s.states, 3, 'подключены не все диски');
      h.eq(s.names.join(' · '), 'Яндекс.Диск · Google Drive · Облако Mail.ru', 'названия сервисов');
      h.eq(
        s.used.join(' · '),
        '9,8 ГБ из 100 ГБ свободно 90,2 ГБ · 2,6 ГБ из 100 ГБ свободно 97,4 ГБ · 0 ГБ из 100 ГБ свободно 100 ГБ',
        'занято и свободно одной строкой',
      );
      h.eq(s.free.join(' · '), 'свободно 90,2 ГБ · свободно 97,4 ГБ · свободно 100 ГБ', 'свободное место справа');
      h.eq(s.pnote, 0, 'отдельная строка остатка вернулась');
      h.eq(s.limits.join(' · '), '100 ГБ · 100 ГБ · 100 ГБ', 'лимит по умолчанию');
      h.eq(s.bars, 3, 'полоса расхода есть у каждого диска');
      h.ok(s.centre.every((x) => Math.abs(x) <= 1), `число лимита не по центру: ${s.centre.join(', ')}`);
      h.eq(s.off, 3, 'кнопка отключения не встала иконкой в строку состояния');
      h.ok(/сохраняем на вашем диске/i.test(s.lead), `верхняя строка: ${s.lead}`);
      h.eq(s.erow, 0, 'блок «по мероприятиям» вернулся');

      /* лимит двигается у того диска, у которого нажали */
      await h.click(h.page, '[aria-label="Больше лимита Google Drive"]');
      await h.sleep(200);
      const up = await h.page.evaluate(() =>
        [...document.querySelectorAll('.dk .plim .dwin')].map((el) => el.textContent?.trim() ?? ''),
      );
      h.eq(up.join(' · '), '100 ГБ · 110 ГБ · 100 ГБ', 'плюс задел чужой лимит');

      /* лимит запоминается: после перезагрузки он тот же */
      await h.page.reload({ waitUntil: 'domcontentloaded' });
      await h.sleep(500);
      const kept = await h.page.evaluate(() =>
        [...document.querySelectorAll('.dk .plim .dwin')].map((el) => el.textContent?.trim() ?? ''),
      );
      h.eq(kept.join(' · '), '100 ГБ · 110 ГБ · 100 ГБ', 'лимит не пережил перезагрузку');
    },
  },
  {
    name: 'облако: отключение диска и подключение снова',
    run: async (h) => {
      await h.go('/disk/');
      await h.waitFor(() => !!document.querySelector('.dk .prov'), 15000, 'экран «Облако»');
      await reset(h);

      /* отключение спрашивает подтверждение: один тап молча прекращал выгрузку */
      await h.click(h.page, '.dk .prov:nth-child(3) .poff');
      await h.waitFor(() => !!document.querySelector('.modal .acts .yes'), 4000, 'подтверждение отключения');
      const ask = await h.page.evaluate(() => document.querySelector('.modal .box')?.innerText.replace(/\s+/g, ' ').trim() ?? '');
      h.ok(/Отключить/.test(ask), `в подтверждении нет вопроса: «${ask}»`);
      /* «Оставить» ничего не меняет */
      await h.click(h.page, '.modal .acts .no');
      await h.sleep(250);
      h.eq(await h.page.$$eval('.dk .prov .poff', (els) => els.length), 3, '«Оставить» всё-таки отключило диск');
      await h.click(h.page, '.dk .prov:nth-child(3) .poff');
      await h.waitFor(() => !!document.querySelector('.modal .acts .yes'), 4000, 'подтверждение отключения');
      await h.click(h.page, '.modal .acts .yes');
      await h.sleep(350);
      const off = await h.page.evaluate(() => {
        const card = document.querySelectorAll('.dk .prov')[2];
        return {
          sub: card?.querySelector('.pinfo span')?.textContent?.trim() ?? '',
          go: card?.querySelector('.pbtn.go')?.textContent?.trim() ?? '',
          act: document.querySelector('.top .act')?.textContent?.trim() ?? '',
          limit: !!card?.querySelector('.plim'),
        };
      });
      h.eq(off.sub, 'не подключён', 'подпись отключённого диска');
      h.eq(off.go, 'Подключить', 'кнопка подключения');
      h.eq(off.act, '2 диска', 'счётчик в шапке после отключения');
      h.ok(!off.limit, 'у отключённого диска осталась строка лимита');

      await h.click(h.page, '.dk .prov:nth-child(3) .pbtn.go');
      await h.waitFor(() => !!document.querySelector('.dk .pcons'), 4000, 'согласие в карточке');
      const inline = await h.page.evaluate(() => {
        const t = (sel) => document.querySelector(sel)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
        const pad = document.querySelector('.dk .pad');
        const cards = [...document.querySelectorAll('.dk .prov')];
        return {
          sheet: document.querySelectorAll('.sheet').length,
          go: t('.dk .prov:nth-child(3) .pbtn'),
          cancel: document.querySelectorAll('.pcan').length,
          cta: document.querySelectorAll('.dk .pcons .cta').length,
          account: t('.dk .prov:nth-child(3) .pinfo span'),
          limit: t('.dk .prov:nth-child(3) .dwin'),
          bars: document.querySelectorAll('.dk .prov:nth-child(3) .bar').length,
          order: (() => {
            const card = document.querySelector('.dk .prov:nth-child(3)');
            const p = card.querySelector('.plim')?.getBoundingClientRect();
            const m = card.querySelector('.perm')?.getBoundingClientRect();
            return Boolean(p && m && p.top < m.top);
          })(),
          puse: document.querySelectorAll('.dk .prov:nth-child(3) .puse').length,
          perms: [...document.querySelectorAll('.dk .pcons .perm .pr span')].map((x) =>
            x.textContent.replace(/\s+/g, ' ').trim(),
          ),
          scroll: pad.scrollHeight - pad.clientHeight,
          expanded: Math.round(cards[2].getBoundingClientRect().height),
          connected: Math.round(cards[0].getBoundingClientRect().height),
        };
      });
      h.ok(!inline.sheet, 'вместо раскрытия карточки открылся лист');
      h.eq(inline.go, 'Подключить', 'кнопка в шапке раскрытой карточки');
      h.eq(inline.cancel, 0, 'вернулась «Отмена» в карточке');
      h.eq(inline.cta, 0, 'внизу карточки появилась вторая кнопка');
      h.eq(inline.account, 'не подключён · david@mail.ru', 'аккаунт в строке статуса раскрытой карточки');
      h.eq(inline.limit, '100 ГБ', 'лимит в раскрытой карточке');
      h.ok(inline.order, 'лимит стоит ниже трёх пунктов');
      h.eq(inline.bars + inline.puse, 0, 'у неподключённого диска нарисован расход или полоса');
      h.eq(inline.perms.length, 3, 'пунктов согласия');
      h.ok(
        inline.perms.some((p) => /Никогда не удаляем/.test(p)),
        `нет пункта «никогда не удаляем»: ${inline.perms.join(' | ')}`,
      );
      h.ok(
        !inline.perms.some((p) => /Удаляем их|когда мероприятие удаляется/.test(p)),
        `пункт про удаление остался: ${inline.perms.join(' | ')}`,
      );
      h.ok(inline.expanded > inline.connected, 'раскрытая карточка не выросла');
      h.ok(inline.scroll <= 0, `экран с раскрытой карточкой прокручивается: ${inline.scroll} px`);

      /* та же кнопка в шапке подтверждает, второй кнопки нет */
      await h.click(h.page, '.dk .prov:nth-child(3) .pbtn.go');
      await h.sleep(350);
      const back = await h.page.evaluate(() => ({
        states: document.querySelectorAll('.dk .pstate').length,
        act: document.querySelector('.top .act')?.textContent?.trim() ?? '',
        cons: document.querySelectorAll('.dk .pcons').length,
      }));
      h.eq(back.cons, 0, 'согласие осталось на экране после подключения');
      h.eq(back.states, 3, 'диск не подключился обратно');
      h.eq(back.act, '3 диска', 'счётчик после подключения');
    },
  },
  {
    name: 'мероприятие: слева лимит диска, справа сам диск, подключение из листа',
    run: async (h) => {
      await h.go('/new/');
      await h.page.evaluate(() => localStorage.removeItem('ep.disks'));
      await h.page.reload({ waitUntil: 'domcontentloaded' });
      await h.waitFor(() => !!document.querySelector('.grp[aria-label="Диск"]'), 15000, 'строка диска');

      const s = await h.page.evaluate(() => {
        const row = document.querySelector('.grp[aria-label="Диск"]');
        const keep = document.querySelector('.grp[aria-label="Хранение"]');
        const dw = row?.querySelector('.dwin');
        const b = dw?.getBoundingClientRect();
        const r = document.createRange();
        r.selectNodeContents(dw);
        const t = r.getBoundingClientRect();
        return {
          limit: dw?.textContent?.trim() ?? '',
          disk: row?.querySelector('.dbtn span')?.textContent?.trim() ?? '',
          centred: Math.round((t.left + t.right) / 2 - (b.left + b.right) / 2),
          cellLeft: Math.round(row?.querySelector('.stp')?.getBoundingClientRect().left ?? 0),
          keepLeft: Math.round(keep?.querySelector('.keep')?.getBoundingClientRect().left ?? 0),
        };
      });
      h.eq(s.limit, '100 ГБ', 'лимит по умолчанию в мероприятии');
      h.eq(s.disk, 'Яндекс.Диск', 'диск по умолчанию в мероприятии');
      h.ok(Math.abs(s.centred) <= 1, `число лимита в мероприятии не по центру: ${s.centred}`);
      h.eq(s.cellLeft, s.keepLeft, 'строки срока и диска не совпадают по сетке');

      /* плюс меняет лимит выбранного диска и доезжает до экрана облака.
         Экспорт отдаёт разметку раньше, чем React навесит обработчики: первый тап
         по ещё не ожившей кнопке уходит в пустоту. Поэтому тапаем до результата. */
      const limitNow = () =>
        h.page.evaluate(
          () => document.querySelector('.grp[aria-label="Диск"] .dwin')?.textContent?.trim() ?? '',
        );
      let up = '';
      for (let i = 0; i < 4; i++) {
        await h.click(h.page, '[aria-label="Больше места на диске"]');
        await h.sleep(250);
        up = await limitNow();
        if (up !== '100 ГБ') break;
      }
      h.eq(up, '110 ГБ', 'шаг лимита в мероприятии');

      await h.go('/disk/');
      await h.waitFor(() => !!document.querySelector('.dk .prov'), 15000, 'экран «Облако»');
      const cloud = await h.page.evaluate(
        () => document.querySelectorAll('.dk .plim .dwin')[0]?.textContent?.trim() ?? '',
      );
      h.eq(cloud, '110 ГБ', 'лимит из мероприятия не доехал до облака');
      await h.page.evaluate(() => localStorage.removeItem('ep.disks'));

      /* лист выбора диска: три строки, выбор меняет строку в форме */
      await h.go('/new/');
      await h.waitFor(() => !!document.querySelector('[aria-label="Выбрать диск"]'), 15000, 'кнопка диска');
      await h.click(h.page, '[aria-label="Выбрать диск"]');
      await h.waitFor(() => !!document.querySelector('.dpick .dpr'), 4000, 'лист выбора диска');
      const pick = await h.page.evaluate(() => ({
        head: document.querySelector('.sheet .st')?.textContent?.trim() ?? '',
        rows: document.querySelectorAll('.dpick .dpr').length,
        on: document.querySelector('.dpick .dpr[aria-checked="true"] b')?.textContent?.trim() ?? '',
        cta: document.querySelector('.sheet .cta')?.textContent?.trim() ?? '',
      }));
      h.eq(pick.head, 'Диск мероприятия', 'заголовок листа');
      h.eq(pick.rows, 3, 'дисков в листе');
      h.eq(pick.on, 'Яндекс.Диск', 'лист открылся не на выбранном диске');
      h.eq(pick.cta, 'Готово', 'кнопка листа');

      await h.click(h.page, '.dpick .dpr', 1);
      await h.sleep(200);
      await h.click(h.page, '.sheet .cta');
      await h.sleep(300);
      const after = await h.page.evaluate(
        () => document.querySelector('.grp[aria-label="Диск"] .dbtn span')?.textContent?.trim() ?? '',
      );
      h.eq(after, 'Google Drive', 'выбор диска не доехал до строки');

      await h.click(h.page, '.ufoot .cta');
      await h.waitFor(() => !!document.querySelector('.sheet .okc'), 10000, 'лист с QR');
      const done = await h.page.evaluate(() => document.querySelector('.sheet .done')?.innerText ?? '');
      h.ok(/оригиналы — на Google Drive/.test(done), `диск не доехал до «Готово»: ${done}`);
    },
  },
];
