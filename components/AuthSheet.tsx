'use client';

import { useState } from 'react';
import Sheet from './Sheet';
import { maskPhone, phoneOk } from '@/lib/auth';

/* Вход: ни одного пояснения. Заголовок, пять провайдеров иконками, «Войти по телефону»
   жирным и поле под ним — телефон вводится на том же экране, без второго шага. */

const PROVIDERS = [
  { id: 'yandex', label: 'Яндекс', mark: <b className="m-ya">Я</b> },
  { id: 'vk', label: 'VK ID', mark: <b className="m-vk">VK</b> },
  {
    id: 'google',
    label: 'Google',
    mark: (
      <svg viewBox="0 0 48 48" width="24" height="24" aria-hidden="true">
        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
      </svg>
    ),
  },
  { id: 'mail', label: 'Mail.ru', mark: <b className="m-mail">@</b> },
  {
    id: 'telegram',
    label: 'Telegram',
    mark: (
      <svg viewBox="0 0 240 240" width="24" height="24" aria-hidden="true">
        <circle cx="120" cy="120" r="120" fill="#2aabee" />
        <path
          fill="#fff"
          d="M54.3 118.8l112-43.2c5.2-1.9 9.7 1.3 8 9.4l-19.1 90c-1.4 6.4-5.2 8-10.5 5l-29-21.4-14 13.5c-1.5 1.5-2.8 2.8-5.8 2.8l2.1-29.6 54-48.8c2.3-2.1-.5-3.2-3.6-1.2l-66.7 42-28.8-9c-6.2-1.9-6.3-6.3 1.4-9.5z"
        />
      </svg>
    ),
  },
];

export default function AuthSheet({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: (via: string) => void;
}) {
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [phone, setPhone] = useState('+7');
  const [code, setCode] = useState('');

  const phoneReady = phoneOk(phone);
  const codeReady = code.replace(/\D/g, '').length === 4;

  return (
    <Sheet onClose={onClose} closeLabel="Закрыть вход">
      <div className="st">Вход</div>

      {step === 'phone' ? (
        <>
          <div className="apick">
            {PROVIDERS.map((p) => (
              <button
                key={p.id}
                className="aplog"
                onClick={() => onDone(p.id)}
                aria-label={`Войти через ${p.label}`}
                title={p.label}
              >
                {p.mark}
              </button>
            ))}
          </div>

          <div className="apbold">
            <b>Или</b> войти по телефону
          </div>
          <div className="afld">
            <input
              value={phone}
              onChange={(e) => setPhone(maskPhone(e.target.value))}
              inputMode="tel"
              aria-label="Телефон"
              placeholder="+7 916 245-08-31"
            />
          </div>
          <button className="acta" disabled={!phoneReady} onClick={() => setStep('code')}>
            Получить код
          </button>
        </>
      ) : (
        <>
          <div className="apbold">Код из СМС</div>
          <div className="afld">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
              inputMode="numeric"
              aria-label="Код из СМС"
              placeholder="0000"
            />
          </div>
          <button className="acta" disabled={!codeReady} onClick={() => onDone('phone')}>
            Войти
          </button>
          <button className="aback" onClick={() => setStep('phone')}>
            другой номер
          </button>
        </>
      )}
    </Sheet>
  );
}
