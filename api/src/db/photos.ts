import { asRecord, newId, now, type Db } from '../core.ts';

export type PhotoRow = {
  id: string;
  event_id: string;
  pass_id: string | null;
  user_id: string | null;
  uploader_name: string | null;
  file_name: string;
  bytes: number;
  width: number | null;
  height: number | null;
  format: string;
  original_path: string;
  preview_path: string;
  /** 'disk' — оригинал на диске участника, 'local' — старая запись с нашего диска */
  storage: 'local' | 'disk';
  disk_provider: string | null;
  /** путь на диске: у Яндекса путь файла, у Google — id файла */
  disk_path: string | null;
  /** 'missing' — оригинал удалён с диска: карточка и превью гаснут */
  disk_state: 'ok' | 'missing';
  /** скрыт организатором: из галереи уходит, в списке скрытых остаётся */
  hidden_at: number | null;
  hidden_by: string | null;
  /** подпись автора: null — кадр анонимный и считается «Гость» */
  author_name: string | null;
  author_user_id: string | null;
  taken_at: number | null;
  created_at: number;
  expires_at: number | null;
};

export type NewPhoto = {
  eventId: string;
  passId: string | null;
  userId: string | null;
  uploaderName: string | null;
  fileName: string;
  bytes: number;
  width: number | null;
  height: number | null;
  format: string;
  originalPath: string;
  previewPath: string;
  storage: 'local' | 'disk';
  diskProvider: string | null;
  diskPath: string | null;
  authorName: string | null;
  authorUserId: string | null;
  takenAt: number | null;
  expiresAt: number | null;
};

export function insertPhoto(db: Db, photo: NewPhoto & { id?: string }): PhotoRow {
  const id = photo.id ?? newId();
  db.prepare(
    'insert into photos (id, event_id, pass_id, user_id, uploader_name, file_name, bytes, width, height, format, original_path, preview_path, storage, disk_provider, disk_path, author_name, author_user_id, taken_at, created_at, expires_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  ).run(
    id,
    photo.eventId,
    photo.passId,
    photo.userId,
    photo.uploaderName,
    photo.fileName,
    photo.bytes,
    photo.width,
    photo.height,
    photo.format,
    photo.originalPath,
    photo.previewPath,
    photo.storage,
    photo.diskProvider,
    photo.diskPath,
    photo.authorName,
    photo.authorUserId,
    photo.takenAt,
    now(),
    photo.expiresAt,
  );
  return photoById(db, id)!;
}

export function photoById(db: Db, id: string): PhotoRow | null {
  return asRecord<PhotoRow>(db.prepare('select * from photos where id = ?').get(id));
}

export function photosOfEvent(db: Db, eventId: string, limit = 200, includeHidden = false): PhotoRow[] {
  const hidden = includeHidden ? '' : ' and hidden_at is null';
  return db
    .prepare(
      `select * from photos where event_id = ? and disk_state <> 'missing'${hidden} order by created_at desc limit ?`,
    )
    .all(eventId, limit) as PhotoRow[];
}

export function latestPhoto(db: Db, eventId: string): PhotoRow | null {
  return asRecord<PhotoRow>(
    db
      .prepare(
        "select * from photos where event_id = ? and disk_state <> 'missing' and hidden_at is null order by created_at desc limit 1",
      )
      .get(eventId),
  );
}

/** Скрытые организатором кадры: отдельный список, из галереи они уже ушли. */
export function hiddenPhotosOfEvent(db: Db, eventId: string, limit = 200): PhotoRow[] {
  return db
    .prepare(
      "select * from photos where event_id = ? and disk_state <> 'missing' and hidden_at is not null order by hidden_at desc limit ?",
    )
    .all(eventId, limit) as PhotoRow[];
}

export function setPhotoHidden(db: Db, id: string, hiddenBy: string | null): void {
  db.prepare('update photos set hidden_at = ?, hidden_by = ? where id = ?').run(
    hiddenBy ? now() : null,
    hiddenBy,
    id,
  );
}

/** Оригинал пропал с диска: превью больше не показываем, карточка уходит из мероприятия. */
export function markPhotoMissing(db: Db, id: string): void {
  db.prepare("update photos set disk_state = 'missing' where id = ?").run(id);
}

export function deletePhoto(db: Db, id: string): void {
  db.prepare('delete from photos where id = ?').run(id);
}
