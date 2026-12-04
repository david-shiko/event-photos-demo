'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { PRO, type Photo } from '@/lib/data';
import { useBackClose } from '@/lib/useBackClose';

export default function Lightbox({
  photos,
  start,
  onClose,
}: {
  photos: Photo[];
  start: number;
  onClose: () => void;
}) {
  const [i, setI] = useState(Math.min(start, photos.length - 1));
  const [liked, setLiked] = useState<number[]>([]);
  /* «назад» в браузере и на телефоне закрывает кадр, а не страницу мероприятия */
  useBackClose(onClose);

  const photo = photos[i];
  if (!photo) return null;

  const step = (d: number) => setI((prev) => Math.min(photos.length - 1, Math.max(0, prev + d)));
  const isLiked = liked.includes(photo.id);

  /* палец листает кадры вбок: свайп короче порога — это тап по картинке, а не листание */
  const from = useRef<{ id: number; x: number; y: number } | null>(null);
  const down = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target instanceof Element && e.target.closest('button, a, .meta')) return;
    from.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  const up = (e: React.PointerEvent) => {
    const start = from.current;
    from.current = null;
    if (!start || start.id !== e.pointerId) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
  };

  return (
    <div className="lb" onPointerDown={down} onPointerUp={up}>
      <div className="bg" style={{ backgroundImage: `url(${photo.img})` }} />
      {photo.video ? (
        <video className="ph" src={photo.img} controls playsInline />
      ) : (
        <div className="ph" style={{ backgroundImage: `url(${photo.img})` }} />
      )}
      <div className="top3">
        <button className="rb" onClick={onClose} aria-label="Закрыть">
          ✕
        </button>

      </div>

      {i > 0 && (
        <button className="nav l" onClick={() => step(-1)} aria-label="Назад">
          ‹
        </button>
      )}
      {i < photos.length - 1 && (
        <button className="nav r" onClick={() => step(1)} aria-label="Вперёд">
          ›
        </button>
      )}

      <div className="meta">
        {/* короткое имя — имя, время и номер кадра в одну строку; длинное — имя строкой,
            время и номер строкой ниже, обе по центру */}
        <div className="row">
          {/* имя автора ведёт в его профиль: с кадра люди ищут, кто снимал */}
          {photo.author === PRO ? (
            <Link className="t" href="/p/smirnova/">
              {photo.author}
            </Link>
          ) : (
            <span className="t">{photo.author ?? 'Гость'}</span>
          )}
          <span className="s">
            {photo.time} · {i + 1} из {photos.length} · {photo.video ? 'видео' : '2400 × 3600'}
          </span>
        </div>
        <div className="acts">
          <button
            className={isLiked ? 'liked' : ''}
            onClick={() =>
              setLiked((prev) => (prev.includes(photo.id) ? prev.filter((x) => x !== photo.id) : [...prev, photo.id]))
            }
          >
            ♥ {photo.likes + (isLiked ? 1 : 0)}
          </button>
          <a
            className="save"
            href={photo.img}
            download={`vecher-${photo.id + 1}.${photo.video ? 'mp4' : 'jpg'}`}
          >
            ↓ Скачать
          </a>
        </div>
      </div>
    </div>
  );
}
