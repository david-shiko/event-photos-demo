import assert from 'node:assert/strict';
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { diskOf } from '../src/db/disks.ts';
import { insertPhoto } from '../src/db/photos.ts';
import {
  connectStubDisk,
  createEvent,
  createPass,
  diskHarness,
  jpeg,
  makeHarness,
  signIn,
  upload,
  type DiskHarness,
} from './helpers.ts';

type PhotoJson = { id: string; storage: string; fileUrl: string | null };

describe('диск мероприятия', () => {
  it('без диска кадры не принимаются', async () => {
    const h = await makeHarness();
    try {
      const { cookie } = await signIn(h);
      const slug = (await createEvent(h, cookie, { title: 'Без диска' })).slug;
      const pass = await createPass(h, slug, 'Гость');
      const result = await upload(h, slug, pass.cookie, await jpeg());
      assert.equal(result.statusCode, 409);
      assert.equal(result.body.error, 'disk_required');
    } finally {
      await h.close();
    }
  });

  it('мероприятие на неподключённом диске не создаётся', async () => {
    const h = await makeHarness();
    try {
      const { cookie } = await signIn(h);
      const response = await h.app.inject({
        method: 'POST',
        url: '/api/events',
        headers: { cookie },
        payload: {
          title: 'Мероприятие',
          lat: 55.75,
          lon: 37.61,
          startsAt: Date.now(),
          diskProvider: 'yandex',
        },
      });
      assert.equal(response.statusCode, 409);
      assert.equal(response.json<{ error: string }>().error, 'disk_not_connected');
    } finally {
      await h.close();
    }
  });
});

describe('Яндекс.Диск: оригинал уходит, у нас превью', () => {
  let d: DiskHarness;
  let h: DiskHarness['h'];
  let slug: string;
  let passCookie: string;
  let photo: Buffer;
  let saved: PhotoJson;
  let remote: string;

  before(async () => {
    d = await diskHarness('yandex');
    h = d.h;
    slug = d.event.slug;
    d.stub.files.clear();
    d.stub.folders.clear();
    d.stub.resetTokenCalls();
    passCookie = (await createPass(h, slug, 'Марина')).cookie;
    photo = await jpeg(96, 64);
    const result = await upload(h, slug, passCookie, photo, 'кадр.jpg');
    assert.equal(result.statusCode, 201, result.body?.message);
    saved = result.body.photo as PhotoJson;
    assert.equal(saved.storage, 'disk');
    remote = [...d.stub.files.keys()][0]!;
  });

  after(async () => {
    await h.close();
  });

  it('оригинал лежит на диске, локальной папки orig нет', async () => {
    assert.ok(remote, 'файл должен оказаться на диске');
    assert.equal(d.stub.tokenCalls, 1, 'доступ к диску берётся один раз и кешируется');
    assert.equal(d.stub.files.get(remote)!.equals(photo), true);
    await assert.rejects(
      readdir(path.join(h.cfg.dataDir, 'events', d.event.id, 'orig')),
      (error: NodeJS.ErrnoException) => error.code === 'ENOENT',
    );
    const preview = await stat(path.join(h.cfg.dataDir, 'events', d.event.id, 'previews', `${saved.id}.webp`));
    assert.ok(preview.size > 0);
  });

  it('скачивание идёт через API и отдаёт тот же файл', async () => {
    const response = await h.app.inject({
      method: 'GET',
      url: `/api/events/${slug}/photos/${saved.id}/file`,
    });
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.rawPayload, photo);
    assert.match(String(response.headers['content-type']), /image\/jpeg/);
  });

  it('лимит диска не даёт положить кадр сверх места', async () => {
    h.db
      .prepare('update disks set limit_gb = 0 where user_id = ? and provider = ?')
      .run(d.user.id, 'yandex');
    const full = await upload(h, slug, passCookie, await jpeg(), 'лишний.jpg');
    assert.equal(full.statusCode, 413);
    assert.equal(full.body.error, 'disk_full');
    h.db
      .prepare('update disks set limit_gb = 100 where user_id = ? and provider = ?')
      .run(d.user.id, 'yandex');
  });

  it('отключённый диск: превью видно, скачивания и загрузки нет', async () => {
    const off = await h.app.inject({
      method: 'DELETE',
      url: '/api/disks/yandex',
      headers: { cookie: d.cookie },
    });
    assert.equal(off.statusCode, 204);

    const download = await h.app.inject({
      method: 'GET',
      url: `/api/events/${slug}/photos/${saved.id}/file`,
    });
    assert.equal(download.statusCode, 409);
    assert.equal(download.json<{ error: string }>().error, 'disk_off');
    assert.match(download.json<{ message: string }>().message, /Фотограф отключил диск/);

    const preview = await h.app.inject({
      method: 'GET',
      url: `/api/events/${slug}/photos/${saved.id}/preview`,
    });
    assert.equal(preview.statusCode, 200);

    const rejected = await upload(h, slug, passCookie, await jpeg(), 'ещё.jpg');
    assert.equal(rejected.statusCode, 409);
    assert.equal(rejected.body.error, 'disk_off');
  });

  it('пропавший оригинал гасит карточку и превью', async () => {
    connectStubDisk(h, d.user.id, 'yandex');
    d.stub.files.delete(remote);

    const other = await signIn(h, 'other@example.com');
    const denied = await h.app.inject({
      method: 'POST',
      url: `/api/events/${slug}/storage/check`,
      headers: { cookie: other.cookie },
    });
    assert.equal(denied.statusCode, 403);

    const check = await h.app.inject({
      method: 'POST',
      url: `/api/events/${slug}/storage/check`,
      headers: { cookie: d.cookie },
    });
    assert.equal(check.statusCode, 200);
    assert.equal(check.json<{ missing: number }>().missing, 1);

    const event = await h.app.inject({ method: 'GET', url: `/api/events/${slug}` });
    const body = event.json<{ event: { photos: number }; photos: PhotoJson[] }>();
    assert.equal(body.event.photos, 0);
    assert.equal(body.photos.length, 0);

    const preview = await h.app.inject({
      method: 'GET',
      url: `/api/events/${slug}/photos/${saved.id}/preview`,
    });
    assert.equal(preview.statusCode, 404);

    const file = await h.app.inject({
      method: 'GET',
      url: `/api/events/${slug}/photos/${saved.id}/file`,
    });
    assert.equal(file.statusCode, 410);
    assert.equal(file.json<{ error: string }>().error, 'photo_gone');
  });
});

