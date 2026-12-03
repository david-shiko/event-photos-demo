import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { after, before, describe, it } from 'node:test';
import {
  connectStubDisk,
  createEvent,
  createPass,
  diskHarness,
  heavyJpeg,
  jpeg,
  multipartFile,
  signIn,
  upload,
  type DiskHarness,
} from './helpers.ts';

type PhotoJson = {
  id: string;
  previewUrl: string;
  fileUrl: string;
  width: number;
  height: number;
  uploader: string;
  storage: string;
  format: string;
};

describe('загрузка кадров', () => {
  let d: DiskHarness;
  let h: DiskHarness['h'];
  let slug: string;
  before(async () => {
    d = await diskHarness();
    h = d.h;
    slug = d.event.slug;
  });
  after(async () => {
    await h.close();
  });

  it('без пропуска кадр не принимается', async () => {
    const result = await upload(h, slug, '', await jpeg(), 'кадр.jpg');
    assert.equal(result.statusCode, 401);
    assert.equal(result.body.error, 'pass_required');
  });

  it('пропуск с именем и загрузка кладут кадр и превью', async () => {
    const pass = await createPass(h, slug, 'Марина');
    assert.equal(pass.name, 'Марина');

    const photo = await jpeg(64, 48);
    const result = await upload(h, slug, pass.cookie, photo, 'кадр.jpg');
    assert.equal(result.statusCode, 201);
    const saved = result.body.photo as PhotoJson;
    assert.equal(saved.width, 64);
    assert.equal(saved.height, 48);
    assert.equal(saved.uploader, 'Марина');
    assert.equal(saved.storage, 'disk');
    assert.match(saved.fileUrl, /\/file$/);

    const preview = await h.app.inject({
      method: 'GET',
      url: `/api/events/${slug}/photos/${saved.id}/preview`,
    });
    assert.equal(preview.statusCode, 200);
    assert.match(String(preview.headers['content-type']), /image\/webp/);
    assert.equal(preview.rawPayload.subarray(0, 4).toString('ascii'), 'RIFF');

    const event = await h.app.inject({ method: 'GET', url: `/api/events/${slug}` });
    const body = event.json<{ event: { photos: number; coverUrl: string | null }; photos: PhotoJson[] }>();
    assert.equal(body.event.photos, 1);
    assert.equal(body.event.coverUrl, saved.previewUrl);
    assert.equal(body.photos.length, 1);
  });

  it('HEIC с телефона принимается: превью есть, оригинал цел', async () => {
    const pass = await createPass(h, slug, 'Гость');
    const heic = await readFile(new URL('./fixtures/sample.heic', import.meta.url));

    const result = await upload(h, slug, pass.cookie, heic, 'IMG_0001.HEIC');
    assert.equal(result.statusCode, 201, JSON.stringify(result.body));
    const saved = result.body.photo as PhotoJson;
    assert.equal(saved.format, 'heif');
    assert.equal(saved.width, 1280);
    assert.equal(saved.height, 854);

    const preview = await h.app.inject({ method: 'GET', url: `/api/events/${slug}/photos/${saved.id}/preview` });
    assert.equal(preview.statusCode, 200);
    assert.match(String(preview.headers['content-type']), /image\/webp/);
    assert.ok(preview.rawPayload.length > 10_000, 'превью из HEIC пустое');

    const file = await h.app.inject({ method: 'GET', url: `/api/events/${slug}/photos/${saved.id}/file` });
    assert.equal(file.statusCode, 200);
    assert.deepEqual(file.rawPayload, heic, 'оригинал HEIC испорчен');
  });

  it('скачивание AVIF: Exif-айтем вырезан, кадр тот же', async () => {
    const pass = await createPass(h, slug, 'Гость');
    const avif = await readFile(new URL('./fixtures/exif-gps.avif', import.meta.url));
    const result = await upload(h, slug, pass.cookie, avif, 'кадр.avif');
    assert.equal(result.statusCode, 201, JSON.stringify(result.body));
    const saved = result.body.photo as PhotoJson;

    const file = await h.app.inject({ method: 'GET', url: `/api/events/${slug}/photos/${saved.id}/file` });
    assert.equal(file.statusCode, 200);
    assert.ok(!file.rawPayload.includes(Buffer.from('2588', 'hex')), 'GPS-IFD уехал в скачивание');
    assert.equal(file.rawPayload.length, avif.length);
    const meta = await sharp(file.rawPayload).metadata();
    assert.equal(meta.width, 640);
    assert.equal(meta.height, 480);
  });

  it('скачанный кадр выходит без EXIF', async () => {
    const pass = await createPass(h, slug, 'Гость');
    const dirty = await sharp({ create: { width: 20, height: 20, channels: 3, background: '#c8783c' } })
      .withMetadata({ exif: { IFD0: { Make: 'TestPhone' } } })
      .jpeg()
      .toBuffer();
    assert.ok(dirty.includes(Buffer.from('TestPhone')), 'в исходнике модель должна быть');

    const result = await upload(h, slug, pass.cookie, dirty, 'кадр.jpg');
    assert.equal(result.statusCode, 201);
    const saved = result.body.photo as PhotoJson;

    const file = await h.app.inject({ method: 'GET', url: `/api/events/${slug}/photos/${saved.id}/file` });
    assert.equal(file.statusCode, 200);
    assert.ok(!file.rawPayload.includes(Buffer.from('TestPhone')), 'модель телефона уехала в скачивание');
    assert.ok(!file.rawPayload.includes(Buffer.from('Exif')), 'EXIF уехал в скачивание');
    assert.equal((await sharp(file.rawPayload).metadata()).format, 'jpeg');
  });

  it('не фотография — отказ', async () => {
    const pass = await createPass(h, slug, 'Пётр');
    const form = multipartFile({ name: 'заметка.jpg', type: 'image/jpeg', data: Buffer.from('не картинка') });
    const response = await h.app.inject({
      method: 'POST',
      url: `/api/events/${slug}/photos`,
      headers: { cookie: pass.cookie, ...form.headers },
      payload: form.payload,
    });
    assert.equal(response.statusCode, 415);
    assert.equal(response.json<{ error: string }>().error, 'not_a_photo');
  });

  it('пропуск одного мероприятия не работает на другом', async () => {
    const cookie = (await signIn(h, 'olga@example.com')).cookie;
    const otherSlug = (await createEvent(h, cookie, { title: 'Другое мероприятие' })).slug;
    const pass = await createPass(h, slug, 'Чужой');
    const result = await upload(h, otherSlug, pass.cookie, await jpeg(), 'кадр.jpg');
    assert.equal(result.statusCode, 401);
  });

  it('счётчик людей видит владелец, гость — нет', async () => {
    const guests = await h.app.inject({ method: 'GET', url: `/api/events/${slug}/guests` });
    assert.equal(guests.statusCode, 401);

    const { cookie, user } = await signIn(h, 'owner@example.com');
    connectStubDisk(h, user.id);
    const ownSlug = (await createEvent(h, cookie, { title: 'С гостями', diskProvider: 'yandex' })).slug;
    const pass = await createPass(h, ownSlug, 'Аня');
    await upload(h, ownSlug, pass.cookie, await jpeg(), 'кадр.jpg');
    const list = await h.app.inject({
      method: 'GET',
      url: `/api/events/${ownSlug}/guests`,
      headers: { cookie },
    });
    assert.equal(list.statusCode, 200);
    const body = list.json<{ count: number; guests: { name: string; photos: number }[] }>();
    assert.equal(body.count, 1);
    assert.equal(body.guests[0]!.name, 'Аня');
    assert.equal(body.guests[0]!.photos, 1);
  });
});

