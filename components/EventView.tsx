'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import Lightbox from './Lightbox';
import PaySheet, { type PayKind } from './PaySheet';
import { framePrice } from '@/lib/pricing';
import PreEvent from './PreEvent';
import ShareSheet from './ShareSheet';
import Shell from './Shell';
import EventSections from './EventSections';
import WhoChips, { type Who } from './WhoChips';
import {
  DAYS,
  PRO,
  authorsOf,
  clockMinutes,
  eventFor,
  frames,
  momentsOf,
  people,
  windowMinutes,
  type Moment,
  type Photo,
} from '@/lib/data';
import { markListBack, readHidden, readUploaded, saveFrames, saveHidden, useCopy } from '@/lib/client';
import { useAuth } from '@/lib/auth';
import { readUploads } from '@/lib/uploads';
import Back from './Nav';

export default function EventView({ id }: { id: string }) {
  const event = useMemo(() => eventFor(id), [id]);
  const { from, to } = useMemo(() => windowMinutes(event.window), [event.window]);
  const [picked, setPicked] = useState<number[]>([]);
  const [selecting, setSelecting] = useState(false);
  /* кто снимал: все кадры, конкретный автор или гости без подписи */
  const [who, setWho] = useState<Who>('all');
  /* лайтбокс листает кадры своей секции: рядом с кадром именно то, что гость видел */
  const [lb, setLb] = useState<{ sec: number; at: number } | null>(null);
  const [sheet, setSheet] = useState(false);
  /* что скрыть у этой ссылки: две независимые галки, по умолчанию ничего */
  const [hideQ, setHideQ] = useState({ time: false, place: false });
  /* что человек покупает: мероприятие, момент или выбранные кадры */
  const [pay, setPay] = useState<PayKind | null>(null);
  /* демо: ?pay=fail заставляет банк отказать — чтобы отказ можно было показать */
  const [decline, setDecline] = useState(false);
  /* тихая ссылка: ?h=1 скрывает время, ?p=1 — место. Режим живёт в адресе,
     поэтому скопированная ссылка остаётся тихой у получателя */
  const [quiet, setQuiet] = useState({ time: false, place: false });
  /* кадры, которые гость правда залил: лежат в IndexedDB, а не в памяти вкладки */
  const [uploads, setUploads] = useState<Photo[]>([]);
  const box = useRef<HTMLDivElement | null>(null);
  const { done: copied, copy } = useCopy();
  /* кадры, которые организатор убрал из галереи: файл у автора, здесь только флаг */
  const [hidden, setHidden] = useState<number[]>([]);
  /* организатор — тот, кто вошёл: в демо роль держит сессия, в бою — владелец мероприятия */
  const { auth } = useAuth();
  const owner = !!auth;

  useEffect(() => setHidden(readHidden(event.id)), [event.id]);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setQuiet({ time: q.get('h') === '1', place: q.get('p') === '1' });
  }, []);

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
              author: r.author,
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

  const allCount = event.counts.all + uploads.length;
  /* гости считаются по видимым кадрам: иначе строка в шапке спорит с сеткой */
  const guestCount = photos.filter((p) => p.source === 'guest').length;
  const dow = DAYS.find((d) => d.label === event.date)?.dow ?? '';

  /* скрытое организатором уходит из галереи, но остаётся в списке скрытых */
  const visible = useMemo(() => photos.filter((p) => !hidden.includes(p.id)), [photos, hidden]);
  const hiddenCount = photos.length - visible.length;

  /* кадры по фильтру: один список, из которого считаются и моменты, и счётчик в шапке */
  const shown = useMemo(
    () =>
      who === 'all'
        ? visible
        : who === 'guests'
          ? visible.filter((p) => !p.author)
          : visible.filter((p) => p.author === who),
    [visible, who],
  );
  const authors = useMemo(() => authorsOf(visible), [visible]);
  const unsigned = useMemo(() => visible.filter((p) => !p.author).length, [visible]);

  /* моменты считаются по кадрам: названные фотографом, остальное — «Остальное» */
  const base = useMemo(() => momentsOf(event.id, shown, from, to), [event.id, shown, from, to]);
  const moments = useMemo(() => {
    const own = shown.filter((p) => p.id >= 100000);
    if (!own.length) return base;
    const mine: Moment = {
      id: 'mine',
      label: 'Ваши кадры',
      from: 0,
      to: 0,
      count: own.length,
      photos: own,
      mine: true,
    };
    return [mine, ...base];
  }, [shown, base]);

  /* другой автор — другой экран: выбор и лайтбокс старого фильтра не переживают */
  const pick = (w: Who) => {
    setWho(w);
    setSelecting(false);
    setPicked([]);
  };

  /* Esc закрывает верхний слой: сначала лайтбокс, потом лист, потом выбор. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (lb) setLb(null);
      else if (pay) setPay(null);
      else if (sheet) setSheet(false);
      else if (selecting) {
        setSelecting(false);
        setPicked([]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lb, pay, sheet, selecting]);

  useEffect(() => {
    setDecline(new URLSearchParams(window.location.search).get('pay') === 'fail');
  }, []);

  const toggle = (id: number) =>
    setPicked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const tap = (id: number) => {
    if (selecting) {
      toggle(id);
      return;
    }
    const sec = moments.findIndex((m) => m.photos.some((p) => p.id === id));
    if (sec < 0) return;
    setLb({ sec, at: moments[sec].photos.findIndex((p) => p.id === id) });
  };

  const long = (id: number) => {
    setSelecting(true);
    setPicked((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };

  /* «скрыть» = убрать показ: файл у автора, карточка исчезает из галереи */
  const hidePicked = () => {
    const next = [...hidden, ...picked.filter((x) => !hidden.includes(x))];
    setHidden(next);
    saveHidden(event.id, next);
    setSelecting(false);
    setPicked([]);
  };

  if (event.state === 'draft') {
    return (
      <Shell
        active="Мероприятие"
        title="Мероприятие"
        caption={`${event.title}: кадров ещё нет. Ссылка уже есть, открывать по ней пока нечего.`}
        note={
          <>
            <b>Пустое мероприятие — это экран, а не сетка-обманка.</b> Гость по такой ссылке видит дату,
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
      active="Мероприятие"
      title="Мероприятие"
      caption={`${frames(allCount)} от ${people(event.sources)} — в одном месте, по моментам.`}
      note={
        <>
          <b>Гости принесли {guestCount} кадров.</b> Фотограф не просил ни одного: они залили сами
          по ссылке из чата — и мероприятие стало полнее, чем снимал он один.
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

      <div className="elist" ref={box} style={selecting ? { paddingBottom: 66 } : undefined}>
        {/* тихая ссылка: ни даты, ни площадки — то, что организатор скрыл у ссылки */}
        {!quiet.time && (
          <div className="eover">
            {event.date}
            {dow ? `, ${dow}` : ''}
          </div>
        )}
        <div className="eh1">{event.title}</div>
        {!quiet.place && (
          <Link
            className="evenue"
            href={`/?pin=${event.id}`}
            aria-label={`Показать ${event.venue} на карте`}
            onClick={() => markListBack(false)}
          >
            {event.venue}
          </Link>
        )}
        <div className="estats">
          <span className="dot-ok" />
          <b>{frames(shown.length)}</b> ·{' '}
          {who === 'all' ? (
            <>
              <Link className="plink" href={`/e/${event.id}/guests/`}>
                {people(event.sources)}
              </Link>{' '}
              · {guestCount} принесли гости
            </>
          ) : (
            <>
              всего {visible.length} ·{' '}
              <Link className="plink" href={`/e/${event.id}/guests/`}>
                {people(event.sources)}
              </Link>
            </>
          )}
          <button className="dl" onClick={() => setPay({ type: 'evening' })}>
            Скачать
          </button>
        </div>

        {/* строка авторов: кадры идут за ней, поэтому фильтр стоит над первым моментом */}
        <WhoChips
          authors={authors}
          pro={PRO}
          all={visible.length}
          guests={unsigned}
          who={who}
          onPick={pick}
        />

        {/* что организатор убрал из галереи: вход в список и один клик на возврат */}
        {owner && hiddenCount > 0 && (
          <Link className="ehid" href={`/e/${event.id}/hidden/`}>
            <span>Скрытые кадры</span>
            <i>{frames(hiddenCount)}</i>
            <b aria-hidden="true">›</b>
          </Link>
        )}

        <EventSections
          moments={moments}
          box={box}
          picked={picked}
          onTap={tap}
          onLong={long}
          hideTime={quiet.time}
          onBuy={(i) => setPay({ type: 'moment', name: moments[i].label, frames: moments[i].count })}
        />
      </div>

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
          {owner ? (
            <button className="primary" disabled={picked.length === 0} onClick={hidePicked}>
              Скрыть {picked.length || ''}
            </button>
          ) : (
            <button
              className="primary"
              disabled={picked.length === 0}
              onClick={() => setPay({ type: 'basket', count: picked.length })}
            >
              Скачать {picked.length || ''}
            </button>
          )}
        </div>
      )}

      {lb && (
        <Lightbox
          photos={moments[lb.sec].photos}
          start={lb.at}
          onClose={() => setLb(null)}
          onBuy={() => setPay({ type: 'basket', count: 1 })}
          priceLabel={`${framePrice(true)} ₽`}
        />
      )}

      {pay && (
        <PaySheet
          kind={pay}
          eventTitle={event.title}
          eventDate={event.date}
          eventFrames={photos.length}
          moments={moments.length}
          early
          decline={decline}
          onClose={() => setPay(null)}
          onDownload={() => {
            const list =
              pay.type === 'evening'
                ? photos
                : pay.type === 'moment'
                  ? (moments.find((m) => m.label === pay.name)?.photos ?? [])
                  : photos.filter((p) => picked.includes(p.id));
            saveFrames(list, event.id);
          }}
        />
      )}

      {sheet && (
        <ShareSheet
          event={event}
          dow={dow}
          hide={hideQ}
          onHide={setHideQ}
          onClose={() => setSheet(false)}
          copy={copy}
          copied={copied}
        />
      )}
    </Shell>
  );
}
