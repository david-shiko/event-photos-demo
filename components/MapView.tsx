'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Shell from './Shell';
import LiveMap, { type Blank } from './LiveMap';
import Account from './Account';
import AuthSheet from './AuthSheet';
import Sheet from './Sheet';
import DayStrip from './DayStrip';
import TimeRail, { DAY, type Win } from './TimeRail';
import CalendarSheet from './CalendarSheet';
import MapSheets from './map/MapSheets';
import { asset, clockOf, DAYS, eventSpan, frames, placeOf, plural, type MapEvent } from '@/lib/data';
import { BACK, END, OPEN, RST, START, WIN_KEY, onMap, startWin, winOf } from './map/window';
import { markListBack, readCreated, takeListBack, type Created } from '@/lib/client';
import { useAuth } from '@/lib/auth';


export default function MapView() {
  const router = useRouter();
  const [win, setWin] = useState<Win>(startWin);
  const [picked, setPicked] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [cluster, setCluster] = useState<MapEvent[] | null>(null);
  /* точка, где держали палец: мероприятие встанет ровно сюда, а не в чужое */
  const [blank, setBlank] = useState<Blank | null>(null);
  const { auth, signIn, signOut } = useAuth();
  /* адрес формы, которую человек уже попросил: после входа она откроется сама */
  const [gate, setGate] = useState<string | null>(null);
  const [login, setLogin] = useState(false);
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

  /* уходим в мероприятие: следующий заход на карту восстановит окно и камеру */
  const markLeave = () => {
    try {
      sessionStorage.setItem(BACK, '1');
    } catch {
      /* приватный режим */
    }
  };

  /* вернулись из мероприятия, открытого строкой списка: список остаётся открытым —
     «назад» возвращает на тот экран, откуда пришли, а не на голую карту. Метку
     снимает адрес мероприятия, а не «?pin=…» в адресе: с пина тоже открывают список */
  useEffect(() => {
    if (takeListBack()) setList(true);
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
  /* в окно попадает мероприятие, которое с ним пересекается, а не только начавшийся внутри */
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

  /* приход по ссылке: ?pin=<id> — карта подъезжает, окно встаёт на мероприятие, пин раскрыт */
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
    }).toString();
    /* вход просим здесь: человек уже ткнул в карту, намерение выражено, координаты не потеряются */
    if (!auth) {
      setBlank(null);
      setGate(q);
      setLogin(true);
      return;
    }
    router.push(`/new/?${q}`);
  };

  return (
    <Shell
      active="Карта"
      title="Карта"
      caption="Город, в котором прямо сейчас что-то происходит. Выберите промежуток на ленте суток — пины зажигаются и гаснут."
      note={
        <>
          <b>Почему это работает.</b> Карта отвечает на «где и когда» — сайт мероприятия отвечает на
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
          <>
            <button
              className="mslist"
              onClick={() => setList(true)}
              aria-label={`Список событий: ${shown.length}`}
            >
              Список {shown.length}
            </button>
            <Account auth={auth} onSignIn={() => setLogin(true)} onSignOut={signOut} />
          </>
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
                    markListBack(true);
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
                    : 'В эти дни мероприятий нет.'}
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

      <MapSheets
        blank={blank}
        place={place}
        cluster={cluster}
        onCreateHere={createHere}
        onPick={pickPin}
        onCloseBlank={() => setBlank(null)}
        onCloseCluster={() => setCluster(null)}
      />

      {login && (
        <AuthSheet
          onClose={() => {
            setLogin(false);
            /* закрыл лист — забыли и адрес: иначе он выстрелит при следующем входе */
            setGate(null);
          }}
          onDone={(via) => {
            signIn(via);
            setLogin(false);
            if (!gate) return;
            const q = gate;
            setGate(null);
            router.push(`/new/?${q}`);
          }}
        />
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

    </Shell>
  );
}
