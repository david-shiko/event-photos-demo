import { randomBytes } from 'node:crypto';
import type { Config, DiskProvider } from '../config.ts';
import { ApiError } from '../http.ts';

/**
 * Диски участников: общий контракт и два драйвера в одном месте.
 * Яндекс.Диск — REST, Google Drive — объекты с id и multipart.
 * Облако Mail.ru сюда не входит: у него нет публичного API записи.
 */

/** Файл с диска: тело отдаём потоком, чтобы не держать кадр в памяти дважды. */
export type RemoteFile = {
  body: ReadableStream<Uint8Array> | null;
  size: number | null;
  contentType: string | null;
};

export type DiskDriver = {
  provider: DiskProvider;
  /** базовая папка «event.photos / мероприятия»: ссылка на неё хранится в disks.folder_id */
  ensureBase(cfg: Config, token: string, saved: string | null): Promise<string>;
  /** папка мероприятия внутри базовой: ссылка хранится в events.disk_folder */
  ensureEvent(cfg: Config, token: string, base: string, slug: string): Promise<string>;
  put(cfg: Config, token: string, folder: string, name: string, data: Buffer, mime: string): Promise<string>;
  get(cfg: Config, token: string, remote: string): Promise<RemoteFile>;
  /** true — оригинал на месте, false — удалён или не найден */
  stat(cfg: Config, token: string, remote: string): Promise<boolean>;
};

// Кадр до 64 МБ по медленному каналу идёт минутами: таймаут на весь обмен, не на заголовки
const TIMEOUT_MS = 300_000;

/** Общий забор файла: сеть и таймаут — одна ошибка для всех провайдеров. */
export async function diskFetch(url: string, init: RequestInit, message: string): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new ApiError(502, 'disk_unreachable', message);
  }
}

/** 401/403 — доступ отозван; withDiskToken даст один повтор по новому токену. */
export function assertAuth(response: Response): void {
  if (response.status === 401 || response.status === 403) {
    throw new ApiError(409, 'disk_denied', 'Диск не пускает: доступ отозван или истёк');
  }
}

export function assertOk(response: Response, message: string): void {
  assertAuth(response);
  if (!response.ok) throw new ApiError(502, 'disk_failed', message);
}

export const GIB = 1024 ** 3;

/**
 * Яндекс.Диск: REST API. Папки создаём сами, файл кладём по ссылке загрузки,
 * скачиваем по ссылке выдачи. Ссылки временные и подписанные — токен в них не уходит.
 */

const BASE_PATH = 'app:/event.photos/мероприятия';
const yenc = encodeURIComponent;
const yauth = (token: string) => ({ authorization: `OAuth ${token}`, accept: 'application/json' });

const yapi = (cfg: Config, path: string): string => `${cfg.diskProviders.yandex.apiBase}${path}`;

async function mkdir(cfg: Config, token: string, path: string): Promise<void> {
  const response = await diskFetch(
    yapi(cfg, `/resources?path=${yenc(path)}`),
    { method: 'PUT', headers: yauth(token) },
    'Диск не отвечает: папку не создать',
  );
  // 409 — папка уже есть; это не ошибка
  if (response.status === 409) return;
  assertOk(response, 'Диск не дал создать папку');
}

export const yandexDriver: DiskDriver = {
  provider: 'yandex',

  async ensureBase(cfg, token, saved) {
    if (saved) return saved;
    await mkdir(cfg, token, 'app:/event.photos');
    await mkdir(cfg, token, BASE_PATH);
    return BASE_PATH;
  },

  async ensureEvent(cfg, token, base, slug) {
    const folder = `${base}/${slug}`;
    await mkdir(cfg, token, folder);
    return folder;
  },

  async put(cfg, token, folder, name, data, mime) {
    const path = `${folder}/${name}`;
    const link = await diskFetch(
      yapi(cfg, `/resources/upload?path=${yenc(path)}&overwrite=true`),
      { headers: yauth(token) },
      'Диск не отвечает: кадр не отправить',
    );
    assertOk(link, 'Диск не дал место для кадра');
    const payload = (await link.json().catch(() => null)) as { href?: string } | null;
    if (!payload?.href) throw new ApiError(502, 'disk_failed', 'Диск не дал ссылку на загрузку');

    const upload = await diskFetch(
      payload.href,
      { method: 'PUT', headers: { 'content-type': mime }, body: data },
      'Диск не принял кадр',
    );
    assertOk(upload, 'Диск не принял кадр');
    return path;
  },

  async get(cfg, token, remote) {
    const link = await diskFetch(
      yapi(cfg, `/resources/download?path=${yenc(remote)}`),
      { headers: yauth(token) },
      'Диск не отвечает: кадр не забрать',
    );
    if (link.status === 404) throw new ApiError(410, 'photo_gone', 'Оригинала больше нет на диске');
    assertOk(link, 'Диск не дал ссылку на скачивание');
    const payload = (await link.json().catch(() => null)) as { href?: string } | null;
    if (!payload?.href) throw new ApiError(502, 'disk_failed', 'Диск не дал ссылку на скачивание');

    const file = await diskFetch(payload.href, {}, 'Диск не отдал файл');
    if (file.status === 404) throw new ApiError(410, 'photo_gone', 'Оригинала больше нет на диске');
    assertOk(file, 'Диск не отдал файл');
    return toRemote(file);
  },

  async stat(cfg, token, remote) {
    const response = await diskFetch(
      yapi(cfg, `/resources?path=${yenc(remote)}`),
      { headers: yauth(token) },
      'Диск не отвечает: кадр не проверить',
    );
    if (response.status === 404) return false;
    assertOk(response, 'Диск не дал проверить кадр');
    return true;
  },
};

