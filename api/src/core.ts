import { randomBytes } from 'node:crypto';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  timingSafeEqual,
} from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

/**
 * Ядро: база и секреты. Здесь нет бизнес-логики — только то, чем пользуются все модули:
 * открыть базу, выдать идентификатор, посчитать хеш, запечатать токен.
 */

export const sha256Hex = (value: string): string =>
  createHash('sha256').update(value).digest('hex');

export const hmacHex = (secret: string, value: string): string =>
  createHmac('sha256', secret).update(value).digest('hex');

/** Сравнение кодов и токенов без утечки длины через время. */
export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  return left.length === right.length && timingSafeEqual(left, right);
}

export const randomToken = (bytes = 32): string => randomBytes(bytes).toString('base64url');

/** AES-256-GCM: токены чужих дисков лежат в базе только в запечатанном виде. */
export function seal(key: Buffer, plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ['v1', iv.toString('base64url'), tag.toString('base64url'), data.toString('base64url')].join('.');
}

export function open(key: Buffer, sealed: string): string | null {
  const [version, iv, tag, data] = sealed.split('.');
  if (version !== 'v1' || !iv || !tag || !data) return null;
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

export function signJson(secret: string, payload: unknown): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  return `${body}.${hmacHex(secret, body)}`;
}

export function readJson<T>(secret: string, signed: string, ttlMs: number): T | null {
  const [body, mac] = signed.split('.');
  if (!body || !mac) return null;
  if (!safeEqual(mac, hmacHex(secret, body))) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as T & { at?: number };
    if (typeof payload.at !== 'number' || Date.now() - payload.at > ttlMs) return null;
    return payload;
  } catch {
    return null;
  }
}

const SCHEMA_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), 'db', 'schema.sql');

/** Колонки, появившиеся позже: старую базу добираем alter-ом, данные не трогаем. */
const LATER_COLUMNS: [table: string, column: string, definition: string][] = [
  ['events', 'base', 'text'],
  ['events', 'disk_folder', 'text'],
  ['photos', 'storage', "text not null default 'local'"],
  ['photos', 'disk_provider', 'text'],
  ['photos', 'disk_path', 'text'],
  ['photos', 'disk_state', "text not null default 'ok'"],
  ['photos', 'hidden_at', 'integer'],
  ['photos', 'hidden_by', 'text'],
  ['photos', 'author_name', 'text'],
  ['photos', 'author_user_id', 'text'],
  ['disks', 'folder_id', 'text'],
];

function ensureLaterColumns(db: Db): void {
  for (const [table, column, definition] of LATER_COLUMNS) {
    const columns = db.prepare(`pragma table_info(${table})`).all() as { name: string }[];
    if (!columns.some((row) => row.name === column)) {
      db.exec(`alter table ${table} add column ${column} ${definition}`);
    }
  }
}

export type Db = DatabaseSync;

/** Открыть базу, включить WAL и накатить схему. Файл и каталог создаются сами. */
export function openDb(file: string): Db {
  if (file !== ':memory:') mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('pragma journal_mode = wal');
  db.exec('pragma foreign_keys = on');
  db.exec('pragma busy_timeout = 5000');
  db.exec(readFileSync(SCHEMA_PATH, 'utf8'));
  ensureLaterColumns(db);
  return db;
}

export const now = (): number => Date.now();

/** Короткий идентификатор: 16 символов base64url, влезает в адрес и в куку. */
export const newId = (): string => randomBytes(12).toString('base64url');

export function asRecord<T>(row: unknown): T | null {
  return (row as T | undefined) ?? null;
}

export function asRecords<T>(rows: unknown[]): T[] {
  return rows as T[];
}
