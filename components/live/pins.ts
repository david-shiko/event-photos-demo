import Supercluster from 'supercluster';
import type { MapEvent } from '@/lib/data';
import { carryChip, mapName, placeNames, shrinkChip, stackList, STACK_NAMES, type LabelsEnv } from './chips';
import type { MapBase, Ref } from './mapcore';

type Marker = import('maplibre-gl').Marker;

export type Group = { items: MapEvent[]; lat: number; lng: number };

export type PinsEnv = MapBase &
  LabelsEnv & {
    groups: Ref<Group[]>;
    chipStock: Ref<Map<string, HTMLElement>>;
    cardMark: Ref<Marker | null>;
    pick: Ref<(id: string) => void>;
    cluster: Ref<(items: MapEvent[]) => void>;
    events: MapEvent[];
    dim: string[];
    activeId: string | null;
    open: boolean;
    setCardHost: (host: HTMLDivElement | null) => void;
    setBelow: (v: boolean) => void;
  };

/* два и больше мероприятий в одном пятне — стопка (design.md §3.5).
   Одиночный пин из кластера прятал соседей: их не было видно и некуда нажать. */
const STACK_MIN = 2;

/* пин растёт с зумом: на общем плане города он 48, на близком — 78.
   Верхняя граница — «в два раза крупнее прежних 38» (design.md §3.3). */
const PIN = (zoom: number) =>
  2 * Math.round(Math.max(48, Math.min(78, 48 + (zoom - 11) * 7.2)) / 2);

const spread = (items: MapEvent[]): Group => ({
  items,
  lat: items.reduce((s, e) => s + e.lat, 0) / items.length,
  lng: items.reduce((s, e) => s + e.lng, 0) / items.length,
});

