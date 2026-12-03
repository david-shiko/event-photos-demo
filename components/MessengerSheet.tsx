'use client';

import { useEffect, useRef, useState } from 'react';
import Sheet from './Sheet';

/* Мессенджер добавляется здесь же: выбор Telegram или WhatsApp, поле и одна кнопка.
   Без листа строка «Добавить мессенджер» была подписью, а не действием. */

export type MsgApp = 'tg' | 'wa';

export default function MessengerSheet({
  onAdd,
  onClose,
}: {
  onAdd: (app: MsgApp, value: string) => void;
  onClose: () => void;
}) {
  const [app, setApp] = useState<MsgApp>('tg');
  const [value, setValue] = useState('');
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    field.current?.focus();
  }, []);

  const add = () => {
    const v = value.trim();
    if (!v) return;
    onAdd(app, v);
  };

  return (
    <Sheet onClose={onClose} closeLabel="Закрыть">
      <div className="st">Добавить мессенджер</div>

      <div className="msegm" role="radiogroup" aria-label="Какой мессенджер">
        <button role="radio" aria-checked={app === 'tg'} className={app === 'tg' ? 'on' : ''} onClick={() => setApp('tg')}>
          Telegram
        </button>
        <button role="radio" aria-checked={app === 'wa'} className={app === 'wa' ? 'on' : ''} onClick={() => setApp('wa')}>
          WhatsApp
        </button>
      </div>

      <input
        ref={field}
        className="minput"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') add();
        }}
        placeholder={app === 'tg' ? '@ник' : '+7 900 000-00-00'}
        aria-label={app === 'tg' ? 'Ник в Telegram' : 'Телефон в WhatsApp'}
      />

      <button className="cta" disabled={!value.trim()} onClick={add}>
        Добавить
      </button>
    </Sheet>
  );
}
