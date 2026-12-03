import { asRecord, now, type Db } from '../core.ts';

export type DiskRow = {
  user_id: string;
  provider: string;
  account: string | null;
  limit_gb: number;
  refresh_token: string | null;
  /** «event.photos / мероприятия»: у Google — id папки, у Яндекса не используется */
  folder_id: string | null;
  connected_at: number | null;
};

export function listDisks(db: Db, userId: string): DiskRow[] {
  return db.prepare('select * from disks where user_id = ?').all(userId) as DiskRow[];
}

export function diskOf(db: Db, userId: string, provider: string): DiskRow | null {
  return asRecord<DiskRow>(
    db.prepare('select * from disks where user_id = ? and provider = ?').get(userId, provider),
  );
}

export function connectDisk(
  db: Db,
  disk: { userId: string; provider: string; account: string | null; refreshToken: string },
): void {
  db.prepare(
    `insert into disks (user_id, provider, account, limit_gb, refresh_token, connected_at)
     values (?, ?, ?, 100, ?, ?)
     on conflict (user_id, provider) do update set
       account = excluded.account,
       refresh_token = excluded.refresh_token,
       folder_id = null,
       connected_at = excluded.connected_at`,
  ).run(disk.userId, disk.provider, disk.account, disk.refreshToken, now());
  // Другой аккаунт — другие папки: старые ссылки на папки мероприятий больше не годятся.
  db.prepare('update events set disk_folder = null where owner_id = ? and disk_provider = ?').run(
    disk.userId,
    disk.provider,
  );
}

/** Папка на диске создаётся один раз: id переживает перезапуск и не ищется заново. */
export function setDiskFolder(db: Db, userId: string, provider: string, folderId: string): void {
  db.prepare('update disks set folder_id = ? where user_id = ? and provider = ?').run(
    folderId,
    userId,
    provider,
  );
}

/** Провайдер может выдать новый refresh token: храним только последний. */
export function setDiskRefreshToken(db: Db, userId: string, provider: string, sealed: string): void {
  db.prepare('update disks set refresh_token = ? where user_id = ? and provider = ?').run(
    sealed,
    userId,
    provider,
  );
}

export function setDiskLimit(db: Db, userId: string, provider: string, limitGb: number): void {
  db.prepare('update disks set limit_gb = ? where user_id = ? and provider = ?').run(limitGb, userId, provider);
}

export function removeDisk(db: Db, userId: string, provider: string): void {
  db.prepare('delete from disks where user_id = ? and provider = ?').run(userId, provider);
}

/** Отгружено на диск: сумма кадров мероприятий, у которых выбран этот диск. */
export function shippedBytes(db: Db, userId: string, provider: string): number {
  const row = asRecord<{ bytes: number }>(
    db
      .prepare(
        `select coalesce(sum(ph.bytes), 0) as bytes
           from photos ph join events e on e.id = ph.event_id
          where e.owner_id = ? and e.disk_provider = ? and ph.storage = 'disk' and ph.disk_state <> 'missing'`,
      )
      .get(userId, provider),
  );
  return row?.bytes ?? 0;
}
