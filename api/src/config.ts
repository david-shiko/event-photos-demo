import { randomBytes } from 'node:crypto';
import path from 'node:path';

export type Env = 'development' | 'test' | 'production';
export type Channel = 'email' | 'sms';
export type DiskProvider = 'yandex' | 'google' | 'mailru';

export type DiskProviderConfig = {
  clientId: string;
  clientSecret: string;
  authorizeUrl: string;
  tokenUrl: string;
  scope: string;
  redirectPath: string;
  userInfoUrl: string;
  /** куда стучимся за файлами: у тестов и у прокси адрес свой */
  apiBase: string;
  /** куда уходит тело файла; у Google это отдельный хост */
  uploadBase?: string;
  extraParams?: Record<string, string>;
};

export type Config = {
  env: Env;
  host: string;
  port: number;
  dataDir: string;
  dbPath: string;
  publicOrigin: string;
  apiOrigin: string;
  corsOrigins: string[];
  cookieSameSite: 'lax' | 'none' | 'strict';
  cookieSecure: boolean;
  sessionTtlMs: number;
  secret: string;
  tokenKey: Buffer;
  codeTtlMs: number;
  codeCooldownMs: number;
  codePerHour: number;
  codePerIpPerHour: number;
  uploadMaxBytes: number;
  eventQuotaBytes: number;
  passMaxPhotos: number;
  passMaxBytes: number;
  previewWidth: number;
  devExposeCodes: boolean;
  mailWebhookUrl: string;
  smsWebhookUrl: string;
  channelToken: string;
  diskProviders: Record<DiskProvider, DiskProviderConfig>;
};

export const DISK_PROVIDERS: DiskProvider[] = ['yandex', 'google', 'mailru'];

const DISK_DEFAULTS: Record<DiskProvider, Omit<DiskProviderConfig, 'clientId' | 'clientSecret'>> = {
  yandex: {
    authorizeUrl: 'https://oauth.yandex.ru/authorize',
    tokenUrl: 'https://oauth.yandex.ru/token',
    scope: 'cloud_api:disk.read cloud_api:disk.write cloud_api:disk.info',
    redirectPath: '/api/disks/callback/yandex',
    userInfoUrl: 'https://login.yandex.ru/info?format=json',
    apiBase: 'https://cloud-api.yandex.net/v1/disk',
  },
  google: {
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    scope: 'https://www.googleapis.com/auth/drive.file',
    redirectPath: '/api/disks/callback/google',
    userInfoUrl: 'https://www.googleapis.com/oauth2/v3/userinfo',
    apiBase: 'https://www.googleapis.com/drive/v3',
    uploadBase: 'https://www.googleapis.com/upload/drive/v3',
    extraParams: { access_type: 'offline', prompt: 'consent' },
  },
  mailru: {
    authorizeUrl: 'https://oauth.mail.ru/login',
    tokenUrl: 'https://oauth.mail.ru/token',
    scope: 'cloud',
    redirectPath: '/api/disks/callback/mailru',
    userInfoUrl: 'https://oauth.mail.ru/userinfo',
    apiBase: 'https://cloud.mail.ru/api/v2',
  },
};

function num(source: NodeJS.ProcessEnv, name: string, fallback: number): number {
  const raw = source[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value)) throw new Error(`${name} не число: ${raw}`);
  return value;
}

function flag(source: NodeJS.ProcessEnv, name: string, fallback: boolean): boolean {
  const raw = source[name];
  if (raw === undefined || raw === '') return fallback;
  return raw === '1' || raw.toLowerCase() === 'true';
}

export function loadConfig(source: NodeJS.ProcessEnv = process.env): Config {
  const env = (source.NODE_ENV ?? 'development') as Env;
  if (!['development', 'test', 'production'].includes(env)) {
    throw new Error(`NODE_ENV не тот: ${env}`);
  }
  const production = env === 'production';
  const dataDir = path.resolve(source.DATA_DIR ?? './data');

  const publicOrigin = source.PUBLIC_ORIGIN ?? (production ? '' : 'http://localhost:3000');
  if (production && !publicOrigin) throw new Error('PUBLIC_ORIGIN обязателен в production');

  const secret = source.SECRET ?? (production ? '' : randomBytes(32).toString('base64url'));
  if (!secret) throw new Error('SECRET обязателен в production');

  const tokenKeyRaw = source.TOKEN_KEY ?? (production ? '' : randomBytes(32).toString('base64'));
  const tokenKey = Buffer.from(tokenKeyRaw, 'base64');
  if (tokenKey.length !== 32) throw new Error('TOKEN_KEY — 32 байта в base64');

  const sameSite = (source.COOKIE_SAMESITE ?? 'lax') as Config['cookieSameSite'];
  if (!['lax', 'none', 'strict'].includes(sameSite)) throw new Error(`COOKIE_SAMESITE: ${sameSite}`);

  const diskProviders = {} as Record<DiskProvider, DiskProviderConfig>;
  for (const provider of DISK_PROVIDERS) {
    const upper = provider.toUpperCase();
    diskProviders[provider] = {
      ...DISK_DEFAULTS[provider],
      clientId: source[`${upper}_CLIENT_ID`] ?? '',
      clientSecret: source[`${upper}_CLIENT_SECRET`] ?? '',
      tokenUrl: source[`${upper}_TOKEN_URL`] ?? DISK_DEFAULTS[provider].tokenUrl,
      apiBase: source[`${upper}_API_BASE`] ?? DISK_DEFAULTS[provider].apiBase,
      uploadBase: source[`${upper}_UPLOAD_BASE`] ?? DISK_DEFAULTS[provider].uploadBase,
    };
  }

  return {
    env,
    host: source.HOST ?? '127.0.0.1',
    port: num(source, 'PORT', 8787),
    dataDir,
    dbPath: path.resolve(source.DB_PATH ?? path.join(dataDir, 'event-photos.db')),
    publicOrigin,
    apiOrigin: source.API_ORIGIN ?? publicOrigin,
    corsOrigins: (source.CORS_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean),
    cookieSameSite: sameSite,
    cookieSecure: flag(source, 'COOKIE_SECURE', production || sameSite === 'none'),
    sessionTtlMs: num(source, 'SESSION_TTL_DAYS', 30) * 86_400_000,
    secret,
    tokenKey,
    codeTtlMs: num(source, 'CODE_TTL_SECONDS', 600) * 1000,
    codeCooldownMs: num(source, 'CODE_COOLDOWN_SECONDS', 60) * 1000,
    codePerHour: num(source, 'CODE_PER_HOUR', 5),
    codePerIpPerHour: num(source, 'CODE_PER_IP_PER_HOUR', 20),
    uploadMaxBytes: num(source, 'UPLOAD_MAX_BYTES', 64 * 1024 * 1024),
    eventQuotaBytes: num(source, 'EVENT_QUOTA_BYTES', 10 * 1024 ** 3),
    passMaxPhotos: num(source, 'PASS_MAX_PHOTOS', 300),
    passMaxBytes: num(source, 'PASS_MAX_BYTES', 5 * 1024 ** 3),
    previewWidth: num(source, 'PREVIEW_WIDTH', 1600),
    devExposeCodes: flag(source, 'DEV_EXPOSE_CODES', !production),
    mailWebhookUrl: source.MAIL_WEBHOOK_URL ?? '',
    smsWebhookUrl: source.SMS_WEBHOOK_URL ?? '',
    channelToken: source.CHANNEL_TOKEN ?? '',
    diskProviders,
  };
}
