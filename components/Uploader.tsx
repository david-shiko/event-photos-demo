'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import Shell from './Shell';
import Back from './Nav';
import { mapEvents, plural } from '@/lib/data';
import { markUploaded } from '@/lib/client';
import { removeUpload, saveUpload } from '@/lib/uploads';

/* Один источник: системный выбор файлов. На телефоне он открывает галерею,
   на компьютере — обычный диалог; отдельного «с телефона / с компьютера» нет. */
type Item = {
  id: string;
  name: string;
  size: string;
  bytes: number;
  url?: string;
  video: boolean;
  file: File;
};

const MB = 1024 * 1024;
const fmtSize = (n: number) =>
  n < MB ? `${Math.max(1, Math.round(n / 1024))} КБ` : `${(n / MB).toFixed(1).replace('.', ',')} МБ`;
const isVideo = (f: File) => f.type.startsWith('video/') || /\.(mov|mp4|m4v|webm|avi)$/i.test(f.name);

type St = 'wait' | 'run' | 'done' | 'off' | 'err';

export default function Uploader() {
  /* вечер, в который льём: приходит ссылкой ?e=…, а не записан в код.
     Без него экран работает как демо загрузки — счётчики вечера не трогает. */
  const [ev, setEv] = useState<{ id: string; title: string } | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [chosen, setChosen] = useState(false);
  const [progress, setProgress] = useState<Record<string, number>>({});
  const [state, setState] = useState<Record<string, St>>({});
  const [running, setRunning] = useState(false);
  const [err, setErr] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const urls = useRef<string[]>([]);
  /* отменённые файлы: очередь их пропускает, а уже записанный в базу — удаляет */
  const off = useRef<Set<string>>(new Set());
  /* номер прогона: старая очередь не должна двигать новую */
  const token = useRef(0);

  const done = items.length > 0 && items.every((f) => state[f.id] === 'done');
  const bytes = items.reduce((s, f) => s + f.bytes, 0);
  const left = items.filter((f) => state[f.id] !== 'done').length;

  useEffect(
    () => () => {
      urls.current.forEach((u) => URL.revokeObjectURL(u));
      urls.current = [];
    },
    [],
  );

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('e');
    setEv(mapEvents.find((e) => e.id === id) ?? null);
  }, []);

  useEffect(() => {
    /* гость залил кадр — время съёмки запоминаем за вечером, а не за экраном */
    if (done) markUploaded(ev?.id ?? 'demo', '21:40');
  }, [done, ev]);

  const take = (list: FileList | null) => {
    const files = [...(list ?? [])].slice(0, 20);
    if (!files.length) return;
    urls.current.forEach((u) => URL.revokeObjectURL(u));
    urls.current = [];
    const next = files.map((f, i) => {
      const video = isVideo(f);
      const url = video ? undefined : URL.createObjectURL(f);
      if (url) urls.current.push(url);
      return {
        id: `${i}-${f.name}-${f.lastModified}`,
        name: f.name,
        size: fmtSize(f.size),
        bytes: f.size,
        url,
        video,
        file: f,
      };
    });
    off.current.clear();
    setItems(next);
    setProgress({});
    setState(Object.fromEntries(next.map((f) => [f.id, 'wait' as St])));
    setRunning(false);
    setErr('');
    setChosen(true);
  };

  /* Настоящая заливка: файл кладётся в IndexedDB и остаётся там после перезагрузки.
     Полоса показывает реальный шаг по файлам, а не таймер. */
  const start = async (only?: string[]) => {
    if (!items.length) return;
    if (!only) off.current.clear();
    const my = ++token.current;
    setErr('');
    setRunning(true);
    const queue = items.filter((f) => (only ? only.includes(f.id) : state[f.id] !== 'done'));
    for (const f of queue) {
      if (my !== token.current) return;
      if (off.current.has(f.id)) {
        setState((s) => ({ ...s, [f.id]: 'off' }));
        continue;
      }
      setState((s) => ({ ...s, [f.id]: 'run' }));
      setProgress((p) => ({ ...p, [f.id]: 8 }));
      let key = '';
      try {
        key = await saveUpload(ev?.id ?? 'demo', f.file);
      } catch {
        setState((s) => ({ ...s, [f.id]: 'err' }));
        setErr('Не хватило места в браузере. Уберите пару файлов и попробуйте снова.');
        continue;
      }
      if (off.current.has(f.id)) {
        /* отменили, пока файл писался: убираем запись, иначе «отмена» — обман */
        off.current.delete(f.id);
        await removeUpload(key).catch(() => {});
        setProgress((p) => ({ ...p, [f.id]: 0 }));
        setState((s) => ({ ...s, [f.id]: 'off' }));
        continue;
      }
      setProgress((p) => ({ ...p, [f.id]: 100 }));
      setState((s) => ({ ...s, [f.id]: 'done' }));
      await new Promise((r) => setTimeout(r, 120));
    }
    if (my === token.current) setRunning(false);
  };

  const cancelOne = (id: string) => {
    off.current.add(id);
    setProgress((p) => ({ ...p, [id]: 0 }));
    setState((s) => ({ ...s, [id]: s[id] === 'done' ? 'done' : 'off' }));
  };

  const cancelAll = () => {
    items.forEach((f) => {
      if (state[f.id] !== 'done') off.current.add(f.id);
    });
    setState((s) => Object.fromEntries(items.map((f) => [f.id, s[f.id] === 'done' ? 'done' : 'off'])) as Record<string, St>);
    setProgress((p) => Object.fromEntries(items.map((f) => [f.id, p[f.id] >= 100 ? 100 : 0])) as Record<string, number>);
  };

  const retry = (id: string) => {
    off.current.delete(id);
    setState((s) => ({ ...s, [id]: 'wait' }));
    start([id]);
  };

  return (
    <Shell
      active="Загрузка"
      title="Загрузка"
      caption="Гость кладёт свои кадры за минуту. Без аккаунта, приложения и просьб в личку."
      note={
        <>
          <b>Здесь решается главная боль.</b> Фотографу не надо писать десяти людям «скиньте, что
          снимали»: гость открыл ссылку, выбрал файлы, закрыл экран — кадры уже в вечере.
        </>
      }
    >
      <div className="top">
        <Back className="rb" fallback="/" label="Назад" />
        <span className="ttl">{running ? 'Загрузка' : done ? 'Готово' : 'Ваши кадры'}</span>
        {ev ? (
          <Link className="act" href={`/e/${ev.id}/`}>
            {ev.title}
          </Link>
        ) : (
          <span className="act" />
        )}
      </div>

      <div className="upl">
        {/* один источник: системный выбор файлов, он же галерея на телефоне */}
        <input
          ref={input}
          type="file"
          accept="image/*,video/*"
          multiple
          hidden
          onChange={(e) => {
            take(e.target.files);
            e.target.value = '';
          }}
        />

        {!chosen && (
          <div className="drop">
            <div className="ic">＋</div>
            <div className="h">{ev ? `Добавьте кадры в «${ev.title}»` : 'Добавьте кадры в вечер'}</div>
            <div className="d">
              Выберите фото и видео из галереи — видео до 2 минут, 1080p. Кадры увидят все,
              кто откроет ссылку.
            </div>
            <button className="pick" onClick={() => input.current?.click()}>
              Выбрать файлы
            </button>
          </div>
        )}

        {!chosen && (
          <div className="steps">
            <div className="row2">
              <i>1</i>
              <div>
                <div className="t2">Выбираете кадры из галереи</div>
                <div className="d2">Сразу пачкой, без имён и папок. Видео до 2 минут.</div>
              </div>
            </div>
            <div className="row2">
              <i>2</i>
              <div>
                <div className="t2">Видите прогресс и можете закрыть экран</div>
                <div className="d2">Загрузка продолжится в фоне, вернётесь — будет готово.</div>
              </div>
            </div>
            <div className="row2">
              <i>3</i>
              <div>
                <div className="t2">Кадры появляются в вечере сразу</div>
                <div className="d2">У них метка «гость», фотограф видит, кто что принёс.</div>
              </div>
            </div>
          </div>
        )}

        {chosen && (
          <div className="drop" style={{ padding: '16px' }}>
            <div className="pickline">
              <span className="n">
                {items.length} {plural(items.length, 'файл', 'файла', 'файлов')}
              </span>
              <span className="sz">· {fmtSize(bytes)}</span>
              {!running && !done && (
                <button className="go" onClick={() => start()}>
                  Загрузить
                </button>
              )}
              {running && (
                <button className="go ghost" onClick={cancelAll}>
                  Отменить всё
                </button>
              )}
              {done && <span className="go" style={{ background: '#eef4ea', color: '#2f7a4c' }}>готово</span>}
            </div>
            {!running && !done && <div className="vhint">видео до 2 минут, 1080p</div>}
          </div>
        )}

        {chosen && (
          <div className="list">
            {items.map((f) => {
              const pc = progress[f.id] ?? 0;
              const st = state[f.id] ?? 'wait';
              return (
                <div className="f" key={f.id}>
                  <div
                    className={`th${f.video ? ' v' : ''}`}
                    style={f.url ? { backgroundImage: `url(${f.url})` } : undefined}
                    aria-hidden="true"
                  >
                    {f.video && <span className="ply">▶</span>}
                  </div>
                  <div className="fi">
                    <div className="nm">
                      {f.name} {f.video && <span style={{ color: 'var(--mut)', fontWeight: 500 }}>· видео</span>}
                    </div>
                    <div className={`st ${st === 'done' ? 'ok' : ''}`}>
                      {st === 'done'
                        ? 'готово'
                        : st === 'off'
                          ? 'отменено'
                          : st === 'err'
                            ? 'не вышло'
                            : pc > 0
                              ? `${Math.round(pc)} %`
                              : 'ждёт'}
                      {' · '}
                      {f.size}
                    </div>
                  </div>
                  {st === 'done' ? (
                    <span className="pc">✓</span>
                  ) : st === 'off' || st === 'err' ? (
                    <button className="rowact" onClick={() => retry(f.id)} disabled={running}>
                      Повторить
                    </button>
                  ) : (
                    <div className="bar2">
                      <i style={{ width: `${pc}%` }} />
                    </div>
                  )}
                  {running && st !== 'done' && st !== 'off' && st !== 'err' && (
                    <button className="rowact x" onClick={() => cancelOne(f.id)} aria-label="Отменить файл">
                      ×
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {err && <div className="banner">{err}</div>}

        {running && (
          <div className="banner">
            Можно закрыть экран и вернуться в чат — загрузка продолжится. Мы пришлём сообщение,
            когда кадры появятся в вечере.
          </div>
        )}

        {done && (
          <div className="banner">
            {items.length} {plural(items.length, 'файл', 'файла', 'файлов')} в вечере. Спасибо —
            фотограф увидит их сразу.
          </div>
        )}

      </div>
    </Shell>
  );
}
