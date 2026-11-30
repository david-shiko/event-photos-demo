'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import Link from 'next/link';
import Supercluster from 'supercluster';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { asset, plural, type MapEvent } from '@/lib/data';
import { loadStyle } from '@/lib/mapstyle';

export type Blank = { lat: number; lng: number };

type Props = {
  events: MapEvent[];
  dim?: string[];
  activeId: string | null;
  open: boolean;
  /** точка, где держали палец: на ней же встанет новый вечер */
  blank: Blank | null;
  onPick: (id: string) => void;
  onCollapse: () => void;
  onCluster: (items: MapEvent[]) => void;
  onBlank: (point: Blank) => void;
  /** уходим в вечер: карта запомнит окно и камеру, чтобы вернуться туда же */
  onNavigate?: () => void;
};

/* Снимок карты на уходе с экрана: возврат «назад» показывает знакомый кадр сразу,
   пока под ним поднимается живая карта. Живёт в модуле — переход на вечер и обратно
   не перезагружает страницу, значит модуль переживает оба монтирования.
   Годен только к той же камере: иначе на секунду показали бы чужую карту. */
let poster: { url: string; lng: number; lat: number; zoom: number } | null = null;

const STYLE = 'https://tiles.openfreemap.org/styles/positron';
const CENTER: [number, number] = [37.628, 55.7505];
/* два и больше вечера в одном пятне — стопка (design.md §3.5).
   Одиночный пин из кластера прятал соседей: их не было видно и некуда нажать. */
const STACK_MIN = 2;
/* держим 600 мс: короче — срабатывает при панораме, длиннее — палец устаёт */
const HOLD = 600;
/* кольцо появляется через 160 мс: на короткий тап его не видно вовсе */
const SHOW_RING = 160;
const SLOP = 10;
/* пин растёт с зумом: на общем плане города он 48, на близком — 78.
   Верхняя граница — «в два раза крупнее прежних 38» (design.md §3.3). */
const PIN = (zoom: number) =>
  2 * Math.round(Math.max(48, Math.min(78, 48 + (zoom - 11) * 7.2)) / 2);
/* под пальцем кнопка, пин или карточка — это уже не «пустое место» */
const BUSY = 'a, button, .maplibregl-ctrl, .maplibregl-marker';
/* название под пином режем по символам: длинный заголовок расползается по карте */
const MAP_NAME = 40;
/* Подпись стопки перечисляет вечера; если места мало, остаток уходит под «ещё N»,
   а полный список открывает тап по стопке. */
const mapName = (s: string) => (s.length > MAP_NAME ? `${s.slice(0, MAP_NAME - 1).trimEnd()}…` : s);

type Group = { items: MapEvent[]; lat: number; lng: number };

const overlap = (a: DOMRect, b: DOMRect) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

const spread = (items: MapEvent[]): Group => ({
  items,
  lat: items.reduce((s, e) => s + e.lat, 0) / items.length,
  lng: items.reduce((s, e) => s + e.lng, 0) / items.length,
});

