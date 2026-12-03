import { asRecord, newId, now, type Db } from '../core.ts';
import { slugBase, tail } from './links.ts';

/**
 * Именное приглашение: имя от организатора и секрет в шесть знаков.
 * В адресе видно и мероприятие, и гостя, а доступ даёт только хвост-секрет:
 * обрезав имя, посторонний не получит ничего.
 */

export type InviteRow = {
  id: string;
  event_id: string;
  name: string;
  guest_slug: string;
  secret: string;
  created_at: number;
  last_seen_at: number | null;
  uploads: number;
};

const secretTaken = (db: Db, secret: string): boolean =>
  Boolean(db.prepare('select 1 from invites where secret = ?').get(secret));

function freshSecret(db: Db): string {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const secret = tail(6);
    if (!secretTaken(db, secret)) return secret;
  }
  throw new Error('не удалось подобрать секрет приглашения');
}

export function createInvite(db: Db, eventId: string, name: string): InviteRow {
  const id = newId();
  const secret = freshSecret(db);
  db.prepare(
    'insert into invites (id, event_id, name, guest_slug, secret, created_at, last_seen_at, uploads) values (?, ?, ?, ?, ?, ?, null, 0)',
  ).run(id, eventId, name, slugBase(name, 'гость'), secret, now());
  return inviteById(db, id)!;
}

export const inviteById = (db: Db, id: string): InviteRow | null =>
  asRecord<InviteRow>(db.prepare('select * from invites where id = ?').get(id));

export const inviteBySecret = (db: Db, secret: string): InviteRow | null =>
  asRecord<InviteRow>(db.prepare('select * from invites where secret = ?').get(secret));

export const invitesOf = (db: Db, eventId: string): InviteRow[] =>
  db
    .prepare('select * from invites where event_id = ? order by created_at desc')
    .all(eventId) as InviteRow[];

export const dropInvite = (db: Db, id: string): void => {
  db.prepare('delete from invites where id = ?').run(id);
};

export const touchInvite = (db: Db, id: string): void => {
  db.prepare('update invites set last_seen_at = ? where id = ?').run(now(), id);
};

/** Ссылка приглашения: читаемая часть и секрет через дефис. */
export const invitePath = (eventBase: string, invite: InviteRow): string =>
  `/i/${eventBase}/${invite.guest_slug}-${invite.secret}`;

/** Секрет из последнего куска адреса: имя гостя отделено дефисом. */
export const secretOf = (target: string): string | null => {
  const at = target.lastIndexOf('-');
  if (at < 0) return null;
  const secret = target.slice(at + 1);
  return /^[а-я0-9]{6}$/.test(secret) ? secret : null;
};
