import { randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { buildApp } from '../src/app.ts';
import { loadConfig, type Config } from '../src/config.ts';
import type { Db } from '../src/core.ts';
import { seal } from '../src/core.ts';
import { connectDisk } from '../src/db/disks.ts';
import { diskStub } from './diskstub.ts';

export type Harness = {
  app: FastifyInstance;
  db: Db;
  cfg: Config;
  dir: string;
  close: () => Promise<void>;
};

/** Приложение на временной базе и временном хранилище: тесты не трогают рабочие данные. */
export async function makeHarness(
  overrides: Partial<Config> = {},
  env: NodeJS.ProcessEnv = {},
): Promise<Harness> {
  const dir = await mkdtemp(path.join(tmpdir(), 'event-photos-api-'));
  const base = loadConfig({
    ...env,
    NODE_ENV: 'test',
    DATA_DIR: dir,
    PUBLIC_ORIGIN: 'http://localhost:3000',
    SECRET: 'test-secret',
    TOKEN_KEY: randomBytes(32).toString('base64'),
    DEV_EXPOSE_CODES: '1',
    CODE_COOLDOWN_SECONDS: '0',
    CODE_PER_HOUR: '100',
    CODE_PER_IP_PER_HOUR: '100',
    UPLOAD_MAX_BYTES: String(2 * 1024 * 1024),
    EVENT_QUOTA_BYTES: String(8 * 1024 * 1024),
    PASS_MAX_PHOTOS: '5',
    PASS_MAX_BYTES: String(6 * 1024 * 1024),
  });
  const cfg: Config = { ...base, ...overrides };
  const { app, db } = await buildApp(cfg);
  await app.ready();
  return {
    app,
    db,
    cfg,
    dir,
    close: async () => {
      await app.close();
      await rm(dir, { recursive: true, force: true });
    },
  };
}

export function cookieFrom(response: { headers: Record<string, unknown> }): string {
  const raw = response.headers['set-cookie'];
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : [];
  const session = list.find((value) => value.startsWith('ep_session='));
  if (!session) throw new Error('куки сессии нет в ответе');
  return session.split(';')[0]!;
}

export async function askCode(h: Harness, target = 'anna@example.com'): Promise<string> {
  const response = await h.app.inject({
    method: 'POST',
    url: '/api/auth/code',
    payload: { channel: 'email', target },
  });
  if (response.statusCode !== 202) throw new Error(`код не выдан: ${response.statusCode} ${response.body}`);
  const body = response.json<{ devCode?: string }>();
  if (!body.devCode) throw new Error('код не показан');
  return body.devCode;
}

export async function signIn(
  h: Harness,
  target = 'anna@example.com',
): Promise<{ cookie: string; user: { id: string; name: string }; code: string }> {
  const code = await askCode(h, target);
  const response = await h.app.inject({
    method: 'POST',
    url: '/api/auth/session',
    payload: { target, code },
  });
  if (response.statusCode !== 200) throw new Error(`вход не удался: ${response.statusCode} ${response.body}`);
  return { cookie: cookieFrom(response), user: response.json<{ user: { id: string; name: string } }>().user, code };
}

export async function createEvent(
  h: Harness,
  cookie: string,
  overrides: Record<string, unknown> = {},
): Promise<{ slug: string; id: string }> {
  const response = await h.app.inject({
    method: 'POST',
    url: '/api/events',
    headers: { cookie },
    payload: {
      title: 'Джаз в «Соли»',
      place: 'Москва, Солянка 1',
      lat: 55.7522,
      lon: 37.6156,
      startsAt: Date.UTC(2026, 6, 11, 18),
      ...overrides,
    },
  });
  if (response.statusCode !== 201) throw new Error(`мероприятие не создано: ${response.statusCode} ${response.body}`);
  return response.json<{ event: { slug: string; id: string } }>().event;
}

export type Multipart = { payload: Buffer; headers: { 'content-type': string } };

/** Свой multipart: без внешних зависимостей и без fetch по сети. */
export function multipartFile(
  file: { name: string; type: string; data: Buffer },
  fields: Record<string, string> = {},
): Multipart {
  const boundary = `----test${randomBytes(8).toString('hex')}`;
  const chunks: Buffer[] = [];
  for (const [name, value] of Object.entries(fields)) {
    chunks.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`,
        'utf8',
      ),
    );
  }
  chunks.push(
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${file.name}"\r\nContent-Type: ${file.type}\r\n\r\n`,
      'utf8',
    ),
    file.data,
    Buffer.from('\r\n', 'utf8'),
  );
  chunks.push(Buffer.from(`--${boundary}--\r\n`, 'utf8'));
  return {
    payload: Buffer.concat(chunks),
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
  };
}

