'use client';

/* Лист «Ссылка и QR» и «Именные»: общая ссылка, именная и список приглашённых.
   Именная ссылка — пропуск одному гостю: по ней открывается то же мероприятие,
   а отзыв закрывает вход, не трогая остальных. */

import { useCallback, useEffect, useRef, useState } from 'react';
import Sheet from './Sheet';
import ShareLink from './ShareLink';
import { InviteCard, InviteList } from './Invites';
import { addInvite, dropInvite, labelOf, listInvites, nameSlug, newSecret, pathOf, type Invite } from '@/lib/invites';
import type { Ev } from '@/lib/data';

type Props = {
  event: Ev;
  dow: string;
  hide: { time: boolean; place: boolean };
  onHide: (v: { time: boolean; place: boolean }) => void;
  onClose: () => void;
  /** копирует общий EventView: в нём кнопки показывают «Скопировано ✓» */
  copy: (text: string) => void;
  copied: boolean;
};

type Tab = 'link' | 'invites';

export default function ShareSheet({ event, dow, hide, onHide, onClose, copy, copied }: Props) {
  const base = event.id;
  const [tab, setTab] = useState<Tab>('link');
  /* тумблер имени: пока имя не введено, карточка остаётся общей */
  const [named, setNamed] = useState(false);
  const [name, setName] = useState('');
  /* секрет ждёт первого «Скопировать»: пока имя печатают, приглашения ещё нет */
  const [secret, setSecret] = useState('');
  const [made, setMade] = useState<Invite | null>(null);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [open, setOpen] = useState<Invite | null>(null);
  const [removing, setRemoving] = useState<Invite | null>(null);
  const [png, setPng] = useState<string | null>(null);
  const input = useRef<HTMLInputElement | null>(null);

  const reload = useCallback(() => {
    listInvites(base)
      .then(setInvites)
      .catch(() => setInvites([]));
  }, [base]);

  useEffect(reload, [reload]);

  const qs = [hide.time ? 'h=1' : '', hide.place ? 'p=1' : ''].filter(Boolean).join('&');
  const generalPath = `/e/${base}${qs ? `?${qs}` : ''}`;
  /* в QR адрес со слэшем: статика отдаёт каталог, без слэша будет редирект */
  const generalHref = `/e/${base}/${qs ? `?${qs}` : ''}`;
  const place = [event.venue].filter(Boolean).join('');
  const date = `${event.date}${dow ? `, ${dow}` : ''} · ${event.window}`;
  const hidden = [hide.time ? 'без времени' : '', hide.place ? 'без места' : ''].filter(Boolean).join(' · ');

  const clean = name.trim();
  const draft = made?.path ?? pathOf(base, clean || 'гость', secret);

  const flip = () => {
    setNamed(true);
    setOpen(null);
    if (!secret) setSecret(newSecret());
    setTab('link');
    window.setTimeout(() => input.current?.focus(), 40);
  };

  /* крестик возвращает общую ссылку: имя стираем, чтобы следующее приглашение
     не унаследовало его молча */
  const cancel = () => {
    setNamed(false);
    setName('');
    setMade(null);
    setSecret('');
  };

  /* имя поменяли после создания — это уже другое приглашение, секрет ему новый */
  const type = (value: string) => {
    setName(value);
    if (made && made.name !== value.trim()) {
      setMade(null);
      setSecret(newSecret());
    }
  };

  const commit = async (): Promise<Invite | null> => {
    if (!clean) {
      input.current?.focus();
      return null;
    }
    if (made && made.name === clean) return made;
    const invite = await addInvite(base, clean, secret || newSecret());
    setMade(invite);
    setSecret(invite.secret);
    setInvites((v) => [...v.filter((i) => i.secret !== invite.secret), invite]);
    return invite;
  };

  const takeLink = async () => {
    if (!named || !clean) {
      copy(`https://${labelOf(generalPath)}`);
      return;
    }
    const invite = await commit();
    if (invite) copy(`https://${labelOf(invite.path)}`);
  };

  const remove = async () => {
    const victim = removing;
    if (!victim) return;
    setRemoving(null);
    setInvites((v) => v.filter((i) => i.secret !== victim.secret));
    if (open?.secret === victim.secret) setOpen(null);
    if (made?.secret === victim.secret) setMade(null);
    try {
      await dropInvite(base, victim.secret);
    } catch {
      reload();
    }
  };

  return (
    <>
      <Sheet onClose={onClose} className="qsheet clist" closeLabel="Закрыть ссылку">
        <div className="tabs" role="tablist">
          <button
            role="tab"
            aria-selected={tab === 'link'}
            className={tab === 'link' ? 'on' : ''}
            onClick={() => {
              setTab('link');
              setOpen(null);
            }}
          >
            Ссылка и QR
          </button>
          <button
            role="tab"
            aria-selected={tab === 'invites'}
            className={tab === 'invites' ? 'on' : ''}
            onClick={() => setTab('invites')}
          >
            Именные{invites.length > 0 ? ` · ${invites.length}` : ''}
          </button>
        </div>

        {tab === 'link' ? (
          <>
            <ShareLink
              title={event.title}
              label={labelOf(named && clean ? draft : generalPath)}
              href={named && clean ? `${draft}/` : generalHref}
              place={place}
              date={date}
              name={named && clean ? clean : undefined}
              hidden={hidden}
              onCopy={takeLink}
              onReady={setPng}
            />

            <div className="qrsw">
              <button
                className={`qsw${hide.time ? ' on' : ''}`}
                aria-pressed={hide.time}
                onClick={() => onHide({ ...hide, time: !hide.time })}
              >
                Скрыть время<i />
              </button>
              <button
                className={`qsw${hide.place ? ' on' : ''}`}
                aria-pressed={hide.place}
                onClick={() => onHide({ ...hide, place: !hide.place })}
              >
                Скрыть место<i />
              </button>
            </div>

            <div className="invtog">
              {named ? (
                <div className="qsw on">
                  <input
                    ref={input}
                    value={name}
                    placeholder="Введите имя"
                    aria-label="Имя гостя"
                    maxLength={40}
                    onChange={(e) => type(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') takeLink();
                    }}
                  />
                  {/* вместо тумблера — крестик и галочка: пока клавиатура открыта,
                      «подтвердить» больше некуда нажать */}
                  <button className="ic no" onClick={cancel} aria-label="Без имени">
                    ✕
                  </button>
                  <button
                    className="ic yes"
                    onClick={takeLink}
                    disabled={!clean}
                    aria-label="Подтвердить имя"
                  >
                    ✓
                  </button>
                </div>
              ) : (
                <button className="qsw" onClick={flip} aria-pressed={false}>
                  Именное приглашение<i />
                </button>
              )}
            </div>

            <div className="row2">
              <button className="primary" onClick={takeLink}>
                {copied ? 'Скопировано ✓' : 'Скопировать'}
              </button>
              <a
                className="ghost2"
                href={png ?? '#'}
                download={`qr-${named && clean ? nameSlug(clean) : base}.png`}
              >
                Скачать QR
              </a>
            </div>
          </>
        ) : open ? (
          <InviteCard
            invite={open}
            base={base}
            title={event.title}
            place={place}
            date={date}
            onBack={() => setOpen(null)}
            onCopy={(path) => copy(`https://${labelOf(path)}`)}
            copied={copied}
          />
        ) : (
          <InviteList invites={invites} base={base} onOpen={setOpen} onRemove={setRemoving} />
        )}
      </Sheet>

      {removing && (
        <div className="modal">
          <button className="scrim" onClick={() => setRemoving(null)} aria-label="Закрыть" />
          <div className="box">
            <b>Убрать приглашение?</b>
            <p>{removing.name} — ссылка и QR перестанут открываться.</p>
            <div className="acts">
              <button className="no" onClick={() => setRemoving(null)}>
                Оставить
              </button>
              <button className="yes" onClick={remove}>
                Убрать
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