describe('Google Drive: та же механика, другой провайдер', () => {
  let d: DiskHarness;
  let h: DiskHarness['h'];

  before(async () => {
    d = await diskHarness('google');
    h = d.h;
    d.stub.files.clear();
  });

  after(async () => {
    await h.close();
  });

  it('кадр уезжает на диск и скачивается', async () => {
    const pass = await createPass(h, d.event.slug, 'Гость');
    const photo = await jpeg(80, 60);
    const result = await upload(h, d.event.slug, pass.cookie, photo, 'кадр.jpg');
    assert.equal(result.statusCode, 201, result.body?.message);
    const saved = result.body.photo as PhotoJson;
    assert.equal(saved.storage, 'disk');
    assert.equal(d.stub.files.size, 1);
    assert.equal([...d.stub.files.values()][0]!.equals(photo), true);

    const download = await h.app.inject({
      method: 'GET',
      url: `/api/events/${d.event.slug}/photos/${saved.id}/file`,
    });
    assert.equal(download.statusCode, 200);
    assert.deepEqual(download.rawPayload, photo);
  });
});

describe('старые кадры на нашем диске', () => {
  it('локальный оригинал отдаётся по-прежнему', async () => {
    const h = await makeHarness();
    try {
      const { cookie, user } = await signIn(h);
      const slug = (await createEvent(h, cookie, { title: 'Старый' })).slug;
      const event = h.db.prepare('select id from events where slug = ?').get(slug) as { id: string };
      const data = await jpeg(40, 30);
      const file = path.join(h.cfg.dataDir, 'events', event.id, 'orig', 'old.jpg');
      const { mkdir, writeFile } = await import('node:fs/promises');
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, data);
      const photo = insertPhoto(h.db, {
        id: 'old-photo',
        eventId: event.id,
        passId: null,
        userId: user.id,
        uploaderName: 'Фотограф',
        fileName: 'old.jpg',
        bytes: data.length,
        width: 40,
        height: 30,
        format: 'jpeg',
        originalPath: file,
        previewPath: file,
        storage: 'local',
        diskProvider: null,
        diskPath: null,
        authorName: null,
        authorUserId: null,
        takenAt: null,
        expiresAt: null,
      });
      assert.equal(photo.storage, 'local');
      const response = await h.app.inject({
        method: 'GET',
        url: `/api/events/${slug}/photos/old-photo/file`,
      });
      assert.equal(response.statusCode, 200);
      assert.deepEqual(response.rawPayload, data);
      assert.ok(diskOf(h.db, user.id, 'yandex') === null);
    } finally {
      await h.close();
    }
  });
});
