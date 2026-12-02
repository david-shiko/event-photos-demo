// Очередь проверки кадров.

import { clearGuest, signIn } from './helpers.mjs';

export default [
  {
    name: 'проверка: очередь из кабинета, строка открывает кадры',
    run: async (h) => {
      await h.go('/');
      await signIn(h);
      await h.go('/photographer/');
      await h.waitFor(() => !!document.querySelector('.cab .rev'), 15000, 'вход в очередь проверки');
      const entry = await h.page.$eval('.cab .rev', (el) => ({
        href: el.getAttribute('href') ?? '',
        text: el.innerText.replace(/\s+/g, ' '),
      }));
      h.eq(entry.href, `${h.prefix}/photographer/review/`, 'вход в очередь ведёт не туда');
      h.ok(/На проверке/.test(entry.text), `на карточке нет «На проверке»: «${entry.text}»`);
      await h.click(h.page, '.cab .rev');
      await h.waitFor(() => document.querySelectorAll('.rwho').length > 0, 8000, 'строки очереди');
      const list = await h.page.evaluate(() => ({
        rows: document.querySelectorAll('.rwho').length,
        ttl: document.querySelector('.top .ttl')?.textContent ?? '',
        first: document.querySelector('.rwho')?.innerText.replace(/\s+/g, ' ') ?? '',
        strips: [...document.querySelectorAll('.rwho .strip')].every((s) => s.children.length > 0),
        counts: [...document.querySelectorAll('.rwho .mt')].map((m) => m.textContent.trim()),
        marks: document.querySelectorAll('.rwho .strip i.pv').length,
      }));
      h.ok(list.rows >= 4, `гостей в очереди: ${list.rows}`);
      h.eq(list.ttl, 'На проверке', 'заголовок очереди');
      h.ok(/\d{2}:\d{2}/.test(list.first), `в строке нет времени: «${list.first}»`);
      h.ok(/кадр/.test(list.first), `в строке нет счёта кадров: «${list.first}»`);
      h.ok(list.strips, 'у строки нет превью');
      /* видео называется в счёте словами, а на превью не выделяется */
      h.ok(list.counts.some((t) => /\/\s*\d+ видео/.test(t)), `видео нет в счёте: ${list.counts.join(' | ')}`);
      h.eq(list.marks, 0, 'видео снова выделено значком на превью');
      /* короткое имя — одна строка текста, длинное — две: имя со статусом, под ним время и счёт */
      const lines = await h.page.$$eval('.rwho .hd', (els) =>
        els.map((el) => Math.round(el.getBoundingClientRect().height)),
      );
      h.ok(lines.some((n) => n < 24), `короткое имя не уложилось в одну строку: ${lines.join(', ')}`);
      h.ok(lines.some((n) => n > 28), `длинное имя не переносится: ${lines.join(', ')}`);
      /* по умолчанию отмечено всё: чаще всего пачка принимается целиком */
      await h.click(h.page, '.rwho', 0);
      await h.waitFor(() => document.querySelectorAll('.gt').length > 0, 8000, 'кадры гостя');
      const person = await h.page.evaluate(() => ({
        boxes: document.querySelectorAll('.gt').length,
        checked: document.querySelectorAll('.gt input:checked').length,
        native: [...document.querySelectorAll('.gt input')].every((i) => i.type === 'checkbox'),
        yes: document.querySelector('.rf .yes')?.textContent.trim() ?? '',
        cross: !!document.querySelector('.rh .ic button[aria-label="Снять все"]'),
        check: !!document.querySelector('.rh .ic button[aria-label="Выбрать все"]'),
      }));
      h.ok(person.boxes > 0, 'кадры гостя не нарисовались');
      h.eq(person.checked, person.boxes, 'по умолчанию отмечено не всё');
      h.ok(person.native, 'квадраты — не настоящие checkbox');
      h.ok(person.cross && person.check, 'нет кнопок «снять все» и «выбрать все»');
      h.ok(new RegExp(`Принять ${person.boxes}`).test(person.yes), `кнопка приёма считает не всё: «${person.yes}»`);
    },
  },
  {
    name: 'проверка: крестик снимает всё, галочка возвращает, приём убирает гостя',
    run: async (h) => {
      await h.go('/photographer/review/');
      await h.waitFor(() => document.querySelectorAll('.rwho').length > 0, 15000, 'строки очереди');
      const rows = await h.page.$$eval('.rwho', (els) => els.length);
      await h.click(h.page, '.rwho', 0);
      await h.waitFor(() => document.querySelectorAll('.gt').length > 0, 8000, 'кадры гостя');
      await h.click(h.page, '.rh .ic button[aria-label="Снять все"]');
      await h.sleep(300);
      const empty = await h.page.evaluate(() => ({
        checked: document.querySelectorAll('.gt input:checked').length,
        off: document.querySelector('.rf .yes')?.disabled ?? false,
      }));
      h.eq(empty.checked, 0, 'крестик не снял выделение');
      h.ok(empty.off, '«Принять» остаётся доступным без выбранных кадров');
      await h.click(h.page, '.rh .ic button[aria-label="Выбрать все"]');
      await h.sleep(300);
      const full = await h.page.evaluate(() => ({
        checked: document.querySelectorAll('.gt input:checked').length,
        boxes: document.querySelectorAll('.gt').length,
      }));
      h.eq(full.checked, full.boxes, 'галочка не отметила всё');
      /* снимаем один кадр: кнопка сама пересчитывается */
      await h.click(h.page, '.gt input', 6);
      await h.sleep(300);
      const one = await h.page.evaluate(() => {
        const yes = document.querySelector('.rf .yes');
        return {
          checked: document.querySelectorAll('.gt input:checked').length,
          text: yes?.textContent.trim() ?? '',
        };
      });
      h.eq(one.checked, full.boxes - 1, 'один кадр не снялся');
      h.ok(new RegExp(`Принять ${full.boxes - 1}$`).test(one.text), `кнопка не пересчиталась: «${one.text}»`);
      await h.click(h.page, '.rf .yes');
      await h.sleep(600);
      const after = await h.page.evaluate(() => ({
        rows: document.querySelectorAll('.rwho').length,
        note: document.querySelector('.rvdone')?.textContent ?? '',
      }));
      h.eq(after.rows, rows - 1, 'гость остался в очереди после приёма');
      h.ok(/Принято/.test(after.note), `нет сообщения о приёме: «${after.note}»`);
    },
  },
];
