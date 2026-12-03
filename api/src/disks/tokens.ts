import type { Config, DiskProvider } from '../config.ts';
import { open, seal, type Db } from '../core.ts';
import { diskOf, setDiskRefreshToken } from '../db/disks.ts';
import { ApiError } from '../http.ts';
import { refreshAccessToken } from './oauth.ts';

/**
 * Доступ к чужому диску: короткий access token получаем по refresh token,
 * в базе лежит только refresh. Кеш живёт в памяти процесса: перезапуск
 * стоит одного запроса к провайдеру, а не потери доступа.
 */

type Cached = { token: string; expiresAt: number };

const cache = new Map<string, Cached>();
const keyOf = (userId: string, provider: DiskProvider): string => `${userId}:${provider}`;

export function forgetAccessToken(userId: string, provider: DiskProvider): void {
  cache.delete(keyOf(userId, provider));
}

export function diskUnavailable(): ApiError {
  return new ApiError(409, 'disk_off', 'Диск отключён — файлы с него сейчас недоступны');
}

export async function accessTokenFor(
  ctx: { db: Db; cfg: Config },
  userId: string,
  provider: DiskProvider,
  force = false,
): Promise<string> {
  const key = keyOf(userId, provider);
  const disk = diskOf(ctx.db, userId, provider);
  if (!disk?.refresh_token || !disk.connected_at) {
    cache.delete(key);
    throw diskUnavailable();
  }

  const cached = cache.get(key);
  if (!force && cached && cached.expiresAt > Date.now()) return cached.token;
  const refresh = open(ctx.cfg.tokenKey, disk.refresh_token);
  if (!refresh) throw diskUnavailable();

  const tokens = await refreshAccessToken(ctx.cfg, provider, refresh);
  if (tokens.refreshToken && tokens.refreshToken !== refresh) {
    setDiskRefreshToken(ctx.db, userId, provider, seal(ctx.cfg.tokenKey, tokens.refreshToken));
  }
  // минута запаса: за это время запрос успеет дойти, а просроченный токен — нет
  const ttl = Math.max(30, (tokens.expiresIn ?? 3600) - 60) * 1000;
  cache.set(key, { token: tokens.accessToken, expiresAt: Date.now() + ttl });
  return tokens.accessToken;
}

/**
 * Запрос к диску с одним повтором: провайдер мог отозвать access token раньше срока.
 * Повтор берёт новый токен по refresh; второй отказ уже отдаём наружу.
 */
export async function withDiskToken<T>(
  ctx: { db: Db; cfg: Config },
  userId: string,
  provider: DiskProvider,
  run: (token: string) => Promise<T>,
): Promise<T> {
  const token = await accessTokenFor(ctx, userId, provider);
  try {
    return await run(token);
  } catch (error) {
    if (error instanceof ApiError && error.code === 'disk_denied') {
      forgetAccessToken(userId, provider);
      const fresh = await accessTokenFor(ctx, userId, provider, true);
      return run(fresh);
    }
    throw error;
  }
}
