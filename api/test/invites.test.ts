import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createEvent, makeHarness, signIn, type Harness } from './helpers.ts';

type InviteJson = { name: string; secret: string; link: string; uploads: number };

describe('именные приглашения', () => {
  let h: Harness;
  let cookie: string;
  let slug: string;

  before(async () => {
    h = await makeHarness();
    const owner = await signIn(h);
    cookie = owner.cookie;
    slug = (await createEvent(h, cookie, { title: 'Джаз в Соли' })).slug;
  });
  after(async () => {
    await h.close();
  });

  const make = async (name: string) => {
    const response = await h.app.inject({
      method: 'POST',
      url: `/api/events/${slug}/invites`,
      headers: { cookie },
      payload: { name },
    });
    assert.equal(response.statusCode, 201, JSON.stringify(response.body));
    return response.json<{ invite: InviteJson }>().invite;
  };

  it('приглашение: секрет из шести русских знаков и ссылка с именами', async () => {
    const invite = await make('Марина Котова');
    assert.match(invite.secret, /^[а-я0-9]{6}$/, 'секрет — шесть русских знаков');
    assert.match(invite.link, /^\/i\/джаз-в-соли\/марина-котова-[а-я0-9]{6}$/);
    assert.ok(invite.link.endsWith(invite.secret));
  });

  it('два приглашения не получают одинаковый секрет', async () => {
    const a = await make('Марина Котова');
    const b = await make('Марина Котова');
    assert.notEqual(a.secret, b.secret);
  });

  it('вход по ссылке: имя и кука гостя', async () => {
    const invite = await make('Игорь Петров');
    const open = await h.app.inject({ method: 'GET', url: `/api/i/${invite.link.split('/')[2]}/${invite.link.split('/')[3]}` });
    assert.equal(open.statusCode, 200, JSON.stringify(open.body));
    const body = open.json<{ invite: { name: string }; event: { slug: string; title: string } }>();
    assert.equal(body.invite.name, 'Игорь Петров');
    assert.equal(body.event.slug, slug);
    assert.equal(body.event.title, 'Джаз в Соли');
    assert.ok(String(open.headers['set-cookie']).includes('ep_pass='), 'гость получает куку пропуска');
  });

  it('без секрета ссылка не открывается', async () => {
    const invite = await make('Оля Ким');
    const [, , base, target = ''] = invite.link.split('/');
    const nameOnly = target.split('-').slice(0, -1).join('-');
    const cut = await h.app.inject({ method: 'GET', url: `/api/i/${base}/${nameOnly}` });
    assert.equal(cut.statusCode, 404, 'имя без секрета ничего не открывает');
    const noSecret = await h.app.inject({ method: 'GET', url: `/api/i/${base}` });
    assert.equal(noSecret.statusCode, 404);
  });

  it('список видит только владелец', async () => {
    const invite = await make('Анна Смирнова');
    const list = await h.app.inject({ method: 'GET', url: `/api/events/${slug}/invites`, headers: { cookie } });
    assert.equal(list.statusCode, 200);
    assert.ok(list.json<{ invites: InviteJson[] }>().invites.some((row) => row.secret === invite.secret));

    const stranger = (await signIn(h, 'stranger@example.com')).cookie;
    const denied = await h.app.inject({ method: 'GET', url: `/api/events/${slug}/invites`, headers: { cookie: stranger } });
    assert.equal(denied.statusCode, 403);
  });

  it('отзыв: секрет перестаёт открываться', async () => {
    const invite = await make('Пётр Ильин');
    const drop = await h.app.inject({
      method: 'DELETE',
      url: `/api/events/${slug}/invites/${invite.secret}`,
      headers: { cookie },
    });
    assert.equal(drop.statusCode, 204);
    const [, , base, target] = invite.link.split('/');
    const open = await h.app.inject({ method: 'GET', url: `/api/i/${base}/${target}` });
    assert.equal(open.statusCode, 404);
  });
});
