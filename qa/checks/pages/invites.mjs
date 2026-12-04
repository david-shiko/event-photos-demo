// Именные приглашения: тумблер и имя в листе, список с крестиком,
// личная ссылка открывает мероприятие, отозванная — гаснет.

/* Приглашения живут в браузере: перед каждым случаем список собираем заново,
   иначе счётчик в вкладке зависит от предыдущей проверки. */
const fresh = (h) =>
  h.page.evaluate(() => {
    localStorage.removeItem('ep.invites');
    localStorage.removeItem('ep.invites.dead');
  });

/* reset — собрать список заново; в случае с отзывом localStorage чистить нельзя:
   приглашение должно пережить переход по личной ссылке и вернуться в список */
const openSheet = async (h, reset = true) => {
  await h.go('/e/jazz-sol/');
  if (reset) {
    await fresh(h);
    await h.page.reload({ waitUntil: 'domcontentloaded' });
  }
  await h.waitFor(() => !!document.querySelector('.ehead .qr'), 20000, 'кнопка QR');
  /* Экспорт отдаёт разметку раньше, чем React навесит обработчики: на медленной машине
     первый тап уходит в пустоту. Тапаем до появления листа. */
  for (let i = 0; i < 10; i++) {
    await h.click(h.page, '.ehead .qr');
    await h.sleep(400);
    const open = await h.page.evaluate(() => !!document.querySelector('.sheet .tabs'));
    if (open) break;
  }
  await h.waitFor(() => !!document.querySelector('.sheet .qrw img[data-url]'), 20000, 'QR в листе');
};

const named = async (h, name) => {
  await h.click(h.page, '.invtog .qsw');
  await h.waitFor(() => !!document.querySelector('.invtog input'), 5000, 'поле имени');
  await h.page.locator('.invtog input').fill(name);
  await h.sleep(400);
};

