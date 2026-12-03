import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { eventBySlug, type EventRow } from '../src/db/events.ts';
import { createEvent, makeHarness, signIn, type Harness } from './helpers.ts';

const countAddresses = (db: Harness['db'], slug: string): number => {
  const row = eventBySlug(db, slug) as EventRow | null;
  return (db.prepare('select count(*) as n from event_slugs where event_id = ?').get(row!.id) as { n: number }).n;
};

type EventJson = {
  slug: string;
  url: string;
  title: string;
  photos: number;
  coverUrl: string | null;
};

describe('мероприятия', () => {
  let h: Harness;
  let cookie: string;
  before(async () => {
    h = await makeHarness();
    cookie = (await signIn(h)).cookie;
  });
  after(async () => {
    await h.close();
  });

  it('без входа мероприятие не создаётся', async () => {
    const response = await h.app.inject({
      method: 'POST',
      url: '/api/events',
      payload: { title: 'Мероприятие', lat: 55.75, lon: 37.61, startsAt: Date.now() },
    });
    assert.equal(response.statusCode, 401);
    assert.equal(response.json<{ error: string }>().error, 'auth_required');
  });

  it('мероприятие создаётся со ссылкой и адресом', async () => {
    const event = await createEvent(h, cookie, { title: 'Свадьба Ани' });
    /* адрес собирается из названия кириллицей и короткого хвоста */
    assert.match(event.slug, /^свадьба-ани-[а-я0-9]{4}$/);
    const response = await h.app.inject({ method: 'GET', url: `/api/events/${event.slug}` });
    assert.equal(response.statusCode, 200);
    const body = response.json<{ event: EventJson; photos: unknown[]; isOwner: boolean }>();
    assert.equal(body.event.title, 'Свадьба Ани');
    assert.equal(body.event.url, `/e/${event.slug}/`);
    assert.equal(body.event.photos, 0);
    assert.equal(body.isOwner, false);
  });

  it('переименование даёт новый адрес, старый работает как алиас', async () => {
    const event = await createEvent(h, cookie, { title: 'Свадьба Ани' });
    const old = event.slug;
    const renamed = await h.app.inject({
      method: 'PATCH',
      url: `/api/events/${old}`,
      headers: { cookie },
      payload: { title: 'Движуха на Пате' },
    });
    assert.equal(renamed.statusCode, 200);
    const fresh = renamed.json<{ event: EventJson }>().event.slug;
    assert.notEqual(fresh, old);
    assert.match(fresh, /^движуха-на-пате-[а-я0-9]{4}$/);

    const byOld = await h.app.inject({ method: 'GET', url: `/api/events/${old}` });
    assert.equal(byOld.statusCode, 200, 'старый адрес должен вести на мероприятие');
    assert.equal(byOld.json<{ event: EventJson }>().event.slug, fresh, 'отдаём текущий адрес');
  });

  it('адресов не больше пяти: шестое название адрес не меняет', async () => {
    const event = await createEvent(h, cookie, { title: 'Пять адресов' });
    assert.equal(countAddresses(h.db, event.slug), 1);
    for (let step = 1; step <= 5; step += 1) {
      await h.app.inject({
        method: 'PATCH',
        url: `/api/events/${event.slug}`,
        headers: { cookie },
        payload: { title: `Пять адресов ${step}` },
      });
    }
    const mine = await h.app.inject({ method: 'GET', url: '/api/events/mine', headers: { cookie } });
    const row = mine.json<{ events: EventJson[] }>().events.find((item) => item.title === 'Пять адресов 5')!;
    assert.equal(countAddresses(h.db, row.slug), 5);
    const last = row.slug;
    const sixth = await h.app.inject({
      method: 'PATCH',
      url: `/api/events/${last}`,
      headers: { cookie },
      payload: { title: 'Шестое название' },
    });
    assert.equal(sixth.statusCode, 200);
    assert.equal(sixth.json<{ event: EventJson }>().event.slug, last, 'адрес остался прежним');
  });

  it('открытое мероприятие видно на карте, закрытый — только по ссылке', async () => {
    const open = await createEvent(h, cookie, { title: 'Открытый', startsAt: Date.UTC(2026, 7, 1, 18) });
    const link = await createEvent(h, cookie, {
      title: 'По ссылке',
      visibility: 'link',
      startsAt: Date.UTC(2026, 7, 1, 19),
    });
    const list = await h.app.inject({
      method: 'GET',
      url: `/api/events?from=${Date.UTC(2026, 7, 1)}&to=${Date.UTC(2026, 7, 2)}`,
    });
    assert.equal(list.statusCode, 200);
    const slugs = list.json<{ events: EventJson[] }>().events.map((event) => event.slug);
    assert.ok(slugs.includes(open.slug));
    assert.ok(!slugs.includes(link.slug));

    const byLink = await h.app.inject({ method: 'GET', url: `/api/events/${link.slug}` });
    assert.equal(byLink.statusCode, 200);
  });

  it('чужое мероприятие не правится', async () => {
    const event = await createEvent(h, cookie, { title: 'Наш' });
    const other = (await signIn(h, 'viktor@example.com')).cookie;
    const response = await h.app.inject({
      method: 'PATCH',
      url: `/api/events/${event.slug}`,
      headers: { cookie: other },
      payload: { title: 'Забрали' },
    });
    assert.equal(response.statusCode, 403);
    assert.equal(response.json<{ error: string }>().error, 'not_owner');
  });

  it('владелец правит название и видимость', async () => {
    const event = await createEvent(h, cookie, { title: 'Было' });
    const response = await h.app.inject({
      method: 'PATCH',
      url: `/api/events/${event.slug}`,
      headers: { cookie },
      payload: { title: 'Стало', visibility: 'link' },
    });
    assert.equal(response.statusCode, 200);
    assert.equal(response.json<{ event: EventJson }>().event.title, 'Стало');
  });

  it('битый адрес — 404', async () => {
    const response = await h.app.inject({ method: 'GET', url: '/api/events/nosuchevent' });
    assert.equal(response.statusCode, 404);
    assert.equal(response.json<{ error: string }>().error, 'event_not_found');
  });

  it('мои мероприятия — только мои', async () => {
    const mine = await createEvent(h, cookie, { title: 'Мой' });
    const list = await h.app.inject({ method: 'GET', url: '/api/events/mine', headers: { cookie } });
    assert.equal(list.statusCode, 200);
    assert.ok(list.json<{ events: EventJson[] }>().events.some((event) => event.slug === mine.slug));
    const other = await h.app.inject({
      method: 'GET',
      url: '/api/events/mine',
      headers: { cookie: (await signIn(h, 'nina@example.com')).cookie },
    });
    assert.ok(!other.json<{ events: EventJson[] }>().events.some((event) => event.slug === mine.slug));
  });
});
