import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { askCode, cookieFrom, makeHarness, signIn, type Harness } from './helpers.ts';

describe('вход по коду', () => {
  let h: Harness;
  before(async () => {
    h = await makeHarness();
  });
  after(async () => {
    await h.close();
  });

  it('код приходит, вход ставит куку', async () => {
    const code = await askCode(h);
    assert.match(code, /^\d{6}$/);

    const response = await h.app.inject({
      method: 'POST',
      url: '/api/auth/session',
      payload: { target: 'anna@example.com', code },
    });
    assert.equal(response.statusCode, 200);
    const cookie = cookieFrom(response);
    assert.match(cookie, /^ep_session=/);
    const rawCookies = response.headers['set-cookie'];
    const setCookie = String(Array.isArray(rawCookies) ? rawCookies[0] : rawCookies);
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=Lax/i);

    const me = await h.app.inject({ method: 'GET', url: '/api/auth/me', headers: { cookie } });
    assert.equal(me.statusCode, 200);
    assert.equal(me.json<{ user: { name: string } }>().user.name, 'Anna');
  });

  it('неверный код не пускает', async () => {
    await askCode(h, 'boris@example.com');
    const response = await h.app.inject({
      method: 'POST',
      url: '/api/auth/session',
      payload: { target: 'boris@example.com', code: '000000' },
    });
    assert.equal(response.statusCode, 401);
    assert.equal(response.json<{ error: string }>().error, 'code_invalid');
  });

  it('пять промахов закрывают код', async () => {
    const target = 'vera@example.com';
    const code = await askCode(h, target);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await h.app.inject({
        method: 'POST',
        url: '/api/auth/session',
        payload: { target, code: '999999' },
      });
      assert.equal(response.statusCode, 401);
    }
    const correct = await h.app.inject({
      method: 'POST',
      url: '/api/auth/session',
      payload: { target, code },
    });
    assert.equal(correct.statusCode, 429);
    assert.equal(correct.json<{ error: string }>().error, 'code_attempts');
  });

  it('второй код в ту же минуту — отказ с retry-after', async () => {
    const slow = await makeHarness({ codeCooldownMs: 60_000, codePerHour: 100, codePerIpPerHour: 100 });
    try {
      assert.match(await askCode(slow, 'gleb@example.com'), /^\d{6}$/);
      const again = await slow.app.inject({
        method: 'POST',
        url: '/api/auth/code',
        payload: { channel: 'email', target: 'gleb@example.com' },
      });
      assert.equal(again.statusCode, 429);
      assert.equal(again.json<{ error: string }>().error, 'code_too_soon');
      assert.ok(Number(again.headers['retry-after']) > 0);
    } finally {
      await slow.close();
    }
  });

  it('плохой адрес не принимается', async () => {
    const response = await h.app.inject({
      method: 'POST',
      url: '/api/auth/code',
      payload: { channel: 'email', target: 'не-почта' },
    });
    assert.equal(response.statusCode, 400);
    assert.equal(response.json<{ error: string }>().error, 'bad_target');
  });

  it('выход гасит куку и сессию', async () => {
    const { cookie } = await signIn(h, 'dina@example.com');
    const out = await h.app.inject({ method: 'DELETE', url: '/api/auth/session', headers: { cookie } });
    assert.equal(out.statusCode, 204);
    const me = await h.app.inject({ method: 'GET', url: '/api/auth/me', headers: { cookie } });
    assert.equal(me.statusCode, 401);
  });

  it('код в СМС считается по номеру, а не по строке', async () => {
    const response = await h.app.inject({
      method: 'POST',
      url: '/api/auth/code',
      payload: { channel: 'sms', target: '8 (916) 123-45-67' },
    });
    assert.equal(response.statusCode, 202);
    const code = response.json<{ devCode: string }>().devCode;
    const session = await h.app.inject({
      method: 'POST',
      url: '/api/auth/session',
      payload: { target: '+79161234567', code },
    });
    assert.equal(session.statusCode, 200);
    assert.equal(session.json<{ user: { phone: string } }>().user.phone, '+79161234567');
  });
});