export async function jpeg(width = 64, height = 48): Promise<Buffer> {
  return sharp({
    create: { width, height, channels: 3, background: { r: 200, g: 120, b: 60 } },
  })
    .jpeg({ quality: 90 })
    .toBuffer();
}

/** Шумная картинка весит предсказуемо много: нужна для проверки квоты. */
export async function heavyJpeg(width = 900, height = 700): Promise<Buffer> {
  const raw = randomBytes(width * height * 3);
  return sharp(raw, { raw: { width, height, channels: 3 } }).jpeg({ quality: 100 }).toBuffer();
}

export async function createPass(
  h: Harness,
  slug: string,
  name = 'Гость',
): Promise<{ cookie: string; name: string | null }> {
  const response = await h.app.inject({
    method: 'POST',
    url: `/api/events/${slug}/pass`,
    payload: { name },
  });
  if (response.statusCode !== 200) throw new Error(`пропуск не выдан: ${response.statusCode} ${response.body}`);
  const raw = response.headers['set-cookie'];
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : [];
  const pass = list.find((value) => value.startsWith('ep_pass='));
  if (!pass) throw new Error('куки пропуска нет');
  return { cookie: pass.split(';')[0]!, name: response.json<{ pass: { name: string | null } }>().pass.name };
}

export async function upload(
  h: Harness,
  slug: string,
  cookie: string,
  data: Buffer,
  name = 'имя.jpg',
  fields: Record<string, string> = {},
): Promise<{ statusCode: number; body: any }> {
  const form = multipartFile({ name, type: 'image/jpeg', data }, fields);
  const response = await h.app.inject({
    method: 'POST',
    url: `/api/events/${slug}/photos`,
    headers: { cookie, ...form.headers },
    payload: form.payload,
  });
  return { statusCode: response.statusCode, body: response.body ? response.json() : null };
}


/** Адреса заглушки: драйверы дисков ходят по HTTP, как к настоящему провайдеру. */
export function diskEnv(base: string): NodeJS.ProcessEnv {
  return {
    YANDEX_CLIENT_ID: 'stub-client',
    YANDEX_CLIENT_SECRET: 'stub-secret',
    YANDEX_API_BASE: `${base}/v1/disk`,
    YANDEX_TOKEN_URL: `${base}/token`,
    GOOGLE_CLIENT_ID: 'stub-client',
    GOOGLE_CLIENT_SECRET: 'stub-secret',
    GOOGLE_API_BASE: `${base}/drive/v3`,
    GOOGLE_UPLOAD_BASE: `${base}/upload/drive/v3`,
    GOOGLE_TOKEN_URL: `${base}/token`,
  };
}

/** Подключить диск без OAuth: в базе оказывается запечатанный refresh token. */
export function connectStubDisk(
  h: Harness,
  userId: string,
  provider: 'yandex' | 'google' = 'yandex',
): void {
  connectDisk(h.db, {
    userId,
    provider,
    account: 'stub@example.com',
    refreshToken: seal(h.cfg.tokenKey, 'refresh-1'),
  });
}

export type DiskHarness = {
  h: Harness;
  stub: Awaited<ReturnType<typeof diskStub>>;
  cookie: string;
  user: { id: string; name: string };
  event: { slug: string; id: string };
};

/** Мероприятие с подключённым диском: обычная точка входа для тестов загрузки. */
export async function diskHarness(
  provider: 'yandex' | 'google' = 'yandex',
  overrides: Partial<Config> = {},
): Promise<DiskHarness> {
  const stub = await diskStub();
  const h = await makeHarness(overrides, diskEnv(stub.base));
  const { cookie, user } = await signIn(h);
  connectStubDisk(h, user.id, provider);
  const event = await createEvent(h, cookie, { diskProvider: provider });
  return { h, stub, cookie, user, event };
}
