'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Shell from './Shell';
import LiveMap, { type Blank } from './LiveMap';
import Sheet from './Sheet';
import DayStrip from './DayStrip';
import TimeRail, { DAY, type Win } from './TimeRail';
import CalendarSheet from './CalendarSheet';
import { asset, clockOf, DAYS, eventSpan, frames, mapEvents, placeOf, plural, type MapEvent } from '@/lib/data';
import { readCreated, type Created } from '@/lib/client';

const NOW = 1440 + 21 * 60 + 40; // 11 июля, 21:40 — «сейчас» в демо
const START = 0; // 10 июля, 00:00
const END = 7 * 1440; // 17 июля, 00:00
/* Окно по умолчанию — «сейчас» и шесть часов в обе стороны. Сброс возвращает к нему,
   а не к придуманному вечеру: карта открывается на том, что идёт прямо сейчас.
   Края ставим на целый час: иначе кружки висят между делениями ленты, и выбор
   «19:40–23:40» на шкале часов читается как обрубок у полуночи. */
const hourOf = (m: number) => Math.round(m / 60) * 60;
const OPEN: Win = [hourOf(NOW - 360), hourOf(NOW + 360)];

const onMap = mapEvents.filter((e) => !e.hidden);

/* стрелка сброса: возвращает окно к «сейчас» ± шесть часов */
const RST = () => (
  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4.6 9.4A8 8 0 1 1 5.2 15" />
    <path d="M4.2 4.4v5.2h5.2" />
  </svg>
);

/* окно вокруг вечера: за полчаса до начала и после конца */
const winOf = (e: MapEvent): Win => {
  const { start, end } = eventSpan(e);
  return [Math.max(START, start - 30), Math.min(END, end + 30)];
};

/* вернулись из вечера: окно и камера те же, что были при уходе.
   Своя память, а не окно по умолчанию, иначе фильтр сбрасывался на каждом возврате. */
const BACK = 'ep:map-back';
const WIN_KEY = 'ep:map-win';

const startWin = (): Win => {
  try {
    if (sessionStorage.getItem(BACK) !== '1') return OPEN;
    if (new URLSearchParams(window.location.search).get('pin')) return OPEN;
    const raw = JSON.parse(sessionStorage.getItem(WIN_KEY) ?? 'null') as unknown;
    if (!Array.isArray(raw) || raw.length !== 2) return OPEN;
    const [a, b] = raw as [number, number];
    if (![a, b].every((v) => typeof v === 'number' && Number.isFinite(v))) return OPEN;
    if (a < 0 || b > 7 * 1440 || b - a < 180) return OPEN;
    return [a, b];
  } catch {
    return OPEN;
  }
};

