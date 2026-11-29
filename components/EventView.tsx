'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import Lightbox from './Lightbox';
import PreEvent from './PreEvent';
import Shell from './Shell';
import Tile from './Tile';
import {
  DAYS,
  asset,
  clockMinutes,
  eventFor,
  frames,
  momentsOf,
  people,
  windowMinutes,
  type Moment,
  type Photo,
} from '@/lib/data';
import { readUploaded, useCopy } from '@/lib/client';
import { readUploads } from '@/lib/uploads';
import Back from './Nav';

type View = 'list' | 'grid';

/* Часы на общей шкале: 25:20 показываем как 01:20 — гость видит время вечера, не сутки. */
const clock = (m: number) => {
  const rest = ((Math.round(m) % 1440) + 1440) % 1440;
  return `${String(Math.floor(rest / 60)).padStart(2, '0')}:${String(rest % 60).padStart(2, '0')}`;
};

export default function EventView({ id }: { id: string }) {
  const event = useMemo(() => eventFor(id), [id]);
  const { from, to } = useMemo(() => windowMinutes(event.window), [event.window]);
  const [view, setView] = useState<View>('list');
  const [momentId, setMomentId] = useState<string | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const [selecting, setSelecting] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const [sheet, setSheet] = useState(false);
  /* кадры, которые гость правда залил: лежат в IndexedDB, а не в памяти вкладки */
  const [uploads, setUploads] = useState<Photo[]>([]);
  const feed = useRef<HTMLDivElement | null>(null);
  /* моменты — экран поверх вечера: свой шаг истории, чтобы «назад» закрывал их,
     а не уводил на карту со списком */
  const steps = useRef(0);
  const { done: copied, copy } = useCopy();

  useEffect(() => {
    let alive = true;
    const made: string[] = [];
    const at = readUploaded(event.id) ?? '21:40';
    readUploads(event.id)
      .then((rows) => {
        if (!alive) return;
        setUploads(
          rows.map((r, i) => {
            const url = URL.createObjectURL(r.blob);
            made.push(url);
            return {
              id: 100000 + i,
              img: url,
              time: at,
              hour: Number(at.slice(0, 2)),
              source: 'guest' as const,
              likes: 0,
              pos: '50% 50%',
              period: '',
              video: r.type.startsWith('video/'),
            };
          }),
        );
      })
      .catch(() => setUploads([]));
    return () => {
      alive = false;
      made.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [event.id]);

  const photos = useMemo(
    () => [...uploads, ...event.photos].sort((a, b) => clockMinutes(a.time) - clockMinutes(b.time)),
    [uploads, event.photos],
  );

  /* моменты считаются по кадрам: названные фотографом, остальное — «Остальное» */
  const base = useMemo(() => momentsOf(event.id, event.photos, from, to), [event.id, event.photos, from, to]);
  const moments = useMemo(() => {
    if (!uploads.length) return base;
    const mine: Moment = {
      id: 'mine',
      label: 'Ваши кадры',
      from: 0,
      to: 0,
      count: uploads.length,
      photos: uploads,
      mine: true,
    };
    return [mine, ...base];
  }, [uploads, base]);

  const active = momentId ? moments.find((m) => m.id === momentId) : null;
  const list = active ? active.photos : photos;

  const allCount = event.counts.all + uploads.length;
  const guestCount = event.counts.guests + uploads.length;
  const dow = DAYS.find((d) => d.label === event.date)?.dow ?? '';

  /* Esc закрывает верхний слой: сначала лайтбокс, потом лист, потом сетку. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (open !== null) setOpen(null);
      else if (sheet) setSheet(false);
      else if (selecting) {
        setSelecting(false);
        setPicked([]);
      } else if (view === 'grid') closeMoment();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, sheet, selecting, view]);

  const toggle = (id: number) =>
    setPicked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const tap = (id: number) => {
    if (selecting) toggle(id);
    else setOpen(list.findIndex((p) => p.id === id));
  };

  const long = (id: number) => {
    setSelecting(true);
    setPicked((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };

  /* выбранное скачивается: по файлу на кадр, без сервера */
  const savePicked = () => {
    list
      .filter((p) => picked.includes(p.id))
      .forEach((p, i) => {
        setTimeout(() => {
          const a = document.createElement('a');
          a.href = p.img;
          a.download = `vecher-${event.id}-${p.id + 1}.${p.video ? 'mp4' : 'jpg'}`;
          document.body.appendChild(a);
          a.click();
          a.remove();
        }, i * 120);
      });
  };

  const openMoment = (m: string | null) => {
    setMomentId(m);
    setView('grid');
    try {
      history.pushState({ moment: m }, '', window.location.href);
      steps.current += 1;
    } catch {
      /* история недоступна — закроем кнопкой */
    }
    requestAnimationFrame(() => feed.current?.scrollTo({ top: 0 }));
  };

  /* «назад» из моментов: шаг истории закрывает сетку, а не уводит на прошлый экран */
  const closeMoment = () => {
    if (steps.current > 0) {
      history.back();
      return;
    }
    setView('list');
    setMomentId(null);
  };

  useEffect(() => {
    const onPop = () => {
      if (view !== 'grid') return;
      steps.current = Math.max(0, steps.current - 1);
      setView('list');
      setMomentId(null);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [view]);

  if (event.state === 'draft') {
    return (
      <Shell
        active="Вечер"
        title="Вечер"
        caption={`${event.title}: кадров ещё нет. Ссылка уже есть, открывать по ней пока нечего.`}
        note={
          <>
            <b>Пустой вечер — это экран, а не сетка-обманка.</b> Гость по такой ссылке видит дату,
            площадку и честное «кадры ещё не залиты»; счётчики из воздуха не рисуются.
          </>
        }
      >
        <PreEvent
          title={event.title}
          venue={event.venue}
          when={`${event.date}, ${event.window}`}
          cover={event.cover}
          kind="draft"
          shareId={event.id}
        />
      </Shell>
    );
  }

  return (
    <Shell
      active="Вечер"
      title="Вечер"
      caption={`${frames(allCount)} от ${people(event.sources)} — в одном месте, по моментам.`}
      note={
        <>
          <b>Гости принесли {guestCount} кадров.</b> Фотограф не просил ни одного: они залили сами
          по ссылке из чата — и вечер стал полнее, чем снимал он один.
        </>
      }
    >
      <div className="ehead">
        <Back className="rb" fallback="/" label="Назад" />
        <span className="sp" />
        <Link className="up" href={`/u/?e=${event.id}`}>
          <i>↑</i> Загрузить
        </Link>
        <button className="qr" onClick={() => setSheet(true)} aria-label="Ссылка и QR">
          QR
        </button>
      </div>

      {view === 'list' && (
        <>
          <div className="elist">
            <div className="eover">
              {event.date}
              {dow ? `, ${dow}` : ''}
            </div>
            <div className="eh1">{event.title}</div>
            <Link className="evenue" href={`/?pin=${event.id}`} aria-label={`Показать ${event.venue} на карте`}>
              {event.venue}
            </Link>
            <div className="estats">
              <span className="dot-ok" />
              <b>{frames(allCount)}</b> ·{' '}
              <Link className="plink" href={`/e/${event.id}/guests/`}>
                {people(event.sources)}
              </Link>{' '}
              · {guestCount} принесли гости
            </div>

            <div className="esec">
              <span>Моменты</span>
              <span>{moments.length}</span>
            </div>

            <div className="erows">
              {moments.map((m) => (
                <button className="erow" key={m.id} onClick={() => openMoment(m.id)}>
                  <span
                    className="eth"
                    style={{ backgroundImage: `url(${m.photos[0]?.img})` }}
                    aria-hidden="true"
                  />
                  <span className="etx">
                    <b>{m.label}</b>
                    <span>
                      {frames(m.count)} ·{' '}
                      {m.rest ? 'без разбора' : m.mine ? 'только что' : `${clock(m.from)}–${clock(m.to)}`}
                    </span>
                  </span>
                  <span className="ech">›</span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {view === 'grid' && (
        <>
          <div className="eghead">
            <button className="grb" onClick={closeMoment}>
              ‹ Назад
            </button>
            <b>{active?.label ?? 'Все кадры'}</b>
            <span>{frames(list.length)}</span>
          </div>

          <div className="feed" ref={feed} style={selecting ? { paddingBottom: 66 } : undefined}>
            {chunks(list).map((group) => (
              <div key={group[0].id}>
                <div className="glab">{group[0].time}</div>
                {[0, 1].map((row) => {
                  const slice = group.slice(row * 3, row * 3 + 3);
                  if (slice.length === 0) return null;
                  return (
                    <div className="row3" key={row}>
                      {slice.map((q) => (
                        <Tile
                          key={q.id}
                          photo={q}
                          picked={picked.includes(q.id)}
                          onTap={tap}
                          onLong={long}
                        />
                      ))}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </>
      )}

      {selecting && (
        <div className="selbar">
          <span className="n">{picked.length > 0 ? `${picked.length} выбрано` : 'держите кадр'}</span>
          <button
            className="ghost2"
            onClick={() => {
              setSelecting(false);
              setPicked([]);
            }}
          >
            Готово
          </button>
          <button className="primary" disabled={picked.length === 0} onClick={savePicked}>
            Скачать {picked.length || ''}
          </button>
        </div>
      )}

      {open !== null && <Lightbox photos={list} start={open} onClose={() => setOpen(null)} />}

      {sheet && (
        <>
          <button className="scrim" onClick={() => setSheet(false)} aria-label="Закрыть" />
          <div className="sheet">
            <div className="grab" />
            <div className="st">Ссылка и QR</div>
            <div className="qrw">
              <img src={asset('/img/qr.png')} width={168} height={168} alt="QR вечера" />
            </div>
            <div className="lnk">event.photos/s/{event.id}</div>
            <div className="row2">
              <button className="primary" onClick={() => copy(`https://event.photos/s/${event.id}`)}>
                {copied ? 'Скопировано ✓' : 'Скопировать'}
              </button>
              <a className="ghost2" href={asset('/img/qr.png')} download="vecher-qr.png">
                Скачать QR
              </a>
            </div>
            <div className="hint3">
              Гости открывают без регистрации и приложения.
              <br />
              Ссылка живёт 90 дней с даты съёмки.
            </div>
          </div>
        </>
      )}
    </Shell>
  );
}

function chunks<T>(items: T[], size = 6): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
