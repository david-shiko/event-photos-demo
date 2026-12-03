import { randomToken, sha256Hex } from '../core.ts';
import { asRecord, now, type Db } from '../core.ts';

export type PassRow = {
  id: string;
  event_id: string;
  name: string | null;
  created_at: number;
  last_seen_at: number;
  uploads: number;
  bytes: number;
};

/** Пропуск гостя: в базе хеш, у человека в куке сам токен. */
export function createPass(db: Db, eventId: string, name: string | null): { pass: PassRow; token: string } {
  const token = randomToken(24);
  const at = now();
  db.prepare(
    'insert into passes (id, event_id, name, created_at, last_seen_at, uploads, bytes) values (?, ?, ?, ?, ?, 0, 0)',
  ).run(sha256Hex(token), eventId, name, at, at);
  return { pass: passByHash(db, sha256Hex(token))!, token };
}

export function passByHash(db: Db, id: string): PassRow | null {
  return asRecord<PassRow>(db.prepare('select * from passes where id = ?').get(id));
}

export function passByToken(db: Db, token: string): PassRow | null {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  return passByHash(db, sha256Hex(token));
}

export function renamePass(db: Db, id: string, name: string | null): void {
  db.prepare('update passes set name = ? where id = ?').run(name, id);
}

/** Один кадр: считаем штуки и байты, чтобы держать квоту гостя без отдельного счётчика. */
export function touchPass(db: Db, id: string, bytes: number): void {
  db.prepare('update passes set uploads = uploads + 1, bytes = bytes + ?, last_seen_at = ? where id = ?')
    .run(bytes, now(), id);
}

export type GuestRow = PassRow & { photos: number };

/** Счётчик людей в шапке мероприятия: те, кто принёс кадры или назвался. */
export function guestCount(db: Db, eventId: string): number {
  const row = asRecord<{ n: number }>(
    db
      .prepare(
        'select count(*) as n from passes where event_id = ? and (uploads > 0 or name is not null)',
      )
      .get(eventId),
  );
  return row?.n ?? 0;
}export function listGuests(db: Db, eventId: string): GuestRow[] {
  return db
    .prepare(
      `select p.*, (select count(*) from photos ph where ph.pass_id = p.id) as photos
         from passes p
        where p.event_id = ? and (p.uploads > 0 or p.name is not null)
        order by p.created_at asc`,
    )
    .all(eventId) as GuestRow[];
}
