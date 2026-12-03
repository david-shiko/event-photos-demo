import { mkdir } from 'node:fs/promises';
import { buildApp } from './app.ts';
import { loadConfig } from './config.ts';

const cfg = loadConfig();
await mkdir(cfg.dataDir, { recursive: true });

const { app } = await buildApp(cfg);

try {
  await app.listen({ host: cfg.host, port: cfg.port });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}

const stop = async (signal: string): Promise<void> => {
  app.log.info(`остановка по ${signal}`);
  await app.close();
  process.exit(0);
};
process.on('SIGINT', () => void stop('SIGINT'));
process.on('SIGTERM', () => void stop('SIGTERM'));
