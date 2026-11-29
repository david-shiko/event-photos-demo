'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import Shell from './Shell';
import { plural } from '@/lib/data';
import { markUploaded } from '@/lib/client';
import { saveUpload } from '@/lib/uploads';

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

export default function Uploader() {
  const [items, setItems] = useState<Item[]>([]);
  const [chosen, setChosen] = useState(false);
  const [progress, setProgress] = useState<Record<string, number>>({});
  const [running, setRunning] = useState(false);
  const [err, setErr] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const urls = useRef<string[]>([]);

  const done = items.length > 0 && items.every((f) => (progress[f.id] ?? 0) >= 100);
  const bytes = items.reduce((s, f) => s + f.bytes, 0);

  useEffect(
    () => () => {
      urls.current.forEach((u) => URL.revokeObjectURL(u));
      urls.current = [];
    },
    [],
  );

  useEffect(() => {
    if (done && running) setRunning(false);
    /* гость залил кадр — теперь мы знаем время съёмки и можем показать «найти себя» */
    if (done) markUploaded('7kd2qf9xm', '21:40');
  }, [done, running]);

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
    setItems(next);
    setProgress({});
    setRunning(false);
    setErr('');
    setChosen(true);
  };

  /* Настоящая заливка: файл кладётся в IndexedDB и остаётся там после перезагрузки.
     Полоса показывает реальный шаг по файлам, а не таймер. */
  const start = async () => {
    setErr('');
    setRunning(true);
    setProgress({});
    for (const f of items) {
      setProgress((p) => ({ ...p, [f.id]: 8 }));
      try {
        await saveUpload('7kd2qf9xm', f.file);
        setProgress((p) => ({ ...p, [f.id]: 100 }));
      } catch {
        setProgress((p) => ({ ...p, [f.id]: 0 }));
        setErr('Не хватило места в браузере. Уберите пару файлов и попробуйте снова.');
        setRunning(false);
        return;
      }
      await new Promise((r) => setTimeout(r, 80));
    }
    markUploaded('7kd2qf9xm', '21:40');
    setRunning(false);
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
        <Link className="rb" href="/e/7kd2qf9xm/" aria-label="Назад в вечер">
          ‹
        </Link>
        <span className="ttl">{running ? 'Загрузка' : done ? 'Готово' : 'Ваши кадры'}</span>
        <Link className="act" href="/e/7kd2qf9xm/">
          Свадьба Ани
        </Link>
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
            <div className="h">Добавьте кадры в вечер Ани</div>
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
                <button className="go" onClick={start}>
                  Загрузить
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
              return (
                <div className="f" key={f.id}>
                  <div
                    className={`th${f.video ? ' v' : ''}`}
                    style={f.url ? { backgroundImage: `url(${f.url})` } : undefined}
                    aria-hidden="true"
                  >
                    {f.video && <span className="ply">▶</span>}
                  </div>
                  <div>
                    <div className="nm">
                      {f.name} {f.video && <span style={{ color: 'var(--mut)', fontWeight: 500 }}>· видео</span>}
                    </div>
                    <div className={`st ${pc >= 100 ? 'ok' : ''}`}>
                      {pc >= 100 ? 'готово' : pc > 0 ? `${Math.round(pc)} %` : 'ждёт'}
                      {' · '}
                      {f.size}
                    </div>
                  </div>
                  {pc < 100 ? (
                    <div className="bar2">
                      <i style={{ width: `${pc}%` }} />
                    </div>
                  ) : (
                    <span className="pc">✓</span>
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
            {items.length} {plural(items.length, 'файл', 'файла', 'файлов')} в вечере. Спасибо — Аня
            увидит их сразу.
          </div>
        )}

      </div>
    </Shell>
  );
}
