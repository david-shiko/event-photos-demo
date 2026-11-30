'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useEffect, useState } from 'react';
import Shell from './Shell';
import Qr from './Qr';
import Sheet from './Sheet';
import WhenSheet, { dayLabel, spanLabel, timeLabel } from './WhenSheet';
import { saveCreated, useCopy } from '@/lib/client';

const LINK = 'event.photos/s/mk7f2q';
const STORE = { '90': '90 дней', '365': '1 год', inf: 'бессрочно' } as const;
type Store = keyof typeof STORE;

/* кто может загружать: четыре варианта одним списком вместо четырёх тумблеров */
const ACCESS = [
  { id: 'guests', title: 'Гости могут загружать', tag: 'по ссылке', hint: 'без аккаунта и приложения — кто открыл ссылку или QR' },
  { id: 'invited', title: 'Только приглашённые', tag: 'список', hint: 'вы, фотограф и те, кому вы дали доступ' },
  { id: 'request', title: 'Только по заявке', tag: 'вы одобряете', hint: 'гость просит доступ, вы подтверждаете одним тапом' },
  { id: 'owner', title: 'Только вы и фотограф', tag: '', hint: 'гости смотрят галерею, но своих кадров не приносят' },
] as const;
type Access = (typeof ACCESS)[number]['id'];

type Field = 'title' | 'venue';

export default function Creator() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  /* кто загружает и сколько принимаем: вместо прежних четырёх тумблеров */
  const [access, setAccess] = useState<Access>('guests');
  const [unit, setUnit] = useState<'min' | 'mb'>('min');
  const [videoMin, setVideoMin] = useState(3);
  const [videoMb, setVideoMb] = useState(500);
  const [photoMb, setPhotoMb] = useState(25);
  const [originals, setOriginals] = useState(true);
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
      access,
      limits: access === 'guests' ? (unit === 'min' ? `видео до ${videoMin} мин` : `видео до ${videoMb} МБ`) : '',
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
        <span className="act">{step === 2 ? '6391' : 'шаг 1 из 2'}</span>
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

              <div className="grp" role="radiogroup" aria-label="Кто может загружать">
                <div className="flb">Кто может загружать</div>
                <div className="acc">
                  {ACCESS.map((row) => (
                    <Fragment key={row.id}>
                      <button
                        className="ar"
                        role="radio"
                        aria-checked={access === row.id}
                        onClick={() => setAccess(row.id)}
                      >
                        <span className="dot" aria-hidden="true" />
                        <span>
                          <span className="t">
                            {row.title}
                            {row.tag && <i className="tag">{row.tag}</i>}
                          </span>
                          <span className="d">{row.hint}</span>
                        </span>
                      </button>

                      {/* лимиты живут под тем вариантом, к которому относятся */}
                      {access === row.id && row.id === 'guests' && (
                        <div className="alim">
                          <div className="lhead">
                            <span className="flb">Что принимаем</span>
                            <div className="segm sm" role="radiogroup" aria-label="Единица лимита">
                              <button
                                role="radio"
                                aria-checked={unit === 'min'}
                                className={unit === 'min' ? 'on' : ''}
                                onClick={() => setUnit('min')}
                              >
                                Минуты
                              </button>
                              <button
                                role="radio"
                                aria-checked={unit === 'mb'}
                                className={unit === 'mb' ? 'on' : ''}
                                onClick={() => setUnit('mb')}
                              >
                                Мегабайты
                              </button>
                            </div>
                          </div>

                          <div className="lrow">
                            <span>Видео до</span>
                            <span className="stp">
                              <button
                                aria-label="Меньше видео"
                                onClick={() =>
                                  unit === 'min'
                                    ? setVideoMin(Math.max(1, videoMin - 1))
                                    : setVideoMb(Math.max(50, videoMb - 50))
                                }
                              >
                                −
                              </button>
                              <b>{unit === 'min' ? `${videoMin} мин` : `${videoMb} МБ`}</b>
                              <button
                                aria-label="Больше видео"
                                onClick={() =>
                                  unit === 'min'
                                    ? setVideoMin(Math.min(10, videoMin + 1))
                                    : setVideoMb(Math.min(2000, videoMb + 50))
                                }
                              >
                                +
                              </button>
                            </span>
                          </div>

                          <div className="lrow">
                            <span>Фото до</span>
                            <span className="stp">
                              <button
                                aria-label="Меньше фото"
                                onClick={() => setPhotoMb(Math.max(5, photoMb - 5))}
                              >
                                −
                              </button>
                              <b>{photoMb} МБ</b>
                              <button
                                aria-label="Больше фото"
                                onClick={() => setPhotoMb(Math.min(50, photoMb + 5))}
                              >
                                +
                              </button>
                            </span>
                          </div>

                          <div className="lhint">
                            {unit === 'min'
                              ? 'Длиннее — гость увидит отказ до загрузки, а не через час ожидания.'
                              : '500 МБ — это примерно четыре минуты видео с телефона.'}
                          </div>
                        </div>
                      )}

                      {access === row.id && row.id === 'invited' && (
                        <div className="alist">
                          <div className="lhead">
                            <span className="flb">Кто в списке</span>
                            <span className="cnt">трое</span>
                          </div>
                          <div className="lrow p">
                            <span className="av">В</span>
                            <b>Вы</b>
                            <span>владелец</span>
                          </div>
                          <div className="lrow p">
                            <span className="av">С</span>
                            <b>Саша</b>
                            <span>фотограф</span>
                          </div>
                          <div className="lrow p">
                            <span className="av add">+</span>
                            <b>Добавить человека</b>
                            <span>почта или телефон</span>
                          </div>
                          <div className="lhint">Смотреть по ссылке могут все. Загружать — только эти.</div>
                        </div>
                      )}
                    </Fragment>
                  ))}
                </div>
              </div>

              <button className="sw" onClick={() => setOriginals(!originals)} aria-pressed={originals}>
                <span className={`tg ${originals ? 'on' : ''}`}>
                  <i />
                </span>
                <span className="tx">
                  <b>Гости скачивают оригиналы</b>
                  <span>в полном размере, без вотермарки</span>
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
                <div className="p">
                  {access === 'guests'
                    ? `загружают гости · ${unit === 'min' ? `видео до ${videoMin} мин` : `видео до ${videoMb} МБ`}`
                    : ACCESS.find((x) => x.id === access)?.title}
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
