'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useEffect, useState } from 'react';
import Shell from './Shell';
import Qr from './Qr';
import Sheet from './Sheet';
import WhenSheet, { dayLabel, spanLabel, timeLabel } from './WhenSheet';
import StoreSheet from './StoreSheet';
import StorageRows, { Consent, DiskPick } from './Storage';
import Limits from './Limits';
import { DISKS, useDisks, type DiskId } from '@/lib/disk';
import { saveCreated, useCopy } from '@/lib/client';
import { plural } from '@/lib/data';

const LINK = 'event.photos/s/mk7f2q';

/* кто может загружать: четыре варианта одним списком вместо четырёх тумблеров */
const ACCESS = [
  { id: 'guests', title: 'Свободная загрузка', tag: 'по ссылке', hint: 'без аккаунта и приложения — кто открыл ссылку или QR' },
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
  /* лимит только по весу: минуты гость не меряет, а мегабайты видит в телефоне */
  const [videoMb, setVideoMb] = useState(500);
  const [photoMb, setPhotoMb] = useState(25);
  const [originals, setOriginals] = useState(true);
  /* по умолчанию мероприятие живёт по ссылке: карта — выбор, а не данность */
  const [vis, setVis] = useState<'link' | 'map'>('link');
  /* одноразовая настройка: мероприятие создаётся скрытым с платформы, вернуть показ нельзя */
  const [plafOff, setPlafOff] = useState(false);
  const [keep, setKeep] = useState(60); // дней хранения
  /* одно мероприятие — один диск: видео и оригиналы уезжают на выбранный.
     Лимит живёт на диске, поэтому правка отсюда видна и в облаке. */
  const [disk, setDisk] = useState<DiskId>('yandex');
  const { disks, setLimit, connect } = useDisks();
  const [pickDisk, setPickDisk] = useState(false);
  const [askDisk, setAskDisk] = useState<DiskId | null>(null);
  const [forever, setForever] = useState(false); // бессрочно: отдельной кнопкой
  const [pickKeep, setPickKeep] = useState(false);
  const [f, setF] = useState<Record<Field, string>>({
    title: 'Свадьба Маши и Кости',
    venue: 'Лофт «Красный Октябрь»',
  });
  /* дата и время — не текстом, а тем же листом «Когда», что на карте */
  const [when, setWhen] = useState({ day: 12, from: 19 * 60, to: 2 * 60 });
  const [pick, setPick] = useState(false);
  const { done, copy } = useCopy();
  /* точка с карты: держали палец там — мероприятие встанет туда же */
  const [at, setAt] = useState<{ lat: number; lng: number } | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const raw = q.get('at') ?? '';
    const [lat, lng] = raw.split(',').map(Number);
    if (Number.isFinite(lat) && Number.isFinite(lng)) setAt({ lat, lng });
    const near = q.get('near');
    const day = Number((q.get('day') ?? '').split(' ')[0]);
    setF((prev) => ({ ...prev, venue: near && near.trim() ? near : prev.venue }));
    /* с карты приходит день: мероприятие встаёт на тот же день, время остаётся демо */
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
      limits: access === 'guests' ? `видео до ${videoMb} МБ` : '',
      ...(at ?? {}),
    });
    setStep(2);
  };

  const note =
    step === 1 ? (
      <>
        <b>Четыре поля.</b> Мероприятие заводится за минуту — до него, а не после. Гости получают ссылку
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
      active="Новое мероприятие"
      title={step === 2 ? 'Мероприятие создано' : 'Новое мероприятие'}
      caption="Мероприятие начинается до первого кадра: четыре поля, ссылка с QR — и гости уже знают, куда нести свои."
      note={note}
    >
      <div className="top">
        {step === 1 ? (
          <button className="rb" onClick={() => router.back()} aria-label="Назад">‹</button>
        ) : (
          <Link className="rb" href="/photographer/" aria-label="В кабинет">‹</Link>
        )}
        <span className="ttl">{step === 2 ? 'Готово' : 'Новое мероприятие'}</span>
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
                  aria-label="Название мероприятия"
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
                <div className="fh">{spanLabel(when.from, when.to)} — длится мероприятие</div>
              </div>

              <div className="grp" role="radiogroup" aria-label="Кто видит мероприятие">
                <div className="flb">Кто видит мероприятие</div>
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
                    По ссылке и на карте
                  </button>
                </div>
              </div>

              {/* скрытие с платформы: один раз при создании, дальше не переключается */}
              <div className="grp">
                <button className="accsw" aria-pressed={plafOff} onClick={() => setPlafOff((v) => !v)}>
                  <span className="l">
                    <b>Скрыть мероприятие</b>
                    <span>кадры не отобразятся в профиле фотографа или гостей</span>
                  </span>
                  <span className={`tg${plafOff ? ' on' : ''}`}>
                    <i />
                  </span>
                </button>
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
                        <Limits
                          videoMb={videoMb}
                          photoMb={photoMb}
                          onVideo={setVideoMb}
                          onPhoto={setPhotoMb}
                        />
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
                  <b>Свободное скачивание</b>
                  <span>в полном размере, без вотермарки</span>
                </span>
              </button>

              <StorageRows
                keep={keep}
                forever={forever}
                onKeep={setKeep}
                onForever={setForever}
                onWheel={() => setPickKeep(true)}
                limit={disks[disk].limit}
                onLimit={(v) => setLimit(disk, v)}
                disk={disk}
                onPickDisk={() => setPickDisk(true)}
              />
            </div>

            <div className="ufoot">
              <div className="sum">ссылка и QR — сразу после создания</div>
              <button className="cta" onClick={create}>
                Создать мероприятие
              </button>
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
                  храним {forever ? 'бессрочно' : `${keep} ${plural(keep, 'день', 'дня', 'дней')}`} ·{' '}
                  {vis === 'map' ? 'на карте города' : 'только по ссылке'}
                </div>
                <div className="p">
                  {access === 'guests'
                    ? `свободная загрузка · видео до ${videoMb} МБ`
                    : ACCESS.find((x) => x.id === access)?.title}
                </div>
                <div className="p">оригиналы — на {DISKS.find((d) => d.id === disk)?.title}</div>
              </div>

              <div className="qbox">
                <Qr href="/e/demo/?id=mk7f2q" size={132} />
                <div className="code">код мероприятия <b>6391</b></div>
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
                    <div className="t3">Киньте ссылку в чат мероприятия</div>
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
                    <div className="t3">Кадры собираются в одно мероприятие</div>
                    <div className="d3">По времени съёмки: фото и видео вместе, от вас и от гостей.</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="ufoot">
              <Link className="cta" href="/e/demo/?id=mk7f2q">Открыть мероприятие</Link>
              {at && vis === 'map' && (
                <Link className="ghost2" style={{ marginTop: 8 }} href="/?pin=mk7f2q">Показать на карте</Link>
              )}
              <Link className="ghost2" style={{ marginTop: 8 }} href="/photographer/">В кабинет</Link>
            </div>
          </>
        )}
      </div>

      {pickKeep && (
        <Sheet onClose={() => setPickKeep(false)}>
          <StoreSheet
            keep={keep}
            onApply={(d) => {
              setKeep(d);
              setPickKeep(false);
            }}
          />
        </Sheet>
      )}

      {pickDisk && (
        <Sheet onClose={() => setPickDisk(false)}>
          <DiskPick
            settings={disks}
            disk={disk}
            onPick={setDisk}
            onConnect={(id) => {
              setPickDisk(false);
              setAskDisk(id);
            }}
            onDone={() => setPickDisk(false)}
          />
        </Sheet>
      )}

      {askDisk && (
        <Sheet className="dk" onClose={() => setAskDisk(null)}>
          <Consent
            p={DISKS.find((d) => d.id === askDisk)!}
            onAllow={() => {
              connect(askDisk);
              setDisk(askDisk);
              setAskDisk(null);
            }}
          />
        </Sheet>
      )}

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
