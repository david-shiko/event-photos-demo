'use client';

import { useState } from 'react';
import Drum from './Drum';
import { plural } from '@/lib/data';

/* Срок хранения колесом: тот же барабан, что у часов в листе «Когда».
   Пресеты здесь не нужны — крутится список дней, выбранное стоит в середине. */
const MIN = 30;
const MAX = 365;

const daysWord = (d: number) => `${d} ${plural(d, 'день', 'дня', 'дней')}`;

type Props = {
  keep: number;
  onApply: (days: number) => void;
};

export default function StoreSheet({ keep, onApply }: Props) {
  const [d, setD] = useState(Math.min(MAX, Math.max(MIN, keep)));

  return (
    <div className="calwrap ksheet">
      <div className="calhead">
        <b>Сколько храним</b>
      </div>

      <div className="kwheel">
        <Drum
          n={MAX - MIN + 1}
          value={d - MIN}
          label="дней хранения"
          fmt={(i) => daysWord(MIN + i)}
          onPick={(i) => setD(MIN + i)}
        />
      </div>

      <div className="khint">потом файлы удалим — продлить можно в кабинете</div>

      <div className="calbtns">
        <button className="cta" onClick={() => onApply(d)}>
          Готово · {daysWord(d)}
        </button>
      </div>
    </div>
  );
}
