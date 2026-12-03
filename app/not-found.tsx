'use client';

/* 404 сборки. Личная ссылка, созданная в демо, страницы в статике не имеет —
   поэтому неизвестный адрес /i/…/ сначала пробуем открыть как приглашение. */

import { useEffect, useState } from 'react';
import Shell from '@/components/Shell';
import Missing from '@/components/Missing';
import InviteLanding from '@/components/InviteLanding';

type Target = { base: string; target: string };

export default function NotFound() {
  const [invite, setInvite] = useState<Target | null>(null);

  useEffect(() => {
    const m = window.location.pathname.match(/\/i\/([^/]+)\/([^/]+)\/?$/);
    if (!m) return;
    try {
      setInvite({ base: decodeURIComponent(m[1]), target: decodeURIComponent(m[2]) });
    } catch {
      /* битая запись в адресе — остаётся обычный 404 */
    }
  }, []);

  if (invite) return <InviteLanding base={invite.base} target={invite.target} />;

  return (
    <Shell
      active="Карта"
      title="Страница не найдена"
      caption="Ссылка не открывается — значит, мероприятия нет. Выход есть: карта и кабинет."
      note={
        <>
          <b>Битая ссылка — не повод закрывать вкладку.</b> Гость приходит по ссылке из чата,
          спустя недели; если мероприятие не найдено, страница говорит это по-русски и ведёт дальше.
        </>
      }
    >
      <Missing />
    </Shell>
  );
}
