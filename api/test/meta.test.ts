import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'node:test';
import sharp from 'sharp';
import { exifOrientation, heifOrientation, stripMeta } from '../src/disks/meta.ts';

const base = () =>
  sharp({ create: { width: 12, height: 10, channels: 3, background: { r: 200, g: 120, b: 60 } } });

/** APP1 ровно того вида, в каком телефон пишет метаданные. */
const app1 = (payload: Buffer) => {
  const head = Buffer.from([0xff, 0xe1, 0, 0]);
  head.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([head, payload]);
};

/** Кадр, в котором «телефон» записал координаты съёмки. */
const withGps = (jpg: Buffer) =>
  Buffer.concat([
    jpg.subarray(0, 2),
    app1(Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), Buffer.from('GPSLatitude 55.75', 'latin1')])),
    jpg.subarray(2),
  ]);

/** Первый APP1 с EXIF в готовом JPEG. */
const exifOf = (jpg: Buffer): Buffer | null => {
  let i = 2;
  while (i + 4 < jpg.length && jpg[i] === 0xff) {
    const marker = jpg[i + 1]!;
    if (marker === 0xda || marker === 0xd9) return null;
    const len = jpg.readUInt16BE(i + 2);
    if (marker === 0xe1 && jpg.subarray(i + 4, i + 10).toString('latin1') === 'Exif\0\0') {
      return jpg.subarray(i + 4, i + 2 + len);
    }
    i += 2 + len;
  }
  return null;
};

describe('метаданные при скачивании', () => {
  it('геометка и модель телефона не уезжают в файл', async () => {
    const photo = await base().jpeg({ quality: 90 }).toBuffer();
    const dirty = withGps(photo);
    assert.ok(dirty.includes(Buffer.from('GPSLatitude')), 'в исходнике метка должна быть');

    const clean = await stripMeta(dirty, 'jpeg');
    assert.ok(!clean.includes(Buffer.from('GPSLatitude')), 'координаты остались в кадре');
    assert.equal(exifOf(clean), null, 'EXIF остался в кадре');
    const meta = await sharp(clean).metadata();
    assert.equal(meta.width, 12);
    assert.equal(meta.height, 10);
  });

  it('поворот кадра переживает вырезку EXIF', async () => {
    const turned = await base().withMetadata({ orientation: 6 }).jpeg().toBuffer();
    const clean = await stripMeta(turned, 'jpeg');
    const exif = exifOf(clean);
    assert.ok(exif, 'без EXIF кадр ляжет набок');
    assert.equal(exifOrientation(exif), 6);
    assert.ok(!clean.includes(Buffer.from('Orientation\0')), 'в EXIF остались лишние теги');
  });

  it('чистый JPEG не меняется ни на байт', async () => {
    const photo = await base().jpeg({ quality: 90 }).toBuffer();
    assert.deepEqual(await stripMeta(photo, 'jpeg'), photo);
  });

  it('PNG теряет чанк eXIf', async () => {
    const dirty = await base().withMetadata({ exif: { IFD0: { Make: 'TestPhone' } } }).png().toBuffer();
    assert.ok(dirty.includes(Buffer.from('eXIf')), 'в исходнике чанк должен быть');
    const clean = await stripMeta(dirty, 'png');
    assert.ok(!clean.includes(Buffer.from('eXIf')));
    assert.ok(!clean.includes(Buffer.from('TestPhone')));
    assert.equal((await sharp(clean).metadata()).format, 'png');
  });

  it('WebP теряет чанк EXIF и держит свою длину', async () => {
    const dirty = await base().withMetadata({ exif: { IFD0: { Make: 'TestPhone' } } }).webp().toBuffer();
    assert.ok(dirty.includes(Buffer.from('EXIF')), 'в исходнике чанк должен быть');
    const clean = await stripMeta(dirty, 'webp');
    assert.ok(!clean.includes(Buffer.from('EXIF')));
    assert.ok(!clean.includes(Buffer.from('TestPhone')));
    assert.equal(clean.readUInt32LE(4), clean.length - 8, 'длина RIFF не сходится');
    assert.equal((await sharp(clean).metadata()).format, 'webp');
  });
});

/* ---------- HEIC: контейнер собираем сами ---------- */

const box = (type: string, payload: Buffer) => {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(payload.length + 8, 0);
  head.write(type, 4, 'latin1');
  return Buffer.concat([head, payload]);
};
const u16 = (n: number) => {
  const b = Buffer.alloc(2);
  b.writeUInt16BE(n, 0);
  return b;
};
const u32 = (n: number) => {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n, 0);
  return b;
};
const full = (version: number, payload: Buffer) =>
  Buffer.concat([Buffer.from([version, 0, 0, 0]), payload]);

