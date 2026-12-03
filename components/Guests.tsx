'use client';

import { useState } from 'react';
import Shell from './Shell';
import Back from './Nav';
import { eventFor, people, plural } from '@/lib/data';
import { guestFrames, guestsOf } from '@/lib/guests';
import GuestSheet from './GuestSheet';
import '@/app/guests.css';

type Tab = 'all' | 'named' | 'anon';

/* Список гостей: кто принёс кадры и кто назвал себя сам.
   Счётчик в шапке ведёт сюда — цифра и список не расходятся: одна точка правды, event.sources. */
export default function Guests({ id }: { id: string }) {
  const event = eventFor(id);
  /* кадры гостей — настоящие гостевые кадры мероприятия: лист гостя показывает те же,
     из которых сложилось число в строке */
  const shots = event.photos.filter((p) => p.source === 'guest');
  const list = guestsOf(id, event.sources, shots);
  const chunks = guestFrames(shots, Math.max(1, event.sources), id);
  const named = list.filter((g) => g.named).length;
  const [tab, setTab] = useState<Tab>('all');
  /* чей лист открыт: индекс в полном списке, чтобы вкладка не меняла смысл числа */
  const [open, setOpen] = useState<number | null>(null);

  /* вкладки режут один и тот же список: «все» — сумма двух остальных */
  const rows = list
    .map((g, i) => ({ g, i }))
    .filter(({ g }) => (tab === 'all' ? true : tab === 'named' ? g.named : !g.named));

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
        {rows.map(({ g, i }) => (
          <button
            type="button"
            className={`grow${g.named ? '' : ' anon'}`}
            key={g.id}
            onClick={() => setOpen(i)}
            aria-label={`Кадры гостя ${g.named ? g.name : 'без имени'}`}
          >
            <span className="gav" aria-hidden="true">
              {g.named ? g.initials : '·'}
            </span>
            <span className="gt">
              <b>{g.named ? g.name : 'Гость без имени'}</b>
              <i>
                {g.time} · {g.frames} {plural(g.frames, 'кадр', 'кадра', 'кадров')}
              </i>
            </span>
            <span className="gch" aria-hidden="true">
              ›
            </span>
          </button>
        ))}
      </div>

      {open !== null && (
        <GuestSheet guest={list[open]} photos={chunks[open] ?? []} onClose={() => setOpen(null)} />
      )}
    </Shell>
  );
}
