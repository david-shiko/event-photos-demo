import type { Config, DiskProvider } from '../config.ts';
import type { Db } from '../core.ts';
import { diskOf, setDiskFolder, shippedBytes, type DiskRow } from '../db/disks.ts';
import { setEventFolder, type EventRow } from '../db/events.ts';
import type { PhotoRow } from '../db/photos.ts';
import { ApiError } from '../http.ts';
import { GIB, googleDriver, yandexDriver, type DiskDriver, type RemoteFile } from './providers.ts';
import { withDiskToken } from './tokens.ts';

/**
 * Оригинал живёт на диске организатора, у нас — индекс и превью.
 * Здесь одно место, где решается: куда класть кадр, чем отдать и что делать,
 * если диск отключён или файл с него пропал.
 */

const DRIVERS: Partial<Record<string, DiskDriver>> = {
  yandex: yandexDriver,
  google: googleDriver,
};

const MIME: Record<string, string> = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heif: 'image/heic',
  avif: 'image/avif',
  tiff: 'image/tiff',
  gif: 'image/gif',
};

const EXTENSION: Record<string, string> = {
  jpeg: 'jpg',
  png: 'png',
  webp: 'webp',
  heif: 'heic',
  avif: 'avif',
  tiff: 'tif',
  gif: 'gif',
};

export const canWrite = (provider: string): boolean => Boolean(DRIVERS[provider]);

export const mimeOf = (format: string): string => MIME[format] ?? 'application/octet-stream';
export const extensionOf = (format: string): string => EXTENSION[format] ?? format;

export type DiskStatus = { provider: string | null; connected: boolean };

export function diskStatus(db: Db, event: EventRow): DiskStatus {
  const provider = event.disk_provider;
  if (!provider) return { provider: null, connected: false };
  const disk = diskOf(db, event.owner_id, provider);
  return { provider, connected: Boolean(disk?.connected_at && disk.refresh_token) };
}

type Target = { provider: DiskProvider; disk: DiskRow; driver: DiskDriver };

function target(ctx: { db: Db; cfg: Config }, event: EventRow, provider: string | null, forDownload: boolean): Target {
  if (!provider) {
    throw new ApiError(409, 'disk_required', 'У мероприятия не выбран диск — кадры пока не принимаем');
  }
  const driver = DRIVERS[provider];
  if (!driver) {
    throw new ApiError(501, 'provider_unsupported', 'Этот диск пока не принимает файлы');
  }
  const disk = diskOf(ctx.db, event.owner_id, provider);
  if (!disk?.connected_at || !disk.refresh_token) {
    throw forDownload
      ? new ApiError(
          409,
          'disk_off',
          'Фотограф отключил диск, где лежат оригиналы. Скачивание недоступно, ждём, пока он вернёт доступ',
        )
      : new ApiError(409, 'disk_off', 'Диск организатора отключён — кадры пока не принимаем');
  }
  return { provider: driver.provider, disk, driver };
}

/**
 * Отгрузить оригинал: папки создаются при первом кадре, ссылки на них
 * запоминаются в базе. Лимит диска проверяется до записи.
 */
export async function shipOriginal(
  ctx: { db: Db; cfg: Config },
  event: EventRow,
  input: { photoId: string; data: Buffer; format: string; mime: string },
): Promise<{ provider: string; path: string }> {
  const { provider, disk, driver } = target(ctx, event, event.disk_provider, false);
  const used = shippedBytes(ctx.db, event.owner_id, provider);
  if (used + input.data.length > disk.limit_gb * GIB) {
    throw new ApiError(413, 'disk_full', 'На диске закончилось место: кадр не принят');
  }

  const name = `${input.photoId}.${extensionOf(input.format)}`;
  return withDiskToken(ctx, event.owner_id, provider, async (token) => {
    let base = disk.folder_id;
    if (!base) {
      base = await driver.ensureBase(ctx.cfg, token, null);
      setDiskFolder(ctx.db, event.owner_id, provider, base);
    }
    let folder = event.disk_folder;
    if (!folder) {
      folder = await driver.ensureEvent(ctx.cfg, token, base, event.slug);
      setEventFolder(ctx.db, event.id, folder);
    }
    const path = await driver.put(ctx.cfg, token, folder, name, input.data, input.mime);
    return { provider, path };
  });
}

/** Забрать оригинал кадра: диск берётся из записи кадра, а не текущий диск мероприятия. */
export async function openOriginal(
  ctx: { db: Db; cfg: Config },
  event: EventRow,
  photo: PhotoRow,
): Promise<RemoteFile> {
  if (!photo.disk_path) throw new ApiError(410, 'photo_gone', 'Оригинала больше нет на диске');
  const provider = photo.disk_provider ?? event.disk_provider;
  if (!provider) throw new ApiError(410, 'photo_gone', 'Оригинала больше нет на диске');
  const { provider: name, driver } = target(ctx, event, provider, true);
  return withDiskToken(ctx, event.owner_id, name, (token) =>
    driver.get(ctx.cfg, token, photo.disk_path!),
  );
}

/** Проверка: оригинал ещё лежит на диске. */
export async function checkOriginal(
  ctx: { db: Db; cfg: Config },
  event: EventRow,
  photo: PhotoRow,
): Promise<boolean> {
  if (!photo.disk_path) return false;
  const provider = photo.disk_provider ?? event.disk_provider;
  if (!provider) return false;
  const { provider: name, driver } = target(ctx, event, provider, true);
  return withDiskToken(ctx, event.owner_id, name, (token) =>
    driver.stat(ctx.cfg, token, photo.disk_path!),
  );
}
