import { createRequire } from 'node:module';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { heifOrientation } from '../disks/meta.ts';
import { ApiError } from '../http.ts';

/* sharp в этой сборке HEVC не декодирует — iPhone пишет именно его.
   Матрицу и метаданные sharp читает сам, а пиксели отдаёт libheif. */
const require = createRequire(import.meta.url);
const decodeHeic = require('heic-decode') as (input: {
  buffer: Buffer;
}) => Promise<{ width: number; height: number; data: Uint8ClampedArray }>;

/**
 * У нас остаются только превью и индекс: оригинал уходит на диск участника.
 * Превью пересобираем из оригинала — при пересборке уходят EXIF, геометки
 * и прочие хвосты, а вес в десятки раз меньше.
 */

const EXTENSIONS: Record<string, string> = {
  jpeg: 'jpg',
  png: 'png',
  webp: 'webp',
  heif: 'heic',
  avif: 'avif',
  tiff: 'tif',
  gif: 'gif',
};

export type PreparedPhoto = {
  format: string;
  width: number;
  height: number;
  preview: Buffer;
};

export async function preparePhoto(data: Buffer, previewWidth: number): Promise<PreparedPhoto> {
  try {
    const image = sharp(data, { failOn: 'error' });
    const meta = await image.metadata();
    const format = meta.format;
    if (!format || !EXTENSIONS[format]) throw new ApiError(415, 'not_a_photo', 'Это не фотография');
    if (format === 'heif' && meta.compression === 'hevc') {
      return await prepareHeic(data, format, previewWidth);
    }
    let width = meta.width ?? 0;
    let height = meta.height ?? 0;
    // Телефон часто пишет поворот в EXIF: размеры в базе — уже как кадр выглядит.
    if (meta.orientation && meta.orientation >= 5) [width, height] = [height, width];
    const preview = await sharp(data, { failOn: 'error' })
      .rotate()
      .resize({ width: previewWidth, withoutEnlargement: true, fit: 'inside' })
      .webp({ quality: 80 })
      .toBuffer();
    return { format, width, height, preview };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(415, 'not_a_photo', 'Это не фотография');
  }
}

/** HEIC: пиксели из libheif, поворот из EXIF, дальше — тот же webp, что и у остальных. */
async function prepareHeic(data: Buffer, format: string, previewWidth: number): Promise<PreparedPhoto> {
  const raw = await decodeHeic({ buffer: data });
  const [width, height] = [raw.width, raw.height];
  let image = sharp(Buffer.from(raw.data.buffer, raw.data.byteOffset, raw.data.byteLength), {
    raw: { width, height, channels: 4 },
  });
  const orientation = heifOrientation(data);
  if (orientation === 3) image = image.rotate(180);
  else if (orientation === 6) image = image.rotate(90);
  else if (orientation === 8) image = image.rotate(270);
  else if (orientation === 2) image = image.flop();
  else if (orientation === 4) image = image.flip();
  const preview = await image
    .resize({ width: previewWidth, withoutEnlargement: true, fit: 'inside' })
    .webp({ quality: 80 })
    .toBuffer();
  const sideways = orientation >= 5;
  return { format, width: sideways ? height : width, height: sideways ? width : height, preview };
}

export async function savePreview(
  dataDir: string,
  eventId: string,
  photoId: string,
  preview: Buffer,
): Promise<string> {
  const file = path.join(dataDir, 'events', eventId, 'previews', `${photoId}.webp`);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, preview);
  return file;
}

export async function readPreview(filePath: string): Promise<Buffer> {
  try {
    return await readFile(filePath);
  } catch {
    throw new ApiError(404, 'photo_gone');
  }
}

/** Старые кадры лежат у нас целиком: отдаём их, пока владелец не переложил на диск. */
export async function readOriginal(filePath: string): Promise<Buffer> {
  try {
    return await readFile(filePath);
  } catch {
    throw new ApiError(410, 'photo_gone', 'Оригинала больше нет — файл удалён');
  }
}

export async function dropFiles(paths: string[]): Promise<void> {
  await Promise.all(paths.map((file) => rm(file, { force: true })));
}