export default function MapView() {
  const router = useRouter();
  const [win, setWin] = useState<Win>(startWin);
  const [picked, setPicked] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [cluster, setCluster] = useState<MapEvent[] | null>(null);
  /* точка, где держали палец: вечер встанет ровно сюда, а не в чужой */
  const [blank, setBlank] = useState<Blank | null>(null);
  const [created, setCreated] = useState<Created[]>([]);
  const [cal, setCal] = useState(false);
  const [list, setList] = useState(false);

  useEffect(() => setCreated(readCreated()), []);

  /* окно запоминаем на каждое движение: при возврате оно встанет как было */
  useEffect(() => {
    try {
      sessionStorage.setItem(WIN_KEY, JSON.stringify(win));
    } catch {
      /* приватный режим: окно не запомнится */
    }
  }, [win]);

  /* метку «вернулись с карты» снимаем после монтирования: её читают и карта, и окно */
  useEffect(() => {
    try {
      sessionStorage.removeItem(BACK);
    } catch {
      /* нечего снимать */
    }
  }, []);

  /* уходим в вечер: следующий заход на карту восстановит окно и камеру */
  const markLeave = () => {
    try {
      sessionStorage.setItem(BACK, '1');
    } catch {
      /* приватный режим */
    }
  };

  /* вернулись из вечера, открытого строкой списка: список остаётся открытым —
     «назад» возвращает на тот экран, откуда пришли, а не на голую карту */
  useEffect(() => {
    try {
      const restore = sessionStorage.getItem('ep:map-list') === '1';
      sessionStorage.removeItem('ep:map-list');
      /* пришли по адресу вечера (?pin=…) — показываем пин, а не список поверх него */
      if (restore && !new URLSearchParams(window.location.search).get('pin')) setList(true);
    } catch {
      /* приватный режим: карта откроется как обычно */
    }
  }, []);

  useEffect(() => {
    document.body.classList.toggle('map-list', list);
    return () => document.body.classList.remove('map-list');
  }, [list]);

  const all = useMemo<MapEvent[]>(
    () => [
      ...onMap,
      ...created
        .filter((c) => c.onMap !== false)
        .filter((c) => typeof c.lat === 'number' && typeof c.lng === 'number')
        .filter((c) => !onMap.some((e) => e.id === c.id))
        .map((c) => ({
          id: c.id,
          title: c.title,
          venue: c.venue,
          when: `${c.when.split(', ')[0]}, ${c.window ?? '19:00–02:00'}`,
          frames: 0,
          sources: 0,
          img: asset(c.cover ?? '/img/p4.jpg'),
          lat: c.lat as number,
          lng: c.lng as number,
          soon: true,
          href: `/e/demo/?id=${c.id}`,
        })),
    ],
    [created],
  );

  /* списки для карты держим стабильными: новый массив на каждый рендер заставлял
     карту пересобирать стопки, а маркеры — переставляться */
  const spans = useMemo(() => all.map((e) => ({ e, ...eventSpan(e) })), [all]);
  /* в окно попадает вечер, который с ним пересекается, а не только начавшийся внутри */
  const listed = useMemo(
    () => spans.filter((s) => s.end >= win[0] && s.start <= win[1]).sort((x, y) => x.start - y.start),
    [spans, win],
  );
  const shown = useMemo(() => listed.map((s) => s.e), [listed]);

  const next = spans
    .filter((s) => s.start > win[1])
    .sort((a, b) => a.start - b.start)[0];
  const last = spans
    .filter((s) => s.end < win[0])
    .sort((a, b) => b.end - a.end)[0];

  /* дни, которые трогает окно, и человеческая подпись промежутка */
  const dayA = Math.max(0, Math.min(6, Math.floor(win[0] / 1440)));
  const dayB = Math.max(0, Math.min(6, Math.floor((win[1] - 1) / 1440)));
  const whole = win[0] % 1440 === 0 && win[1] % 1440 === 0;
  const endTime = win[1] % 1440 === 0 ? '24:00' : clockOf(win[1]).time;
  /* «весь день» — это одни сутки; несколько — «весь срок», иначе фраза врёт */
  const timeText = whole ? (dayA === dayB ? 'весь день' : 'весь срок') : `${clockOf(win[0]).time}–${endTime}`;
  /* длина окна словами: без неё видно начало и конец, но не видно, сколько выбрал */
  const mins = win[1] - win[0];
  const dayPart = Math.floor(mins / DAY);
  const hourPart = Math.floor((mins % DAY) / 60);
  const minPart = mins % 60;
  const durText =
    mins === DAY
      ? 'сутки'
      : dayPart >= 2
        ? `${dayPart} ${plural(dayPart, 'сутки', 'суток', 'суток')}${hourPart ? ` ${hourPart} ч` : ''}`
        : minPart === 0
          ? `${mins / 60} ч`
          : `${Math.floor(mins / 60)} ч ${minPart} мин`;
  const dateText =
    dayA === dayB
      ? `${DAYS[dayA].label}, ${DAYS[dayA].dow}`
      : `${DAYS[dayA].label.split(' ')[0]}–${DAYS[dayB].label}, ${DAYS[dayA].short}–${DAYS[dayB].short}`;
  /* в строке выбора дата короткая: она уже стоит крупно в шапке карты */
  const sumDate =
    dayA === dayB
      ? `${DAYS[dayA].label}, ${DAYS[dayA].short}`
      : `${DAYS[dayA].label.split(' ')[0]}–${DAYS[dayB].label}, ${DAYS[dayA].short}–${DAYS[dayB].short}`;

  /* приход по ссылке: ?pin=<id> — карта подъезжает, окно встаёт на вечер, пин раскрыт */
  const pinned = useRef(false);
  useEffect(() => {
    if (pinned.current) return;
    const id = new URLSearchParams(window.location.search).get('pin');
    if (!id) return;
    const ev = all.find((e) => e.id === id);
    if (!ev) return;
    pinned.current = true;
    setPicked(ev.id);
    setOpen(true);
    setWin(winOf(ev));
  }, [all]);

  const pickPin = (id: string) => {
    setPicked(id);
    setOpen(true);
    setCluster(null);
    setBlank(null);
  };

  /* адрес точки: ближайший ориентир, иначе просто город — координаты рядом */
  const place = blank ? placeOf(blank) : null;

  /* Дни — диапазон: первый тап ставит день целиком, второй закрывает второй конец.
     У готового диапазона край снимается тапом по нему, соседний день добавляется,
     середина начинает новый выбор. Повторный тап по единственному дню снимает выбор —
     остаётся вся неделя. Дырки в середине не поддерживаем: два периода — это два поиска. */
  const pickDay = (i: number) => {
    /* окно по умолчанию — ещё не выбранный день: первый тап берёт день целиком,
       а не тянет диапазон от случайной даты */
    if (win[0] === OPEN[0] && win[1] === OPEN[1]) {
      setWin([i * DAY, (i + 1) * DAY]);
      return;
    }
    if (dayA === dayB) {
      if (i !== dayA) {
        setWin([Math.min(i, dayA) * DAY, (Math.max(i, dayA) + 1) * DAY]);
        return;
      }
      const wholeDay = win[0] === i * DAY && win[1] === (i + 1) * DAY;
      setWin(wholeDay ? [0, END] : [i * DAY, (i + 1) * DAY]);
      return;
    }
    if (i < dayA) setWin([i * DAY, (dayB + 1) * DAY]);
    else if (i > dayB) setWin([dayA * DAY, (i + 1) * DAY]);
    else if (i === dayA) setWin([(dayA + 1) * DAY, (dayB + 1) * DAY]);
    else if (i === dayB) setWin([dayA * DAY, dayB * DAY]);
    else setWin([i * DAY, (i + 1) * DAY]);
  };

  const createHere = () => {
    if (!blank) return;
    const q = new URLSearchParams({
      at: `${blank.lat.toFixed(5)},${blank.lng.toFixed(5)}`,
      near: place?.name ?? '',
      day: DAYS[dayA].label,
    });
    router.push(`/new/?${q.toString()}`);
  };

  return (
    <Shell
      active="Карта"
      title="Карта"
      caption="Город, в котором прямо сейчас что-то происходит. Выберите промежуток на ленте суток — пины зажигаются и гаснут."
      note={
        <>
          <b>Почему это работает.</b> Карта отвечает на «где и когда» — сайт вечера отвечает на
          «что там было». Ни у одного сервиса нет карты, которая живёт по времени.
        </>
      }
    >
      <div className="mapwrap">
        <LiveMap
          events={shown}
          activeId={open ? picked : null}
          open={open}
          blank={blank}
          onPick={pickPin}
          onCollapse={() => setOpen(false)}
          onCluster={(items) => setCluster(items)}
          onNavigate={markLeave}
          onBlank={(p) => {
            setOpen(false);
            setCluster(null);
            setBlank(p);
          }}
        />


        {!list && (
          <button
            className="mslist"
            onClick={() => setList(true)}
            aria-label={`Список событий: ${shown.length}`}
          >
            Список {shown.length}
          </button>
        )}

        {list && (
          <div className="mlist">
            <div className="mlh">
              <b>Список {shown.length}</b>
              <button className="mback" onClick={() => setList(false)} aria-label="Вернуться на карту">
                ‹ Карта
              </button>
            </div>
            <div className="mlrows">
              {listed.map(({ e }) => (
                <button
                  key={e.id}
                  className="mrow"
                  onClick={() => {
                    markLeave();
                    try {
                      sessionStorage.setItem('ep:map-list', '1');
                    } catch {
                      /* приватный режим: назад откроет карту */
                    }
                    router.push(e.href ?? `/e/${e.id}/`);
                  }}
                >
                  <span className="mav" style={{ backgroundImage: `url(${e.img})` }} aria-hidden="true" />
                  <span className="tt">
                    <b>{e.title}</b>
                    <i>
                      {e.when.split(', ').slice(1).join(', ') || e.when} · {e.venue}
                    </i>
                  </span>
                  {e.frames > 0 ? (
                    <span className="n">
                      <b>{e.frames}</b>
                      <i>{plural(e.frames, 'кадр', 'кадра', 'кадров')}</i>
                    </span>
                  ) : (
                    <span className="n soon">
                      <b>скоро</b>
                      <i>фото ещё нет</i>
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mbottom">
          {shown.length === 0 && (
            <div className="mempty">
              <b>
                {dateText.split(',')[0]}, {timeText} — пока пусто
              </b>
              <span>
                {next
                  ? `Ближайший — «${next.e.title}» в ${clockOf(next.start).time}`
                  : last
                    ? `Последний был «${last.e.title}», закончился в ${clockOf(last.end).time}`
                    : 'В эти дни вечеров нет.'}
              </span>
              {(next || last) && (
                <button onClick={() => setWin(next ? winOf(next.e) : winOf(last.e))}>
                  {next ? 'к нему' : 'вернуться к нему'}
                </button>
              )}
            </div>
          )}

          <DayStrip
            days={[dayA, dayB]}
            onPick={pickDay}
            onRange={(a, b) => setWin([a * 1440, (b + 1) * 1440])}
            onCalendar={() => setCal(true)}
          />

          {/* вторая полоса: что человек выбрал — дата, часы, длина, и сброс */}
          <div className="msum">
            <b>{sumDate}</b>
            <span>
              {timeText} · {durText}
            </span>
            <button className="rst" aria-label="Сбросить выбор" onClick={() => setWin(OPEN)}>
              <RST />
            </button>
          </div>

          {/* третья полоса — лента; она видна всегда, даже когда выбраны все семь суток */}
          <TimeRail days={[dayA, dayB]} win={win} onWin={(a, b) => setWin([a, b])} />
        </div>
      </div>

      {blank && (
        <Sheet onClose={() => setBlank(null)} closeLabel="Отмена">
          <div className="st">Новый вечер здесь</div>
          <div className="addr">{place ? `${place.name} · ${place.addr}` : 'Москва'}</div>
          <div className="coord">
            {blank.lat.toFixed(5)}, {blank.lng.toFixed(5)}
          </div>
          <button className="primary solo" onClick={createHere}>
            Создать вечер здесь
          </button>
        </Sheet>
      )}

      {cal && (
        /* лист не тянется вниз: иначе палец на колесе минут утаскивает и закрывает его */
        <Sheet onClose={() => setCal(false)} closeLabel="Закрыть календарь" still>
          <CalendarSheet
            a={win[0]}
            b={win[1]}
            count={(a, b) => spans.filter((s) => s.end >= a && s.start <= b).length}
            onApply={(a, b) => {
              setWin([a, b]);
              setCal(false);
            }}
            onClose={() => setCal(false)}
          />
        </Sheet>
      )}

      {cluster && (
        <Sheet onClose={() => setCluster(null)} className="clist">
          <div className="st">
            {cluster[0].venue} · {cluster.length} {plural(cluster.length, 'вечер', 'вечера', 'вечеров')}
          </div>
          {cluster.slice(0, 15).map((e) => (
            <button key={e.id} className="srow" onClick={() => pickPin(e.id)}>
              <span className="cv" style={{ backgroundImage: `url(${e.img})` }} />
              <span className="m">
                <b>{e.title}</b>
                <i>
                  {e.when.split(', ')[1]} · {e.frames > 0 ? frames(e.frames) : 'кадров пока нет'}
                </i>
              </span>
              <span className="ch">›</span>
            </button>
          ))}
        </Sheet>
      )}

    </Shell>
  );
}
