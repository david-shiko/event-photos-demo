'use client';

import Link from 'next/link';
import Shell from './Shell';
import { eventFor, people, plural } from '@/lib/data';
import { guestsOf } from '@/lib/guests';
import '@/app/guests.css';

/* Список гостей: кто принёс кадры и кто назвал себя сам.
   Счётчик в шапке ведёт сюда — цифра и список не расходятся: одна точка правды, event.sources. */
export default function Guests({ id }: { id: string }) {
  const event = eventFor(id);
  const list = guestsOf(id, event.sources);
  const named = list.filter((g) => g.named).length;

  return (
    <Shell
      active="Вечер"
      title="Гости"
      caption="Кто принёс кадры: имя появляется, когда гость заливает свои фото, — аккаунта не нужно."
      note={
        <>
          <b>Фотограф видит, кто что снял.</b> Имя гость оставляет сам при загрузке; без него кадр
          остаётся в вечере, просто безымянным.
        </>
      }
    >
      <div className="ghead">
        <Link className="grb" href={`/e/${id}/`} aria-label="Назад в вечер">
          ‹
        </Link>
        <span className="gttl">Гости</span>
        <span className="gcnt">{people(list.length)}</span>
      </div>

      <div className="glist">
        <div className="gsum">
          <b>{named} представились сами</b>
          <span>{list.length - named} без имени · имя гость оставляет при загрузке</span>
        </div>

        {list.map((g) => (
          <div className={`grow${g.named ? '' : ' anon'}`} key={g.id}>
            <span className="gav" aria-hidden="true">
              {g.named ? g.initials : '·'}
            </span>
            <span className="gt">
              <b>{g.named ? g.name : 'Гость без имени'}</b>
              <i>
                {g.time} · {g.frames} {plural(g.frames, 'кадр', 'кадра', 'кадров')}
              </i>
            </span>
            {!g.named && <span className="gm">нет имени</span>}
          </div>
        ))}
      </div>
    </Shell>
  );
}