/** TIFF с поворотом и строкой, которую нельзя отдавать. */
const tiffWithText = (orientation: number, text: string): Buffer => {
  const valueAt = 8 + 2 + 24 + 4;
  const tiff = Buffer.alloc(valueAt + text.length + 1);
  tiff.write('II', 0, 'latin1');
  tiff.writeUInt16LE(0x2a, 2);
  tiff.writeUInt32LE(8, 4);
  tiff.writeUInt16LE(2, 8);
  tiff.writeUInt16LE(0x0112, 10);
  tiff.writeUInt16LE(3, 12);
  tiff.writeUInt32LE(1, 14);
  tiff.writeUInt16LE(orientation, 18);
  tiff.writeUInt16LE(0x010e, 22);
  tiff.writeUInt16LE(2, 24);
  tiff.writeUInt32LE(text.length + 1, 26);
  tiff.writeUInt32LE(valueAt, 30);
  tiff.writeUInt32LE(0, 34);
  tiff.write(text + '\0', valueAt, 'latin1');
  return tiff;
};

/** HEIC-подобный файл: два item, у Exif — GPS внутри TIFF. */
const syntheticHeic = (orientation = 6): Buffer => {
  const pixels = Buffer.alloc(64, 0x11);
  const exif = Buffer.concat([
    u32(6),
    Buffer.from('Exif\0\0', 'latin1'),
    tiffWithText(orientation, 'GPS 55.7558 37.6173'),
  ]);

  const metaOf = (dataAt: number, exifAt: number) => {
    const hdlr = box('hdlr', full(0, Buffer.concat([u32(0), Buffer.from('pict', 'latin1'), Buffer.alloc(13)])));
    const pitm = box('pitm', full(0, u16(1)));
    const infe = (id: number, type: string) =>
      box('infe', full(2, Buffer.concat([u16(id), u16(0), Buffer.from(type, 'latin1'), Buffer.from([0])])));
    const iinf = box('iinf', full(0, Buffer.concat([u16(2), infe(1, 'hvc1'), infe(2, 'Exif')])));
    const entry = (id: number, start: number, length: number) =>
      Buffer.concat([u16(id), u16(0), u16(0), u16(1), u32(start), u32(length)]);
    const iloc = box('iloc', full(1, Buffer.concat([Buffer.from([0x44, 0x00]), u16(2), entry(1, dataAt, pixels.length), entry(2, exifAt, exif.length)])));
    return full(0, Buffer.concat([hdlr, pitm, iloc, iinf]));
  };

  // Длины от смещений не зависят: считаем один раз с нулями, потом подставляем настоящие.
  const head = box('ftyp', Buffer.concat([Buffer.from('heic', 'latin1'), u32(0), Buffer.from('mif1heic', 'latin1')]));
  const blank = metaOf(0, 0);
  const dataAt = head.length + blank.length + 16;
  const exifAt = dataAt + pixels.length;
  return Buffer.concat([head, box('meta', metaOf(dataAt, exifAt)), box('mdat', Buffer.concat([pixels, exif]))]);
};

describe('метаданные в HEIC и AVIF', () => {
  it('Exif-айтем HEIC теряет текст и сохраняет поворот', async () => {
    const heic = syntheticHeic(6);
    assert.ok(heic.includes(Buffer.from('GPS 55.7558')), 'в исходнике метка должна быть');
    assert.equal(heifOrientation(heic), 6, 'поворот исходника');

    const clean = await stripMeta(heic, 'heif');
    assert.ok(!clean.includes(Buffer.from('GPS 55.7558')), 'координаты остались в HEIC');
    assert.equal(heifOrientation(clean), 6, 'поворот кадра потерялся');
    assert.equal(clean.length, heic.length, 'длина файла изменилась');
    assert.deepEqual(await stripMeta(clean, 'heif'), clean, 'вторая вырезка что-то меняет');
  });

  it('AVIF из heif-enc: Exif вырезан, кадр читается', async () => {
    const avif = await readFile(new URL('./fixtures/exif-gps.avif', import.meta.url));
    assert.ok(avif.includes(Buffer.from('2588', 'hex')), 'в исходнике нет GPS-IFD');
    const clean = await stripMeta(avif, 'heif');
    assert.ok(!clean.includes(Buffer.from('2588', 'hex')), 'GPS-IFD остался в AVIF');
    assert.equal(clean.length, avif.length);
    const meta = await sharp(clean).metadata();
    assert.equal(meta.format, 'heif');
    assert.equal(meta.width, 640);
    assert.equal(meta.height, 480);
  });

  it('HEIC без Exif возвращается байт в байт', async () => {
    const heic = await readFile(new URL('./fixtures/sample.heic', import.meta.url));
    assert.deepEqual(await stripMeta(heic, 'heif'), heic);
  });
});
