'use client';

import { asset, frames } from '@/lib/data';
import { videos, type GuestPack } from '@/lib/review';

/* Строка очереди: имя со статусом, под ней время и счёт, под ней превью.
   Решение принимается по человеку, поэтому тип файла — только уточнение. */
export default function ReviewList({
  packs,
  onOpen,
}: {
  packs: GuestPack[];
  onOpen: (id: string) => void;
}) {
  if (packs.length === 0) {
    return (
      <div className="rv-empty">
        <b>Всё проверено</b>
        <span>Новые гостевые кадры появятся здесь, как только их принесут по ссылке.</span>
      </div>
    );
  }

  return (
    <div className="rlist">
      {packs.map((p) => {
        const v = videos(p);
        return (
          <button className="rwho" key={p.id} onClick={() => onOpen(p.id)}>
            <span className="nm">
              <b>{p.name}</b>
              <span className="st">{p.status}</span>
              <span className="ch" aria-hidden="true">
                ›
              </span>
            </span>
            <span className="mt">
              {p.time} · {frames(p.files.length)}
              {v > 0 && (
                <>
                  {' '}
                  <i>/</i> <b>{v} видео</b>
                </>
              )}
            </span>
            <span className="strip">
              {p.files.slice(0, 4).map((f, i) => (
                <i
                  key={`${f.img}-${i}`}
                  className={f.video ? 'pv' : ''}
                  style={{ backgroundImage: `url(${asset(f.img)})` }}
                />
              ))}
              {p.files.length > 4 && <i className="more">+{p.files.length - 4}</i>}
            </span>
          </button>
        );
      })}
    </div>
  );
}
