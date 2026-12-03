import { randomToken, sha256Hex } from '../core.ts';
import { asRecord, now, type Db } from '../core.ts';
import { toUser, type User, type UserRow } from './users.ts';

export type SessionRow = {
  id: string;
  user_id: string;
  created_at: number;
  expires_at: number;
  last_seen_at: number;
  ip: string | null;
  ua: string | null;
};

/** В базе лежит хеш токена: утечка базы не даёт войти. */
export function createSession(
  db: Db,
  userId: string,
  options: { ttlMs: number; ip?: string; ua?: string },
): { token: string; expiresAt: number } {
  const token = randomToken(32);
  const at = now();
  const expiresAt = at + options.ttlMs;
  db.prepare(
    'insert into sessions (id, user_id, created_at, expires_at, last_seen_at, ip, ua) values (?, ?, ?, ?, ?, ?, ?)',
  ).run(sha256Hex(token), userId, at, expiresAt, at, options.ip ?? null, options.ua ?? null);
  return { token, expiresAt };
}

export function findSession(db: Db, token: string): { session: SessionRow; user: User } | null {
  if (!token) return null;
  const session = asRecord<SessionRow>(
    db.prepare('select * from sessions where id = ?').get(sha256Hex(token)),
  );
  if (!session) return null;
  const at = now();
  if (session.expires_at <= at) {
    db.prepare('delete from sessions where id = ?').run(session.id);
    return null;
  }
  // Отметку «видели» пишем раз в час, а не на каждый запрос.
  if (at - session.last_seen_at > 3_600_000) {
    db.prepare('update sessions set last_seen_at = ? where id = ?').run(at, session.id);
  }
  const user = asRecord<UserRow>(db.prepare('select * from users where id = ?').get(session.user_id));
  if (!user) return null;
  return { session, user: toUser(user) };
}

export function deleteSession(db: Db, token: string): void {
  db.prepare('delete from sessions where id = ?').run(sha256Hex(token));
}

export function deleteUserSessions(db: Db, userId: string): void {
  db.prepare('delete from sessions where user_id = ?').run(userId);
}
