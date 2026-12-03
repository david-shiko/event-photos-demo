'use client';

import { useEffect, useState } from 'react';
import Shell from '@/components/Shell';
import Missing from '@/components/Missing';
import PreEvent from '@/components/PreEvent';
import { readCreated, type Created } from '@/lib/client';
import { asset } from '@/lib/data';

/**
 * Мероприятие, созданный в демо: страницы у него нет (он живёт в localStorage), поэтому один статический
 * адрес на всех — /e/demo/?id=<id>. Раньше карточка кабинета вела на чужое мероприятие.
 */
export default function Page() {
  const [ev, setEv] = useState<Created | null | undefined>(undefined);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('id');
    const all = readCreated();
    setEv(id ? all.find((e) => e.id === id) ?? null : all[0] ?? null);
  }, []);

  if (ev === undefined) {
    return (
      <Shell active="Мероприятие" title="Мероприятие" caption="Открываем демо-мероприятие…" note={<>Демо-мероприятие живёт в браузере.</>}>
        <div className="miss">
          <div className="mt">Открываем мероприятие</div>
        </div>
      </Shell>
    );
  }

  if (ev === null) {
    return (
      <Shell
        active="Мероприятие"
        title="Мероприятие"
        caption="Демо-мероприятие создаётся кнопкой: заведите его заново — минута."
        note={
          <>
            <b>Демо-мероприятие живёт в браузере.</b> Другой браузер, приватное окно или чистка данных —
            и адрес остаётся, а мероприятия нет. Поэтому здесь не «not found», а путь назад.
          </>
        }
      >
        <Missing
          title="Демо-мероприятия нет"
          text="Его создают на экране «Новое мероприятие»: четыре поля — и ссылка с QR готова."
        />
      </Shell>
    );
  }

  return (
    <Shell
      active="Мероприятие"
      title="Мероприятие"
      caption="Ссылка создана, кадров ещё нет: гость видит дату и площадку, а не выдуманную сетку."
      note={
        <>
          <b>Так выглядит мероприятие сразу после создания.</b> Фотограф ещё не выложил пул — страница
          честно говорит, что кадры приедут, и даёт ссылку для чата.
        </>
      }
    >
      <PreEvent
        title={ev.title}
        venue={ev.venue}
        when={ev.when}
        cover={asset(ev.cover ?? '/img/p4.jpg')}
        kind="created"
        shareId={ev.id}
      />
    </Shell>
  );
}
