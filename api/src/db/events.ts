import { asRecord, newId, now, type Db } from '../core.ts';
import { addAddress, freshAddress, slugBase } from './links.ts';

export type EventRow = {
  id: string;
  slug: string;
  base: string | null;
  owner_id: string;
  title: string;
  place: string | null;
  lat: number;
  lon: number;
  starts_at: number;
  ends_at: number | null;
  storage_days: number;
  visibility: 'public' | 'link';
  disk_provider: string | null;
  /** папка мероприятия на диске: у Яндекса путь, у Google — id */
  disk_folder: string | null;
  created_at: number;
};

export type NewEvent = {
  ownerId: string;
  title: string;
  place: string | null;
  lat: number;
  lon: number;
  startsAt: number;
  endsAt: number | null;
  storageDays: number;
  visibility: 'public' | 'link';
  diskProvider: string | null;
};

export function createEvent(db: Db, event: NewEvent): EventRow {
  const id = newId();
  const base = slugBase(event.title);
  const slug = freshAddress(db, base);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      db.prepare(
        'insert into events (id, slug, base, owner_id, title, place, lat, lon, starts_at, ends_at, storage_days, visibility, disk_provider, created_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ).run(
        id,
        slug,
        base,
        event.ownerId,
        event.title,
        event.place,
        event.lat,
        event.lon,
        event.startsAt,
        event.endsAt,
        event.storageDays,
        event.visibility,
        event.diskProvider,
        now(),
      );
      addAddress(db, id, slug, true);
      return eventBySlug(db, slug)!;
    } catch (error) {
      if (!String(error).includes('UNIQUE')) throw error;
    }
  }
  throw new Error('не удалось подобрать адрес мероприятия');
}

export function eventBySlug(db: Db, slug: string): EventRow | null {
  return asRecord<EventRow>(db.prepare('select * from events where slug = ?').get(slug));
}

export function eventById(db: Db, id: string): EventRow | null {
  return asRecord<EventRow>(db.prepare('select * from events where id = ?').get(id));
}

export function listEvents(
  db: Db,
  range: { from: number; to: number; limit: number },
): EventRow[] {
  return db
    .prepare(
      'select * from events where visibility = ? and starts_at between ? and ? order by starts_at asc limit ?',
    )
    .all('public', range.from, range.to, range.limit) as EventRow[];
}

export function listOwnerEvents(db: Db, ownerId: string): EventRow[] {
  return db
    .prepare('select * from events where owner_id = ? order by starts_at desc')
    .all(ownerId) as EventRow[];
}

export type EventPatch = Partial<{
  title: string;
  place: string | null;
  startsAt: number;
  endsAt: number | null;
  storageDays: number;
  visibility: 'public' | 'link';
  diskProvider: string | null;
}>;

const PATCH_COLUMNS: Record<keyof EventPatch, string> = {
  title: 'title',
  place: 'place',
  startsAt: 'starts_at',
  endsAt: 'ends_at',
  storageDays: 'storage_days',
  visibility: 'visibility',
  diskProvider: 'disk_provider',
};

export function updateEvent(db: Db, id: string, patch: EventPatch): void {
  const entries = Object.entries(patch).filter(([, value]) => value !== undefined);
  if (entries.length === 0) return;
  const sets = entries.map(([key]) => `${PATCH_COLUMNS[key as keyof EventPatch]} = ?`);
  const values = entries.map(([, value]) => value);
  db.prepare(`update events set ${sets.join(', ')} where id = ?`).run(...values, id);
}

export function eventStats(db: Db, eventId: string): { photos: number; bytes: number } {
  const row = asRecord<{ n: number; bytes: number }>(
    db
      .prepare(
        "select count(*) as n, coalesce(sum(bytes), 0) as bytes from photos where event_id = ? and disk_state <> 'missing' and hidden_at is null",
      )
      .get(eventId),
  );
  return { photos: row?.n ?? 0, bytes: row?.bytes ?? 0 };
}

/** Для квоты: скрытый кадр место на диске всё равно занимает, пропавший — нет. */
export function eventStorage(db: Db, eventId: string): { photos: number; bytes: number } {
  const row = asRecord<{ n: number; bytes: number }>(
    db
      .prepare(
        "select count(*) as n, coalesce(sum(bytes), 0) as bytes from photos where event_id = ? and disk_state <> 'missing'",
      )
      .get(eventId),
  );
  return { photos: row?.n ?? 0, bytes: row?.bytes ?? 0 };
}

/** Папка мероприятия на диске создаётся при первом кадре и запоминается. */
export function setEventFolder(db: Db, id: string, folder: string): void {
  db.prepare('update events set disk_folder = ? where id = ?').run(folder, id);
}

/** Сменили диск — прежняя папка к новому не относится. */
export function resetEventFolder(db: Db, id: string): void {
  db.prepare('update events set disk_folder = null where id = ?').run(id);
}
