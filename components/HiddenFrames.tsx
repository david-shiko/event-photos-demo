'use client';

import { useEffect, useState } from 'react';
import Shell from './Shell';
import Back from './Nav';
import { eventFor, frames } from '@/lib/data';
import { readHidden, saveHidden } from '@/lib/client';
import '@/app/hidden.css';

/* Скрытые кадры: то, что организатор убрал из галереи. Файл остаётся у автора,
   гость кадр не видит, портфолио его не показывает — здесь только возврат. */
export default function HiddenFrames({ id }: { id: string }) {
  const event = eventFor(id);
  const [ids, setIds] = useState<number[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setIds(readHidden(id));
    setReady(true);
  }, [id]);

  const rows = event.photos.filter((p) => ids.includes(p.id));

  /* вернуть — значит убрать флаг: кадр снова в сетке и в моментах */
  const putBack = (pid: number) => {
    const next = ids.filter((x) => x !== pid);
    setIds(next);
    saveHidden(id, next);
  };

  return (
    <Shell
      active="Мероприятие"
      title="Скрытые кадры"
      caption="Кадры, которые организатор убрал из галереи: гость их не видит, портфолио автора их не показывает."
      note={
        <>
          <b>Скрытие — флаг, а не удаление.</b> Файл остаётся у автора, изъятие — отдельный разговор
          (раздел 07). Здесь организатор возвращает кадр одним нажатием, поэтому скрытие обратимо.
        </>
      }
    >
      <div className="hhead">
        <Back className="hrb" fallback={`/e/${id}/`} label="Назад в мероприятие" />
        <span className="httl">Скрытые кадры</span>
        <span className="hcnt">{ready ? frames(rows.length) : ''}</span>
      </div>

      <div className="hlist">
        {rows.map((p) => (
          <div className="hrow" key={p.id}>
            <span
              className="hth"
              style={{ backgroundImage: `url(${p.img})`, backgroundPosition: p.pos }}
              aria-hidden="true"
            />
            <span className="htx">
              <b>{p.time}</b>
              <i>{p.author ?? 'Гость'}</i>
            </span>
            <button className="hback" onClick={() => putBack(p.id)}>
              Вернуть
            </button>
          </div>
        ))}
      </div>
    </Shell>
  );
}
