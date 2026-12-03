// Проверки входа: гейт на действии, лист входа, круг в углу и меню после входа.
const wideSpot = (page) =>
  page.evaluate(() => {
    const c = document.querySelector('.maplibregl-canvas');
    if (!c) return null;
    const r = c.getBoundingClientRect();
    const free = (x, y) => document.elementFromPoint(x, y)?.classList.contains('maplibregl-canvas');
    for (let fy = 0.22; fy <= 0.6; fy += 0.04) {
      for (let fx = 0.34; fx <= 0.76; fx += 0.04) {
        const x = Math.round(r.x + r.width * fx);
        const y = Math.round(r.y + r.height * fy);
        if (free(x - 60, y) && free(x, y) && free(x + 60, y)) return { x, y };
      }
    }
    return null;
  });

const reset = async (h) => {
  await h.page.evaluate(() => localStorage.removeItem('ep.auth'));
  await h.page.reload({ waitUntil: 'domcontentloaded' });
  await h.sleep(600);
};

/* долгое нажатие по пустому месту — так открывается лист «Новое мероприятие здесь» */
const holdBlank = async (h) => {
  const spot = await wideSpot(h.page);
  h.ok(!!spot, 'на карте нет свободного места');
  await h.page.mouse.move(spot.x, spot.y);
  await h.page.mouse.down();
  await h.sleep(850);
  await h.page.mouse.up();
  await h.waitFor(() => !!document.querySelector('.sheet'), 6000, 'лист создания');
};

