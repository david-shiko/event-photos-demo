'use client';

import { useState } from 'react';
import Sheet from './Sheet';
import { plural } from '@/lib/data';
import { eveningPrice, framePrice, momentPrice } from '@/lib/pricing';

export type PayKind =
  | { type: 'evening' }
  | { type: 'moment'; name: string; frames: number }
  | { type: 'basket'; count: number };

type Props = {
  kind: PayKind;
  eventTitle: string;
  eventDate: string;
  eventFrames: number;
  moments: number;
  /* вечер сегодняшний — окно первого часа открыто, кадр вдвое дешевле */
  early: boolean;
  /* демо: банк отказывает. Включается адресом вечера ?pay=fail */
  decline?: boolean;
  onClose: () => void;
  onDownload: () => void;
};

/* Лист оплаты: счёт, ожидание банка, оплачено. Живёт поверх вечера, фотографии
   остаются за спиной. Возврат с платёжной страницы ловится параметром адреса,
   поэтому состояние «оплачено» переживает перезагрузку. */
export default function PaySheet({
  kind,
  eventTitle,
  eventDate,
  eventFrames,
  moments,
  early,
  decline = false,
  onClose,
  onDownload,
}: Props) {
  const [step, setStep] = useState<'bill' | 'waiting' | 'done' | 'failed'>('bill');
  const [email, setEmail] = useState('');

  const cap = eveningPrice(eventFrames);

  const rows: { n: string; q: string; p: number }[] = [];
  if (kind.type === 'evening') {
    rows.push({ n: 'Весь вечер', q: `${eventFrames} ${plural(eventFrames, 'кадр', 'кадра', 'кадров')}`, p: cap });
  } else if (kind.type === 'moment') {
    rows.push({
      n: `Момент «${kind.name}»`,
      q: `${kind.frames} ${plural(kind.frames, 'кадр', 'кадра', 'кадров')}`,
      p: momentPrice(eventFrames, moments),
    });
  } else {
    rows.push({
      n: 'Кадры',
      q: `${kind.count} × ${framePrice(early)} ₽`,
      p: framePrice(early) * kind.count,
    });
  }

  const gross = rows.reduce((sum, r) => sum + r.p, 0);
  const total = Math.min(gross, cap);

  const title =
    kind.type === 'evening' ? 'Скачать кадры' : kind.type === 'moment' ? 'Скачать момент' : 'Скачать выбранное';
  const files =
    kind.type === 'evening' ? eventFrames : kind.type === 'moment' ? kind.frames : kind.count;

  const pay = () => {
    setStep('waiting');
    window.setTimeout(() => setStep(decline ? 'failed' : 'done'), 1100);
  };

  return (
    <Sheet onClose={onClose} className="pay">
      {step === 'bill' && (
        <>
          <h3>{title}</h3>
          <div className="sub">
            {eventTitle} · {eventDate}
          </div>
          <div className="sub2">
            оригиналы без вотермарки · {eventFrames} {plural(eventFrames, 'файл', 'файла', 'файлов')} · 620 МБ
          </div>

          <div style={{ marginTop: 14 }}>
            {rows.map((r) => (
              <div className="r" key={r.n}>
                <span className="n">{r.n}</span>
                <span className="q">{r.q}</span>
                <span className="p">{r.p} ₽</span>
              </div>
            ))}
            {gross > cap && (
              <div className="r">
                <span className="n">Не больше вечера</span>
                <span className="q"></span>
                <span className="p">{total - gross} ₽</span>
              </div>
            )}
            <div className="tot">
              <span className="n">К оплате</span>
              <span className="p">{total} ₽</span>
            </div>
          </div>

          <label className="inp">
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Почта для чека"
              inputMode="email"
              aria-label="Почта для чека"
            />
            <span>необязательно</span>
          </label>

          <button className="cta" onClick={pay} data-total={total}>
            Оплатить {total} ₽
          </button>
          <div className="recv">Чек пришлём на эту почту</div>
        </>
      )}

      {step === 'waiting' && (
        <div style={{ textAlign: 'center' }}>
          <div className="spin" />
          <h3>Подтверждаем оплату</h3>
          <div className="sub" style={{ marginTop: 6 }}>
            Обычно 3–5 секунд
          </div>
          <div className="r" style={{ marginTop: 16, borderBottom: 0 }}>
            <span className="n" style={{ textAlign: 'left' }}>
              {title}
            </span>
            <span className="p">{total} ₽</span>
          </div>
          <div className="recv">Окно не закрывай — вернёмся сюда сами</div>
        </div>
      )}

      {step === 'failed' && (
        <div style={{ textAlign: 'center' }}>
          <div className="fail">!</div>
          <h3>Платёж не прошёл</h3>
          <div className="sub" style={{ marginTop: 6, lineHeight: 1.5 }}>
            Банк отклонил карту •••• 1180.
            <br />
            Деньги не списаны, заказ сохранён.
          </div>
          <button className="cta" onClick={() => setStep('bill')}>
            Попробовать снова
          </button>
          <div className="recv">Или заплатите другим способом — счёт не изменился</div>
        </div>
      )}

      {step === 'done' && (
        <div style={{ textAlign: 'center' }}>
          <div className="ok">✓</div>
          <h3>Оплачено</h3>
          <div className="sub" style={{ marginTop: 5 }}>
            {total} ₽ · {files} {plural(files, 'кадр', 'кадра', 'кадров')}
          </div>
          <button className="cta" onClick={onDownload}>
            Скачать {files} {plural(files, 'файл', 'файла', 'файлов')}
          </button>
          <div className="recv">{email ? `Чек отправлен на ${email}` : 'Чек придёт на почту'}</div>
        </div>
      )}
    </Sheet>
  );
}
