import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import {
  createPass,
  diskHarness,
  jpeg,
  signIn,
  upload,
  type DiskHarness,
} from './helpers.ts';

type PhotoJson = {
  id: string;
  author: string | null;
  signed: boolean;
  hidden: boolean;
};

type EventJson = { event: { photos: number; hiddenCount?: number }; photos: PhotoJson[] };

describe('подпись автора при загрузке', () => {
  let d: DiskHarness;
  let h: DiskHarness['h'];

  before(async () => {
    d = await diskHarness();
    h = d.h;
  });

  after(async () => {
    await h.close();
  });

  it('аноним подписать кадр не может', async () => {
    const pass = await createPass(h, d.event.slug, 'Гость');
    const result = await upload(h, d.event.slug, pass.cookie, await jpeg(), 'кадр.jpg', { signed: '1' });
    assert.equal(result.statusCode, 401);
    assert.equal(result.body.error, 'sign_in_required');
  });

  it('подпись берёт имя из аккаунта', async () => {
    const result = await upload(h, d.event.slug, d.cookie, await jpeg(), 'кадр.jpg', { signed: '1' });
    assert.equal(result.statusCode, 201, result.body?.message);
    const photo = result.body.photo as PhotoJson;
    assert.equal(photo.signed, true);
    assert.equal(photo.author, d.user.name);
  });

  it('без галочки кадр анонимный', async () => {
    const pass = await createPass(h, d.event.slug, 'Марина');
    const result = await upload(h, d.event.slug, pass.cookie, await jpeg(), 'кадр.jpg');
    assert.equal(result.statusCode, 201);
    const photo = result.body.photo as PhotoJson;
    assert.equal(photo.signed, false);
    assert.equal(photo.author, null);
  });
});

describe('скрытие кадра организатором', () => {
  let d: DiskHarness;
  let h: DiskHarness['h'];
  let passCookie: string;
  let photoId: string;

  before(async () => {
    d = await diskHarness();
    h = d.h;
    passCookie = (await createPass(h, d.event.slug, 'Игорь')).cookie;
    const result = await upload(h, d.event.slug, passCookie, await jpeg(), 'кадр.jpg');
    assert.equal(result.statusCode, 201);
    photoId = (result.body.photo as PhotoJson).id;
  });

  after(async () => {
    await h.close();
  });

  it('гость скрытый кадр не видит ни в галерее, ни по ссылке', async () => {
    const hide = await h.app.inject({
      method: 'PATCH',
      url: `/api/events/${d.event.slug}/photos/${photoId}`,
      headers: { cookie: d.cookie },
      payload: { hidden: true },
    });
    assert.equal(hide.statusCode, 200);
    assert.equal(hide.json<{ photo: PhotoJson }>().photo.hidden, true);

    const guest = await h.app.inject({ method: 'GET', url: `/api/events/${d.event.slug}` });
    const body = guest.json<EventJson>();
    assert.equal(body.event.photos, 0);
    assert.equal(body.photos.length, 0);
    assert.equal(body.event.hiddenCount, undefined, 'гостю счётчик скрытых не показываем');

    for (const tail of ['preview', 'file']) {
      const response = await h.app.inject({
        method: 'GET',
        url: `/api/events/${d.event.slug}/photos/${photoId}/${tail}`,
      });
      assert.equal(response.statusCode, 404, tail);
    }
  });

  it('владелец видит скрытые и счётчик', async () => {
    const event = await h.app.inject({
      method: 'GET',
      url: `/api/events/${d.event.slug}`,
      headers: { cookie: d.cookie },
    });
    const body = event.json<EventJson>();
    assert.equal(body.event.photos, 0);
    assert.equal(body.event.hiddenCount, 1);
    assert.equal(body.photos.length, 0);

    const hidden = await h.app.inject({
      method: 'GET',
      url: `/api/events/${d.event.slug}/hidden`,
      headers: { cookie: d.cookie },
    });
    assert.equal(hidden.statusCode, 200);
    const list = hidden.json<{ photos: PhotoJson[] }>();
    assert.equal(list.photos.length, 1);
    assert.equal(list.photos[0]!.id, photoId);
  });

  it('чужой скрывать не может', async () => {
    const other = await signIn(h, 'other@example.com');
    const response = await h.app.inject({
      method: 'PATCH',
      url: `/api/events/${d.event.slug}/photos/${photoId}`,
      headers: { cookie: other.cookie },
      payload: { hidden: true },
    });
    assert.equal(response.statusCode, 403);
  });

  it('возврат показывает кадр гостю снова', async () => {
    const back = await h.app.inject({
      method: 'PATCH',
      url: `/api/events/${d.event.slug}/photos/${photoId}`,
      headers: { cookie: d.cookie },
      payload: { hidden: false },
    });
    assert.equal(back.statusCode, 200);
    assert.equal(back.json<{ photo: PhotoJson }>().photo.hidden, false);

    const guest = await h.app.inject({ method: 'GET', url: `/api/events/${d.event.slug}` });
    const body = guest.json<EventJson>();
    assert.equal(body.event.photos, 1);
    assert.equal(body.photos.length, 1);

    const preview = await h.app.inject({
      method: 'GET',
      url: `/api/events/${d.event.slug}/photos/${photoId}/preview`,
    });
    assert.equal(preview.statusCode, 200);
  });
});