/* пины: одна группа — один маркер. Пять и больше в пятне — стопка со счётчиком. */
export const syncPins = (env: PinsEnv) => {
  let dead = false;

  const sync = async () => {
    const maplibregl = await import('maplibre-gl');
    const m = env.map.current;
    if (dead || !m || !env.ready.current) return;

    /* один адрес — одна группа */
    const byVenue = new Map<string, MapEvent[]>();
    for (const e of env.events) {
      const key = e.venue;
      const bucket = byVenue.get(key);
      if (bucket) bucket.push(e);
      else byVenue.set(key, [e]);
    }
    const merged = [...byVenue.values()].map(spread);

    /* группировку считает supercluster — тот движок, что MapLibre держит внутри.
       Свой обход пикселей умел залипать: стопка не раскрывалась при зуме. */
    /* Группировка живёт по целым уровням зума, дробных supercluster не знает.
       Радиус считаем от того же уровня, а не от дробного зума: пока радиус рос
       внутри уровня, две близкие точки слипались на его середине и распадались
       на краю — при зуме это читалось как «кластер мигает». Размер пина
       остаётся плавным: он ничего не группирует. */
    const level = Math.max(0, Math.round(m.getZoom()));
    /* радиус — пин на входе в уровень: пара, которая на входе ещё слипается,
       остаётся стопкой, а разошедшаяся — двумя пинами. К концу уровня пины
       подрастают и могут соприкоснуться на пару пикселей — это меньшее зло,
       чем лишняя стопка там, где мероприятия уже стоят порознь. */
    const index = new Supercluster<{ ids: string[] }, { ids: string[] }>({
      radius: Math.max(58, PIN(level)),
      maxZoom: 14,
      /* копия обязательна: reduce мутирует аккумулятор, а он же — массив точки */
      map: (p) => ({ ids: [...p.ids] }),
      reduce: (acc, p) => {
        acc.ids = acc.ids.concat(p.ids);
      },
    });
    index.load(
      merged.map((g) => ({
        type: 'Feature' as const,
        properties: { ids: g.items.map((i) => i.id) },
        geometry: { type: 'Point' as const, coordinates: [g.lng, g.lat] },
      })),
    );

    /* зум наружу: по нему меряют размер пина и отлаживают кластеры */
    if (env.box.current) env.box.current.dataset.zoom = m.getZoom().toFixed(2);

    const byId = new Map(env.events.map((e) => [e.id, e]));
    const shown = index.getClusters([-180, -85, 180, 85], level);
    const next: Group[] = shown.map((f) => {
      const ids = f.properties.ids ?? [];
      const items = ids.map((id) => byId.get(id)).filter((e): e is MapEvent => !!e);
      const [lng, lat] = f.geometry.coordinates;
      return { items, lng, lat };
    });
    env.groups.current = next;

    const keys = new Set(next.map((g) => g.items.map((i) => i.id).sort().join('+')));
    /* снятые плашки — на склад: подпись переезжает на метку того же мероприятия */
    const stock = env.chipStock.current;
    stock.clear();
    env.pins.current.forEach((marker, key) => {
      if (!keys.has(key)) {
        const el = marker.getElement();
        const chip = el.querySelector<HTMLElement>('.nm');
        if (chip) for (const id of (el.dataset.ids ?? key).split('+')) stock.set(id, chip);
        marker.remove();
        env.pins.current.delete(key);
      }
    });

    next.forEach((g) => {
      const key = g.items.map((i) => i.id).sort().join('+');
      const stack = g.items.length >= STACK_MIN;
      const lead = g.items[0];
      let marker = env.pins.current.get(key);
      if (!marker) {
        const el = document.createElement('button');
        el.type = 'button';
        /* какие мероприятия в этой метке: по ним включается выделение без пересборки */
        el.dataset.ids = key;
        el.className = stack ? 'lstack' : `lpin ${lead.soon ? 'soon' : ''} ${lead.locked ? 'lock' : ''}`;
        if (stack) {
          el.dataset.venue = lead.venue;
          /* полный список мероприятий: подпись режет себя сама, если места мало */
          el.dataset.titles = JSON.stringify(g.items.map((i) => i.title));
          el.innerHTML =
            `<b>${g.items.length}</b><span class="nm nm-b">` +
            stackList(g.items.map((i) => i.title), STACK_NAMES) +
            `</span>`;
          carryChip(el, key, stock);
          el.addEventListener('click', (ev) => {
            /* «ещё N» — только развернуть список; лист стопки открывает тап по названию */
            const more = (ev.target as HTMLElement).closest?.('i.more');
            if (!more) {
              env.cluster.current(g.items);
              return;
            }
            ev.stopPropagation();
            const chip = el.querySelector<HTMLElement>('.nm');
            if (!chip) return;
            chip.innerHTML = g.items.map((i) => `<i>${mapName(i.title)}</i>`).join('');
            chip.classList.remove('nm-off');
            delete el.dataset.nmoff;
            el.dataset.expanded = '1';
            chip.style.width = '';
            delete el.dataset.fitted;
            shrinkChip(el);
            placeNames(env);
          });
        } else {
          const time = lead.when.split(', ')[1]?.split('–')[0] ?? '';
          el.innerHTML =
            `<span class="pc" ${lead.locked ? '' : `style="background-image:url('${lead.img}')"`}>` +
            `${lead.locked ? '⌂' : ''}</span>` +
            (lead.frames > 0 ? `<b>${lead.frames}</b>` : lead.soon ? `<b class="t">${time}</b>` : '') +
            `<span class="nm nm-b">${mapName(lead.title)}</span>`;
          carryChip(el, key, stock);
          el.addEventListener('click', () => env.pick.current(lead.id));
        }
        /* subpixelPositioning: иначе карта округляет маркер до целого пикселя на
           moveend — и после отпускания пальцев подписи сдвигаются на 1–2 px */
        marker = new maplibregl.Marker({ element: el, anchor: 'center', subpixelPositioning: true })
          .setLngLat([g.lng, g.lat])
          .addTo(m);
        env.pins.current.set(key, marker);
      }
      const el = marker.getElement();
      el.style.setProperty('--pin', `${PIN(m.getZoom())}px`);
      el.classList.toggle('dim', g.items.every((i) => env.dim.includes(i.id)));
    });

    /* выделение живёт на готовых маркерах: при заходе по ссылке карта ещё создаётся */
    const on = env.activeRef.current;
    env.pins.current.forEach((marker) => {
      const el = marker.getElement();
      el.classList.toggle('on', !!on && !!el.dataset.ids?.split('+').includes(on));
    });

    placeNames(env);
  };

  sync();
  /* плотность стопок зависит от зума: без пересчёта стопка не раскрывается.
     Карта создаётся в другом эффекте, поэтому вешаем обработчик и сразу,
     и по её готовности — сработает первый. */
  const onZoom = () => sync();
  /* Карта выглядит одинаково и с пальцами на экране, и после того, как их убрали:
     группы, размер пина и стороны подписей считаем на каждом кадре жеста.
     Раньше подписи ставились только на moveend — и после отпускания всё прыгало. */
  let frame = 0;
  const live = () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      sync();
    });
  };
  let hooked = false;
  const attach = () => {
    const mm = env.map.current;
    if (!mm || hooked) return;
    mm.on('zoomend', onZoom);
    mm.on('zoom', live);
    /* панорама тоже двигает подписи: край экрана и соседи меняются по ходу жеста */
    mm.on('move', live);
    mm.on('moveend', onZoom);
    hooked = true;
  };
  const onReady = () => {
    attach();
    sync();
  };
  attach();
  window.addEventListener('lmap-ready', onReady);
  return () => {
    dead = true;
    window.removeEventListener('lmap-ready', onReady);
    cancelAnimationFrame(frame);
    if (hooked) {
      env.map.current?.off('zoomend', onZoom);
      env.map.current?.off('zoom', live);
      env.map.current?.off('move', live);
      env.map.current?.off('moveend', onZoom);
    }
  };
};

