import { asset, type MapEvent } from '@/lib/data';
import { loadStyle } from '@/lib/mapstyle';

type MapGL = import('maplibre-gl').Map;
type MapLib = typeof import('maplibre-gl');
type Marker = import('maplibre-gl').Marker;

export type Blank = { lat: number; lng: number };
export type Cam = { lng: number; lat: number; zoom: number };

export type Ref<T> = { current: T };

export type MapBase = {
  box: Ref<HTMLDivElement | null>;
  map: Ref<MapGL | null>;
  lib: Ref<MapLib | null>;
  pins: Ref<Map<string, Marker>>;
  ready: Ref<boolean>;
};

export type CoreEnv = MapBase & {
  observer: Ref<ResizeObserver | null>;
  startZoom: Ref<number>;
  restoreCam: Ref<Cam | null>;
  initial: Ref<MapEvent[]>;
  collapse: Ref<() => void>;
  blankFn: Ref<(point: Blank) => void>;
  events: MapEvent[];
  activeId: string | null;
  blank: Blank | null;
  loaded: boolean;
  setLoaded: (v: boolean) => void;
  setPosterUrl: (v: string | null) => void;
  setPress: (v: { x: number; y: number } | null) => void;
  setRing: (v: { x: number; y: number } | null) => void;
  setCardWait: (v: boolean) => void;
};

/* Снимок карты на уходе с экрана: возврат «назад» показывает знакомый кадр сразу,
   пока под ним поднимается живая карта. Живёт в модуле — переход на мероприятие и обратно
   не перезагружает страницу, значит модуль переживает оба монтирования.
   Годен только к той же камере: иначе на секунду показали бы чужую карту. */
let poster: { url: string; lng: number; lat: number; zoom: number } | null = null;

const STYLE = 'https://tiles.openfreemap.org/styles/positron';
const CENTER: [number, number] = [37.628, 55.7505];
/* держим 600 мс: короче — срабатывает при панораме, длиннее — палец устаёт */
export const HOLD = 600;
/* кольцо появляется через 160 мс: на короткий тап его не видно вовсе */
export const SHOW_RING = 160;
const SLOP = 10;
/* под пальцем кнопка, пин или карточка — это уже не «пустое место» */
const BUSY = 'a, button, .maplibregl-ctrl, .maplibregl-marker';

/* приход «назад» из мероприятия: камеру ставим туда, где человек был, а не в общий охват.
   Читаем один раз при монтировании — родитель снимает метку в своём эффекте. */
export const readRestoreCam = (): Cam | null => {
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
};

/* снимок прежней карты показываем сразу — возврат не мигает пустотой.
   Годен, пока камера та же: её восстановление мы уже прочитали выше. */
export const restorePosterUrl = (cam: Cam | null): string | null => {
  if (!cam || !poster) return null;
  const same =
    Math.abs(cam.lng - poster.lng) < 1e-3 &&
    Math.abs(cam.lat - poster.lat) < 1e-3 &&
    Math.abs(cam.zoom - poster.zoom) < 0.05;
  return same ? poster.url : null;
};

