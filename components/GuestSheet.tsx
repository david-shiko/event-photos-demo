'use client';

import Sheet from './Sheet';
import { frames, type Photo } from '@/lib/data';
import type { Guest } from '@/lib/guests';

/* Кадры одного гостя: строка списка говорит «9 кадров» — лист показывает эти же девять.
   Смотреть больше некуда: сами кадры лежат в общей ленте мероприятия. */
export default function GuestSheet({
  guest,
  photos,
  onClose,
}: {
  guest: Guest;
  photos: Photo[];
  onClose: () => void;
}) {
  return (
    <Sheet onClose={onClose} className="gsheet" closeLabel="Закрыть кадры гостя">
      <div className="gst">
        <span className={`gav${guest.named ? '' : ' anon'}`} aria-hidden="true">
          {guest.named ? guest.initials : '·'}
        </span>
        <b>{guest.named ? guest.name : 'Гость без имени'}</b>
        <i>
          {guest.time} · {frames(guest.frames)}
        </i>
      </div>

      {photos.length > 0 ? (
        <div className="gshots">
          {photos.map((p) => (
            <span key={p.id} style={{ backgroundImage: `url(${p.img})` }} aria-hidden="true" />
          ))}
        </div>
      ) : (
        <div className="gempty">Кадров пока нет.</div>
      )}

      <div className="ghint">Все кадры гостя — в ленте мероприятия.</div>

      <button className="cta" onClick={onClose}>
        Готово
      </button>
    </Sheet>
  );
}
