import { randomBytes } from 'node:crypto';
import { asRecord, now, type Db } from '../core.ts';

/**
 * Адрес мероприятия: читаемая часть из названия кириллицей плюс короткий хвост.
 * Секрет живёт только в хвосте, поэтому переименование меняет адрес, но не ломает старый:
 * прежний остаётся алиасом и ведёт на мероприятие, пока тот жив.
 */

/** Буквы для хвоста: без похожих друг на друга и без латинских двойников. */
const TAIL_LETTERS = 'бгдежзиклпруфцчшщыэюя';
const TAIL_DIGITS = '23456789';
const TAIL = TAIL_LETTERS + TAIL_DIGITS;

/** Читаемая часть адреса: только русские буквы, цифры и дефисы. */
export function slugBase(title: string, fallback = 'мероприятие'): string {
  const base = title
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^а-я0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
  return base || fallback;
}

/** Хвост-секрет: всегда есть хотя бы одна буква, иначе цифры не намекают на русский. */
export function tail(size = 4): string {
  const bytes = randomBytes(size);
  let out = '';
  for (const byte of bytes) out += TAIL[byte % TAIL.length];
  if (![...out].some((ch) => TAIL_LETTERS.includes(ch))) {
    out = TAIL_LETTERS[bytes[0]! % TAIL_LETTERS.length] + out.slice(1);
  }
  return out;
}

/** Сколько адресов уже было у мероприятия: больше пяти не выдаём. */
export const addressCount = (db: Db, eventId: string): number =>
  (db.prepare('select count(*) as n from event_slugs where event_id = ?').get(eventId) as { n: number }).n;

const slugTaken = (db: Db, slug: string): boolean =>
  Boolean(db.prepare('select 1 from event_slugs where slug = ?').get(slug));

/** Свободный адрес из названия: до пяти попыток, потом хвост длиннее. */
export function freshAddress(db: Db, base: string): string {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const slug = `${base}-${tail(4)}`;
    if (!slugTaken(db, slug)) return slug;
  }
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const slug = `${base}-${tail(8)}`;
    if (!slugTaken(db, slug)) return slug;
  }
  throw new Error('не удалось подобрать адрес мероприятия');
}

export function addAddress(db: Db, eventId: string, slug: string, current: boolean): void {
  if (current) db.prepare('update event_slugs set is_current = 0 where event_id = ?').run(eventId);
  db.prepare(
    'insert into event_slugs (slug, event_id, is_current, created_at) values (?, ?, ?, ?)',
  ).run(slug, eventId, current ? 1 : 0, now());
}

export type EventByAddress = { event_id: string; slug: string; is_current: number };

/** Найти мероприятие по адресу: годится и прежний, и текущий. */
export const addressOwner = (db: Db, slug: string): EventByAddress | null =>
  asRecord<EventByAddress>(
    db.prepare('select event_id, slug, is_current from event_slugs where slug = ?').get(slug),
  );

/** Переименование: новый адрес из названия, прежний остаётся алиасом. Пятый адрес — последний. */
export function rotateAddress(db: Db, event: { id: string; base: string | null }, title: string): string | null {
  const base = slugBase(title);
  if (base === (event.base ?? '')) return null;
  if (addressCount(db, event.id) >= 5) return null;
  const slug = freshAddress(db, base);
  addAddress(db, event.id, slug, true);
  db.prepare('update events set base = ?, slug = ? where id = ?').run(base, slug, event.id);
  return slug;
}
