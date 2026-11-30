'use client';

import { useEffect, useRef, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { BASE } from '@/lib/data';

/* QR — из настоящей ссылки, а не один файл на все вечера: гость сканирует телефоном
   и попадает на страницу этого вечера. Рисует библиотека (qrcode.react, ISC); руками
   только адрес — origin известен лишь в браузере, поэтому до монтирования пустая
   плашка того же размера, чтобы лист не прыгал. */
export default function Qr({
  href,
  size = 168,
  alt = 'QR вечера',
  onReady,
}: {
  href: string;
  size?: number;
  alt?: string;
  /** готовый PNG: кнопка «Скачать QR» берёт его, а не отдельный файл */
  onReady?: (png: string) => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [png, setPng] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const ready = useRef(onReady);
  ready.current = onReady;

  useEffect(() => {
    setUrl(`${window.location.origin}${BASE}${href}`);
  }, [href]);

  useEffect(() => {
    if (!url) return;
    const canvas = box.current?.querySelector('canvas');
    if (!canvas) return;
    const png = canvas.toDataURL('image/png');
    setPng(png);
    ready.current?.(png);
  }, [url]);

  /* data-url — куда ведёт код: по нему проверка сверяет, что QR свой у каждого вечера */
  if (png) return <img src={png} data-url={url} width={size} height={size} alt={alt} />;

  return (
    <div ref={box} className="qrdraw" style={{ width: size, height: size }} aria-hidden="true">
      {/* полотно втрое крупнее экранного: скачанный PNG печатается, а не мылится */}
      {url && (
        <QRCodeCanvas
          value={url}
          size={size * 3}
          style={{ width: size, height: size }}
          marginSize={0}
          level="M"
          bgColor="#ffffff"
          fgColor="#1a1814"
        />
      )}
    </div>
  );
}
