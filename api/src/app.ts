import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import Fastify, { type FastifyInstance } from 'fastify';
import type { Config } from './config.ts';
import { openDb, type Db } from './core.ts';
import { installErrorHandler, originGuard, SlidingWindow } from './http.ts';
import { authRoutes } from './auth/routes.ts';
import { eventRoutes } from './events/routes.ts';
import { passRoutes } from './passes/routes.ts';
import { uploadRoutes } from './uploads/routes.ts';
import { diskRoutes } from './disks/routes.ts';
import { inviteRoutes } from './invites/routes.ts';

export type Built = { app: FastifyInstance; db: Db };

export async function buildApp(cfg: Config): Promise<Built> {
  const db = openDb(cfg.dbPath);
  const limiter = new SlidingWindow();
  const app = Fastify({
    logger: cfg.env === 'test' ? false : { level: cfg.env === 'production' ? 'info' : 'debug' },
    trustProxy: true,
    bodyLimit: 1024 * 1024,
  });

  installErrorHandler(app);
  await app.register(cookie);
  // Поток файла ограничен: больше лимита не читаем и не пишем на диск.
  await app.register(multipart, {
    limits: { fileSize: cfg.uploadMaxBytes, files: 1, fields: 6 },
  });
  if (cfg.corsOrigins.length > 0) {
    await app.register(cors, { origin: cfg.corsOrigins, credentials: true });
  }
  app.addHook('onRequest', originGuard([cfg.publicOrigin, cfg.apiOrigin, ...cfg.corsOrigins]));

  app.get('/api/health', async () => ({ ok: true }));

  authRoutes(app, { db, cfg, limiter });
  eventRoutes(app, { db, cfg });
  passRoutes(app, { db, cfg });
  uploadRoutes(app, { db, cfg });
  diskRoutes(app, { db, cfg });
  inviteRoutes(app, { db, cfg });

  app.addHook('onClose', async () => {
    db.close();
  });

  return { app, db };
}
