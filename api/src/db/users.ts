import { asRecord, newId, now, type Db } from '../core.ts';

export type UserRow = {
  id: string;
  email: string | null;
  phone: string | null;
  name: string | null;
  created_at: number;
};

export type User = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
};

export function toUser(row: UserRow): User {
  return {
    id: row.id,
    name: row.name ?? '',
    email: row.email,
    phone: row.phone,
  };
}

export function findUserById(db: Db, id: string): UserRow | null {
  return asRecord<UserRow>(db.prepare('select * from users where id = ?').get(id));
}

/** Имя до первого ввода: часть адреса до @ или «Гость» с последними цифрами. */
export function defaultName(channel: 'email' | 'sms', target: string): string {
  if (channel === 'email') {
    const local = target.split('@')[0] ?? '';
    const word = local.replace(/[._-]+/g, ' ').trim();
    return word ? word[0]!.toUpperCase() + word.slice(1) : 'Аккаунт';
  }
  return `Гость ${target.slice(-2)}`;
}

/** Вход по коду создаёт человека, если такого ещё нет; иначе возвращает прежнего. */
export function upsertUserByTarget(db: Db, channel: 'email' | 'sms', target: string): UserRow {
  const column = channel === 'email' ? 'email' : 'phone';
  const existing = asRecord<UserRow>(
    db.prepare(`select * from users where ${column} = ?`).get(target),
  );
  if (existing) return existing;
  const id = newId();
  db.prepare(
    'insert into users (id, email, phone, name, created_at) values (?, ?, ?, ?, ?)',
  ).run(
    id,
    channel === 'email' ? target : null,
    channel === 'sms' ? target : null,
    defaultName(channel, target),
    now(),
  );
  return findUserById(db, id)!;
}
