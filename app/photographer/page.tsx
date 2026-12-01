'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import Shell from '@/components/Shell';
import { asset, cabinet, cabinetTotals, frames, sources } from '@/lib/data';
import { readCreated, type Created } from '@/lib/client';
import { pending } from '@/lib/review';
import {
  authorShare,
  lifetime,
  monthMoney,
  orders as orderCount,
  payout,
  payoutLeft,
  rub,
} from '@/lib/money';

export default function Page() {
  const [created, setCreated] = useState<Created[]>([]);
  const [report, setReport] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => setCreated(readCreated()), []);

  /* итог месяца считается из вечеров: цифра в карточке и в плитке не расходятся */
  const m = monthMoney(cabinet.events);

  const downloadCsv = () => {
    const rows = [
      ['показатель', 'значение'],
      ['открыли вечер', String(cabinetTotals.views)],
      ['кадров в вечерах', String(cabinetTotals.frames)],
      ['скачали файлов', String(cabinetTotals.downloads)],
      ['кадров принесли гости', String(cabinetTotals.guests)],
      ['заказов от гостей', String(m.orders)],
      ['выручка с гостей, ₽', String(m.revenue)],
      ['сервис 20 %, ₽', String(m.service)],
      ['ваша доля 40 %, ₽', String(m.author)],
      ['организатору 40 %, ₽', String(m.organizer)],
      ['средний чек, ₽', String(m.avg)],
      [`выплата ${payout.date}, ₽`, String(payoutLeft)],
      ['заработано всего с марта, ₽', String(lifetime.earned)],
      ['выплачено за это время, ₽', String(lifetime.paidOut)],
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
      caption={`После вечера остаются не десять чатов, а одна цифра: ${cabinetTotals.downloads} кадров забрали, ${cabinetTotals.guests} принесли гости.`}
      note={
        <>
          <b>Главная боль.</b> Фотограф собирает гостевые кадры руками — часы переписки на каждый
          вечер. Здесь гости приносят сами, и это видно в отчёте. Такого нет у ссылки на облако.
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
            {cabinet.month} · {cabinet.events.filter((e) => e.frames > 0).length} вечера ·{' '}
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
          <div className="mh">Деньги · {cabinet.month}</div>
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
              Выплата {payout.date}
              <small>
                на карту {payout.card} · {payout.bank}
              </small>
            </span>
            <b>{rub(payoutLeft)}</b>
          </div>
          <div className="mlife">
            <div className="mr">
              <span>Заработано всего с марта</span>
              <b>{rub(lifetime.earned)}</b>
            </div>
            <div className="mr">
              <span>Выплачено за это время</span>
              <b>{rub(lifetime.paidOut)}</b>
            </div>
          </div>
        </div>

        {/* очередь проверки стоит выше вечеров: это единственное, что ждёт действия */}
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

        <div className="sec">Вечера</div>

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
                <span>вечер не опубликован — заказов нет</span>
              </div>
            )}
          </Link>
        ))}

        <div className="pay">
          <div className="t">Новый вечер — 690 ₽</div>
          <div className="d">
            До 40 ГБ, 90 дней, видео 1080p, отчёт охвата. Первый вечер в сервисе бесплатно.
          </div>
          <div className="b">
            <Link className="p" href="/new/">
              Создать вечер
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
                <span>открыли вечер</span>
              </div>
              <div>
                <b>{cabinetTotals.frames}</b>
                <span>кадров в вечерах</span>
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
              файлов забрали. Деньги — в карточке «Деньги · {cabinet.month}».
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
    </Shell>
  );
}
