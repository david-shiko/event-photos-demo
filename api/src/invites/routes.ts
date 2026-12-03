import type { FastifyInstance } from 'fastify';
import type { Config } from '../config.ts';
import type { Db } from '../core.ts';
import { eventById, eventBySlug } from '../db/events.ts';
import {
  createInvite,
  dropInvite,
  inviteBySecret,
  invitePath,
  invitesOf,
  secretOf,
  touchInvite,
  type InviteRow,
} from '../db/invites.ts';
import { addressOwner } from '../db/links.ts';
import { createPass } from '../db/passes.ts';
import { PASS_COOKIE, PASS_PATH, cookieOptions, requireUser } from '../auth/session.ts';
import { ApiError } from '../http.ts';

/** Именное приглашение: список у владельца, вход по секрету у гостя. */
export function inviteRoutes(app: FastifyInstance, ctx: { db: Db; cfg: Config }): void {
  const ownerEvent = (slug: string, userId: string) => {
    const alias = addressOwner(ctx.db, slug);
    const event = eventBySlug(ctx.db, slug) ?? (alias ? eventById(ctx.db, alias.event_id) : null);
    if (!event) throw new ApiError(404, 'event_not_found');
    if (event.owner_id !== userId) throw new ApiError(403, 'not_owner');
    return event;
  };

  const json = (base: string, invite: InviteRow) => ({
    name: invite.name,
    secret: invite.secret,
    link: invitePath(base, invite),
    createdAt: invite.created_at,
    lastSeenAt: invite.last_seen_at,
    uploads: invite.uploads,
  });

  app.post(
    '/api/events/:slug/invites',
    {
      preHandler: requireUser(ctx.db),
      schema: {
        body: {
          type: 'object',
          required: ['name'],
          additionalProperties: false,
          properties: { name: { type: 'string', minLength: 1, maxLength: 40 } },
        },
      },
    },
    async (request, reply) => {
      const { slug } = request.params as { slug: string };
      const event = ownerEvent(slug, request.user!.id);
      const name = (request.body as { name: string }).name.trim();
      const invite = createInvite(ctx.db, event.id, name);
      return reply.code(201).send({ invite: json(event.base ?? event.slug, invite) });
    },
  );

  app.get('/api/events/:slug/invites', { preHandler: requireUser(ctx.db) }, async (request) => {
    const { slug } = request.params as { slug: string };
    const event = ownerEvent(slug, request.user!.id);
    return { invites: invitesOf(ctx.db, event.id).map((invite) => json(event.base ?? event.slug, invite)) };
  });

  app.delete('/api/events/:slug/invites/:secret', { preHandler: requireUser(ctx.db) }, async (request, reply) => {
    const { slug, secret } = request.params as { slug: string; secret: string };
    const event = ownerEvent(slug, request.user!.id);
    const invite = inviteBySecret(ctx.db, secret);
    if (!invite || invite.event_id !== event.id) throw new ApiError(404, 'invite_not_found');
    dropInvite(ctx.db, invite.id);
    return reply.code(204).send();
  });

  /** Вход по именной ссылке: секрет находит приглашение, гость получает свою куку. */
  app.get('/api/i/:base/:target', async (request, reply) => {
    const { target } = request.params as { base: string; target: string };
    const secret = secretOf(target);
    if (!secret) throw new ApiError(404, 'invite_not_found');
    const invite = inviteBySecret(ctx.db, secret);
    if (!invite) throw new ApiError(404, 'invite_not_found');
    const event = eventById(ctx.db, invite.event_id);
    if (!event) throw new ApiError(404, 'event_not_found');
    touchInvite(ctx.db, invite.id);
    const { token } = createPass(ctx.db, event.id, invite.name);
    reply.setCookie(
      PASS_COOKIE,
      token,
      cookieOptions(ctx.cfg, { path: PASS_PATH, maxAgeMs: 180 * 86_400_000 }),
    );
    return {
      invite: { name: invite.name },
      event: {
        id: event.id,
        slug: event.slug,
        title: event.title,
        place: event.place,
        startsAt: event.starts_at,
      },
    };
  });
}
