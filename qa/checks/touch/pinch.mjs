// Жест двумя пальцами: стопки и подписи.

import { wideSpot, hitPin, card } from './helpers.mjs';
import { sleep } from '../../browser.mjs';

export default [
  {
    /* Стопки больше не раскрываются зумом: стопка — это один адрес. В жесте
       меняется только размер пина, и он растёт плавно, без скачков на moveend. */
    name: 'карта: пин растёт прямо в жесте',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin, .lstack').length > 0, 45000, 'пины');
      await sleep(900);
      const spot = await wideSpot(h.page);
      h.ok(!!spot, 'на карте нет свободного места');
      const sig = () =>
        h.page.evaluate(() => {
          const marks = [...document.querySelectorAll('.lpin, .lstack')];
          const w = Math.round(document.querySelector('.lpin .pc')?.getBoundingClientRect().width ?? 0);
          return marks.map((el) => (el.classList.contains('lstack') ? 'S' + el.querySelector('b')?.textContent : 'P')).join(',') + '|' + w;
        });
      const before = await sig();
      const cdp = await h.page.context().newCDPSession(h.page);
      const pts = (d) => [
        { x: Math.round(spot.x - d / 2), y: spot.y, id: 1 },
        { x: Math.round(spot.x + d / 2), y: spot.y, id: 2 },
      ];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(60) });
      const during = [];
      for (let i = 1; i <= 6; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(60 + i * 55) });
        await sleep(240);
        during.push(await sig());
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await cdp.detach();
      await sleep(700);
      const widths = during.map((x) => Number(x.split('|')[1]));
      h.ok(widths.every((w, i) => i === 0 || w >= widths[i - 1]), `пин дёргается в жесте: ${widths.join(' → ')}`);
      h.ok(widths[widths.length - 1] > Number(before.split('|')[1]) + 4, `пин не вырос в жесте: ${before.split('|')[1]} → ${widths[widths.length - 1]}`);
    },
  },
  {
    /* Подписи пересчитываются один раз — на отпускании. Пока пальцы на карте,
       сторона и видимость плашек не меняются: именно смена на каждом кадре
       читалась как мигание. После отпускания раскладка встаёт и больше не едет. */
    name: 'карта: с пальцами и без — одно и то же',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin, .lstack').length > 0, 45000, 'пины');
      await sleep(1600);
      const spot = await wideSpot(h.page);
      h.ok(!!spot, 'на карте нет места для пинча');
      const sig = () =>
        h.page.evaluate(() =>
          [...document.querySelectorAll('.lpin, .lstack')]
            .map((el) => {
              const chip = el.querySelector('.nm');
              const side = [...chip.classList].filter((c) => /^nm-(b|r|l|t|off)$/.test(c)).join(',');
              const r = el.getBoundingClientRect();
              return {
                text: chip.textContent.trim(),
                ids: el.dataset.ids,
                side,
                x: Math.round(r.x),
                y: Math.round(r.y),
              };
            })
            .sort((a, b) => a.text.localeCompare(b.text)),
        );
      const look = (rows) => rows.map((r) => `${r.ids}:${r.side}`).join('|');
      const cdp = await h.page.context().newCDPSession(h.page);
      const pts = (d) => [
        { x: Math.round(spot.x - d / 2), y: spot.y, id: 1 },
        { x: Math.round(spot.x + d / 2), y: spot.y, id: 2 },
      ];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(60) });
      const frames = [];
      for (let i = 1; i <= 6; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(60 + i * 20) });
        await sleep(120);
        frames.push(await sig());
      }
      /* кадр снят, пока пальцы ещё на экране: ровно это видит человек */
      await sleep(400);
      const mid = await sig();
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await cdp.detach();
      await sleep(900);
      const after = await sig();
      await sleep(500);
      const later = await sig();

      /* в жесте подписи не переставляются и не гаснут: стопки пересобираются
         один раз, на отпускании */
      const looks = frames.map(look);
      for (let i = 1; i < looks.length; i++) h.eq(looks[i], looks[0], `подписи изменились на кадре ${i} жеста`);
      h.eq(look(mid), look(frames[0]), 'подпись изменилась перед отпусканием');
      /* после отпускания раскладка встаёт и не ездит */
      h.eq(look(after), look(later), 'подписи поменялись уже после отпускания');
      for (let i = 0; i < after.length; i++) {
        h.eq(after[i].x, later[i].x, `подпись «${after[i].text}» уехала по x после отпускания`);
        h.eq(after[i].y, later[i].y, `подпись «${after[i].text}» уехала по y после отпускания`);
      }
    },
  },
];
