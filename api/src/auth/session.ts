import type { FastifyRequest } from 'fastify';
import type { CookieSerializeOptions } from '@fastify/cookie';
import type { Config } from '../config.ts';
import type { Db } from '../core.ts';
import { passByToken, type PassRow } from '../db/passes.ts';
import { findSession } from '../db/sessions.ts';
import type { User } from '../db/users.ts';
import { ApiError } from '../http.ts';

export const SESSION_COOKIE = 'ep_session';
export const PASS_COOKIE = 'ep_pass';
/** Путь куки только латиницей: адреса теперь кириллицей, а Path кириллицу не принимает. */
export const PASS_PATH = '/api/events/';

declare module 'fastify' {
  interface FastifyRequest {
    user?: User;
    pass?: PassRow;
  }
}

export function cookieOptions(
  cfg: Config,
  options: { path?: string; maxAgeMs?: number } = {},
): CookieSerializeOptions {
  return {
    path: options.path ?? '/',
    httpOnly: true,
    sameSite: cfg.cookieSameSite,
    secure: cfg.cookieSecure,
    ...(options.maxAgeMs ? { maxAge: Math.floor(options.maxAgeMs / 1000) } : {}),
  };
}

export function readSession(request: FastifyRequest, db: Db): { user: User } | null {
  const token = request.cookies[SESSION_COOKIE];
  if (!token) return null;
  const found = findSession(db, token);
  return found ? { user: found.user } : null;
}

/** Гость опознаётся пропуском, а не аккаунтом. */
export function readPass(request: FastifyRequest, db: Db): PassRow | null {
  const token = request.cookies[PASS_COOKIE];
  if (!token) return null;
  return passByToken(db, token);
}

export function requireUser(db: Db) {
  return async (request: FastifyRequest): Promise<void> => {
    const found = readSession(request, db);
    if (!found) throw new ApiError(401, 'auth_required', 'Нужен вход');
    request.user = found.user;
  };
}

export function optionalUser(db: Db) {
  return async (request: FastifyRequest): Promise<void> => {
    const found = readSession(request, db);
    if (found) request.user = found.user;
  };
}
