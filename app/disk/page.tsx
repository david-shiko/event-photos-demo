'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import AuthSheet from '@/components/AuthSheet';
import Back from '@/components/Nav';
import DiskMark from '@/components/DiskMark';
import Shell from '@/components/Shell';
import StepField from '@/components/StepField';
import { useAuth } from '@/lib/auth';
import { ConsentInline } from '@/components/Storage';
import { plural } from '@/lib/data';
import { DISKS, LIMIT_FROM, LIMIT_TO, LIMIT_STEP, gb, useDisks, type Disk, type DiskId } from '@/lib/disk';
/* строки-степперы и паддинг — те же, что в форме мероприятия: одна сетка на два экрана */
import '../new/new.css';
import '../new/new-settings.css';
import './disk.css';

/* строка лимита одна на два состояния: у подключённого диска под расходом, у раскрытого — над пунктами */
function LimitRow({ d, limit, onLimit }: { d: Disk; limit: number; onLimit: (v: number) => void }) {
  return (
    <div className="plim">
      <span className="flb">Лимит</span>
      <div className="pctrl">
        <StepField
          value={limit}
          min={LIMIT_FROM}
          max={LIMIT_TO}
          step={LIMIT_STEP}
          text={gb(limit)}
          minus={`Меньше лимита ${d.title}`}
          plus={`Больше лимита ${d.title}`}
          label={`Лимит ${d.title}, ГБ`}
          onChange={onLimit}
        />
      </div>
    </div>
  );
}

export default function Page() {
  const router = useRouter();
  const { disks, setLimit, connect, disconnect } = useDisks();
  const { auth, signIn } = useAuth();
  const [open, setOpen] = useState<DiskId | null>(null);
  /* отключение диска спрашивает подтверждение: без него один тап молча
     прекращал выгрузку, и об этом узнавали только по пропавшим кадрам */
  const [offAsk, setOffAsk] = useState<DiskId | null>(null);
  /* подключение диска — действие аккаунта: без входа сначала лист входа,
     после кода подключение продолжается само */
  const [gate, setGate] = useState<DiskId | null>(null);

  const connected = DISKS.filter((d) => disks[d.id].on);

  return (
    <Shell
      active="Облако"
      title="Облако"
      caption="Фото и видео мероприятия живут на диске организатора: у нас остаются превью, ссылка и карта. Квоту чужого диска не видно, поэтому лимит держим свой."
      note={
        <>
          <b>Лимит у каждого диска свой.</b> Дошли до него — большое видео не принимаем, и мероприятие говорит об этом
          до загрузки.
        </>
      }
    >
      <div className="top">
        <Back className="rb" fallback="/photographer/" label="Назад" />
        <span className="ttl">Облако</span>
        <span className="act">
          {connected.length ? `${connected.length} ${plural(connected.length, 'диск', 'диска', 'дисков')}` : 'нет диска'}
        </span>
      </div>

      <div className="nv dk">
        <div className="pad">
          <div className="lead">Все фото и видео мероприятия сохраняем на вашем диске.</div>

          <div className="cap">Диски</div>

          <div className="provs">
            {DISKS.map((d) => {
              const c = disks[d.id];
              const left = Math.max(0, c.limit - d.used);
              const share = Math.min(100, (d.used / c.limit) * 100);
              return (
                <div className={`prov ${c.on ? 'on' : 'off'} ${open === d.id ? 'exp' : ''}`} key={d.id}>
                  <div className="prow">
                    <DiskMark id={d.id} />
                    <div className="pinfo">
                      <b>{d.title}</b>
                      <span>{c.on ? d.account : open === d.id ? `не подключён · ${d.account}` : 'не подключён'}</span>
                    </div>
                    {c.on ? (
                      <>
                        <button
                          className="poff"
                          onClick={() => setOffAsk(d.id)}
                          aria-label={`Отключить ${d.title}`}
                          title="Отключить диск"
                        >
                          <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
                            <path d="M6 1v5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" fill="none" />
                            <path
                              d="M3.1 3.1a4 4 0 1 0 5.8 0"
                              stroke="currentColor"
                              strokeWidth="1.4"
                              strokeLinecap="round"
                              fill="none"
                            />
                          </svg>
                        </button>
                        <span className="pstate">подключён</span>
                      </>
                    ) : (
                      <button
                        className="pbtn go"
                        onClick={() => {
                          if (open === d.id) {
                            if (!auth) {
                              setGate(d.id);
                              return;
                            }
                            connect(d.id);
                            setOpen(null);
                          } else {
                            setOpen(d.id);
                          }
                        }}
                      >
                        Подключить
                      </button>
                    )}
                  </div>

                  {c.on && (
                    <>
                      <div className="puse">
                        <span>
                          <b>{gb(d.used)}</b> из <span className="ptotal">{gb(c.limit)}</span>
                        </span>{' '}
                        <span className="pfree">свободно {gb(left)}</span>
                      </div>
                      <div className="bar">
                        <i style={{ width: `${share}%` }} />
                      </div>
                    </>
                  )}
                  {c.on && <LimitRow d={d} limit={c.limit} onLimit={(v) => setLimit(d.id, v)} />}
                  {!c.on && open === d.id && (
                    <>
                      <LimitRow d={d} limit={c.limit} onLimit={(v) => setLimit(d.id, v)} />
                      <ConsentInline p={d} />
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="ufoot">
          <button className="cta" onClick={() => router.back()}>
            Готово
          </button>
        </div>
      </div>

      {offAsk && (
        <div className="modal">
          <button className="scrim" onClick={() => setOffAsk(null)} aria-label="Закрыть" />
          <div className="box">
            <b>Отключить {DISKS.find((x) => x.id === offAsk)?.title}?</b>
            <p>
              Новые кадры перестанут уезжать на этот диск. Уже загруженное останется там же — мы
              ничего не удаляем.
            </p>
            <div className="acts">
              <button className="no" onClick={() => setOffAsk(null)}>
                Оставить
              </button>
              <button
                className="yes"
                onClick={() => {
                  disconnect(offAsk);
                  setOffAsk(null);
                }}
              >
                Отключить
              </button>
            </div>
          </div>
        </div>
      )}

      {/* вход на действии: закрыл лист — диск не подключён, ничего не поменялось */}
      {gate && (
        <AuthSheet
          onClose={() => setGate(null)}
          onDone={(via) => {
            signIn(via);
            connect(gate);
            setOpen(null);
            setGate(null);
          }}
        />
      )}
    </Shell>
  );
}
