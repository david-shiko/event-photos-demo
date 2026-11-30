'use client';

import { useState } from 'react';
import { asset, frames } from '@/lib/data';
import { videos, type GuestPack } from '@/lib/review';

/* Кадры одного человека. По умолчанию отмечено всё: чаще всего пачка принимается
   целиком, а снять лишнее — один тап. Квадраты — настоящие checkbox: пробел с
   клавиатуры, состояние в озвучке, фокус с обводкой. */
export default function ReviewPerson({
  pack,
  onDone,
}: {
  pack: GuestPack;
  onDone: (verdict: 'ok' | 'no', picked: number) => void;
}) {
  const all = pack.files.map((_, i) => i);
  const [picked, setPicked] = useState<number[]>(all);
  const v = videos(pack);

  const toggle = (i: number) =>
    setPicked((prev) => (prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i]));

  return (
    <div className="rvp">
      <div className="rh">
        <span className="nm">
          <b>{pack.name}</b>
          <span className="st">{pack.status}</span>
        </span>
        <span className="ic">
          {/* значки без слов: крестик снимает всё, галочка отмечает всё */}
          <button
            type="button"
            aria-label="Снять все"
            aria-pressed={picked.length === 0}
            onClick={() => setPicked([])}
          >
            ✕
          </button>
          <button
            type="button"
            aria-label="Выбрать все"
            aria-pressed={picked.length === pack.files.length}
            onClick={() => setPicked(all)}
          >
            ✓
          </button>
        </span>
        <span className="mt">
          {pack.time} · {frames(pack.files.length)}
          {v > 0 && (
            <>
              {' '}
              <i>/</i> <b>{v} видео</b>
            </>
          )}
        </span>
      </div>

      <div className="body">
        <div className="grid">
          {pack.files.map((f, i) => (
            <label className={`gt${picked.includes(i) ? ' on' : ''}`} key={`${f.img}-${i}`}>
              <input
                type="checkbox"
                checked={picked.includes(i)}
                onChange={() => toggle(i)}
                aria-label={`кадр ${i + 1}${f.video ? ', видео' : ''}`}
              />
              <span
                className="im"
                style={{ backgroundImage: `url(${asset(f.img)})` }}
                aria-hidden="true"
              />
              {f.video && (
                <span className="pv" aria-hidden="true">
                  ▶
                </span>
              )}
              <span className="cb" aria-hidden="true" />
            </label>
          ))}
        </div>
      </div>

      <div className="rf">
        <button className="no" onClick={() => onDone('no', 0)}>
          Отклонить
        </button>
        <button className="yes" disabled={picked.length === 0} onClick={() => onDone('ok', picked.length)}>
          Принять {picked.length || ''}
        </button>
      </div>
    </div>
  );
}
