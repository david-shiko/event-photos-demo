'use client';

/* Именные приглашения в листе: список и карточка одного.
   В списке видно, открыли ссылку или нет; крестик убирает приглашение совсем. */

import { useCallback, useState } from 'react';
import Qr from './Qr';
import { frames } from '@/lib/data';
import { labelOf, pathOf, type Invite } from '@/lib/invites';

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('');

/** Подпись строки: когда открыли и сколько кадров принесли. */
const noteOf = (i: Invite) => {
  if (!i.opened) return 'не открыта';
  return i.frames > 0 ? `открыта ${i.opened} · ${frames(i.frames)}` : `открыта ${i.opened}`;
};

export function InviteList({
  invites,
  base,
  onOpen,
  onRemove,
}: {
  invites: Invite[];
  base: string;
  onOpen: (i: Invite) => void;
  onRemove: (i: Invite) => void;
}) {
  if (invites.length === 0) return <div className="invempty">Приглашений нет</div>;

  return (
    <div className="invlist">
      {invites.map((i) => (
        <div
          key={i.secret}
          className="invrow"
          role="button"
          tabIndex={0}
          onClick={() => onOpen(i)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') onOpen(i);
          }}
        >
          <i className="invav">{initials(i.name)}</i>
          <span className="invmain">
            <b>{i.name}</b>
            <i>{noteOf(i)}</i>
          </span>
          <button
            className="invx"
            aria-label={`Убрать приглашение для ${i.name}`}
            onClick={(e) => {
              e.stopPropagation();
              onRemove(i);
            }}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}

export function InviteCard({
  invite,
  base,
  title,
  place,
  date,
  onBack,
  onCopy,
  copied,
}: {
  invite: Invite;
  base: string;
  title: string;
  place: string;
  date: string;
  onBack: () => void;
  onCopy: (path: string) => void;
  copied: boolean;
}) {
  const [png, setPng] = useState<string | null>(null);
  const path = pathOf(base, invite.name, invite.secret);
  const label = labelOf(path);
  const ready = useCallback((data: string | null) => setPng(data), []);

  /* Печать: файл с подписями уходит в отдельное окно, печатается он, а не лист. */
  const print = () => {
    if (!png) return;
    const w = window.open('', '_blank', 'width=460,height=720');
    if (!w) return;
    w.document.write(
      `<!doctype html><title>${invite.name}</title><body style="margin:0">` +
        `<img src="${png}" alt="" style="width:100%;display:block"></body>`,
    );
    w.document.close();
    w.focus();
    w.setTimeout(() => w.print(), 150);
  };

  return (
    <>
      <div className="invcard">
        <div className="invhead">
          <button className="rb" onClick={onBack} aria-label="К списку">
            ‹
          </button>
          <b>{invite.name}</b>
        </div>
        <div className="invaddr">{label}</div>
        <div className="invqr">
          <Qr
            href={`${path}/`}
            size={180}
            alt={`QR приглашения для ${invite.name}`}
            caption={{ title, label, lines: [invite.name, place, date] }}
            onReady={ready}
          />
        </div>
        <div className="invmeta">
          {place}
          <br />
          {date}
        </div>
      </div>

      <div className="row2">
        <button className="primary" onClick={() => onCopy(path)}>
          {copied ? 'Скопировано ✓' : 'Скопировать ссылку'}
        </button>
        <button className="ghost2" onClick={print} disabled={!png}>
          Печать
        </button>
      </div>
    </>
  );
}
