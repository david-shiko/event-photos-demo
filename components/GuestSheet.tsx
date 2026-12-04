'use client';

import Sheet from './Sheet';
import '@/app/photographer/review/review.css';
import { frames, type Photo } from '@/lib/data';
import type { Guest } from '@/lib/guests';

/* Кадры одного гостя: та же раскладка, что в очереди проверки — имя строкой,
   время под ним, кадры сеткой в три колонки. Смотреть больше некуда:
   сами кадры лежат в общей ленте мероприятия. */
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
      <div className="rvp">
        <div className="rh">
          <span className="nm">
            <b>{guest.named ? guest.name : 'Гость без имени'}</b>
            <span className="st">{guest.named ? 'представился' : 'без имени'}</span>
          </span>
          <span className="mt">
            {guest.time} · {frames(guest.frames)}
          </span>
        </div>

        <div className="body">
          {photos.length > 0 ? (
            <div className="grid">
              {photos.map((p) => (
                <span className="gt" key={p.id}>
                  <span
                    className="im"
                    style={{ backgroundImage: `url(${p.img})` }}
                    aria-hidden="true"
                  />
                </span>
              ))}
            </div>
          ) : (
            <div className="gempty">Кадров пока нет.</div>
          )}
        </div>
      </div>

      <button className="cta" onClick={onClose}>
        Готово
      </button>
    </Sheet>
  );
}
