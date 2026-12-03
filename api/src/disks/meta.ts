import sharp from 'sharp';
import { ApiError } from '../http.ts';

/**
 * Скачанный оригинал выходит без метаданных: кадр — это кадр, а не адрес съёмки.
 * Пиксели не трогаем — режем только служебные сегменты, поэтому вес и качество
 * остаются прежними. Превью и так пересобираются, там метаданных нет.
 *
 * Поворот кадра живёт в EXIF, поэтому одной вырезки мало: если телефон записал
 * Orientation, кладём обратно крошечный EXIF только с этим тегом — иначе кадр
 * ляжет набок.
 */

const EXIF_PREFIX = 'Exif\0\0';
const XMP_PREFIX = 'http://ns.adobe.com/xap/1.0/\0';
const ORIENTATION = 0x0112;

const startsWith = (data: Buffer, prefix: string, from = 0): boolean =>
  data.length >= from + prefix.length && data.subarray(from, from + prefix.length).toString('latin1') === prefix;

/* ---------- EXIF: вытащить поворот, собрать минимальный блок ---------- */

export function exifOrientation(exif: Buffer): number {
  // payload начинается с «Exif\0\0», дальше обычный TIFF
  const base = startsWith(exif, EXIF_PREFIX) ? 6 : 0;
  if (exif.length < base + 8) return 1;
  const order = exif.subarray(base, base + 2).toString('latin1');
  if (order !== 'II' && order !== 'MM') return 1;
  const le = order === 'II';
  const u16 = (at: number) => (le ? exif.readUInt16LE(at) : exif.readUInt16BE(at));
  const u32 = (at: number) => (le ? exif.readUInt32LE(at) : exif.readUInt32BE(at));
  const ifd = base + u32(base + 4);
  if (ifd + 2 > exif.length) return 1;
  const count = u16(ifd);
  for (let k = 0; k < count; k++) {
    const at = ifd + 2 + k * 12;
    if (at + 12 > exif.length) return 1;
    if (u16(at) !== ORIENTATION) continue;
    const type = u16(at + 2);
    if (type !== 3) return 1; // SHORT — единственный тип, который тут бывает
    const n = u32(at + 4);
    if (n !== 1) return 1;
    const value = u16(at + 8);
    return value >= 1 && value <= 8 ? value : 1;
  }
  return 1;
}

/** MICRO-TIFF с одним тегом Orientation: 26 байт, больше ничего не нужно. */
function tiffOrientation(orientation: number): Buffer {
  const tiff = Buffer.alloc(26);
  tiff.write('II', 0, 'latin1');
  tiff.writeUInt16LE(0x2a, 2);
  tiff.writeUInt32LE(8, 4); // IFD0 сразу за заголовком
  tiff.writeUInt16LE(1, 8); // ровно одна запись
  tiff.writeUInt16LE(ORIENTATION, 10);
  tiff.writeUInt16LE(3, 12); // SHORT
  tiff.writeUInt32LE(1, 14);
  tiff.writeUInt16LE(orientation, 18);
  tiff.writeUInt32LE(0, 22); // следующего IFD нет
  return tiff;
}

/** APP1 с одним тегом Orientation. */
function miniExif(orientation: number): Buffer {
  const payload = Buffer.concat([
    Buffer.from(EXIF_PREFIX, 'latin1'),
    tiffOrientation(orientation),
  ]);
  const head = Buffer.from([0xff, 0xe1, 0, 0]);
  head.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([head, payload]);
}

/* ---------- JPEG: сегменты APP1 с EXIF и XMP ---------- */

function stripJpeg(data: Buffer): Buffer {
  const out: Buffer[] = [data.subarray(0, 2)];
  let orientation = 1;
  let i = 2;
  while (i + 1 < data.length) {
    if (data[i] !== 0xff) throw new ApiError(415, 'meta_unsupported', 'Оригинал не разобрать');
    const marker = data[i + 1]!;
    if (marker === 0xff) {
      out.push(data.subarray(i, i + 1));
      i += 1;
      continue;
    }
    // Конец изображения и начало сжатых данных: дальше длины нет, только поток.
    if (marker === 0xd9 || marker === 0xda) {
      out.push(data.subarray(i));
      return Buffer.concat(out);
    }
    // Маркеры без длины: RSTn, TEM.
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      out.push(data.subarray(i, i + 2));
      i += 2;
      continue;
    }
    const len = data.readUInt16BE(i + 2);
    const end = i + 2 + len;
    if (end > data.length) throw new ApiError(415, 'meta_unsupported', 'Оригинал не разобрать');
    const seg = data.subarray(i, end);
    const exif = marker === 0xe1 && startsWith(data, EXIF_PREFIX, i + 4);
    const xmp = marker === 0xe1 && startsWith(data, XMP_PREFIX, i + 4);
    if (exif && len > 2) orientation = exifOrientation(seg.subarray(4));
    if (!exif && !xmp) out.push(seg);
    if (exif && orientation > 1) out.push(miniExif(orientation));
    i = end;
  }
  throw new ApiError(415, 'meta_unsupported', 'Оригинал не разобрать');
}