export default [
  {
    name: 'вход: гейт на «Создать мероприятие здесь» ведёт в лист входа',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.mslist'), 45000, 'карта');
      await reset(h);

      /* до входа — силуэт, не буква: иконка ничего не обещает */
      const before = await h.page.evaluate(() => ({
        text: document.querySelector('.macc')?.textContent?.trim() ?? '',
        svg: document.querySelectorAll('.macc svg').length,
        label: document.querySelector('.macc')?.getAttribute('aria-label') ?? '',
      }));
      h.eq(before.svg, 1, 'до входа в круге не силуэт');
      h.eq(before.text, '', 'до входа в круге текст');
      h.eq(before.label, 'Вход и кабинет', 'подпись круга до входа');

      await holdBlank(h);
      await h.click(h.page, '.sheet .solo');
      await h.sleep(500);

      const gate = await h.page.evaluate(() => {
        const sh = document.querySelector('.sheet');
        return {
          title: sh?.querySelector('.st')?.textContent?.trim() ?? '',
          inputs: sh?.querySelectorAll('input').length ?? 0,
          providers: sh?.querySelectorAll('.aplog').length ?? 0,
          bold: sh?.querySelector('.apbold')?.textContent?.trim() ?? '',
          boldAlign: sh ? getComputedStyle(sh.querySelector('.apbold')).textAlign : '',
          texts: sh?.querySelectorAll('.asub, .ahint').length ?? 0,
          cta: sh?.querySelectorAll('.acta').length ?? 0,
          cancel: [...(sh?.querySelectorAll('button') ?? [])].filter((b) => /Отмен/i.test(b.textContent ?? '')).length,
          disabled: sh?.querySelector('.acta')?.disabled ?? null,
          path: location.pathname,
        };
      });
      h.eq(gate.title, 'Вход', 'гейт открыл не лист входа');
      h.eq(gate.path, `${h.prefix}/`, 'создание мероприятия прошло без входа');
      h.eq(gate.providers, 5, 'на первом шаге не пять провайдеров');
      h.eq(gate.bold, 'Или войти по телефону', 'нет подписи «Или войти по телефону»');
      h.eq(gate.boldAlign, 'center', 'подпись «Или войти по телефону» не по центру');
      h.eq(gate.texts, 0, 'в листе остались пояснения');
      h.eq(gate.inputs, 1, 'поле телефона не на этом же экране');
      h.eq(gate.disabled, true, 'кнопка «Получить код» активна с пустым телефоном');
      h.eq(gate.cancel, 0, 'в листе входа появилась «Отмена»');

      await h.page.fill('.sheet input', '+7 916 245-08-31');
      await h.sleep(200);
      const masked = await h.page.evaluate(() => document.querySelector('.sheet input')?.value ?? '');
      h.eq(masked, '+7 916 245-08-31', 'маска телефона');
      await h.click(h.page, '.sheet .acta');
      await h.sleep(400);
      const step2 = await h.page.evaluate(() => ({
        label: document.querySelector('.sheet .apbold')?.textContent?.trim() ?? '',
        cta: document.querySelector('.sheet .acta')?.textContent?.trim() ?? '',
      }));
      h.eq(step2.label, 'Код из СМС', 'второго шага с кодом нет');
      h.eq(step2.cta, 'Войти', 'на втором шаге не «Войти»');

      await h.page.fill('.sheet input', '1234');
      await h.sleep(200);
      await h.click(h.page, '.sheet .acta');
      await h.sleep(900);

      /* после входа продолжаем то, что человек уже попросил: форма мероприятия с его координатами */
      const after = await h.page.evaluate(() => ({
        path: location.pathname,
        at: new URLSearchParams(location.search).get('at') ?? '',
        sheet: !!document.querySelector('.sheet'),
      }));
      h.eq(after.path, `${h.prefix}/new/`, 'после входа не открылась форма мероприятия');
      h.ok(/^\d{2}\.\d+,\d{2}\.\d+$/.test(after.at), `координаты потерялись: ${after.at}`);
      h.eq(after.sheet, false, 'лист входа остался открыт');
    },
  },
  {
    name: 'вход: буква в круге и меню на три строки',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => !!document.querySelector('.mslist'), 45000, 'карта');
      await reset(h);

      await h.click(h.page, '.macc');
      await h.waitFor(() => !!document.querySelector('.sheet'), 6000, 'лист входа');
      /* провайдеры проверяются в соседней проверке, здесь идём телефоном */
      await h.page.fill('.sheet input', '+7 916 245-08-31');
      await h.click(h.page, '.sheet .acta');
      await h.sleep(300);
      await h.page.fill('.sheet input', '1234');
      await h.click(h.page, '.sheet .acta');
      await h.sleep(700);

      const acc = await h.page.evaluate(() => {
        const a = document.querySelector('.macc');
        const r = a.getBoundingClientRect();
        const l = document.querySelector('.mslist').getBoundingClientRect();
        return {
          text: a.textContent?.trim() ?? '',
          label: a.getAttribute('aria-label'),
          right: Math.round(390 - r.right),
          w: Math.round(r.width),
          h: Math.round(r.height),
          listRight: Math.round(l.right),
          listLeft: Math.round(l.left),
        };
      });
      h.eq(acc.text, 'Д', 'в круге не буква имени');
      h.eq(acc.label, 'Кабинет', 'круг после входа подписан не «Кабинет»');
      h.eq(acc.w, 30, 'ширина круга');
      h.eq(acc.h, 30, 'высота круга');
      h.eq(acc.right, 4, 'отступ круга справа');
      h.ok(acc.listRight < acc.listLeft + 100 && acc.listLeft > 0, 'кнопка списка уехала');

      await h.click(h.page, '.macc');
      await h.sleep(350);
      const menu = await h.page.evaluate(() => ({
        rows: [...document.querySelectorAll('.amenu a, .amenu button')].map((el) =>
          el.textContent?.replace(/\s+/g, ' ').trim(),
        ),
        top: Math.round(document.querySelector('.amenu').getBoundingClientRect().top),
      }));
      /* продукт добавил вход в личные данные: строка «Мои данные» — новая, остальные на месте */
      h.eq(menu.rows.join(' / '), 'Мои данные / Кабинет / Облако / Выйти', 'строки меню');
      h.ok(menu.top > 40 && menu.top < 60, `меню не под кругом: ${menu.top}`);

      await h.click(h.page, '.amenu .out');
      await h.sleep(400);
      const out = await h.page.evaluate(() => document.querySelectorAll('.macc svg').length);
      h.eq(out, 1, 'после «Выйти» в круге не силуэт');
    },
  },
];
