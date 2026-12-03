// Общие хелперы проверок жестов: пустое место под два пальца и карточка пина.

/* Пустое место на карте с запасом в стороны: пинч ставит два пальца на ±95 px. */
export const wideSpot = (page, half = 100) =>
  page.evaluate((h) => {
    const c = document.querySelector('.maplibregl-canvas');
    if (!c) return null;
    const r = c.getBoundingClientRect();
    const free = (x, y) => {
      const el = document.elementFromPoint(x, y);
      return !!el && el.classList.contains('maplibregl-canvas');
    };
    for (let fy = 0.2; fy <= 0.6; fy += 0.04) {
      for (let fx = 0.34; fx <= 0.78; fx += 0.04) {
        const x = Math.round(r.x + r.width * fx);
        const y = Math.round(r.y + r.height * fy);
        if (free(x - h, y) && free(x, y) && free(x + h, y)) return { x, y };
      }
    }
    return null;
  }, half);

/* Пин, по которому курсор реально попадает: шапка и панель его не закрывают. */
export const hitPin = (page) =>
  page.evaluate(() => {
    for (const el of document.querySelectorAll('.lpin:not(.hide)')) {
      const r = el.getBoundingClientRect();
      const x = r.x + r.width / 2;
      const y = r.y + r.height / 2;
      const top = document.elementFromPoint(x, y);
      if (top && el.contains(top)) return { x, y, name: el.querySelector('.nm')?.textContent ?? '' };
    }
    return null;
  });

export const card = (page) =>
  page.evaluate(() => {
    const c = document.querySelector('.pincard');
    if (!c) return null;
    const r = c.getBoundingClientRect();
    return {
      text: c.querySelector('.pt')?.textContent ?? '',
      href: c.getAttribute('href'),
      marker: !!c.closest('.maplibregl-marker'),
      /* карточка сама — ссылка: второй тап по ней ведёт в мероприятие */
      tag: c.tagName,
      buttons: c.querySelectorAll('button').length,
      x: Math.round(r.x + r.width / 2),
      y: Math.round(r.y + r.height),
    };
  });