describe('квоты', () => {
  it('квота мероприятия держит тяжёлый кадр', async () => {
    const d = await diskHarness('yandex', { eventQuotaBytes: 200_000 });
    const h = d.h;
    try {
      const slug = d.event.slug;
      const pass = await createPass(h, slug, 'Гость');
      const heavy = await heavyJpeg();
      assert.ok(heavy.length > 200_000, 'кадр должен быть тяжелее квоты');
      const result = await upload(h, slug, pass.cookie, heavy, 'тяжёлый.jpg');
      assert.equal(result.statusCode, 413);
      assert.equal(result.body.error, 'event_quota');
    } finally {
      await h.close();
    }
  });

  it('пропуск не отдаёт больше своего лимита кадров', async () => {
    const d = await diskHarness('yandex', { passMaxPhotos: 2 });
    const h = d.h;
    try {
      const slug = d.event.slug;
      const pass = await createPass(h, slug, 'Гость');
      const photo = await jpeg();
      assert.equal((await upload(h, slug, pass.cookie, photo)).statusCode, 201);
      assert.equal((await upload(h, slug, pass.cookie, photo)).statusCode, 201);
      const third = await upload(h, slug, pass.cookie, photo);
      assert.equal(third.statusCode, 429);
      assert.equal(third.body.error, 'pass_limit');
    } finally {
      await h.close();
    }
  });

  it('слишком большой файл режется до записи на диск', async () => {
    const d = await diskHarness('yandex', { uploadMaxBytes: 50_000 });
    const h = d.h;
    try {
      const slug = d.event.slug;
      const pass = await createPass(h, slug, 'Гость');
      const heavy = await heavyJpeg();
      const result = await upload(h, slug, pass.cookie, heavy, 'тяжёлый.jpg');
      assert.equal(result.statusCode, 413);
      assert.equal(result.body.error, 'file_too_large');
    } finally {
      await h.close();
    }
  });
});
