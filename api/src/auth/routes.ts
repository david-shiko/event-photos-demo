import type { FastifyInstance } from 'fastify';
import type { Config } from '../config.ts';
import type { Db } from '../core.ts';
import { createSession, deleteSession } from '../db/sessions.ts';
import { toUser } from '../db/users.ts';
import { ApiError, clientIp, header, SlidingWindow } from '../http.ts';
import { requestCode, verifyCode } from './codes.ts';
import { cookieOptions, requireUser, SESSION_COOKIE } from './session.ts';

export type AuthContext = { db: Db; cfg: Config; limiter: SlidingWindow };

const codeBody = {
  type: 'object',
  required: ['channel', 'target'],
  additionalProperties: false,
  properties: {
    channel: { type: 'string', enum: ['email', 'sms'] },
    target: { type: 'string', minLength: 3, maxLength: 200 },
  },
} as const;

const sessionBody = {
  type: 'object',
  required: ['target', 'code'],
  additionalProperties: false,
  properties: {
    target: { type: 'string', minLength: 3, maxLength: 200 },
    code: { type: 'string', minLength: 4, maxLength: 10 },
  },
} as const;

export function authRoutes(app: FastifyInstance, ctx: AuthContext): void {
  /** Код просят по почте или в СМС. Почта бесплатна, поэтому она по умолчанию. */
  app.post('/api/auth/code', { schema: { body: codeBody } }, async (request, reply) => {
    const body = request.body as { channel: 'email' | 'sms'; target: string };
    const ip = clientIp(request);
    const burst = ctx.limiter.take(`code:${ip}`, 10, 60_000);
    if (!burst.ok) {
      throw new ApiError(429, 'code_limit', 'Слишком часто', { retryAfterSec: burst.retryAfterSec });
    }
    const result = await requestCode(ctx, { channel: body.channel, target: body.target, ip });
    return reply.code(202).send(result);
  });

  app.post('/api/auth/session', { schema: { body: sessionBody } }, async (request, reply) => {
    const body = request.body as { target: string; code: string };
    const ip = clientIp(request);
    // Перебор кода — тоже перебор: двадцать попыток в час с одного адреса.
    const hourly = ctx.limiter.take(`verify:${ip}`, 20, 3_600_000);
    if (!hourly.ok) {
      throw new ApiError(429, 'code_limit', 'Слишком много попыток', { retryAfterSec: hourly.retryAfterSec });
    }

    const user = verifyCode(ctx, body);
    const { token, expiresAt } = createSession(ctx.db, user.id, {
      ttlMs: ctx.cfg.sessionTtlMs,
      ip,
      ua: header(request, 'user-agent'),
    });
    reply.setCookie(SESSION_COOKIE, token, cookieOptions(ctx.cfg, { maxAgeMs: ctx.cfg.sessionTtlMs }));
    return { user: toUser(user), expiresAt };
  });

  app.delete('/api/auth/session', async (request, reply) => {
    const token = request.cookies[SESSION_COOKIE];
    if (token) deleteSession(ctx.db, token);
    reply.clearCookie(SESSION_COOKIE, cookieOptions(ctx.cfg));
    return reply.code(204).send();
  });

  app.get('/api/auth/me', { preHandler: requireUser(ctx.db) }, async (request) => ({
    user: request.user,
  }));
}
