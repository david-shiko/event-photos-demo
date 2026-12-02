'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import Lightbox from './Lightbox';
import PaySheet, { type PayKind } from './PaySheet';
import { framePrice } from '@/lib/pricing';
import Qr from './Qr';
import PreEvent from './PreEvent';
import Shell from './Shell';
import EventSections from './EventSections';
import {
  DAYS,
  clockMinutes,
  eventFor,
  frames,
  momentsOf,
  people,
  windowMinutes,
  type Moment,
  type Photo,
} from '@/lib/data';
import { markListBack, readUploaded, useCopy } from '@/lib/client';
import { readUploads } from '@/lib/uploads';
import Back from './Nav';

export default function EventView({ id }: { id: string }) {
  const event = useMemo(() => eventFor(id), [id]);
  const { from, to } = useMemo(() => windowMinutes(event.window), [event.window]);
  const [picked, setPicked] = useState<number[]>([]);
  const [selecting, setSelecting] = useState(false);
  /* лайтбокс листает кадры своей секции: рядом с кадром именно то, что гость видел */
  const [lb, setLb] = useState<{ sec: number; at: number } | null>(null);
  const [sheet, setSheet] = useState(false);
  /* что человек покупает: вечер, момент или выбранные кадры */
  const [pay, setPay] = useState<PayKind | null>(null);
  /* демо: ?pay=fail заставляет банк отказать — чтобы отказ можно было показать */
  const [decline, setDecline] = useState(false);
  /* PNG того же QR: кнопка «Скачать» не должна вести в чужой файл */
  const [qrPng, setQrPng] = useState<string | null>(null);
  /* кадры, которые гость правда залил: лежат в IndexedDB, а не в памяти вкладки */
  const [uploads, setUploads] = useState<Photo[]>([]);
  const box = useRef<HTMLDivElement | null>(null);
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

  const allCount = event.counts.all + uploads.length;
  const guestCount = event.counts.guests + uploads.length;
  const dow = DAYS.find((d) => d.label === event.date)?.dow ?? '';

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

  /* скачивание: по файлу на кадр, без сервера. Серия длинная, поэтому 120 мс между
     файлами — иначе браузер режет очередь и часть кадров теряется */
  const savePhotos = (list: Photo[]) => {
    list.forEach((p, i) => {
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

      <div className="elist" ref={box} style={selecting ? { paddingBottom: 66 } : undefined}>
        <div className="eover">
          {event.date}
          {dow ? `, ${dow}` : ''}
        </div>
        <div className="eh1">{event.title}</div>
        {/* адрес ведёт на карту: сюда идут не за списком, а за пином — метку возврата снимаем */}
        <Link
          className="evenue"
          href={`/?pin=${event.id}`}
          aria-label={`Показать ${event.venue} на карте`}
          onClick={() => markListBack(false)}
        >
          {event.venue}
        </Link>
        <div className="estats">
          <span className="dot-ok" />
          <b>{frames(allCount)}</b> ·{' '}
          <Link className="plink" href={`/e/${event.id}/guests/`}>
            {people(event.sources)}
          </Link>{' '}
          · {guestCount} принесли гости
          <button className="dl" onClick={() => setPay({ type: 'evening' })}>
            Скачать
          </button>
        </div>

        <EventSections
          moments={moments}
          box={box}
          picked={picked}
          onTap={tap}
          onLong={long}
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
          <button
            className="primary"
            disabled={picked.length === 0}
            onClick={() => setPay({ type: 'basket', count: picked.length })}
          >
            Скачать {picked.length || ''}
          </button>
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
            savePhotos(list);
          }}
        />
      )}

      {sheet && (
        <>
          <button className="scrim" onClick={() => setSheet(false)} aria-label="Закрыть" />
          <div className="sheet">
            <div className="grab" />
            <div className="st">Ссылка и QR</div>
            <div className="qrw">
              <Qr href={`/e/${event.id}/`} size={168} onReady={setQrPng} />
            </div>
            <div className="lnk">event.photos/s/{event.id}</div>
            <div className="row2">
              <button className="primary" onClick={() => copy(`https://event.photos/s/${event.id}`)}>
                {copied ? 'Скопировано ✓' : 'Скопировать'}
              </button>
              <a className="ghost2" href={qrPng ?? '#'} download="vecher-qr.png">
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
