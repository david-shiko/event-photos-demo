'use client';

import Link from 'next/link';
import { plural } from '@/lib/data';
import { DISKS, LIMIT_STEP, gb, type Disk, type DiskId, type DiskSettings } from '@/lib/disk';

/* Настройки хранения мероприятия: срок, лимит диска и сам диск.
   Одна сетка с формой: подпись фиксированной ширины, контролы делят остаток. */

const KEEP_FROM = 30;
const KEEP_TO = 365;
const KEEP_STEP = 10;

type Props = {
  keep: number;
  forever: boolean;
  onKeep: (days: number) => void;
  onForever: (v: boolean) => void;
  onWheel: () => void;
  disk: DiskId;
  limit: number;
  onLimit: (gb: number) => void;
  onPickDisk: () => void;
};

export default function StorageRows({
  keep,
  forever,
  onKeep,
  onForever,
  onWheel,
  disk,
  limit,
  onLimit,
  onPickDisk,
}: Props) {
  const d = DISKS.find((x) => x.id === disk) ?? DISKS[0];

  return (
    <>
      <div className="grp strow" aria-label="Хранение">
        <div className="flb">Срок хранения</div>
        <div className="keep">
          <span className={`stp ${forever ? 'off' : ''}`}>
            <button
              aria-label="Меньше дней"
              disabled={forever}
              onClick={() => {
                onForever(false);
                onKeep(Math.max(KEEP_FROM, keep - KEEP_STEP));
              }}
            >
              −
            </button>
            <button
              className="dwin"
              aria-label="Выбрать срок хранения"
              onClick={() => {
                onForever(false);
                onWheel();
              }}
            >
              {forever ? '—' : `${keep} ${plural(keep, 'день', 'дня', 'дней')}`}
            </button>
            <button
              aria-label="Больше дней"
              disabled={forever}
              onClick={() => {
                onForever(false);
                onKeep(Math.min(KEEP_TO, keep + KEEP_STEP));
              }}
            >
              +
            </button>
          </span>
          <button className={`forever ${forever ? 'on' : ''}`} aria-pressed={forever} onClick={() => onForever(!forever)}>
            Бессрочно
          </button>
        </div>
      </div>

      <div className="grp strow" aria-label="Диск">
        <div className="flb">Диск</div>
        <div className="keep">
          <span className="stp">
            <button aria-label="Меньше места на диске" onClick={() => onLimit(limit - LIMIT_STEP)}>
              −
            </button>
            <span className="dwin stat">{gb(limit)}</span>
            <button aria-label="Больше места на диске" onClick={() => onLimit(limit + LIMIT_STEP)}>
              +
            </button>
          </span>
          <button className="dbtn" onClick={onPickDisk} aria-label="Выбрать диск">
            <span>{d.title}</span>
            <i>›</i>
          </button>
        </div>
      </div>
    </>
  );
}

/* Выбор диска: три строки, подключение прямо отсюда, без ухода в настройки. */
export function DiskPick({
  settings,
  disk,
  onPick,
  onConnect,
  onDone,
}: {
  settings: DiskSettings;
  disk: DiskId;
  onPick: (id: DiskId) => void;
  onConnect: (id: DiskId) => void;
  onDone: () => void;
}) {
  return (
    <>
      <div className="st">Диск мероприятия</div>

      <div className="dpick" role="radiogroup" aria-label="Диск мероприятия">
        {DISKS.map((d) => {
          const s = settings[d.id];
          return (
            <button
              key={d.id}
              role="radio"
              aria-checked={disk === d.id}
              className={`dpr ${disk === d.id ? 'on' : ''} ${s.on ? '' : 'off'}`}
              onClick={() => (s.on ? onPick(d.id) : onConnect(d.id))}
            >
              <span className="dot" aria-hidden="true" />
              <span>
                <b>{d.title}</b>
                <i>{s.on ? `${gb(s.limit)}${d.used > 0 ? ` · занято ${gb(d.used)}` : ''}` : 'не подключён'}</i>
              </span>
              {!s.on && <em>Подключить</em>}
            </button>
          );
        })}
      </div>

      <Link className="dplink" href="/disk/">
        Диски и лимиты ›
      </Link>

      <button className="cta" onClick={onDone}>
        Готово
      </button>
    </>
  );
}

/* Согласие прямо в карточке диска: экран настроек и есть место решения, лист не нужен.
   Аккаунт стоит в шапке карточки, подтверждение — той же кнопкой «Подключить». */
export function ConsentInline({ p }: { p: Disk }) {
  return (
    <div className="pcons">
      <div className="perm">
        <div className="pr">
          <i>✓</i>
          <span>Кладём кадры в папку «{p.folder}»</span>
        </div>
        <div className="pr">
          <i>✓</i>
          <span>Видим только свои файлы: размер и дату</span>
        </div>
        <div className="pr">
          <i>✓</i>
          <span>Никогда не удаляем — удаляете вы сами</span>
        </div>
      </div>
    </div>
  );
}

/* Согласие на доступ к чужому диску: что именно получим и чего не коснёмся. */
export function Consent({ p, onAllow }: { p: Disk; onAllow: () => void }) {
  return (
    <>
      <div className="st">Подключить {p.title}</div>

      <div className="who">
        <span className="av">{p.account.slice(0, 1).toUpperCase()}</span>
        <div>
          <b>{p.account}</b>
          <span>аккаунт {p.title} · сменить</span>
        </div>
      </div>

      <div className="perm">
        <div className="pr">
          <i>✓</i>
          <span>Создаём папку «{p.folder}» и кладём туда кадры</span>
        </div>
        <div className="pr">
          <i>✓</i>
          <span>Видим только свои файлы: размер и дату</span>
        </div>
        <div className="pr">
          <i>✓</i>
          <span>Никогда не удаляем файлы — удаляете вы сами</span>
        </div>
      </div>

      <button className="cta" style={{ marginTop: 14 }} onClick={onAllow}>
        Разрешить доступ
      </button>
    </>
  );
}
