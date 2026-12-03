import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { open, seal } from '../src/core.ts';
import { connectDisk, listDisks } from '../src/db/disks.ts';
import { makeHarness, signIn, type Harness } from './helpers.ts';

describe('границы запросов', () => {
  let h: Harness;
  before(async () => {
    h = await makeHarness();
  });
  after(async () => {
    await h.close();
  });

  it('здоровье отвечает', async () => {
    const response = await h.app.inject({ method: 'GET', url: '/api/health' });
    assert.equal(response.statusCode, 200);
    assert.equal(response.json<{ ok: boolean }>().ok, true);
  });

  it('запрос с чужого сайта не меняет данные', async () => {
    const response = await h.app.inject({
      method: 'POST',
      url: '/api/auth/code',
      headers: { origin: 'https://evil.example' },
      payload: { channel: 'email', target: 'anna@example.com' },
    });
    assert.equal(response.statusCode, 403);
    assert.equal(response.json<{ error: string }>().error, 'origin_rejected');
  });

  it('свой Origin пропускается', async () => {
    const response = await h.app.inject({
      method: 'POST',
      url: '/api/events',
      headers: { origin: 'http://localhost:3000' },
      payload: { title: 'Мероприятие', lat: 55.75, lon: 37.61, startsAt: Date.now() },
    });
    assert.equal(response.statusCode, 401);
  });

  it('тело не по схеме — 400', async () => {
    const response = await h.app.inject({
      method: 'POST',
      url: '/api/auth/code',
      payload: { channel: 'telegram', target: 'anna@example.com' },
    });
    assert.equal(response.statusCode, 400);
    assert.equal(response.json<{ error: string }>().error, 'bad_request');
  });
});

describe('диски', () => {
  let h: Harness;
  before(async () => {
    h = await makeHarness();
  });
  after(async () => {
    await h.close();
  });

  it('три диска, ни один не подключён', async () => {
    const { cookie } = await signIn(h);
    const response = await h.app.inject({ method: 'GET', url: '/api/disks', headers: { cookie } });
    assert.equal(response.statusCode, 200);
    const disks = response.json<{ disks: { provider: string; connected: boolean; limitGb: number }[] }>().disks;
    assert.deepEqual(disks.map((disk) => disk.provider), ['yandex', 'google', 'mailru']);
    assert.ok(disks.every((disk) => !disk.connected));
    assert.ok(disks.every((disk) => disk.limitGb === 100));
  });

  it('без ключей провайдера подключение не начинается', async () => {
    const { cookie } = await signIn(h, 'boris@example.com');
    const response = await h.app.inject({
      method: 'POST',
      url: '/api/disks/yandex/connect',
      headers: { cookie },
    });
    assert.equal(response.statusCode, 503);
    assert.equal(response.json<{ error: string }>().error, 'provider_not_configured');
  });

  it('лимит без подключения не ставится', async () => {
    const { cookie } = await signIn(h, 'vera@example.com');
    const response = await h.app.inject({
      method: 'PATCH',
      url: '/api/disks/google',
      headers: { cookie },
      payload: { limitGb: 150 },
    });
    assert.equal(response.statusCode, 404);
  });

  it('токен диска лежит в базе запечатанным', async () => {
    const { cookie, user } = await signIn(h, 'gleb@example.com');
    connectDisk(h.db, {
      userId: user.id,
      provider: 'mailru',
      account: 'gleb@example.com',
      refreshToken: seal(h.cfg.tokenKey, 'refresh-secret-42'),
    });
    const row = listDisks(h.db, user.id).find((disk) => disk.provider === 'mailru');
    assert.ok(row);
    assert.notEqual(row.refresh_token, 'refresh-secret-42');
    assert.ok(!String(row.refresh_token).includes('refresh-secret-42'));
    assert.equal(open(h.cfg.tokenKey, String(row.refresh_token)), 'refresh-secret-42');

    const list = await h.app.inject({ method: 'GET', url: '/api/disks', headers: { cookie } });
    const disk = list.json<{ disks: { provider: string; connected: boolean; account: string | null }[] }>()
      .disks.find((item) => item.provider === 'mailru');
    assert.equal(disk?.connected, true);
    assert.equal(disk?.account, 'gleb@example.com');
    assert.ok(!list.body.includes('refresh-secret-42'), 'токен не должен утекать в ответ');

    const off = await h.app.inject({
      method: 'DELETE',
      url: '/api/disks/mailru',
      headers: { cookie },
    });
    assert.equal(off.statusCode, 204);
    assert.equal(listDisks(h.db, user.id).length, 0);
  });

  it('обратный адрес с битым состоянием уводит на экран с ошибкой', async () => {
    const response = await h.app.inject({
      method: 'GET',
      url: '/api/disks/callback/yandex?code=abc&state=подделка',
    });
    assert.equal(response.statusCode, 302);
    assert.match(String(response.headers.location), /\/disk\/\?disk=error/);
  });
});
