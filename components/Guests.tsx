'use client';

import { useState } from 'react';
import Shell from './Shell';
import Back from './Nav';
import { eventFor, people, plural } from '@/lib/data';
import { guestsOf } from '@/lib/guests';
import '@/app/guests.css';

type Tab = 'all' | 'named' | 'anon';

/* Список гостей: кто принёс кадры и кто назвал себя сам.
   Счётчик в шапке ведёт сюда — цифра и список не расходятся: одна точка правды, event.sources. */
export default function Guests({ id }: { id: string }) {
  const event = eventFor(id);
  const list = guestsOf(id, event.sources);
  const named = list.filter((g) => g.named).length;
  const [tab, setTab] = useState<Tab>('all');

  /* вкладки режут один и тот же список: «все» — сумма двух остальных */
  const rows = tab === 'all' ? list : list.filter((g) => (tab === 'named' ? g.named : !g.named));

  return (
    <Shell
      active="Мероприятие"
      title="Гости"
      caption="Кто принёс кадры: имя появляется, когда гость заливает свои фото, — аккаунта не нужно."
      note={
        <>
          <b>Фотограф видит, кто что снял.</b> Имя гость оставляет сам при загрузке; без него кадр
          остаётся в мероприятии, просто безымянным.
        </>
      }
    >
      <div className="ghead">
        <Back className="grb" fallback={`/e/${id}/`} label="Назад в мероприятие" />
        <span className="gttl">Гости</span>
        <span className="gcnt">{people(list.length)}</span>
      </div>

      <div className="gtabs" role="tablist" aria-label="Кто представился">
        <button
          role="tab"
          aria-selected={tab === 'all'}
          className={tab === 'all' ? 'on' : ''}
          onClick={() => setTab('all')}
        >
          Все <i>{list.length}</i>
        </button>
        <button
          role="tab"
          aria-selected={tab === 'named'}
          className={tab === 'named' ? 'on' : ''}
          onClick={() => setTab('named')}
        >
          Представились <i>{named}</i>
        </button>
        <button
          role="tab"
          aria-selected={tab === 'anon'}
          className={tab === 'anon' ? 'on' : ''}
          onClick={() => setTab('anon')}
        >
          Без имени <i>{list.length - named}</i>
        </button>
      </div>

      <div className="glist">
        {rows.map((g) => (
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
          </div>
        ))}
      </div>
    </Shell>
  );
}
