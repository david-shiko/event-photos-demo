'use client';

/* Карточка ссылки: общая и именная. Раскладка одна и та же, разница — имя гостя:
   с ним площадка уходит влево по вертикали, имя встаёт справа, дата идёт под кодом. */

import Qr from './Qr';

type Props = {
  title: string;
  /** адрес без протокола: то, что человек может набрать руками */
  label: string;
  /** относительный адрес для QR */
  href: string;
  place: string;
  /** «11 июля, пятница · 20:00–01:00» */
  date: string;
  /** имя гостя: есть — карточка именная, нет — общая */
  name?: string;
  /** «без времени · без места», если организатор скрыл их у ссылки */
  hidden?: string;
  onCopy: () => void;
  onReady?: (png: string | null) => void;
};

export default function ShareLink({
  title,
  label,
  href,
  place,
  date,
  name,
  hidden = '',
  onCopy,
  onReady,
}: Props) {
  const lines = hidden ? [hidden] : name ? [name, place, date] : [place, date];

  return (
    <div className="qrcard">
      <div className="qrhead">
        <span className="qrt">{title}</span>
        {!name && (
          <button className="qrl" onClick={onCopy}>
            {label}
          </button>
        )}
      </div>

      {name ? (
        <>
          <div className="qrrow">
            <div className="vside">
              <span>{place}</span>
            </div>
            <div className="qrbox qrw">
              <Qr
                href={href}
                size={232}
                alt="QR именного приглашения"
                caption={{ title, label, lines: lines.filter(Boolean) }}
                onReady={onReady}
              />
            </div>
            <div className="vside">
              <span>{name}</span>
            </div>
          </div>
          <div className="qrmeta">
            {place && <span>{place}</span>}
            <span>{date}</span>
          </div>
        </>
      ) : (
        <>
          <div className="qrbox qrw">
            <Qr
              href={href}
              size={232}
              caption={{ title, label, lines: lines.filter(Boolean) }}
              onReady={onReady}
            />
          </div>
          {/* подписи на экране не меняются при скрытии: от скрытия меняется только QR,
              иначе карточка прыгает по высоте и это читается как мигание */}
          <div className="qrmeta">
            {place && <span>{place}</span>}
            <span>{date}</span>
          </div>
        </>
      )}
    </div>
  );
}
