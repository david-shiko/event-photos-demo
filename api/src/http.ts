import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

/** Ошибка с кодом для клиента: {error: 'code'} — и ничего лишнего. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAfterSec?: number;

  constructor(status: number, code: string, message?: string, options: { retryAfterSec?: number } = {}) {
    super(message ?? code);
    this.status = status;
    this.code = code;
    this.retryAfterSec = options.retryAfterSec;
  }
}

export function installErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ApiError) {
      if (error.retryAfterSec) reply.header('retry-after', String(error.retryAfterSec));
      return reply.code(error.status).send({ error: error.code, message: error.message });
    }
    const failure = error as { validation?: unknown; code?: string; statusCode?: number };
    if (failure.validation) {
      return reply.code(400).send({ error: 'bad_request', message: 'Проверьте поля' });
    }
    if (failure.code === 'FST_REQ_FILE_TOO_LARGE' || failure.statusCode === 413) {
      return reply.code(413).send({ error: 'file_too_large' });
    }
    if (failure.statusCode === 415 || failure.code === 'FST_INVALID_MULTIPART_CONTENT_TYPE') {
      return reply.code(415).send({ error: 'not_a_photo' });
    }
    request.log.error(error);
    return reply.code(500).send({ error: 'internal' });
  });
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Запрос с чужим Origin отклоняем: кука уходит с запросом, значит POST с чужого сайта
 * не должен менять данные. Запрос без Origin (curl, curl-подобный клиент) пропускаем.
 */
export function originGuard(allowedOrigins: string[]) {
  const allowed = new Set(allowedOrigins.filter(Boolean));
  return async (request: FastifyRequest, _reply: FastifyReply): Promise<void> => {
    if (SAFE_METHODS.has(request.method)) return;
    const origin = request.headers.origin;
    if (!origin) return;
    if (!allowed.has(origin)) throw new ApiError(403, 'origin_rejected');
  };
}

type Window = { hits: number[]; blockedUntil: number };

/**
 * Скользящее окно на процесс. Для одного узла и демо этого достаточно;
 * несколько узлов потребуют Redis или лимита на прокси.
 */
export class SlidingWindow {
  private readonly windows = new Map<string, Window>();
  private readonly limit: number;

  constructor(maxKeys = 20_000) {
    this.limit = maxKeys;
  }

  take(key: string, limit: number, windowMs: number): { ok: boolean; retryAfterSec: number } {
    const now = Date.now();
    const window = this.windows.get(key) ?? { hits: [], blockedUntil: 0 };
    if (window.blockedUntil > now) {
      return { ok: false, retryAfterSec: Math.ceil((window.blockedUntil - now) / 1000) };
    }
    window.hits = window.hits.filter((at) => at > now - windowMs);
    if (window.hits.length >= limit) {
      this.windows.set(key, window);
      const oldest = window.hits[0] ?? now;
      return { ok: false, retryAfterSec: Math.max(1, Math.ceil((oldest + windowMs - now) / 1000)) };
    }
    window.hits.push(now);
    this.windows.set(key, window);
    if (this.windows.size > this.limit) this.prune(now, windowMs);
    return { ok: true, retryAfterSec: 0 };
  }

  /** Сдвигает окно на cooldown: следующий запрос раньше срока получит отказ. */
  pause(key: string, cooldownMs: number): void {
    const window = this.windows.get(key) ?? { hits: [], blockedUntil: 0 };
    window.blockedUntil = Date.now() + cooldownMs;
    this.windows.set(key, window);
  }

  private prune(now: number, windowMs: number): void {
    for (const [key, window] of this.windows) {
      const stale = window.blockedUntil <= now && window.hits.every((at) => at <= now - windowMs);
      if (stale) this.windows.delete(key);
    }
  }
}

export function clientIp(request: FastifyRequest): string {
  return request.ip || 'unknown';
}

export function header(request: FastifyRequest, name: string): string | undefined {
  const value = request.headers[name];
  return Array.isArray(value) ? value[0] : value;
}