/* выбранный пин: только класс на уже нарисованных маркерах.
   Пересобирать стопки из-за одного выделения незачем — это и был лишний ререндер. */
export const markActive = (env: PinsEnv) => {
  env.pins.current.forEach((marker) => {
    const el = marker.getElement();
    const on = env.activeId ? el.dataset.ids?.split('+').includes(env.activeId) : false;
    el.classList.toggle('on', !!on);
  });
  placeNames(env);
};

/* карточка — маркер карты: её двигает та же трансформация, что и пин,
   иначе она отстаёт от пина на кадр и «плывёт» при панораме.
   Сторону (над пином или под ним) пересчитываем только в конце жеста. */
export const syncCard = (env: PinsEnv) => {
  const m = env.map.current;
  const L = env.lib.current;
  if (!m || !L) return;
  const e = env.open ? env.events.find((x) => x.id === env.activeId) : null;

  if (!e) {
    env.cardMark.current?.remove();
    env.cardMark.current = null;
    return;
  }

  if (!env.cardMark.current) {
    const host = document.createElement('div');
    host.className = 'pincard-host';
    /* карточка выше пинов: соседний пин не должен перекрывать ссылку */
    host.style.zIndex = '600';
    env.cardMark.current = new L.Marker({ element: host, anchor: 'center', subpixelPositioning: true })
      .setLngLat([e.lng, e.lat])
      .addTo(m);
    env.setCardHost(host);
  }
  const mark = env.cardMark.current;
  mark.setLngLat([e.lng, e.lat]);
  const host = mark.getElement();
  /* карточка шире пина: у края экрана её сдвигаем внутрь, а хвостик оставляем на пине */
  const shift = () => {
    const w = m.getCanvas().clientWidth;
    const half = 126 + 12;
    const p = m.project([e.lng, e.lat]);
    const x = Math.min(Math.max(p.x, half), w - half);
    host.style.setProperty('--shift', `${Math.round(x - p.x)}px`);
  };

  const place = () => {
    const r = PIN(m.getZoom()) / 2 + 8;
    const p = m.project([e.lng, e.lat]);
    /* у верхнего края места над пином нет — карточка идёт под него */
    const down = p.y < 210;
    mark.setOffset([0, down ? r : -r]);
    env.setBelow(down);
    shift();
  };

  let raf = 0;
  const onMove = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(shift);
  };

  place();
  m.on('move', onMove);
  m.on('zoom', place);
  m.on('moveend', place);
  m.on('zoomend', place);
  m.on('resize', place);
  return () => {
    cancelAnimationFrame(raf);
    m.off('move', onMove);
    m.off('zoom', place);
    m.off('moveend', place);
    m.off('zoomend', place);
    m.off('resize', place);
  };
};
