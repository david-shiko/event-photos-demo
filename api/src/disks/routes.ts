import type { FastifyInstance } from 'fastify';
import { DISK_PROVIDERS, type Config, type DiskProvider } from '../config.ts';
import { open, readJson, seal, signJson } from '../core.ts';
import type { Db } from '../core.ts';
import { connectDisk, diskOf, listDisks, removeDisk, setDiskLimit, shippedBytes } from '../db/disks.ts';
import { requireUser } from '../auth/session.ts';
import { ApiError } from '../http.ts';
import { authorizeUrl, exchangeCode, fetchAccount } from './oauth.ts';
import { canWrite } from './files.ts';
import { forgetAccessToken } from './tokens.ts';

const STATE_TTL_MS = 10 * 60_000;
const GIB = 1024 ** 3;

type State = { at: number; userId: string; provider: DiskProvider };

const isProvider = (value: string): value is DiskProvider =>
  (DISK_PROVIDERS as string[]).includes(value);

const providerOf = (params: unknown): DiskProvider => {
  const provider = (params as { provider?: string }).provider ?? '';
  if (!isProvider(provider)) throw new ApiError(404, 'disk_not_found');
  return provider;
};

const limitBody = {
  type: 'object',
  required: ['limitGb'],
  additionalProperties: false,
  properties: { limitGb: { type: 'integer', minimum: 10, maximum: 2000 } },
} as const;

export function diskRoutes(app: FastifyInstance, ctx: { db: Db; cfg: Config }): void {
  app.get('/api/disks', { preHandler: requireUser(ctx.db) }, async (request) => {
    const userId = request.user!.id;
    const stored = new Map(listDisks(ctx.db, userId).map((disk) => [disk.provider, disk]));
    return {
      disks: DISK_PROVIDERS.map((provider) => {
        const disk = stored.get(provider);
        const used = disk ? shippedBytes(ctx.db, userId, provider) : 0;
        const limitGb = disk?.limit_gb ?? 100;
        return {
          provider,
          connected: Boolean(disk?.connected_at),
          account: disk?.account ?? null,
          limitGb,
          usedBytes: used,
          freeBytes: Math.max(0, limitGb * GIB - used),
          configured: Boolean(ctx.cfg.diskProviders[provider].clientId),
        };
      }),
    };
  });

  /** Ссылка на согласие провайдера. Без client_id честно говорим, что не настроено. */
  app.post('/api/disks/:provider/connect', { preHandler: requireUser(ctx.db) }, async (request) => {
    const provider = providerOf(request.params);
    if (!ctx.cfg.diskProviders[provider].clientId) {
      throw new ApiError(503, 'provider_not_configured', 'Диск не настроен на сервере');
    }
    if (!canWrite(provider)) {
      throw new ApiError(501, 'provider_unsupported', 'Облако Mail.ru: запись файлов пока не подключена');
    }
    const state = signJson(ctx.cfg.secret, {
      at: Date.now(),
      userId: request.user!.id,
      provider,
    } satisfies State);
    return { authorizeUrl: authorizeUrl(ctx.cfg, provider, state) };
  });

  app.get('/api/disks/callback/:provider', async (request, reply) => {
    const provider = providerOf(request.params);
    const query = request.query as { code?: string; state?: string; error?: string };
    const back = (result: string): string =>
      `${ctx.cfg.publicOrigin}/disk/?disk=${result}&provider=${provider}`;

    if (query.error || !query.code || !query.state) return reply.redirect(back('error'));
    const state = readJson<State>(ctx.cfg.secret, query.state, STATE_TTL_MS);
    if (!state || state.provider !== provider) return reply.redirect(back('error'));

    const tokens = await exchangeCode(ctx.cfg, provider, query.code);
    const account = await fetchAccount(ctx.cfg, provider, tokens.accessToken);
    const secret = tokens.refreshToken ?? tokens.accessToken;
    connectDisk(ctx.db, {
      userId: state.userId,
      provider,
      account,
      refreshToken: seal(ctx.cfg.tokenKey, secret),
    });
    forgetAccessToken(state.userId, provider);
    return reply.redirect(back('connected'));
  });

  app.patch(
    '/api/disks/:provider',
    { preHandler: requireUser(ctx.db), schema: { body: limitBody } },
    async (request, reply) => {
      const provider = providerOf(request.params);
      const { limitGb } = request.body as { limitGb: number };
      if (limitGb % 10 !== 0) throw new ApiError(400, 'bad_limit', 'Шаг лимита — 10 ГБ');
      if (!diskOf(ctx.db, request.user!.id, provider)) throw new ApiError(404, 'disk_not_connected');
      setDiskLimit(ctx.db, request.user!.id, provider, limitGb);
      return reply.code(204).send();
    },
  );

  app.delete('/api/disks/:provider', { preHandler: requireUser(ctx.db) }, async (request, reply) => {
    const provider = providerOf(request.params);
    removeDisk(ctx.db, request.user!.id, provider);
    forgetAccessToken(request.user!.id, provider);
    return reply.code(204).send();
  });

  /** Токен не отдаём наружу никогда: наружу идут только состояние и расход. */
  app.get('/api/disks/:provider/state', { preHandler: requireUser(ctx.db) }, async (request) => {
    const provider = providerOf(request.params);
    const disk = diskOf(ctx.db, request.user!.id, provider);
    if (!disk) return { connected: false };
    return {
      connected: true,
      account: disk.account,
      tokenReadable: Boolean(disk.refresh_token && open(ctx.cfg.tokenKey, disk.refresh_token)),
    };
  });
}