/* ---------- PNG: чанк eXIf и текстовые блоки XMP ---------- */

const PNG_EXIF = 'eXIf';
const PNG_TEXT = ['tEXt', 'iTXt', 'zTXt'];

function stripPng(data: Buffer): Buffer {
  const out: Buffer[] = [data.subarray(0, 8)];
  let i = 8;
  while (i + 8 <= data.length) {
    const len = data.readUInt32BE(i);
    const type = data.subarray(i + 4, i + 8).toString('latin1');
    const end = i + 12 + len;
    if (end > data.length) throw new ApiError(415, 'meta_unsupported', 'Оригинал не разобрать');
    const chunk = data.subarray(i, end);
    const text = PNG_TEXT.includes(type) && startsWith(chunk.subarray(8), 'XML:com.adobe.xmp');
    if (type !== PNG_EXIF && !text) out.push(chunk);
    i = end;
  }
  return Buffer.concat(out);
}

/* ---------- WebP: чанки EXIF и XMP ---------- */

function stripWebp(data: Buffer): Buffer {
  const out: Buffer[] = [data.subarray(0, 12)];
  let i = 12;
  while (i + 8 <= data.length) {
    const type = data.subarray(i, i + 4).toString('latin1');
    const len = data.readUInt32LE(i + 4);
    const end = i + 8 + len;
    if (end > data.length) throw new ApiError(415, 'meta_unsupported', 'Оригинал не разобрать');
    const pad = len % 2 === 1 ? 1 : 0;
    const next = Math.min(end + pad, data.length);
    if (type !== 'EXIF' && type !== 'XMP ') out.push(data.subarray(i, next));
    i = next;
  }
  const body = Buffer.concat(out);
  // Длину RIFF считаем заново: без неё файл не откроется.
  body.writeUInt32LE(body.length - 8, 4);
  return body;
}

/* ---------- ISOBMFF (HEIC, AVIF): Exif лежит отдельным item ---------- */

type Box = { type: string; start: number; end: number; body: number };
type Range = { start: number; length: number; lengthAt: number; lengthSize: number };

/** Плоский список коробок: длины 32 и 64 бита, size = 0 — до конца файла. */
function childBoxes(data: Buffer, start: number, end: number): Box[] {
  const out: Box[] = [];
  let i = start;
  while (i + 8 <= end) {
    let size = data.readUInt32BE(i);
    const type = data.subarray(i + 4, i + 8).toString('latin1');
    let header = 8;
    if (size === 1) {
      if (i + 16 > end) break;
      size = Number(data.readBigUInt64BE(i + 8));
      header = 16;
    } else if (size === 0) {
      size = end - i;
    }
    if (size < header || i + size > end) break;
    out.push({ type, start: i, end: i + size, body: i + header });
    i += size;
  }
  return out;
}

/** Карточка item из iinf: id и тип («Exif», «hvc1», «av01»…). */
function itemTypes(data: Buffer, iinf: Box): { id: number; type: string }[] {
  const out: { id: number; type: string }[] = [];
  const version = data[iinf.body]!;
  let p = iinf.body + 4;
  const count = version === 0 ? data.readUInt16BE(p) : data.readUInt32BE(p);
  p += version === 0 ? 2 : 4;
  for (let k = 0; k < count && p + 8 <= iinf.end; k++) {
    const size = data.readUInt32BE(p);
    const box = data.subarray(p + 4, p + 8).toString('latin1');
    if (size < 8 || p + size > iinf.end) break;
    if (box === 'infe') {
      const v = data[p + 8]!;
      let q = p + 12;
      const id = v >= 3 ? data.readUInt32BE(q) : data.readUInt16BE(q);
      q += v >= 3 ? 4 : 2;
      q += 2; // protection
      out.push({ id, type: data.subarray(q, q + 4).toString('latin1') });
    }
    p += size;
  }
  return out;
}

