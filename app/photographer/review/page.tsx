'use client';

import Link from 'next/link';
import { useState } from 'react';
import Shell from '@/components/Shell';
import ReviewList from '@/components/ReviewList';
import ReviewPerson from '@/components/ReviewPerson';
import { pending, videos, type GuestPack } from '@/lib/review';
import './review.css';

export default function Page() {
  const [queue, setQueue] = useState<GuestPack[]>(pending);
  const [open, setOpen] = useState<string | null>(null);
  const [done, setDone] = useState<{ name: string; verdict: 'ok' | 'no'; n: number } | null>(null);

  const pack = queue.find((p) => p.id === open) ?? null;
  const total = queue.reduce((s, p) => s + p.files.length, 0);
  const videosAll = queue.reduce((s, p) => s + videos(p), 0);

  const finish = (verdict: 'ok' | 'no', n: number) => {
    if (!pack) return;
    setDone({ name: pack.name, verdict, n });
    setQueue((prev) => prev.filter((p) => p.id !== pack.id));
    setOpen(null);
  };

  return (
    <Shell
      active="Кабинет"
      title="Проверка"
      caption="Гостевые кадры не попадают в мероприятие сами: их одобряет организатор или фотограф. Проверка идёт по человеку, а не по кадру."
      note={
        <>
          <b>Почему по человеку.</b> Решение здесь одно — свой он или чужой. По первым десяти кадрам
          видно, что гость был на мероприятии, поэтому проверка занимает секунды, а не мероприятие.
        </>
      }
    >
      <div className="top">
        {pack ? (
          <button className="rb" onClick={() => setOpen(null)} aria-label="К очереди">
            ‹
          </button>
        ) : (
          <Link className="rb" href="/photographer/" aria-label="В кабинет">
            ‹
          </Link>
        )}
        <span className="ttl">{pack ? 'Проверка' : 'На проверке'}</span>
        <span className="act">{pack ? 'Свадьба Ани' : `${queue.length} человек`}</span>
      </div>

      {done && !pack && (
        <div className={`rvdone ${done.verdict === 'ok' ? '' : 'no'}`}>
          {done.verdict === 'ok' ? 'Принято' : 'Отклонено'} {done.n || 'всё'} · {done.name}
        </div>
      )}

      {pack ? (
        <ReviewPerson pack={pack} onDone={finish} />
      ) : (
        <>
          <div className="rvsum">
            {queue.length ? `${total} кадров` : 'пусто'}
            {videosAll > 0 && ` · ${videosAll} видео`}
            {queue.length > 0 && ' ждут одобрения'}
          </div>
          <ReviewList packs={queue} onOpen={setOpen} />
        </>
      )}
    </Shell>
  );
}
