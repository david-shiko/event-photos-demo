'use client';

import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { BASE } from '@/lib/data';

/* QR рисуем сами из матрицы: углы красим, модули с зазором, в центре логотип.
   Коррекция H — из-за логотипа: он закрывает часть кода, и обычный уровень M
   такое не переживает. Тихая зона — 4 модуля, по ней сканер находит границы. */
const INK = '#1d1d1f';
const EYE = '#1f4f9c';
const MUT = '#6f6d68';
const PAPER = '#fffdfa';
const QUIET = 4;
const LOGO = 0.18; // доля ширины кода
const INSET = 0.86;
const FONT = "-apple-system, 'Segoe UI', Roboto, Arial, sans-serif";

export type QrCaption = {
  /** название мероприятия: крупно над ссылкой */
  title: string;
  /** адрес без протокола: то, что человек может набрать руками */
  label: string;
  /** место и дата либо «без места · без времени» */
  lines: string[];
};

const svgOf = (url: string, px: number) => {
  const qr = QRCode.create(url, { errorCorrectionLevel: 'H' });
  const n = qr.modules.size;
  const full = n + QUIET * 2;
  const on = (x: number, y: number) => !!qr.modules.data[y * n + x];
  const inEye = (x: number, y: number) =>
    (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);

  const cells: string[] = [];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (!on(x, y) || inEye(x, y)) continue;
      const o = (1 - INSET) / 2;
      cells.push(
        `<rect x="${x + QUIET + o}" y="${y + QUIET + o}" width="${INSET}" height="${INSET}" fill="${INK}"/>`,
      );
    }
  }

  const eye = (x0: number, y0: number) =>
    `<rect x="${x0 + QUIET}" y="${y0 + QUIET}" width="7" height="7" rx="2" fill="${EYE}"/>` +
    `<rect x="${x0 + 1 + QUIET}" y="${y0 + 1 + QUIET}" width="5" height="5" rx="1.4" fill="${PAPER}"/>` +
    `<rect x="${x0 + 2 + QUIET}" y="${y0 + 2 + QUIET}" width="3" height="3" rx="0.9" fill="${EYE}"/>`;

  const d = full * LOGO;
  const c = full / 2;
  const logo =
    `<circle cx="${c}" cy="${c}" r="${d / 2}" fill="${PAPER}"/>` +
    `<text x="${c}" y="${c}" text-anchor="middle" dominant-baseline="central" ` +
    `font-family="${FONT}" font-size="${d * 0.56}" font-weight="700" fill="#16181c">в</text>`;

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${full} ${full}">` +
    `<rect width="100%" height="100%" fill="${PAPER}"/>` +
    cells.join('') +
    eye(0, 0) +
    eye(n - 7, 0) +
    eye(0, n - 7) +
    logo +
    `</svg>`
  );
};

/** Разбивка по словам: длинная строка не выезжает за поля карточки. */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxW) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

const image = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('QR не собрался'));
    img.src = src;
  });

/**
 * Файл с подписями: напечатанный код без имени и места — просто узор.
 * Раскладка та же, что в листе: название, адрес, потом место и дата.
 */
async function captionPng(code: HTMLCanvasElement, width: number, caption: QrCaption): Promise<string> {
  const pad = Math.round(width * 0.055);
  const gap = Math.round(width * 0.05);
  const maxW = width - pad * 2;
  const measure = document.createElement('canvas').getContext('2d');
  if (!measure) return code.toDataURL('image/png');

  const titlePx = Math.round(width * 0.055);
  const labelPx = Math.round(width * 0.042);
  const linePx = Math.round(width * 0.04);

  measure.font = `700 ${titlePx}px ${FONT}`;
  const title = wrap(measure, caption.title, maxW);
  measure.font = `500 ${labelPx}px ${FONT}`;
  const label = wrap(measure, caption.label, maxW);
  measure.font = `400 ${linePx}px ${FONT}`;
  const meta = caption.lines.flatMap((text) => wrap(measure, text, maxW));

  const titleH = title.length * titlePx * 1.18;
  const labelH = label.length * labelPx * 1.25;
  const metaH = meta.length * linePx * 1.3;
  const height = width + gap + titleH + gap * 0.4 + labelH + gap * 0.35 + metaH + pad;

  const cv = document.createElement('canvas');
  cv.width = width;
  cv.height = height;
  const ctx = cv.getContext('2d');
  if (!ctx) return code.toDataURL('image/png');

  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(code, 0, 0);

  let y = width + gap;
  ctx.textBaseline = 'top';
  ctx.fillStyle = INK;
  ctx.font = `700 ${titlePx}px ${FONT}`;
  for (const line of title) {
    ctx.fillText(line, pad, y);
    y += titlePx * 1.18;
  }

  y += gap * 0.4;
  ctx.fillStyle = MUT;
  ctx.font = `500 ${labelPx}px ${FONT}`;
  for (const line of label) {
    ctx.fillText(line, pad, y);
    y += labelPx * 1.25;
  }

  y += gap * 0.35;
  ctx.fillStyle = MUT;
  ctx.font = `400 ${linePx}px ${FONT}`;
  for (const line of meta) {
    ctx.fillText(line, pad, y);
    y += linePx * 1.3;
  }

  return cv.toDataURL('image/png');
}

export default function Qr({
  href,
  size = 240,
  alt = 'QR мероприятия',
  caption,
  onReady,
}: {
  href: string;
  size?: number;
  alt?: string;
  /** подписи для файла: на экране их рисует карточка листа */
  caption?: QrCaption;
  /** готовый PNG с подписями: кнопка «Скачать QR» берёт его, а не отдельный файл */
  onReady?: (png: string) => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [png, setPng] = useState<string | null>(null);
  /* подписи сравниваем по содержимому: новый объект на каждый рендер крутил бы эффект */
  const captionKey = caption ? JSON.stringify(caption) : '';
  const latest = useRef(caption);
  latest.current = caption;

  useEffect(() => {
    setUrl(`${window.location.origin}${BASE}${href}`);
  }, [href]);

  useEffect(() => {
    if (!url) return;
    let alive = true;
    /* скачанный QR втрое крупнее экранного: его печатают, а не смотрят */
    const build = async () => {
      const px = size * 3;
      const img = await image('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgOf(url, px)));
      const code = document.createElement('canvas');
      code.width = px;
      code.height = px;
      code.getContext('2d')?.drawImage(img, 0, 0, px, px);
      const plain = code.toDataURL('image/png');
      if (!alive) return;
      setPng(plain);
      const cap = latest.current;
      onReady?.(cap ? await captionPng(code, px, cap) : plain);
    };
    build().catch(() => setPng(null));
    return () => {
      alive = false;
    };
  }, [url, size, captionKey, onReady]);

  /* картинка, а не голый svg: кнопка «Скачать QR» берёт этот же PNG,
     а проверки видят адрес в data-url */
  if (png) {
    return (
      <img
        src={png}
        data-url={url ?? ''}
        width={size}
        height={size}
        alt={alt}
        style={{ display: 'block', width: size, height: size }}
      />
    );
  }

  /* до монтирования — плашка того же размера, чтобы лист не прыгал */
  return <span className="qrsvg" style={{ display: 'block', width: size, height: size }} aria-hidden="true" />;
}
