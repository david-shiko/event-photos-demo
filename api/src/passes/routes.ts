import type { FastifyInstance } from 'fastify';
import type { Config } from '../config.ts';
import type { Db } from '../core.ts';
import { eventBySlug } from '../db/events.ts';
import { createPass, guestCount, listGuests, passByToken, renamePass } from '../db/passes.ts';
import { PASS_COOKIE, PASS_PATH, cookieOptions, readPass, requireUser } from '../auth/session.ts';
import { ApiError } from '../http.ts';

const nameOf = (raw: unknown): string | null => {
  if (typeof raw !== 'string') return null;
  const name = raw.trim().slice(0, 40);
  return name.length > 0 ? name : null;
};

const passBody = {
  type: 'object',
  additionalProperties: false,
  properties: { name: { type: ['string', 'null'], maxLength: 40 } },
} as const;

/**
 * Пропуск гостя: имя и кука. Вход не нужен — вход для тех, у кого свой кабинет,
 * а гость приходит по ссылке в чате и оставляет имя, когда отдаёт кадры.
 */
export function passRoutes(app: FastifyInstance, ctx: { db: Db; cfg: Config }): void {
  app.post('/api/events/:slug/pass', { schema: { body: passBody } }, async (request, reply) => {
    const { slug } = request.params as { slug: string };
    const event = eventBySlug(ctx.db, slug);
    if (!event) throw new ApiError(404, 'event_not_found');
    const name = nameOf((request.body as { name?: string } | undefined)?.name);
    // Пропуск на это мероприятие уже есть в куке — не плодим второй.
    const existing = readPass(request, ctx.db);
    if (existing && existing.event_id === event.id) {
      if (name) renamePass(ctx.db, existing.id, name);
      return { pass: { name: name ?? existing.name } };
    }
    const { pass, token } = createPass(ctx.db, event.id, name);
    reply.setCookie(
      PASS_COOKIE,
      token,
      cookieOptions(ctx.cfg, { path: PASS_PATH, maxAgeMs: 180 * 86_400_000 }),
    );
    return { pass: { name: pass.name } };
  });

  app.get('/api/events/:slug/pass', async (request) => {
    const { slug } = request.params as { slug: string };
    const event = eventBySlug(ctx.db, slug);
    if (!event) throw new ApiError(404, 'event_not_found');
    const raw = request.cookies[PASS_COOKIE];
    const pass = raw ? passByToken(ctx.db, raw) : null;
    if (!pass || pass.event_id !== event.id) return { pass: null };
    return { pass: { name: pass.name, uploads: pass.uploads, bytes: pass.bytes } };
  });

  /** Кто принёс кадры: список видит только владелец мероприятия. */
  app.get('/api/events/:slug/guests', { preHandler: requireUser(ctx.db) }, async (request) => {
    const { slug } = request.params as { slug: string };
    const event = eventBySlug(ctx.db, slug);
    if (!event) throw new ApiError(404, 'event_not_found');
    if (event.owner_id !== request.user!.id) throw new ApiError(403, 'not_owner');
    return {
      count: guestCount(ctx.db, event.id),
      guests: listGuests(ctx.db, event.id).map((guest) => ({
        name: guest.name ?? 'Гость',
        photos: guest.photos,
        bytes: guest.bytes,
        firstAt: guest.created_at,
        lastAt: guest.last_seen_at,
      })),
    };
  });
}