export const openMap = (env: CoreEnv) => {
  let dead = false;

  (async () => {
    const maplibregl = await import('maplibre-gl');
    if (dead || !env.box.current) return;

    maplibregl.setWorkerUrl(asset('/maplibre-gl-worker.mjs'));

    /* подложка: открытый стиль openfreemap, перекрашенный в светлую привычную схему */
    const style = await loadStyle(STYLE);

    const m = new maplibregl.Map({
      container: env.box.current,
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
    env.map.current = m;
    env.lib.current = maplibregl;
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

    /* нажатие по пустому месту закрывает карточку — обычное поведение карты.
       Клик по пину или карточке приходит сюда же через контейнер: его не трогаем. */
    m.on('click', (e) => {
      const t = e.originalEvent?.target;
      if (t instanceof Element && t.closest('.maplibregl-marker')) return;
      env.collapse.current();
    });

    const ro = new ResizeObserver(() => m.resize());
    ro.observe(env.box.current);
    env.observer.current = ro;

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
      env.ready.current = true;
      env.setLoaded(true);
      /* живая карта уже умеет рисовать: снимок уходит, но не раньше первого idle —
         иначе между снимком и тайлами мелькает пустое полотно */
      m.once('idle', () => {
        if (!dead) env.setPosterUrl(null);
      });
      window.setTimeout(() => {
        if (!dead) env.setPosterUrl(null);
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

      const cam0 = env.restoreCam.current;
      if (cam0) {
        env.startZoom.current = cam0.zoom;
        m.jumpTo({ center: [cam0.lng, cam0.lat], zoom: cam0.zoom });
      }

      const pts = env.initial.current.map((e) => [e.lng, e.lat] as [number, number]);
      if (!cam0 && pts.length > 1) {
        const b = new maplibregl.LngLatBounds(pts[0], pts[0]);
        pts.slice(1).forEach((pt) => b.extend(pt));
        /* охват считаем по размеру полотна: fitBounds до первого resize врёт */
        /* пины крупные: на общем плане города они слипаются, поэтому стартуем ближе */
        const cam = m.cameraForBounds(b, { padding: 0 });
        if (cam?.center) {
          env.startZoom.current = Math.min((cam.zoom ?? 13) + 0.85, 13.4);
          m.jumpTo({ center: cam.center, zoom: env.startZoom.current });
        }
      }

      m.resize();
      window.dispatchEvent(new Event('lmap-ready'));
    });

  })();

  return () => {
    dead = true;
    env.observer.current?.disconnect();
    env.ready.current = false;
    env.pins.current.clear();
    env.map.current?.remove();
    env.map.current = null;
  };
};

/* точка создания держится за картой сама: кольцо — обычный DOM, его надо двигать */
export const placeRing = (env: CoreEnv) => {
  const m = env.map.current;
  const blank = env.blank;
  if (!m || !blank) {
    env.setRing(null);
    return;
  }
  let id = 0;
  const show = () => {
    cancelAnimationFrame(id);
    id = requestAnimationFrame(() => {
      const p = m.project([blank.lng, blank.lat]);
      env.setRing({ x: p.x, y: p.y });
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
};

/* Выбранное мероприятие — в центр, если уехал за край.
   Отступ по бокам больше половины карточки: она шире пина и иначе липнет к краю.
   Карточка висит на пине, поэтому во время подъезда камеры она едет вместе с ним:
   если показать её сразу, выходит «открылась и прыгнула». Ждём конца подъезда. */
export const focusActive = (env: CoreEnv) => {
  const e = env.events.find((x) => x.id === env.activeId);
  if (!e) {
    env.setCardWait(false);
    return;
  }
  const m = env.map.current;
  if (!m || !env.ready.current) return;
  const p = m.project([e.lng, e.lat]);
  const pad = 100;
  /* сверху держим запас на карточку: она всегда над пином, и у верхнего края
     ей некуда встать */
  const top = 210;
  const out = p.x < pad || p.y < top || p.x > m.getCanvas().clientWidth - pad || p.y > 420;
  if (!out) {
    env.setCardWait(false);
    return;
  }
  env.setCardWait(true);
  let timer = 0;
  const done = () => {
    window.clearTimeout(timer);
    env.setCardWait(false);
  };
  /* страховка: moveend не придёт, если камера уже стоит на месте */
  timer = window.setTimeout(done, 700);
  m.once('moveend', done);
  m.easeTo({ center: [e.lng, e.lat], duration: 450 });
  return () => {
    window.clearTimeout(timer);
    m.off('moveend', done);
  };
};

/* длинное нажатие на пустую карту: новое мероприятие встаёт ровно в эту точку.
   Жест уступает панораме, пинчу и любому элементу под пальцем. */
export const bindHold = (env: CoreEnv) => {
  const m = env.map.current;
  const el = env.box.current;
  if (!m || !el || !env.loaded) return;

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
    env.setPress(null);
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
    ringTimer = window.setTimeout(() => env.setPress({ x: e.clientX - r0.left, y: e.clientY - r0.top }), SHOW_RING);
    timer = window.setTimeout(() => {
      timer = 0;
      /* таймер, переживший свой палец, не должен ничего создавать */
      if (from?.id !== id) return;
      from = null;
      const r = el.getBoundingClientRect();
      const p = m.unproject([e.clientX - r.left, e.clientY - r.top]);
      fired = Date.now();
      navigator.vibrate?.(15);
      env.setPress(null);
      env.blankFn.current({ lat: p.lat, lng: p.lng });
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

  /* после удержания браузер всё равно шлёт click — он открыл бы чужое мероприятие под пальцем */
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
};
