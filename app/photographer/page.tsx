'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import AuthSheet from '@/components/AuthSheet';
import Shell from '@/components/Shell';
import { useAuth } from '@/lib/auth';
import { asset, cabinet, cabinetTotals, frames, sources } from '@/lib/data';
import { readCreated, type Created } from '@/lib/client';
import { pending } from '@/lib/review';

export default function Page() {
  const router = useRouter();
  const { auth, signIn } = useAuth();
  /* лист показываем после чтения localStorage, иначе он мигнёт вошедшему */
  const [checked, setChecked] = useState(false);
  const [created, setCreated] = useState<Created[]>([]);
  const [report, setReport] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => setCreated(readCreated()), []);
  useEffect(() => setChecked(true), []);

  const downloadCsv = () => {
    const rows = [
      ['показатель', 'значение'],
      ['открыли мероприятие', String(cabinetTotals.views)],
      ['кадров в мероприятиях', String(cabinetTotals.frames)],
      ['скачали файлов', String(cabinetTotals.downloads)],
      ['кадров принесли гости', String(cabinetTotals.guests)],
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
        <span className="ttl">Ваши мероприятия</span>
        <span className="act">Смирнова А.</span>
      </div>

      <div className="cab">
        <div className="hi">
          <div className="n">{cabinet.name.split(' ')[0]}, привет</div>
          <div className="m">ноябрь · 2 мероприятия · 1 черновик</div>
        </div>

        <div className="nums">
          <div className="c">
            <div className="v">{cabinetTotals.guests}</div>
            <div className="k">кадров от гостей</div>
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
            <div className="r2">
              <span>
                смотрели <b>{e.views}</b>
              </span>
              <span>
                скачали <b>{e.downloads}</b>
              </span>
              {e.note && <span className="note">{e.note}</span>}
            </div>
          </Link>
        ))}

        <div className="new">
          <div className="t">Новый вечер</div>
          <div className="d">
            До 40 ГБ, 90 дней, видео 1080p, отчёт охвата. Гости заливают по ссылке, без аккаунта.
          </div>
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
              файлов забрали.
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
    </Shell>
  );
}
