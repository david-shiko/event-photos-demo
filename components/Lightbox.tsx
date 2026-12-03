'use client';

import { useState } from 'react';
import Link from 'next/link';
import { PRO, type Photo } from '@/lib/data';

export default function Lightbox({
  photos,
  start,
  onClose,
  onBuy,
  priceLabel,
}: {
  photos: Photo[];
  start: number;
  onClose: () => void;
  /* кадр платный: вместо прямой ссылки открывается счёт на один кадр */
  onBuy: () => void;
  priceLabel: string;
}) {
  const [i, setI] = useState(Math.min(start, photos.length - 1));
  const [liked, setLiked] = useState<number[]>([]);

  const photo = photos[i];
  if (!photo) return null;

  const step = (d: number) => setI((prev) => Math.min(photos.length - 1, Math.max(0, prev + d)));
  const isLiked = liked.includes(photo.id);

  return (
    <div className="lb">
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
          <button className="save" onClick={onBuy}>
            ↓ Скачать · {priceLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