/**
 * Google Drive: файл и папка — объекты с id. Папку «event.photos / мероприятия»
 * создаём один раз, id храним в базе; файл кладём multipart-загрузкой.
 * Права drive.file: приложение видит только то, что создало само.
 */

const FOLDER = 'application/vnd.google-apps.folder';
const genc = encodeURIComponent;
const gauth = (token: string) => ({ authorization: `Bearer ${token}`, accept: 'application/json' });

const gapi = (cfg: Config, path: string): string => `${cfg.diskProviders.google.apiBase}${path}`;
const uploadApi = (cfg: Config, path: string): string =>
  `${cfg.diskProviders.google.uploadBase ?? cfg.diskProviders.google.apiBase}${path}`;

async function findFolder(
  cfg: Config,
  token: string,
  name: string,
  parent: string,
): Promise<string | null> {
  const q = [
    `name='${name.replace(/'/g, "\\'")}'`,
    `mimeType='${FOLDER}'`,
    'trashed=false',
    `'${parent}' in parents`,
  ].join(' and ');
  const response = await diskFetch(
    gapi(cfg, `/files?spaces=drive&fields=files(id)&q=${genc(q)}`),
    { headers: gauth(token) },
    'Диск не отвечает: папку не найти',
  );
  assertOk(response, 'Диск не дал найти папку');
  const body = (await response.json().catch(() => null)) as { files?: { id?: string }[] } | null;
  return body?.files?.[0]?.id ?? null;
}

async function createFolder(cfg: Config, token: string, name: string, parent: string): Promise<string> {
  const response = await diskFetch(
    gapi(cfg, '/files?fields=id'),
    {
      method: 'POST',
      headers: { ...gauth(token), 'content-type': 'application/json' },
      body: JSON.stringify({ name, mimeType: FOLDER, parents: [parent] }),
    },
    'Диск не отвечает: папку не создать',
  );
  assertOk(response, 'Диск не дал создать папку');
  const body = (await response.json().catch(() => null)) as { id?: string } | null;
  if (!body?.id) throw new ApiError(502, 'disk_failed', 'Диск не дал папку');
  return body.id;
}

async function folderIn(cfg: Config, token: string, name: string, parent: string): Promise<string> {
  return (await findFolder(cfg, token, name, parent)) ?? createFolder(cfg, token, name, parent);
}

export const googleDriver: DiskDriver = {
  provider: 'google',

  async ensureBase(cfg, token, saved) {
    if (saved) return saved;
    const root = await folderIn(cfg, token, 'event.photos', 'root');
    return folderIn(cfg, token, 'мероприятия', root);
  },

  async ensureEvent(cfg, token, base, slug) {
    return folderIn(cfg, token, slug, base);
  },

  async put(cfg, token, folder, name, data, mime) {
    const boundary = `ep${randomBytes(8).toString('hex')}`;
    const meta = JSON.stringify({ name, parents: [folder] });
    const body = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n`, 'utf8'),
      Buffer.from(`--${boundary}\r\nContent-Type: ${mime}\r\n\r\n`, 'utf8'),
      data,
      Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8'),
    ]);
    const response = await diskFetch(
      uploadApi(cfg, '/files?uploadType=multipart&fields=id'),
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': `multipart/related; boundary=${boundary}`,
        },
        body,
      },
      'Диск не принял кадр',
    );
    assertOk(response, 'Диск не принял кадр');
    const saved = (await response.json().catch(() => null)) as { id?: string } | null;
    if (!saved?.id) throw new ApiError(502, 'disk_failed', 'Диск не дал id кадра');
    return saved.id;
  },

  async get(cfg, token, remote) {
    const response = await diskFetch(
      gapi(cfg, `/files/${genc(remote)}?alt=media`),
      { headers: { authorization: `Bearer ${token}` } },
      'Диск не отдал файл',
    );
    if (response.status === 404) throw new ApiError(410, 'photo_gone', 'Оригинала больше нет на диске');
    assertOk(response, 'Диск не отдал файл');
    return toRemote(response);
  },

  async stat(cfg, token, remote) {
    const response = await diskFetch(
      gapi(cfg, `/files/${genc(remote)}?fields=id,trashed`),
      { headers: gauth(token) },
      'Диск не отвечает: кадр не проверить',
    );
    if (response.status === 404) return false;
    assertOk(response, 'Диск не дал проверить кадр');
    const body = (await response.json().catch(() => null)) as { trashed?: boolean } | null;
    return body?.trashed !== true;
  },
};

function toRemote(response: Response): RemoteFile {
  const length = Number(response.headers.get('content-length'));
  return {
    body: response.body,
    size: Number.isFinite(length) && length > 0 ? length : null,
    contentType: response.headers.get('content-type'),
  };
}
