'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import AuthSheet from '@/components/AuthSheet';
import Shell from '@/components/Shell';
import { useAuth } from '@/lib/auth';
import { MONTHS, asset, cabinet, cabinetTotals, frames, moneyMonths, sources } from '@/lib/data';
import { readCreated, type Created } from '@/lib/client';
import { pending } from '@/lib/review';
import {
  CARD,
  authorShare,
  currentMonth,
  lifetime,
  monthMoney,
  months as monthWord,
  orders as orderCount,
  payoutLeft,
  rub,
} from '@/lib/money';

export default function Page() {
  const router = useRouter();
  const { auth, signIn } = useAuth();
  /* лист показываем после чтения localStorage, иначе он мигнёт вошедшему */
  const [checked, setChecked] = useState(false);
  const [created, setCreated] = useState<Created[]>([]);
  const [report, setReport] = useState(false);
  const [saved, setSaved] = useState(false);
  /* месяц выбирается пилюлей в карточке денег; по умолчанию — тот, за который не заплатили */
  const [monthId, setMonth] = useState(currentMonth(moneyMonths).id);
  const [picker, setPicker] = useState(false);

  useEffect(() => setCreated(readCreated()), []);
  useEffect(() => setChecked(true), []);

  const cur = currentMonth(moneyMonths);
  const active = moneyMonths.find((x) => x.id === monthId) ?? cur;
  const m = monthMoney(active);
  const life = lifetime(moneyMonths);
  /* у прошедшего месяца выплата уже прошла и равна его доле; у текущего — остаток */
  const paid = active.done ? m.author : payoutLeft(moneyMonths);

  const downloadCsv = () => {
    const rows = [
      ['показатель', 'значение'],
      ['открыли мероприятие', String(cabinetTotals.views)],
      ['кадров в мероприятиях', String(cabinetTotals.frames)],
      ['скачали файлов', String(cabinetTotals.downloads)],
      ['кадров принесли гости', String(cabinetTotals.guests)],
      ['месяц', active.id],
      ['заказов от гостей', String(m.orders)],
      ['выручка с гостей, ₽', String(m.revenue)],
      ['сервис 20 %, ₽', String(m.service)],
      ['ваша доля 40 %, ₽', String(m.author)],
      ['организатору 40 %, ₽', String(m.organizer)],
      ['средний чек, ₽', String(m.avg)],
      [`${active.done ? 'выплачено' : 'выплата'} ${active.pay}, ₽`, String(paid)],
      ['заработано всего с марта, ₽', String(life.earned)],
      ['выплачено за это время, ₽', String(life.paidOut)],
    ];
    const csv = '\ufeff' + rows.map((r) => r.join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'otchet-noyabr.csv';
    a.click();
    URL.revokeObjectURL(url);
    setSaved(true);
    setTimeout(() => setSaved(false), 2200);
  };

  return (
    <Shell
      active="Кабинет"
      title="Кабинет"
      caption={`После мероприятия остаются не десять чатов, а одна цифра: ${cabinetTotals.downloads} кадров забрали, ${cabinetTotals.guests} принесли гости.`}
      note={
        <>
          <b>Главная боль.</b> Фотограф собирает гостевые кадры руками — часы переписки на каждый
          мероприятие. Здесь гости приносят сами, и это видно в отчёте. Такого нет у ссылки на облако.
        </>
      }
    >
      <div className="top">
        <Link className="rb" href="/" aria-label="На карту">
          ‹
        </Link>
        <span className="ttl">Кабинет фотографа</span>
        <span className="act">Смирнова А.</span>
      </div>

      <div className="cab">
        <div className="hi">
          <div className="n">{cabinet.name.split(' ')[0]}, привет</div>
          <div className="m">
            {cabinet.month} · {cabinet.events.filter((e) => e.frames > 0).length} мероприятия ·{' '}
            {cabinet.events.filter((e) => e.frames === 0).length} черновик
          </div>
        </div>

        <div className="nums">
          <div className="c">
            <div className="v">{rub(m.revenue)}</div>
            <div className="k">выручка с гостей</div>
          </div>
          <div className="c">
            <div className="v">{cabinet.shot}</div>
            <div className="k">кадров загружено</div>
          </div>
          <div className="c">
            <div className="v">{cabinet.downloaded}</div>
            <div className="k">кадров скачали</div>
          </div>
        </div>

        <div className="money">
          <div className="mh">
            <span>Деньги</span>
            <button
              className="mpick"
              onClick={() => setPicker(true)}
              aria-label={`Месяц: ${active.id}. Выбрать другой`}
            >
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                <rect x="2.3" y="3.6" width="11.4" height="10.1" rx="2.2" />
                <path d="M2.6 6.7h10.8M5.4 2v2.6M10.6 2v2.6" />
              </svg>
              <span>{active.id}</span>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                <path d="M5 6.6l3 3 3-3" />
              </svg>
            </button>
          </div>
          <div className="mr">
            <span>Заказов от гостей</span>
            <b>{m.orders}</b>
          </div>
          <div className="mr">
            <span>Выручка с гостей</span>
            <b>{rub(m.revenue)}</b>
          </div>
          <div className="mr dim">
            <span>Сервис · 20 %</span>
            <b>{rub(m.service)}</b>
          </div>
          <div className="mr">
            <span>Ваша доля · 40 %</span>
            <b>{rub(m.author)}</b>
          </div>
          <div className="mr">
            <span>Организатору · 40 %</span>
            <b>{rub(m.organizer)}</b>
          </div>
          <div className="mr payout">
            <span>
              {active.done ? `Выплачено ${active.pay}` : `Выплата ${active.pay}`}
              {!active.done && (
                <small>
                  на карту {CARD.card} · {CARD.bank}
                </small>
              )}
            </span>
            <b>{rub(paid)}</b>
          </div>
          <div className="mlife">
            <div className="mr">
              <span>Заработано всего с марта</span>
              <b>{rub(life.earned)}</b>
            </div>
            <div className="mr">
              <span>Выплачено за это время</span>
              <b>{rub(life.paidOut)}</b>
            </div>
          </div>
        </div>

        {/* очередь проверки стоит выше мероприятий: это единственное, что ждёт действия */}
        {pending.length > 0 && (
          <Link className="rev" href="/photographer/review/">
            <span className="i">{pending.length}</span>
            <span className="tx">
              <b>На проверке</b>
              <span>
                {pending.reduce((s, p) => s + p.files.length, 0)} кадров от {pending.length} человек
              </span>
            </span>
            <span className="ch" aria-hidden="true">
              ›
            </span>
          </Link>
        )}

        <div className="sec">Мероприятия</div>

        {created.map((e) => (
          <Link className="ev" key={e.id} href={`/e/demo/?id=${e.id}`}>
            <div className="r">
              <div className="im" style={{ backgroundImage: `url(${asset('/img/p4.jpg')})` }} />
              <div>
                <div className="t">{e.title}</div>
                <div className="l">
                  {e.when} · {e.venue} · кадры ещё не залиты
                </div>
                <span className="st draft">ссылка создана</span>
              </div>
            </div>
            <div className="r2">
              <span>
                код <b>{e.code}</b>
              </span>
              <span>
                смотрели <b>0</b>
              </span>
            </div>
            <div className="r3">
              <span>заказов пока нет</span>
            </div>
          </Link>
        ))}

        {cabinet.events.map((e) => (
          <Link className="ev" key={e.id} href={`/e/${e.id}/`}>
            <div className="r">
              <div className="im" style={{ backgroundImage: `url(${e.img})` }} />
              <div>
                <div className="t">{e.title}</div>
                <div className="l">
                  {e.date} ·{' '}
                  {e.frames > 0 ? `${frames(e.frames)} · ${sources(e.sources)}` : 'кадры ещё не залиты'}
                </div>
                <span className={`st ${e.state === 'черновик' ? 'draft' : ''}`}>{e.state}</span>
              </div>
            </div>
            {e.frames > 0 ? (
              <>
                <div className="r2">
                  <span>
                    смотрели <b>{e.views}</b>
                  </span>
                  <span>
                    скачали <b>{e.downloads}</b>
                  </span>
                </div>
                <div className="r3">
                  {e.orders > 0 ? (
                    <>
                      <span>
                        {orderCount(e.orders)} · {rub(e.revenue)}
                      </span>
                      <b>вам {rub(authorShare(e.revenue))}</b>
                    </>
                  ) : (
                    <span>заказов пока нет</span>
                  )}
                </div>
              </>
            ) : (
              <div className="r3">
                <span>мероприятие не опубликовано — заказов нет</span>
              </div>
            )}
          </Link>
        ))}

        {/* мероприятие создаётся одной кнопкой: ни цены, ни гигабайт, ни сроков */}
        <div className="pay">
          <div className="b">
            <Link className="p" href="/new/">
              Создать мероприятие
            </Link>
            <button className="s" onClick={() => setReport(true)}>
              Отчёт
            </button>
          </div>
        </div>
      </div>

      {report && (
        <>
          <button className="scrim" onClick={() => setReport(false)} aria-label="Закрыть" />
          <div className="sheet">
            <div className="grab" />
            <div className="st">Отчёт за ноябрь</div>
            <div className="rep">
              <div>
                <b>{cabinetTotals.views}</b>
                <span>открыли мероприятие</span>
              </div>
              <div>
                <b>{cabinetTotals.frames}</b>
                <span>кадров в мероприятиях</span>
              </div>
              <div>
                <b>{cabinetTotals.downloads}</b>
                <span>скачали файлы</span>
              </div>
              <div>
                <b>{cabinetTotals.guests}</b>
                <span>кадров принесли гости</span>
              </div>
            </div>
            <div className="reph">
              Это то, чего нет в ссылке на облако: видно, сколько гостей дошло до кадров и сколько
              файлов забрали. Деньги — в карточке «Деньги».
            </div>
            <div className="row2">
              <button className={`ghost2 ${saved ? 'on' : ''}`} onClick={downloadCsv}>
                {saved ? 'Файл скачан ✓' : 'Скачать CSV'}
              </button>
              <button className="primary" onClick={() => setReport(false)}>
                Закрыть
              </button>
            </div>
          </div>
        </>
      )}

      {/* кабинет — для фотографа: без входа он не открывается ни по прямой ссылке, ни из меню.
          Закрыл лист — уходим на карту, пустого кабинета не показываем */}
      {checked && !auth && (
        <AuthSheet onClose={() => router.push('/')} onDone={(via) => signIn(via)} />
      )}

      {picker && (
        <>
          <button className="scrim" onClick={() => setPicker(false)} aria-label="Закрыть" />
          <div className="sheet pick">
            <div className="grab" />
            <div className="st">Выбрать месяц</div>
            <div className="mgrid">
              {MONTHS.map((name) => {
                const has = moneyMonths.some((x) => x.id === name);
                return (
                  <button
                    key={name}
                    className={`mcell${name === active.id ? ' on' : ''}${has ? '' : ' off'}`}
                    disabled={!has}
                    onClick={() => {
                      setMonth(name);
                      setPicker(false);
                    }}
                  >
                    {name}
                  </button>
                );
              })}
            </div>
            <div className="msum">
              деньги идут с марта — {monthWord(moneyMonths.length)}, {rub(life.earned)}
            </div>
          </div>
        </>
      )}
    </Shell>
  );
}
