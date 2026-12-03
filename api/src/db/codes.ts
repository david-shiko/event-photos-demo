import { asRecord, newId, now, type Db } from '../core.ts';

export type CodeRow = {
  id: string;
  target: string;
  channel: 'email' | 'sms';
  code_hash: string;
  attempts: number;
  expires_at: number;
  consumed_at: number | null;
  created_at: number;
  ip: string | null;
};

export function insertCode(
  db: Db,
  code: { target: string; channel: 'email' | 'sms'; codeHash: string; ttlMs: number; ip?: string },
): CodeRow {
  const id = newId();
  const at = now();
  db.prepare(
    'insert into auth_codes (id, target, channel, code_hash, attempts, expires_at, consumed_at, created_at, ip) values (?, ?, ?, ?, 0, ?, null, ?, ?)',
  ).run(id, code.target, code.channel, code.codeHash, at + code.ttlMs, at, code.ip ?? null);
  return asRecord<CodeRow>(db.prepare('select * from auth_codes where id = ?').get(id))!;
}

export function lastCode(db: Db, target: string): CodeRow | null {
  return asRecord<CodeRow>(
    db.prepare('select * from auth_codes where target = ? order by created_at desc limit 1').get(target),
  );
}

export function countCodes(db: Db, target: string, since: number): number {
  const row = asRecord<{ n: number }>(
    db.prepare('select count(*) as n from auth_codes where target = ? and created_at > ?').get(target, since),
  );
  return row?.n ?? 0;
}

export function countCodesByIp(db: Db, ip: string, since: number): number {
  const row = asRecord<{ n: number }>(
    db.prepare('select count(*) as n from auth_codes where ip = ? and created_at > ?').get(ip, since),
  );
  return row?.n ?? 0;
}

export function bumpAttempts(db: Db, id: string): number {
  db.prepare('update auth_codes set attempts = attempts + 1 where id = ?').run(id);
  const row = asRecord<{ attempts: number }>(
    db.prepare('select attempts from auth_codes where id = ?').get(id),
  );
  return row?.attempts ?? 0;
}

export function consumeCode(db: Db, id: string): void {
  db.prepare('update auth_codes set consumed_at = ? where id = ?').run(now(), id);
}

export function deleteCodesForTarget(db: Db, target: string): void {
  db.prepare('delete from auth_codes where target = ?').run(target);
}
