'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { plural, type MapEvent } from '@/lib/data';
import {
  bindHold,
  focusActive,
  HOLD,
  openMap,
  placeRing,
  readRestoreCam,
  restorePosterUrl,
  SHOW_RING,
  type Blank,
} from './live/mapcore';
import { makeSides } from './live/chips';
import { markActive, syncPins, syncCard, type Group } from './live/pins';

export type { Blank };

type Props = {
  events: MapEvent[];
  dim?: string[];
  activeId: string | null;
  open: boolean;
  /** точка, где держали палец: на ней же встанет новое мероприятие */
  blank: Blank | null;
  onPick: (id: string) => void;
  onCollapse: () => void;
  onCluster: (items: MapEvent[]) => void;
  onBlank: (point: Blank) => void;
  /** уходим в мероприятие: карта запомнит окно и камеру, чтобы вернуться туда же */
  onNavigate?: () => void;
};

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
  const restoreCam = useRef<{ lng: number; lat: number; zoom: number } | null>(readRestoreCam());
  const [posterUrl, setPosterUrl] = useState<string | null>(() =>
    restorePosterUrl(restoreCam.current),
  );

  /* выбранное мероприятие читаем из ref: подписи расставляются без пересборки пинов */
  const activeRef = useRef<string | null>(activeId);
  activeRef.current = activeId;
  pick.current = onPick;
  cluster.current = onCluster;
  blankFn.current = onBlank;
  collapse.current = onCollapse;

  /* сторона запоминается за группой мероприятий: при зуме стопка может развалиться и собраться
     заново, а подпись не должна от этого перескакивать на другую сторону.
     Живёт в ref: новый Map на каждый рендер стирал бы память. */
  const sides = useRef(makeSides()).current;

  const ctx = {
    box,
    map,
    lib,
    pins,
    groups,
    chipStock,
    activeRef,
    sides,
    ready,
    observer,
    startZoom,
    restoreCam,
    initial,
    pick,
    cluster,
    blankFn,
    collapse,
    cardMark,
    events,
    dim,
    activeId,
    open,
    blank,
    loaded,
    cardHost,
    setLoaded,
    setPosterUrl,
    setPress,
    setRing,
    setCardHost,
    setBelow,
    setCardWait,
  };

  useEffect(() => openMap(ctx), []);

  useEffect(() => syncPins(ctx), [events, dim]);

  useEffect(() => {
    markActive(ctx);
    /* cardHost в зависимостях: карточка монтируется отдельным эффектом, и без этого
       подписи успевали встать на её место и съесть тап по ссылке */
  }, [activeId, open, events, loaded, cardHost]);

  useEffect(() => syncCard(ctx), [activeId, open, events, loaded]);

  useEffect(() => placeRing(ctx), [blank, loaded]);

  useEffect(() => focusActive(ctx), [activeId, events]);

  useEffect(() => bindHold(ctx), [loaded]);

  const active = open ? events.find((e) => e.id === activeId) ?? null : null;
  const stat = active
    ? active.frames > 0
      ? `${active.frames} фото · ${active.sources} ${plural(active.sources, 'источник', 'источника', 'источников')} · фото готовы`
      : 'кадров пока нет — мероприятие впереди'
    : '';
  const byline = active
    ? active.by
      ? `снимали: ${active.by}${active.sources > 1 ? ` и ещё ${active.sources - 1}` : ''}`
      : 'снимали: пока никто'
    : '';

  return (
    <>
      <div ref={box} className="lmap" aria-label="Карта мероприятий" />
      {/* снимок прежней карты: уходит, когда живая карта отрисовала тайлы */}
      {posterUrl && <img className="lmap-poster" src={posterUrl} alt="" />}
      {!loaded && !posterUrl && <span className="lmap-load">карта загружается…</span>}

      {/* кольцо растёт, пока держишь: видно, что жест поймался и где встанет мероприятие */}
      {press && (
        <span
          key={`${press.x}-${press.y}`}
          className="lpress"
          style={{ left: press.x, top: press.y, animationDuration: `${HOLD - SHOW_RING}ms` }}
        />
      )}
      {ring && <span className="lring" style={{ left: ring.x, top: ring.y }} />}

      {/* карточка целиком — ссылка: второй тап по ней уже открывает мероприятие,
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