export default function LiveMap({
  events,
  dim = [],
  activeId,
  open,
  blank,
  onPick,
  onCollapse,
  onCluster,
  onBlank,
  onNavigate,
}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<import('maplibre-gl').Map | null>(null);
  const lib = useRef<typeof import('maplibre-gl') | null>(null);
  const pins = useRef<Map<string, import('maplibre-gl').Marker>>(new Map());
  /* плашки подписей переживают пересборку групп: при распаде стопки подпись переезжает
     на ведущий пин, а не гаснет и не появляется заново */
  const chipStock = useRef(new Map<string, HTMLElement>());
  const groups = useRef<Group[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [cardWait, setCardWait] = useState(false);
  /* карточка живёт в маркере карты, поэтому её положение задаёт не React, а сама карта */
  const [cardHost, setCardHost] = useState<HTMLDivElement | null>(null);
  const [below, setBelow] = useState(false);
  const cardMark = useRef<import('maplibre-gl').Marker | null>(null);
  /* кольцо под пальцем, пока идёт удержание */
  const [press, setPress] = useState<{ x: number; y: number } | null>(null);
  const [ring, setRing] = useState<{ x: number; y: number } | null>(null);
  const pick = useRef(onPick);
  const cluster = useRef(onCluster);
  const blankFn = useRef(onBlank);
  const collapse = useRef(onCollapse);
  const ready = useRef(false);
  const initial = useRef(events);
  const observer = useRef<ResizeObserver | null>(null);
  const startZoom = useRef(13);
  /* приход «назад» из вечера: камеру ставим туда, где человек был, а не в общий охват.
     Читаем один раз при монтировании — родитель снимает метку в своём эффекте. */
  const restoreCam = useRef<{ lng: number; lat: number; zoom: number } | null>(
    (() => {
      try {
        if (sessionStorage.getItem('ep:map-back') !== '1') return null;
        if (new URLSearchParams(window.location.search).get('pin')) return null;
        const raw = JSON.parse(sessionStorage.getItem('ep:map-cam') ?? 'null') as
          | { lng?: number; lat?: number; zoom?: number }
          | null;
        if (!raw) return null;
        const { lng, lat, zoom } = raw;
        if (![lng, lat, zoom].every((v) => typeof v === 'number' && Number.isFinite(v))) return null;
        return { lng: lng as number, lat: lat as number, zoom: zoom as number };
      } catch {
        return null;
      }
    })(),
  );
  /* снимок прежней карты показываем сразу — возврат не мигает пустотой.
     Годен, пока камера та же: её восстановление мы уже прочитали выше. */
  const [posterUrl, setPosterUrl] = useState<string | null>(() => {
    const cam = restoreCam.current;
    if (!cam || !poster) return null;
    const same =
      Math.abs(cam.lng - poster.lng) < 1e-3 &&
      Math.abs(cam.lat - poster.lat) < 1e-3 &&
      Math.abs(cam.zoom - poster.zoom) < 0.05;
    return same ? poster.url : null;
  });

  /* выбранный вечер читаем из ref: подписи расставляются без пересборки пинов */
  const activeRef = useRef<string | null>(activeId);
  activeRef.current = activeId;
  pick.current = onPick;
  cluster.current = onCluster;
  blankFn.current = onBlank;
  collapse.current = onCollapse;

  /* Подписи расставляются как text-variable-anchor в MapLibre: у каждой четыре стороны,
     берём ту, где меньше перекрытий с пинами и уже занятыми подписями. Коллизии MapLibre
     считает только для symbol-слоёв, а пины здесь — DOM-маркеры, поэтому стороны перебираем сами. */
  const SIDES = ['nm-b', 'nm-t', 'nm-r', 'nm-l'];
  /* сторона запоминается за группой вечеров: при зуме стопка может развалиться и собраться
     заново, а подпись не должна от этого перескакивать на другую сторону.
     Живёт в ref: новый Map на каждый рендер стирал бы память. */
  const sides = useRef(new Map<string, string>()).current;

  const area = (a: DOMRect, b: DOMRect) =>
    Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
    Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

  /* В стопке не больше пяти названий: остальное — «ещё N». Место тоже режет список,
     но потолок в пять стоит всегда, чтобы подпись не превращалась в простыню. */
  const STACK_NAMES = 5;
  const stackList = (titles: string[], n: number) =>
    titles.slice(0, n).map((t) => `<i>${mapName(t)}</i>`).join('') +
    (titles.length > n ? `<i class="more">ещё ${titles.length - n}</i>` : '');

  /* Плашка по ширине самой длинной строки: у длинного названия коробка упиралась
     в max-width и оставалась шире текста — «Фотопрогулка по Бауманской» висела
     с воздухом по бокам. Меряем строки и сужаем до них. */
  const SHRINK_PAD = 12; /* 4 px поля с двух сторон плюс запас на округление */
  const shrinkChip = (el: HTMLElement) => {
    const chip = el.querySelector<HTMLElement>('.nm');
    if (!chip) return;
    let want = 0;
    if (el.classList.contains('lstack')) {
      const rows = [...chip.querySelectorAll('i')];
      want = Math.max(0, ...rows.map((r) => r.scrollWidth));
    } else {
      const range = document.createRange();
      range.selectNodeContents(chip);
      want = Math.max(0, ...Array.from(range.getClientRects()).map((r) => r.width));
    }
    if (!want) return;
    const max = chip.getBoundingClientRect().width;
    const target = Math.min(max, Math.ceil(want) + SHRINK_PAD);
    if (target > 24 && target < max - 1) chip.style.width = `${target}px`;
  };

  /* Метка стопки пересоздаётся, когда меняется состав группы: на распаде пара «а+б»
     становится двумя метками. Плашку переносим на ту метку, где остался тот же вечер,
     иначе в момент распаковки старая подпись гасла, а новая появлялась заново — мигала. */
  const carryChip = (el: HTMLElement, key: string, stock: Map<string, HTMLElement>) => {
    const fresh = el.querySelector<HTMLElement>('.nm');
    if (!fresh) return;
    let chip: HTMLElement | undefined;
    for (const id of key.split('+')) {
      const hit = stock.get(id);
      if (hit) {
        chip = hit;
        break;
      }
    }
    if (!chip || chip === fresh) return;
    /* одну плашку нельзя отдать двум меткам: после распада стопки пара вечеров
       помнит один и тот же элемент */
    for (const [id, held] of stock) if (held === chip) stock.delete(id);
    /* переехавшая подпись держит место первой: соседняя появится, когда разойдутся.
       Приоритет живёт ровно одну расстановку: в кадре распада метки ещё на одном месте
       и перекрытие зашкаливает — плашка мигала именно там. Дальше решает геометрия,
       иначе подпись висела бы поверх соседа лишние кадры. */
    el.dataset.fresh = '1';
    fresh.replaceWith(chip);
    chip.className = fresh.className;
    chip.innerHTML = fresh.innerHTML;
    /* ширину и сторону считаем заново: текст и соседи другие */
    chip.style.width = '';
    /* первый кадр без плавности: плашка не проявляется из прозрачности, а просто стоит */
    chip.style.transition = 'none';
    requestAnimationFrame(() => {
      chip.style.transition = '';
    });
  };

  const placeNames = () => {
    const marks = [...pins.current.values()].map((mk) => mk.getElement());
    if (!marks.length) return;
    const sel = activeRef.current;
    const circles = new Map(marks.map((el) => [el, el.getBoundingClientRect()]));
    const isStack = (el: HTMLElement) => el.classList.contains('lstack');
    /* порядок: стопки, потом только что переехавшие подписи, потом экранная геометрия.
       Один и тот же набор пинов даёт те же стороны и после панорамы, и после смены фокуса;
       приоритет переехавшей подписи живёт только пока идёт разъезд, иначе он перебивает
       обычный порядок и соседняя подпись гаснет без причины. */
    marks.sort((a, b) => {
      const ea = a.dataset.expanded === '1' ? 0 : 1;
      const eb = b.dataset.expanded === '1' ? 0 : 1;
      if (ea !== eb) return ea - eb;
      if (isStack(a) !== isStack(b)) return isStack(a) ? -1 : 1;
      const ka = a.dataset.fresh === '1' ? 0 : 1;
      const kb = b.dataset.fresh === '1' ? 0 : 1;
      if (ka !== kb) return ka - kb;
      const ra = circles.get(a)!;
      const rb = circles.get(b)!;
      return ra.top - rb.top || ra.left - rb.left;
    });
    const taken: DOMRect[] = [];
    /* раскрытый список читается один: соседние плашки под ним уступают место —
       иначе они рисуются поверх и режут названия, ради которых нажали «ещё» */
    const opened = marks
      .filter((el) => el.dataset.expanded === '1')
      .map((el) => el.querySelector<HTMLElement>('.nm')?.getBoundingClientRect())
      .filter((r): r is DOMRect => !!r);

    for (const el of marks) {
      const chip = el.querySelector<HTMLElement>('.nm');
      if (!chip) continue;
      const others = [...circles.entries()].filter(([o]) => o !== el).map(([, r]) => r);
      /* открытая карточка называет вечер сама: её подпись под пином не нужна */
      if (!isStack(el) && sel && el.dataset.ids?.split('+').includes(sel)) {
        chip.classList.add('nm-off');
        delete el.dataset.fresh;
        continue;
      }
      if (!el.dataset.fitted) {
        el.dataset.fitted = '1';
        shrinkChip(el);
      }
      if (el.dataset.expanded !== '1' && opened.some((r) => area(r, chip.getBoundingClientRect()) > 0)) {
        chip.classList.add('nm-off');
        delete el.dataset.fresh;
        continue;
      }
      const scores: Record<string, number> = {};
      const rects: Record<string, DOMRect> = {};
      const pins: Record<string, number> = {};
      const labels: Record<string, number> = {};
      for (const side of SIDES) {
        chip.className = `nm ${side}`;
        const r = chip.getBoundingClientRect();
        /* накрыть чужой пин хуже, чем другую подпись: пины важнее */
        const overPin = others.reduce((n, o) => n + area(r, o), 0) * 3;
        const overLabel = taken.reduce((n, t) => n + area(r, t), 0);
        /* порядок сторон — это и есть приоритет: вниз, вверх, вправо, влево */
        rects[side] = r;
        pins[side] = overPin;
        labels[side] = overLabel;
        scores[side] = overPin + overLabel + SIDES.indexOf(side) * 120;
      }
      const best = SIDES.reduce((a, b) => (scores[b] < scores[a] ? b : a), SIDES[0]);
      /* Сторона не перескакивает от лёгкого выигрыша соседней: при зуме размеры меняются
         каждый кадр, и без запаса подпись прыгала с боку на бок. Меняем только тогда,
         когда новая сторона заметно свободнее — примерно пятая часть площади плашки. */
      /* помним сторону за ведущим вечером группы: состав стопки при зуме меняется,
         а подпись должна остаться на своей стороне */
      const group = el.dataset.ids?.split('+')[0] ?? '';
      const prevSide = el.dataset.side ?? sides.get(group);
      /* Сторона не меняется никогда, как только выбрана: при зуме размеры пинов и состав
         стопок меняются каждый кадр, и перескок читался как «подпись прыгает». Если на своей
         стороне плашка не читается — она уступает место, а не переезжает. */
      const side = prevSide && rects[prevSide] ? prevSide : best;
      const size = rects[side].width * rects[side].height;
      chip.className = `nm ${side}`;
      el.dataset.side = side;
      sides.set(group, side);
      /* Подпись, которую почти целиком закрыли пин или соседняя подпись, не читается.
         Уход и возврат идут по разным порогам: площадь перекрытия меняется каждый кадр
         (пин растёт непрерывно), и на одной границе подпись гасла и возвращалась через
         кадр — при зуме это читалось как мигание. Обратно подпись выходит, только когда
         стало заметно свободнее: перекрытие меньше 0.7 от порога ухода. */
      const cover = Math.max(pins[side] / (size * 0.55), labels[side] / (size * 0.85));
      const hidden = el.dataset.nmoff === '1';
      /* в кадре переезда подпись не гаснет: метки ещё на одном месте */
      const grace = el.dataset.fresh === '1' || el.dataset.expanded === '1';
      delete el.dataset.fresh;
      if (!grace && cover > (hidden ? 0.7 : 1)) {
        el.dataset.nmoff = '1';
        chip.classList.add('nm-off');
      } else {
        delete el.dataset.nmoff;
        chip.classList.remove('nm-off');
        taken.push(rects[side]);
      }
    }
  };

  useEffect(() => {
    let dead = false;

    (async () => {
      const maplibregl = await import('maplibre-gl');
      if (dead || !box.current) return;

      maplibregl.setWorkerUrl(asset('/maplibre-gl-worker.mjs'));

      /* подложка: открытый стиль openfreemap, перекрашенный в светлую привычную схему */
      const style = await loadStyle(STYLE);

      const m = new maplibregl.Map({
        container: box.current,
        style,
        center: CENTER,
        zoom: 12.6,
        attributionControl: false,
        /* снимок экрана для мгновенного возврата: без этого буфера canvas отдаёт пустоту */
        canvasContextAttributes: { preserveDrawingBuffer: true },
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
      });
      map.current = m;
      lib.current = maplibregl;
      m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

      /* нажатие по пустому месту закрывает карточку — обычное поведение карты.
         Клик по пину или карточке приходит сюда же через контейнер: его не трогаем. */
      m.on('click', (e) => {
        const t = e.originalEvent?.target;
        if (t instanceof Element && t.closest('.maplibregl-marker')) return;
        collapse.current();
      });

      const ro = new ResizeObserver(() => m.resize());
      ro.observe(box.current);
      observer.current = ro;

      /* Кадр карты снимаем сразу, пока она жива: при уходе с экрана React уже снял
         контейнер, и canvas отдаёт пустышку 800×600 вместо картинки. Копим на idle
         и на конце жеста — тогда снимок совпадает с камерой, которую восстановим. */
      let shotAt = 0;
      const grab = () => {
        const now = Date.now();
        if (now - shotAt < 300) return;
        shotAt = now;
        try {
          const c = m.getCanvas();
          if (!c.width) return;
          const at = m.getCenter();
          poster = {
            url: c.toDataURL('image/jpeg', 0.85),
            lng: at.lng,
            lat: at.lat,
            zoom: m.getZoom(),
          };
        } catch {
          /* canvas без буфера или тайлы с чужого домена: обойдёмся без снимка */
        }
      };

      m.on('idle', grab);
      m.on('moveend', () => {
        grab();
        try {
          const c = m.getCenter();
          sessionStorage.setItem(
            'ep:map-cam',
            JSON.stringify({ lng: c.lng, lat: c.lat, zoom: m.getZoom() }),
          );
        } catch {
          /* приватный режим: камера не запомнится */
        }
      });

      m.on('load', () => {
        ready.current = true;
        setLoaded(true);
        /* живая карта уже умеет рисовать: снимок уходит, но не раньше первого idle —
           иначе между снимком и тайлами мелькает пустое полотно */
        m.once('idle', () => {
          if (!dead) setPosterUrl(null);
        });
        window.setTimeout(() => {
          if (!dead) setPosterUrl(null);
        }, 1600);

        m.setPadding({ top: 124, bottom: 208, left: 14, right: 14 });

        m.getStyle()?.layers?.forEach((l) => {
          if (l.type !== 'symbol') return;
          const field = (l.layout as Record<string, unknown> | undefined)?.['text-field'];
          if (!field) return;
          try {
            m.setLayoutProperty(l.id, 'text-field', ['coalesce', ['get', 'name:ru'], ['get', 'name']]);
          } catch {
            /* слой не поддерживает — оставляем как есть */
          }
        });

        const cam0 = restoreCam.current;
        if (cam0) {
          startZoom.current = cam0.zoom;
          m.jumpTo({ center: [cam0.lng, cam0.lat], zoom: cam0.zoom });
        }

        const pts = initial.current.map((e) => [e.lng, e.lat] as [number, number]);
        if (!cam0 && pts.length > 1) {
          const b = new maplibregl.LngLatBounds(pts[0], pts[0]);
          pts.slice(1).forEach((pt) => b.extend(pt));
          /* охват считаем по размеру полотна: fitBounds до первого resize врёт */
          /* пины крупные: на общем плане города они слипаются, поэтому стартуем ближе */
          const cam = m.cameraForBounds(b, { padding: 0 });
          if (cam?.center) {
            startZoom.current = Math.min((cam.zoom ?? 13) + 0.85, 13.4);
            m.jumpTo({ center: cam.center, zoom: startZoom.current });
          }
        }

        m.resize();
        window.dispatchEvent(new Event('lmap-ready'));
      });

    })();

    return () => {
      dead = true;
      observer.current?.disconnect();
      ready.current = false;
      pins.current.clear();
      map.current?.remove();
      map.current = null;
    };
  }, []);

  /* пины: одна группа — один маркер. Пять и больше в пятне — стопка со счётчиком. */
  useEffect(() => {
    let dead = false;

    const sync = async () => {
      const maplibregl = await import('maplibre-gl');
      const m = map.current;
      if (dead || !m || !ready.current) return;

      /* один адрес — одна группа */
      const byVenue = new Map<string, MapEvent[]>();
      for (const e of events) {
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
         чем лишняя стопка там, где вечера уже стоят порознь. */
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
      if (box.current) box.current.dataset.zoom = m.getZoom().toFixed(2);

      const byId = new Map(events.map((e) => [e.id, e]));
      const shown = index.getClusters([-180, -85, 180, 85], level);
      const next: Group[] = shown.map((f) => {
        const ids = f.properties.ids ?? [];
        const items = ids.map((id) => byId.get(id)).filter((e): e is MapEvent => !!e);
        const [lng, lat] = f.geometry.coordinates;
        return { items, lng, lat };
      });
      groups.current = next;

      const keys = new Set(next.map((g) => g.items.map((i) => i.id).sort().join('+')));
      /* снятые плашки — на склад: подпись переезжает на метку того же вечера */
      const stock = chipStock.current;
      stock.clear();
      pins.current.forEach((marker, key) => {
        if (!keys.has(key)) {
          const el = marker.getElement();
          const chip = el.querySelector<HTMLElement>('.nm');
          if (chip) for (const id of (el.dataset.ids ?? key).split('+')) stock.set(id, chip);
          marker.remove();
          pins.current.delete(key);
        }
      });

      next.forEach((g) => {
        const key = g.items.map((i) => i.id).sort().join('+');
        const stack = g.items.length >= STACK_MIN;
        const lead = g.items[0];
        let marker = pins.current.get(key);
        if (!marker) {
          const el = document.createElement('button');
          el.type = 'button';
          /* какие вечера в этой метке: по ним включается выделение без пересборки */
          el.dataset.ids = key;
          el.className = stack ? 'lstack' : `lpin ${lead.soon ? 'soon' : ''} ${lead.locked ? 'lock' : ''}`;
          if (stack) {
            el.dataset.venue = lead.venue;
            /* полный список вечеров: подпись режет себя сама, если места мало */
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
                cluster.current(g.items);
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
              placeNames();
            });
          } else {
            const time = lead.when.split(', ')[1]?.split('–')[0] ?? '';
            el.innerHTML =
              `<span class="pc" ${lead.locked ? '' : `style="background-image:url('${lead.img}')"`}>` +
              `${lead.locked ? '⌂' : ''}</span>` +
              (lead.frames > 0 ? `<b>${lead.frames}</b>` : lead.soon ? `<b class="t">${time}</b>` : '') +
              `<span class="nm nm-b">${mapName(lead.title)}</span>`;
            carryChip(el, key, stock);
            el.addEventListener('click', () => pick.current(lead.id));
          }
          /* subpixelPositioning: иначе карта округляет маркер до целого пикселя на
             moveend — и после отпускания пальцев подписи сдвигаются на 1–2 px */
          marker = new maplibregl.Marker({ element: el, anchor: 'center', subpixelPositioning: true })
            .setLngLat([g.lng, g.lat])
            .addTo(m);
          pins.current.set(key, marker);
        }
        const el = marker.getElement();
        el.style.setProperty('--pin', `${PIN(m.getZoom())}px`);
        el.classList.toggle('dim', g.items.every((i) => dim.includes(i.id)));
      });

      /* выделение живёт на готовых маркерах: при заходе по ссылке карта ещё создаётся */
      const on = activeRef.current;
      pins.current.forEach((marker) => {
        const el = marker.getElement();
        el.classList.toggle('on', !!on && !!el.dataset.ids?.split('+').includes(on));
      });

      placeNames();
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
      const mm = map.current;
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
        map.current?.off('zoomend', onZoom);
        map.current?.off('zoom', live);
        map.current?.off('move', live);
        map.current?.off('moveend', onZoom);
      }
    };
  }, [events, dim]);


  /* выбранный пин: только класс на уже нарисованных маркерах.
     Пересобирать стопки из-за одного выделения незачем — это и был лишний ререндер. */
  useEffect(() => {
    pins.current.forEach((marker) => {
      const el = marker.getElement();
      const on = activeId ? el.dataset.ids?.split('+').includes(activeId) : false;
      el.classList.toggle('on', !!on);
    });
    placeNames();
    /* cardHost в зависимостях: карточка монтируется отдельным эффектом, и без этого
       подписи успевали встать на её место и съесть тап по ссылке */
  }, [activeId, open, events, loaded, cardHost]);

  /* карточка — маркер карты: её двигает та же трансформация, что и пин,
     иначе она отстаёт от пина на кадр и «плывёт» при панораме.
     Сторону (над пином или под ним) пересчитываем только в конце жеста. */
  useEffect(() => {
    const m = map.current;
    const L = lib.current;
    if (!m || !L) return;
    const e = open ? events.find((x) => x.id === activeId) : null;

    if (!e) {
      cardMark.current?.remove();
      cardMark.current = null;
      return;
    }

    if (!cardMark.current) {
      const host = document.createElement('div');
      host.className = 'pincard-host';
      /* карточка выше пинов: соседний пин не должен перекрывать ссылку */
      host.style.zIndex = '600';
      cardMark.current = new L.Marker({ element: host, anchor: 'center', subpixelPositioning: true })
        .setLngLat([e.lng, e.lat])
        .addTo(m);
      setCardHost(host);
    }
    const mark = cardMark.current;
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
      setBelow(down);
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
  }, [activeId, open, events, loaded]);

  /* точка создания держится за картой сама: кольцо — обычный DOM, его надо двигать */
  useEffect(() => {
    const m = map.current;
    if (!m || !blank) {
      setRing(null);
      return;
    }
    let id = 0;
    const show = () => {
      cancelAnimationFrame(id);
      id = requestAnimationFrame(() => {
        const p = m.project([blank.lng, blank.lat]);
        setRing({ x: p.x, y: p.y });
      });
    };
    show();
    m.on('move', show);
    m.on('zoom', show);
    m.on('resize', show);
    return () => {
      cancelAnimationFrame(id);
      m.off('move', show);
      m.off('zoom', show);
      m.off('resize', show);
    };
  }, [blank, loaded]);

  /* Выбранный вечер — в центр, если уехал за край.
     Отступ по бокам больше половины карточки: она шире пина и иначе липнет к краю.
     Карточка висит на пине, поэтому во время подъезда камеры она едет вместе с ним:
     если показать её сразу, выходит «открылась и прыгнула». Ждём конца подъезда. */
  useEffect(() => {
    const e = events.find((x) => x.id === activeId);
    if (!e) {
      setCardWait(false);
      return;
    }
    const m = map.current;
    if (!m || !ready.current) return;
    const p = m.project([e.lng, e.lat]);
    const pad = 100;
    const out = p.x < pad || p.y < 120 || p.x > m.getCanvas().clientWidth - pad || p.y > 420;
    if (!out) {
      setCardWait(false);
      return;
    }
    setCardWait(true);
    let timer = 0;
    const done = () => {
      window.clearTimeout(timer);
      setCardWait(false);
    };
    /* страховка: moveend не придёт, если камера уже стоит на месте */
    timer = window.setTimeout(done, 700);
    m.once('moveend', done);
    m.easeTo({ center: [e.lng, e.lat], duration: 450 });
    return () => {
      window.clearTimeout(timer);
      m.off('moveend', done);
    };
  }, [activeId, events]);

  /* длинное нажатие на пустую карту: новый вечер встаёт ровно в эту точку.
     Жест уступает панораме, пинчу и любому элементу под пальцем. */
  useEffect(() => {
    const m = map.current;
    const el = box.current;
    if (!m || !el || !loaded) return;

    let timer = 0;
    let ringTimer = 0;
    let from: { id: number; x: number; y: number } | null = null;
    let fired = 0;
    /* пальцы на экране: второй — это уже пинч, удержание уступает */
    const fingers = new Set<number>();

    const stop = () => {
      if (timer) window.clearTimeout(timer);
      if (ringTimer) window.clearTimeout(ringTimer);
      timer = 0;
      ringTimer = 0;
      from = null;
      setPress(null);
    };

    const down = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      fingers.add(e.pointerId);
      if (fingers.size > 1) {
        stop();
        return;
      }
      if ((e.target as Element | null)?.closest(BUSY)) return;
      stop();
      const id = e.pointerId;
      from = { id, x: e.clientX, y: e.clientY };
      const r0 = el.getBoundingClientRect();
      /* кольцо показываем только когда нажатие уже похоже на удержание:
         на короткий тап не должно быть ни точки, ни вспышки */
      ringTimer = window.setTimeout(() => setPress({ x: e.clientX - r0.left, y: e.clientY - r0.top }), SHOW_RING);
      timer = window.setTimeout(() => {
        timer = 0;
        /* таймер, переживший свой палец, не должен ничего создавать */
        if (from?.id !== id) return;
        from = null;
        const r = el.getBoundingClientRect();
        const p = m.unproject([e.clientX - r.left, e.clientY - r.top]);
        fired = Date.now();
        navigator.vibrate?.(15);
        setPress(null);
        blankFn.current({ lat: p.lat, lng: p.lng });
      }, HOLD);
    };

    const move = (e: PointerEvent) => {
      if (!from || e.pointerId !== from.id) return;
      if (Math.abs(e.clientX - from.x) > SLOP || Math.abs(e.clientY - from.y) > SLOP) stop();
    };

    const up = (e: PointerEvent) => {
      fingers.delete(e.pointerId);
      if (from?.id === e.pointerId) stop();
    };

    const leave = (e: PointerEvent) => {
      if (from?.id === e.pointerId) stop();
    };

    /* после удержания браузер всё равно шлёт click — он открыл бы чужой вечер под пальцем */
    const swallow = (e: MouseEvent) => {
      if (Date.now() - fired > 700) return;
      e.stopPropagation();
      e.preventDefault();
    };
    const menu = (e: Event) => e.preventDefault();

    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('click', swallow, true);
    el.addEventListener('contextmenu', menu);
    /* панорама и зум гасят удержание, даже если палец почти не сдвинулся */
    m.on('movestart', stop);
    m.on('dragstart', stop);
    m.on('zoomstart', stop);
    return () => {
      stop();
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('click', swallow, true);
      el.removeEventListener('contextmenu', menu);
      m.off('movestart', stop);
      m.off('dragstart', stop);
      m.off('zoomstart', stop);
    };
  }, [loaded]);

  const active = open ? events.find((e) => e.id === activeId) ?? null : null;
  const stat = active
    ? active.frames > 0
      ? `${active.frames} фото · ${active.sources} ${plural(active.sources, 'источник', 'источника', 'источников')} · фото готовы`
      : 'кадров пока нет — вечер впереди'
    : '';
  const byline = active
    ? active.by
      ? `снимали: ${active.by}${active.sources > 1 ? ` и ещё ${active.sources - 1}` : ''}`
      : 'снимали: пока никто'
    : '';

  return (
    <>
      <div ref={box} className="lmap" aria-label="Карта вечеров" />
      {/* снимок прежней карты: уходит, когда живая карта отрисовала тайлы */}
      {posterUrl && <img className="lmap-poster" src={posterUrl} alt="" />}
      {!loaded && !posterUrl && <span className="lmap-load">карта загружается…</span>}

      {/* кольцо растёт, пока держишь: видно, что жест поймался и где встанет вечер */}
      {press && (
        <span
          key={`${press.x}-${press.y}`}
          className="lpress"
          style={{ left: press.x, top: press.y, animationDuration: `${HOLD - SHOW_RING}ms` }}
        />
      )}
      {ring && <span className="lring" style={{ left: ring.x, top: ring.y }} />}

      {/* карточка целиком — ссылка: второй тап по ней уже открывает вечер,
          кнопки «открыть» и крестика нет (закрывает тап по пустой карте).
          Название одно: пока карточка открыта, оно здесь, а подпись под пином уходит. */}
      {active &&
        cardHost &&
        !cardWait &&
        createPortal(
          <Link
            key={active.id}
            className={`pincard ${below ? 'below' : ''}`}
            data-id={active.id}
            href={active.href ?? `/e/${active.id}/`}
            aria-label={`Открыть ${active.title}`}
            onClick={() => onNavigate?.()}
          >
            <span className="ar" aria-hidden="true">
              ›
            </span>
            <div className="pt">{active.title}</div>
            <div className="pl">
              {active.venue} · {active.when.split(', ')[1]}
            </div>
            <div className="ps">{stat}</div>
            <div className="pa">{byline}</div>
            <i className="tail" />
          </Link>,
          cardHost,
        )}
    </>
  );
}
