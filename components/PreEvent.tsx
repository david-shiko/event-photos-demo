'use client';

import Link from 'next/link';
import Back from './Nav';
import { asset } from '@/lib/data';
import { useCopy } from '@/lib/client';

/** Экран вечера, у которого ещё нет кадров: черновик, оплаченный вечер до съёмки, пустой пул. */
export default function PreEvent({
  title,
  venue,
  when,
  cover,
  kind = 'draft',
  shareId,
}: {
  title: string;
  venue: string;
  when: string;
  cover: string;
  kind?: 'draft' | 'created';
  shareId?: string;
}) {
  const { done, copy } = useCopy();
  const [date, window] = when.includes(', ') ? when.split(', ') : [when, ''];

  return (
    <>
      <div className="cover">
        <div className="img2" style={{ backgroundImage: `url(${cover})` }} />
        <div className="grad" />
        <div className="bar2">
          <Back className="rb" fallback="/" label="Назад" />
        </div>
        <div className="txt">
          <div className="t">{title}</div>
          <div className="l">
            {venue} · {date}
            {window ? `, ${window}` : ''}
          </div>
          <div className="c">
            <span className="dot-wait" />
            {kind === 'created' ? 'оплачен, ссылка готова' : 'ещё в обработке'}
          </div>
        </div>
      </div>

      <div className="pre">
        <div className="ph3">
          {kind === 'created' ? 'Вечер создан, кадров пока нет' : 'Фотографии. Ещё в обработке.'}
        </div>

        {/* ссылка и QR есть с первого дня: гостю нечего ждать, кадры догрузятся по ней же */}
        {shareId && (
          <>
            <div className="prel">
              <span>event.photos/s/{shareId}</span>
              <button className="ghost2" onClick={() => copy(`https://event.photos/s/${shareId}`)}>
                {done ? 'Скопировано ✓' : 'Скопировать'}
              </button>
            </div>
            <div className="preq">
              <img src={asset('/img/qr.png')} width={132} height={132} alt="QR вечера" />
            </div>
          </>
        )}

        <div className="prea">
          <Link className="p" href="/e/7kd2qf9xm/">
            Что бывает, когда кадры приехали
          </Link>
          <Link className="ghost2" href="/">
            На карту
          </Link>
        </div>
      </div>
    </>
  );
}