export default [
  {
    name: 'именные: тумблер в одну строку и имя в карточке',
    run: async (h) => {
      await openSheet(h);

      const tabs = await h.page.evaluate(() =>
        [...document.querySelectorAll('.sheet .tabs button')].map((b) => b.textContent?.trim() ?? ''),
      );
      h.eq(tabs.join(' · '), 'Ссылка и QR · Именные · 3', 'вкладки листа');

      const off = await h.page.evaluate(() => {
        const row = document.querySelector('.invtog .qsw');
        const box = row?.getBoundingClientRect();
        return {
          text: row?.textContent?.trim() ?? '',
          input: document.querySelectorAll('.invtog input').length,
          height: Math.round(box?.height ?? 0),
          rows: document.querySelectorAll('.invtog').length,
        };
      });
      h.eq(off.rows, 1, 'тумблер разъехался на две строки');
      h.eq(off.text, 'Именное приглашение', 'подпись тумблера');
      h.eq(off.input, 0, 'поле имени показано без тумблера');
      h.ok(off.height <= 46, `строка тумблера выше обычной: ${off.height} px`);

      await named(h, 'Марина Котова');
      const on = await h.page.evaluate(() => {
        const sides = [...document.querySelectorAll('.vside span')].map((s) => s.textContent?.trim() ?? '');
        const img = document.querySelector('.sheet .qrw img');
        const qrl = document.querySelector('.qrhead .qrl')?.textContent?.trim() ?? '';
        return {
          sides,
          w: Math.round(img?.getBoundingClientRect().width ?? 0),
          url: img?.getAttribute('data-url') ?? '',
          qrl,
          label: document.querySelector('.invtog input')?.getAttribute('placeholder') ?? '',
        };
      });
      h.eq(on.label, 'Введите имя', 'подсказка в поле имени');
      h.eq(on.sides.length, 2, 'имя и площадка не встали по краям кода');
      h.eq(on.sides[1], 'Марина Котова', 'имя справа от кода');
      h.near(on.w, 232, 2, 'ширина кода в именной карточке');
      h.ok(on.url.includes('/i/jazz-sol/марина-котова-'), `QR ведёт не в личную ссылку: ${on.url}`);
      h.eq(on.qrl, '', 'в именной карточке остался адрес строкой');
    },
  },
  {
    name: 'именные: список, счётчик и крестик с подтверждением',
    run: async (h) => {
      await openSheet(h);
      await h.click(h.page, '.sheet .tabs button:nth-child(2)');
      await h.waitFor(() => !!document.querySelector('.invlist'), 5000, 'список приглашений');

      const list = await h.page.evaluate(() => ({
        names: [...document.querySelectorAll('.invlist .invrow .invmain b')].map((b) => b.textContent?.trim() ?? ''),
        notes: [...document.querySelectorAll('.invlist .invrow .invmain i')].map((i) => i.textContent?.trim() ?? ''),
        tabs: document.querySelector('.sheet .tabs button.on')?.textContent?.trim() ?? '',
      }));
      h.eq(list.names.join(' · '), 'Марина Котова · Игорь Петров · Анна Смирнова', 'имена в списке');
      h.ok(/^открыта 11 июля, 19:42 · 3 кадра$/.test(list.notes[0]), `строка Марины: ${list.notes[0]}`);
      h.eq(list.notes[2], 'не открыта', 'строка Анны');
      h.eq(list.tabs, 'Именные · 3', 'счётчик на вкладке');

      /* первый крестик — только спрашивает */
      await h.click(h.page, '.invlist .invrow:nth-child(2) .invx');
      await h.waitFor(() => !!document.querySelector('.modal .yes'), 4000, 'окно подтверждения');
      const ask = await h.page.evaluate(() => ({
        title: document.querySelector('.modal b')?.textContent?.trim() ?? '',
        text: document.querySelector('.modal p')?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
      }));
      h.eq(ask.title, 'Убрать приглашение?', 'заголовок подтверждения');
      h.eq(ask.text, 'Игорь Петров — ссылка и QR перестанут открываться.', 'текст подтверждения');
      await h.click(h.page, '.modal .no');
      await h.sleep(300);
      const stayed = await h.page.evaluate(() => document.querySelectorAll('.invlist .invrow').length);
      h.eq(stayed, 3, '«Оставить» всё-таки убрало приглашение');

      /* второй — убирает, счётчик и список сходятся */
      await h.click(h.page, '.invlist .invrow:nth-child(2) .invx');
      await h.waitFor(() => !!document.querySelector('.modal .yes'), 4000, 'окно подтверждения');
      await h.click(h.page, '.modal .yes');
      await h.sleep(400);
      const after = await h.page.evaluate(() => ({
        names: [...document.querySelectorAll('.invlist .invrow .invmain b')].map((b) => b.textContent?.trim() ?? ''),
        rows: document.querySelectorAll('.invlist .invrow').length,
        tab: document.querySelector('.sheet .tabs button.on')?.textContent?.trim() ?? '',
        modal: document.querySelectorAll('.modal').length,
      }));
      h.eq(after.rows, 2, 'строка осталась после отзыва');
      h.eq(after.names.join(' · '), 'Марина Котова · Анна Смирнова', 'убрали не того');
      h.eq(after.tab, 'Именные · 2', 'счётчик не сошёлся со списком');
      h.eq(after.modal, 0, 'окно осталось на экране');
    },
  },
  {
    name: 'QR: лист виден целиком, скрытие места меняет только код, у имени — галочка и крестик',
    run: async (h) => {
      await h.go('/e/7kd2qf9xm/');
      await h.waitFor(() => !!document.querySelector('.qr'), 15000, 'кнопка QR');
      await h.click(h.page, '.qr');
      await h.waitFor(() => !!document.querySelector('.qsheet'), 6000, 'лист ссылки и QR');
      await h.sleep(900);
      /* нижние кнопки в экране: лист не должен уезжать под срез */
      const fit = await h.page.evaluate(() => {
        const vh = window.innerHeight;
        const sheet = document.querySelector('.qsheet').getBoundingClientRect();
        const row = [...document.querySelectorAll('.qsheet .row2 > *')].map((el) =>
          el.getBoundingClientRect().bottom,
        );
        return { bottom: Math.max(...row), vh, top: sheet.top, scroll: document.querySelector('.qsheet').scrollHeight - document.querySelector('.qsheet').clientHeight };
      });
      h.ok(fit.bottom <= fit.vh, `нижние кнопки за экраном: ${Math.round(fit.bottom)} при ${fit.vh}`);
      h.ok(fit.scroll <= 1, `лист прокручивается, хотя должен влезать целиком: ${fit.scroll} px`);
      /* скрытие места меняет QR, но не разметку: высота карточки та же */
      const h0 = await h.page.$eval('.qrcard', (el) => Math.round(el.getBoundingClientRect().height));
      const url0 = await h.page.$eval('.qrcard img', (el) => el.getAttribute('data-url'));
      await h.click(h.page, '.qrsw .qsw', 1);
      await h.sleep(700);
      const h1 = await h.page.$eval('.qrcard', (el) => Math.round(el.getBoundingClientRect().height));
      const url1 = await h.page.$eval('.qrcard img', (el) => el.getAttribute('data-url'));
      h.eq(h1, h0, 'скрытие места поменяло высоту карточки');
      h.ok(url0 !== url1, 'скрытие места не поменяло адрес в QR');
      await h.click(h.page, '.qrsw .qsw', 1);
      await h.sleep(400);
      /* имя: вместо тумблера — галочка и крестик, подтверждение не ищут на клавиатуре */
      await h.click(h.page, '.invtog .qsw');
      await h.sleep(300);
      const named = await h.page.evaluate(() => ({
        yes: document.querySelectorAll('.invtog .ic.yes').length,
        no: document.querySelectorAll('.invtog .ic.no').length,
        sw: document.querySelectorAll('.invtog .sw').length,
      }));
      h.eq(named.yes, 1, 'у именного приглашения нет галочки');
      h.eq(named.no, 1, 'у именного приглашения нет крестика');
      h.eq(named.sw, 0, 'старый тумблер у имени остался');
      await h.page.fill('.invtog input', 'Игорь');
      await h.sleep(200);
      await h.click(h.page, '.invtog .ic.no');
      await h.sleep(300);
      h.eq(await h.page.$$eval('.invtog input', (els) => els.length), 0, 'крестик не вернул общую ссылку');
    },
  },
  {
    name: 'именные: личная ссылка открывает мероприятие, отозванная гаснет',
    run: async (h) => {
      await openSheet(h);
      await h.click(h.page, '.sheet .tabs button:nth-child(2)');
      await h.waitFor(() => !!document.querySelector('.invlist'), 5000, 'список приглашений');

      /* карточка приглашения: адрес и есть то, что ушло гостю */
      await h.click(h.page, '.invlist .invrow:nth-child(1) .invmain');
      await h.waitFor(() => !!document.querySelector('.invaddr'), 5000, 'карточка приглашения');
      const addr = await h.page.evaluate(
        () => document.querySelector('.invaddr')?.textContent?.trim() ?? '',
      );
      const path = addr.replace('event.photos', '') + '/';
      h.eq(addr, 'event.photos/i/jazz-sol/марина-котова-б7г4я9', 'адрес именного приглашения');

      /* гость по личной ссылке видит то же мероприятие */
      await h.go(path);
      await h.waitFor(() => !!document.querySelector('.eh1'), 20000, 'мероприятие по личной ссылке');
      const title = await h.page.evaluate(() => document.querySelector('.eh1')?.textContent?.trim() ?? '');
      h.eq(title, 'Джаз в «Соли»', 'по личной ссылке открылось не то мероприятие');

      /* отзыв закрывает вход: та же ссылка больше ничего не открывает */
      await openSheet(h, false);
      await h.click(h.page, '.sheet .tabs button:nth-child(2)');
      await h.waitFor(() => !!document.querySelector('.invlist'), 5000, 'список приглашений');
      await h.click(h.page, '.invlist .invrow:nth-child(1) .invx');
      await h.waitFor(() => !!document.querySelector('.modal .yes'), 4000, 'окно подтверждения');
      await h.click(h.page, '.modal .yes');
      await h.sleep(400);

      await h.go(path);
      await h.waitFor(() => !!document.querySelector('.miss .mt'), 20000, 'экран отозванного приглашения');
      const dead = await h.page.evaluate(() => ({
        title: document.querySelector('.miss .mt')?.textContent?.trim() ?? '',
        text: document.querySelector('.miss .md')?.textContent?.trim() ?? '',
        event: document.querySelectorAll('.eh1').length,
      }));
      h.eq(dead.title, 'Приглашение отозвано', 'заголовок отозванной ссылки');
      h.eq(dead.text, 'Организатор закрыл доступ по этой ссылке.', 'пояснение отозванной ссылки');
      h.eq(dead.event, 0, 'отозванная ссылка всё ещё показывает мероприятие');
    },
  },
];
