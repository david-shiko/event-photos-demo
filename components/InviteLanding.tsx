'use client';

/* Вход по личной ссылке: пропуск уже в куке, показываем то же мероприятие.
   Гостя по имени не приветствуем — имя нужно организатору в списке, а не гостю.
   Отозванная ссылка не открывает ничего. */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import EventView from './EventView';
import Shell from './Shell';
import { resolveInvite, type Entrance } from '@/lib/invites';

export default function InviteLanding({ base, target }: { base: string; target: string }) {
  const [state, setState] = useState<Entrance | null>(null);

  useEffect(() => {
    let alive = true;
    resolveInvite(base, target)
      .then((r) => {
        if (alive) setState(r);
      })
      .catch(() => {
        if (alive) setState({ live: false });
      });
    return () => {
      alive = false;
    };
  }, [base, target]);

  if (!state) return <div className="iload" aria-busy="true" />;
  if (state.live) return <EventView id={state.eventId} />;

  return (
    <Shell
      active="Карта"
      title="Приглашение отозвано"
      caption="Ссылка больше не открывается: организатор закрыл доступ. Остальные приглашения работают."
      note={
        <>
          <b>Отзыв — это удаление приглашения, а не пароль.</b> Секрет из ссылки перестаёт находить
          мероприятие, и старая ссылка гаснет вместе с напечатанным QR.
        </>
      }
    >
      <div className="miss mid">
        <div className="mt">Приглашение отозвано</div>
        <div className="md">Организатор закрыл доступ по этой ссылке.</div>
        <div className="ma">
          <Link className="p" href="/">
            На карту
          </Link>
        </div>
      </div>
    </Shell>
  );
}
