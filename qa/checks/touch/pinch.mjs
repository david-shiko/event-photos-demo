// Жест двумя пальцами: стопки и подписи.

import { wideSpot, hitPin, card } from './helpers.mjs';
import { sleep } from '../../browser.mjs';

export default [
  {
    name: 'стопки: раскладываются прямо в жесте',
    run: async (h) => {
      await h.go('/');
      await h.waitFor(() => document.querySelectorAll('.lpin, .lstack').length > 0, 45000, 'пины');
      await sleep(900);
      const spot = await wideSpot(h.page);
      h.ok(!!spot, 'на карте нет свободного места');
      const sig = () =>
        h.page.evaluate(() => {
          const marks = [...document.querySelectorAll('.lpin, .lstack')];
          const w = Math.round(marks[0]?.querySelector('.pc')?.getBoundingClientRect().width ?? 0);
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
      const changed = during.filter((x) => x !== before).length;
      h.ok(changed >= 2, `пока пальцы на карте, ничего не пересчиталось: ${before} → ${during.join(' / ')}`);
    },
  },
  {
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
              return [chip.textContent.trim(), side, Math.round(r.x), Math.round(r.y)];
            })
            .sort((a, b) => a[0].localeCompare(b[0])),
        );
      const cdp = await h.page.context().newCDPSession(h.page);
      const pts = (d) => [
        { x: Math.round(spot.x - d / 2), y: spot.y, id: 1 },
        { x: Math.round(spot.x + d / 2), y: spot.y, id: 2 },
      ];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(60) });
      for (let i = 1; i <= 6; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(60 + i * 20) });
        await sleep(120);
      }
      /* кадр снят, пока пальцы ещё на экране: ровно это видит человек */
      await sleep(400);
      const mid = await sig();
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await cdp.detach();
      await sleep(900);
      const after = await sig();
      h.eq(mid.length, after.length, 'пока пальцы на карте, пинов другое число');
      for (let i = 0; i < after.length; i++) {
        h.eq(mid[i][0], after[i][0], `подпись №${i} пропала в жесте`);
        h.eq(mid[i][1], after[i][1], `подпись «${after[i][0]}» в жесте стоит не с той стороны`);
        /* ни пикселя: маркеры больше не округляются на moveend */
        h.eq(mid[i][2], after[i][2], `подпись «${after[i][0]}» уехала по x после отпускания`);
        h.eq(mid[i][3], after[i][3], `подпись «${after[i][0]}» уехала по y после отпускания`);
      }
    },
  },
];
