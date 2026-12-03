'use client';

import { useEffect, useRef, useState } from 'react';

/* Степпер: «−» и «+» двигают число на шаг, а само число правится текстом.
   Колесо выбора дней было лишним шагом: человек знает, сколько ему нужно,
   и хочет вписать это руками — как в любом поле. */
export default function StepField({
  value,
  min,
  max,
  step,
  text,
  minus,
  plus,
  onChange,
  off = false,
  label,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  /** как число выглядит, когда поле закрыто: «500 МБ», «60 дней» */
  text: string;
  minus: string;
  plus: string;
  onChange: (v: number) => void;
  /** край выключен: стрелки не работают, число всё равно правится */
  off?: boolean;
  /** что это за число: подпись поля и его кнопок */
  label: string;
}) {
  const [edit, setEdit] = useState(false);
  const [draft, setDraft] = useState('');
  const box = useRef<HTMLInputElement>(null);
  /* Escape закрывает поле без записи: без флага blur записал бы набранное */
  const skip = useRef(false);

  useEffect(() => {
    if (edit) box.current?.select();
  }, [edit]);

  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  const commit = (raw: string) => {
    setEdit(false);
    if (skip.current) {
      skip.current = false;
      return;
    }
    const n = Number(raw.replace(/[^\d]/g, ''));
    if (Number.isFinite(n) && n > 0) onChange(clamp(Math.round(n)));
  };

  return (
    <span className={`stp${off ? ' off' : ''}`}>
      <button type="button" aria-label={minus} disabled={off} onClick={() => onChange(clamp(value - step))}>
        −
      </button>
      {edit ? (
        <input
          ref={box}
          className="dwin"
          value={draft}
          inputMode="numeric"
          aria-label={label}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => commit(draft)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit(draft);
            if (e.key === 'Escape') {
              skip.current = true;
              setEdit(false);
            }
          }}
        />
      ) : (
        <button
          type="button"
          className="dwin"
          aria-label={`${label}: ${text}. Ввести число`}
          onClick={() => {
            setDraft(String(value));
            setEdit(true);
          }}
        >
          {text}
        </button>
      )}
      <button type="button" aria-label={plus} disabled={off} onClick={() => onChange(clamp(value + step))}>
        +
      </button>
    </span>
  );
}
