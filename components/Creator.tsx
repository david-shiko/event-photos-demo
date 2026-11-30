'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import Shell from './Shell';
import Qr from './Qr';
import Sheet from './Sheet';
import WhenSheet, { dayLabel, spanLabel, timeLabel } from './WhenSheet';
import { saveCreated, useCopy } from '@/lib/client';

const LINK = 'event.photos/s/mk7f2q';
const STORE = { '90': '90 дней', '365': '1 год', inf: 'бессрочно' } as const;
type Store = keyof typeof STORE;

type Field = 'title' | 'venue';

export default function Creator() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  /* настройки вечера: то, что раньше было строчками-утверждениями */
  const [guests, setGuests] = useState(true);
  const [video, setVideo] = useState(true);
  const [originals, setOriginals] = useState(true);
  const [code, setCode] = useState(false);
  /* по умолчанию вечер живёт по ссылке: карта — выбор, а не данность */
  const [vis, setVis] = useState<'link' | 'map'>('link');
  const [store, setStore] = useState<Store>('90');
  const [f, setF] = useState<Record<Field, string>>({
    title: 'Свадьба Маши и Кости',
    venue: 'Лофт «Красный Октябрь»',
  });
  /* дата и время — не текстом, а тем же листом «Когда», что на карте */
  const [when, setWhen] = useState({ day: 12, from: 19 * 60, to: 2 * 60 });
  const [pick, setPick] = useState(false);
  const { done, copy } = useCopy();
  /* точка с карты: держали палец там — вечер встанет туда же */
  const [at, setAt] = useState<{ lat: number; lng: number } | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const raw = q.get('at') ?? '';
    const [lat, lng] = raw.split(',').map(Number);
    if (Number.isFinite(lat) && Number.isFinite(lng)) setAt({ lat, lng });
    const near = q.get('near');
    const day = Number((q.get('day') ?? '').split(' ')[0]);
    setF((prev) => ({ ...prev, venue: near && near.trim() ? near : prev.venue }));
    /* с карты приходит день: вечер встаёт на тот же день, время остаётся демо */
    if (Number.isFinite(day) && day >= 1 && day <= 31) setWhen((w) => ({ ...w, day }));
  }, []);

  const create = () => {
    saveCreated({
      id: 'mk7f2q',
      code: '6391',
      title: f.title,
      venue: f.venue,
      when: dayLabel(when.day),
      cover: '/img/p4.jpg',
      window: timeLabel(when.from, when.to),
      onMap: vis === 'map',
      ...(at ?? {}),
    });
    setStep(2);
  };

  const note =
    step === 1 ? (
      <>
        <b>Четыре поля.</b> Вечер заводится за минуту — до него, а не после. Гости получают ссылку
        ещё за столом.
      </>
    ) : (
      <>
        <b>Ссылка готова.</b> Её кидают в чат или печатают QR на карточках. Гостям не нужно ничего
        ставить — они открывают и заливают свои кадры.
      </>
    );

  return (
    <Shell
      active="Новый вечер"
      title={step === 2 ? 'Вечер создан' : 'Новый вечер'}
      caption="Вечер начинается до первого кадра: четыре поля, ссылка с QR — и гости уже знают, куда нести свои."
      note={note}
    >
      <div className="top">
        {step === 1 ? (
          <button className="rb" onClick={() => router.back()} aria-label="Назад">
            ‹
          </button>
        ) : (
          <Link className="rb" href="/photographer/" aria-label="В кабинет">
            ‹
          </Link>
        )}
        <span className="ttl">{step === 2 ? 'Готово' : 'Новый вечер'}</span>
        <span className="act">{step === 2 ? '6391' : 'демо'}</span>
      </div>

      <div className="nv">
        {step === 1 && (
          <>
            <div className="pad">
              <div className="fld">
                <div className="flb">Название</div>
                <input
                  value={f.title}
                  onChange={(e) => setF({ ...f, title: e.target.value })}
                  aria-label="Название вечера"
                />
              </div>
              <div className="fld">
                <div className="flb">Площадка</div>
                <input
                  value={f.venue}
                  onChange={(e) => setF({ ...f, venue: e.target.value })}
                  aria-label="Площадка"
                />
                {at && (
                  <div className="fh">
                    точка с карты · {at.lat.toFixed(4)}, {at.lng.toFixed(4)}
                  </div>
                )}
              </div>
              <div className="fld">
                <div className="flb">Когда</div>
                <button className="when" onClick={() => setPick(true)} aria-label="Дата и время">
                  <span>{dayLabel(when.day)}</span>
                  <b>{timeLabel(when.from, when.to)}</b>
                </button>
                <div className="fh">{spanLabel(when.from, when.to)} — длится вечер</div>
              </div>

              <div className="grp" role="radiogroup" aria-label="Кто видит вечер">
                <div className="flb">Кто видит вечер</div>
                <div className="segm">
                  <button
                    role="radio"
                    aria-checked={vis === 'link'}
                    className={vis === 'link' ? 'on' : ''}
                    onClick={() => setVis('link')}
                  >
                    Только по ссылке
                  </button>
                  <button
                    role="radio"
                    aria-checked={vis === 'map'}
                    className={vis === 'map' ? 'on' : ''}
                    onClick={() => setVis('map')}
                  >
                    И на карте города
                  </button>
                </div>
              </div>

              <button className="sw" onClick={() => setGuests(!guests)} aria-pressed={guests}>
                <span className={`tg ${guests ? 'on' : ''}`}>
                  <i />
                </span>
                <span className="tx">
                  <b>Гости заливают свои кадры</b>
                  <span>без аккаунта, по ссылке или QR</span>
                </span>
              </button>

              <button className="sw" onClick={() => setVideo(!video)} aria-pressed={video}>
                <span className={`tg ${video ? 'on' : ''}`}>
                  <i />
                </span>
                <span className="tx">
                  <b>Видео от гостей</b>
                  <span>до 2 минут на файл</span>
                </span>
              </button>

              <button className="sw" onClick={() => setOriginals(!originals)} aria-pressed={originals}>
                <span className={`tg ${originals ? 'on' : ''}`}>
                  <i />
                </span>
                <span className="tx">
                  <b>Гости скачивают оригиналы</b>
                  <span>в полном размере, без вотермарки</span>
                </span>
              </button>

              <button className="sw" onClick={() => setCode(!code)} aria-pressed={code}>
                <span className={`tg ${code ? 'on' : ''}`}>
                  <i />
                </span>
                <span className="tx">
                  <b>Вход по коду</b>
                  <span>ссылка просит четыре цифры с карточки</span>
                </span>
              </button>

              <div className="grp" role="radiogroup" aria-label="Хранение">
                <div className="flb">Сколько храним</div>
                <div className="segm">
                  {(['90', '365', 'inf'] as Store[]).map((k) => (
                    <button
                      key={k}
                      role="radio"
                      aria-checked={store === k}
                      className={store === k ? 'on' : ''}
                      onClick={() => setStore(k)}
                    >
                      {STORE[k]}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="ufoot">
              <button className="cta" onClick={create}>
                Создать вечер
              </button>
              <div className="sum">ссылка и QR — сразу после создания</div>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <div className="pad">
              <div className="okc">✓</div>
              <div className="done">
                <div className="n">{f.title}</div>
                <div className="d">
                  {f.venue} · {dayLabel(when.day)} · {timeLabel(when.from, when.to)}
                </div>
                <div className="p">
                  храним {STORE[store]} · {vis === 'map' ? 'на карте города' : 'только по ссылке'}
                </div>
              </div>

              <div className="qbox">
                <Qr href="/e/demo/?id=mk7f2q" size={132} />
                <div className="code">
                  код вечера <b>6391</b>
                </div>
              </div>

              <div className="lnk2">{LINK}</div>

              <div className="copyrow">
                <button className="primary" onClick={() => copy(`https://${LINK}`)}>
                  {done ? 'Скопировано ✓' : 'Скопировать ссылку'}
                </button>
              </div>

              <div className="steps3">
                <div className="s3">
                  <i>1</i>
                  <div>
                    <div className="t3">Киньте ссылку в чат вечера</div>
                    <div className="d3">Или покажите QR на входе — гости откроют с телефона.</div>
                  </div>
                </div>
                <div className="s3">
                  <i>2</i>
                  <div>
                    <div className="t3">Гости заливают свои кадры</div>
                    <div className="d3">Без аккаунта, приложения и регистрации.</div>
                  </div>
                </div>
                <div className="s3">
                  <i>3</i>
                  <div>
                    <div className="t3">Кадры собираются в один вечер</div>
                    <div className="d3">По времени съёмки: фото и видео вместе, от вас и от гостей.</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="ufoot">
              <Link className="cta" href="/e/demo/?id=mk7f2q">
                Открыть вечер
              </Link>
              {at && vis === 'map' && (
                <Link className="ghost2" style={{ marginTop: 8 }} href="/?pin=mk7f2q">
                  Показать на карте
                </Link>
              )}
              <Link className="ghost2" style={{ marginTop: 8 }} href="/photographer/">
                В кабинет
              </Link>
            </div>
          </>
        )}
      </div>

      {pick && (
        <Sheet still onClose={() => setPick(false)}>
          <WhenSheet
            day={when.day}
            from={when.from}
            to={when.to}
            onApply={(day, from, to) => {
              setWhen({ day, from, to });
              setPick(false);
            }}
          />
        </Sheet>
      )}
    </Shell>
  );
}