/** Куда в файле лежат данные item: iloc, способы 0 (файл) и 1 (idat). */
function itemRanges(data: Buffer, iloc: Box, idat: Box | undefined): Map<number, Range[]> {
  const version = data[iloc.body]!;
  let p = iloc.body + 4;
  const sizes = data[p]!;
  const offsetSize = sizes >> 4;
  const lengthSize = sizes & 0xf;
  const base = data[++p]!;
  const baseSize = base >> 4;
  const indexSize = version >= 1 ? base & 0xf : 0;
  p += 1;
  const count = version < 2 ? data.readUInt16BE(p) : data.readUInt32BE(p);
  p += version < 2 ? 2 : 4;

  const take = (n: number): number => {
    const value = n === 0 ? 0 : Number(data.readUIntBE(p, n));
    p += n;
    return value;
  };

  const out = new Map<number, Range[]>();
  for (let k = 0; k < count && p < iloc.end; k++) {
    const id = version < 2 ? data.readUInt16BE(p) : data.readUInt32BE(p);
    p += version < 2 ? 2 : 4;
    let method = 0;
    if (version >= 1) {
      method = data.readUInt16BE(p) & 0xf;
      p += 2;
    }
    const reference = data.readUInt16BE(p);
    p += 2;
    if (reference !== 0) throw new ApiError(415, 'meta_unsupported', 'Оригинал лежит не в этом файле');
    const baseOffset = take(baseSize);
    const exif: Range[] = [];
    const extents = data.readUInt16BE(p);
    p += 2;
    for (let e = 0; e < extents; e++) {
      if (indexSize) take(indexSize);
      const offset = take(offsetSize);
      const lengthAt = p;
      const length = take(lengthSize);
      const at = { lengthAt, lengthSize };
      if (method === 1) {
        if (!idat) throw new ApiError(415, 'meta_unsupported', 'Оригинал не разобрать');
        exif.push({ start: idat.body + baseOffset + offset, length, ...at });
      } else if (method === 0) {
        exif.push({ start: baseOffset + offset, length, ...at });
      } else {
        throw new ApiError(415, 'meta_unsupported', 'Оригинал не разобрать');
      }
    }
    out.set(id, exif);
  }
  return out;
}

/** Диапазоны данных Exif-айтемов: их обнуляем и заменяем пустой меткой. */
function exifRanges(data: Buffer): Range[] {
  const top = childBoxes(data, 0, data.length);
  const meta = top.find((b) => b.type === 'meta');
  if (!meta) return [];
  const kids = childBoxes(data, meta.body + 4, meta.end); // meta — full box
  const iinf = kids.find((b) => b.type === 'iinf');
  const iloc = kids.find((b) => b.type === 'iloc');
  if (!iinf || !iloc) return [];
  const idat = kids.find((b) => b.type === 'idat');
  const exifIds = itemTypes(data, iinf).filter((item) => item.type === 'Exif').map((item) => item.id);
  if (exifIds.length === 0) return [];
  const ranges = itemRanges(data, iloc, idat);
  return exifIds.flatMap((id) => ranges.get(id) ?? []);
}

/** Поворот кадра, записанный в Exif-айтеме HEIC/AVIF: 1 — как есть. */
export function heifOrientation(data: Buffer): number {
  const [first] = exifRanges(data);
  if (!first || first.length < 30) return 1;
  const payload = data.subarray(first.start, first.start + first.length);
  const tiff = startsWith(payload, EXIF_PREFIX, 4) ? payload.subarray(10) : payload.subarray(4);
  return exifOrientation(tiff);
}

/** Exif-блок того же вида, что писал телефон, но только с поворотом. */
function heifExifBlock(payload: Buffer): Buffer {
  const prefixed = startsWith(payload, EXIF_PREFIX, 4);
  const tiff = prefixed ? payload.subarray(10) : payload.subarray(4);
  const orientation = tiff.length >= 8 ? exifOrientation(tiff) : 1;
  return Buffer.concat([
    Buffer.from([0, 0, 0, prefixed ? 6 : 0]),
    prefixed ? Buffer.from(EXIF_PREFIX, 'latin1') : Buffer.alloc(0),
    tiffOrientation(orientation),
  ]);
}

/** HEIC и AVIF: метаданные не пересобираем — обнуляем Exif-айтем на месте. */
function stripHeif(data: Buffer): Buffer {
  const ranges = exifRanges(data);
  if (ranges.length === 0) return data;
  const out = Buffer.from(data);
  for (const { start, length, lengthAt, lengthSize } of ranges) {
    const block = heifExifBlock(data.subarray(start, start + length));
    const keep = Math.min(block.length, length);
    block.copy(out, start, 0, keep);
    out.fill(0, start + keep, start + length);
    // Длину extent уменьшаем до самой метки: иначе читатель видит 2 КБ «Exif»
    if (keep !== length) out.writeUIntBE(keep, lengthAt, lengthSize);
  }
  return out;
}

/* ---------- остальные форматы: пересобираем через sharp ---------- */

const RESTRIP = new Set(['tiff', 'gif']);

async function restrip(data: Buffer, format: string): Promise<Buffer> {
  if (!RESTRIP.has(format)) throw new ApiError(415, 'meta_unsupported', 'Оригинал не разобрать');
  try {
    const image = sharp(data, { animated: format === 'gif' });
    const out = format === 'heif' ? image.heif({ compression: 'hevc' }) : image.toFormat(format as never);
    return await out.toBuffer();
  } catch {
    throw new ApiError(
      415,
      'meta_unsupported',
      'Этот формат пока не отдаём без метаданных: скачайте кадр в JPEG',
    );
  }
}

/** Оригинал без EXIF и XMP — для скачивания. Формат на выходе тот же. */
export async function stripMeta(data: Buffer, format: string): Promise<Buffer> {
  if (format === 'jpeg') return stripJpeg(data);
  if (format === 'png') return stripPng(data);
  if (format === 'webp') return stripWebp(data);
  if (format === 'heif' || format === 'avif') return stripHeif(data);
  return restrip(data, format);
}
