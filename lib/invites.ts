'use client';

/* Именные приглашения: список у организатора и вход по личной ссылке.
   Демо держит их в браузере, живой стенд — в API по NEXT_PUBLIC_API.
   Секрет — шесть знаков кириллицей и цифрами: по нему считается пропуск,
   и в личной ссылке нет секрета мероприятия. */

import { mapEvents } from './data/map';
import { SEEDS, nameSlug, type SeedRow } from './invite-seeds';

export { nameSlug, seedPaths } from './invite-seeds';

export type Invite = {
  name: string;
  secret: string;
  /** адрес без протокола: event.photos/i/jazz-sol/марина-котова-б7г4я9 */
  path: string;
  /** когда ссылку впервые открыли: «11 июля, 19:42»; null — ещё нет */
  opened: string | null;
  /** сколько кадров принесли по этой ссылке */
  frames: number;
};

/** Что ответил вход по личной ссылке. */
export type Entrance = { live: false } | { live: true; name: string; eventId: string };

export const HOST = 'event.photos';
const API = (process.env.NEXT_PUBLIC_API ?? '').replace(/\/$/, '');
const STORE = 'ep.invites';
const DEAD = 'ep.invites.dead';

/* Буквы без латиницы: секрет читается по-русски, и через него не угадать адрес мероприятия. */
const LETTERS = 'абвгдежзиклмнопрстуфхцчшщэюя';
const DIGITS = '0123456789';

export function newSecret(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const chars = [...bytes].map((b, i) =>
    /* первая — всегда буква: цифровой секрет печатать нечем */
    i === 0 || b % 3 !== 0 ? LETTERS[b % LETTERS.length] : DIGITS[b % DIGITS.length],
  );
  return chars.join('');
}

export const pathOf = (base: string, name: string, secret: string) =>
  `/i/${base}/${nameSlug(name) || 'гость'}-${secret}`;

export const labelOf = (path: string) => `${HOST}${path}`;

/** «2026-07-11T19:42:00Z» → «11 июля, 19:42»: в списке нужен день, а не время сервера. */
const MONTHS = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
];
export const whenSeen = (iso: string | null) => {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${hh}:${mm}`;
};

/* ---------- демо: приглашения в браузере ---------- */

type Row = SeedRow;

const readAll = (): Record<string, Row[]> => {
  try {
    const raw = localStorage.getItem(STORE);
    if (!raw) return {};
    const all = JSON.parse(raw) as Record<string, Row[]>;
    return all && typeof all === 'object' ? all : {};
  } catch {
    return {};
  }
};

const saveAll = (all: Record<string, Row[]>) => {
  try {
    localStorage.setItem(STORE, JSON.stringify(all));
  } catch {
    /* приватный режим: список живёт до перезагрузки */
  }
};

/** Список демо: первый заход кладёт семена, дальше живёт то, что человек сделал сам. */
function rowsOf(base: string): Row[] {
  const all = readAll();
  if (!(base in all)) {
    all[base] = SEEDS[base] ? SEEDS[base].map((r) => ({ ...r })) : [];
    saveAll(all);
  }
  return all[base];
}

const deadSecrets = (): string[] => {
  try {
    const raw = localStorage.getItem(DEAD);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
};

const markDead = (secret: string) => {
  try {
    localStorage.setItem(DEAD, JSON.stringify([...deadSecrets(), secret]));
  } catch {
    /* без памяти отзыва: гость по этой ссылке пройдёт до перезагрузки */
  }
};

/* ---------- живой стенд: те же операции через API ---------- */

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(API + path, {
    credentials: 'include',
    ...init,
    headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) },
  });
  if (!res.ok) throw new Error(`${res.status} ${path}`);
  return (res.status === 204 ? undefined : await res.json()) as T;
}

type Wire = {
  name: string;
  secret: string;
  link: string;
  lastSeenAt: string | null;
  uploads: number;
};

const fromWire = (base: string, w: Wire): Invite => ({
  name: w.name,
  secret: w.secret,
  path: w.link || pathOf(base, w.name, w.secret),
  opened: whenSeen(w.lastSeenAt),
  frames: w.uploads,
});

/* ---------- наружу ---------- */

export async function listInvites(base: string): Promise<Invite[]> {
  if (API) {
    const { invites } = await call<{ invites: Wire[] }>(`/api/events/${encodeURIComponent(base)}/invites`);
    return invites.map((w) => fromWire(base, w));
  }
  return rowsOf(base).map((r) => ({ ...r, path: pathOf(base, r.name, r.secret) }));
}

export async function addInvite(base: string, name: string, secret = newSecret()): Promise<Invite> {
  const clean = name.trim().replace(/\s+/g, ' ').slice(0, 40);
  if (API) {
    const { invite } = await call<{ invite: Wire }>(`/api/events/${encodeURIComponent(base)}/invites`, {
      method: 'POST',
      body: JSON.stringify({ name: clean }),
    });
    return fromWire(base, invite);
  }
  const all = readAll();
  const rows = rowsOf(base);
  all[base] = [...rows, { name: clean, secret, opened: null, frames: 0 }];
  saveAll(all);
  return { name: clean, secret, path: pathOf(base, clean, secret), opened: null, frames: 0 };
}

export async function dropInvite(base: string, secret: string): Promise<void> {
  if (API) {
    await call<void>(`/api/events/${encodeURIComponent(base)}/invites/${encodeURIComponent(secret)}`, {
      method: 'DELETE',
    });
    return;
  }
  const all = readAll();
  all[base] = rowsOf(base).filter((r) => r.secret !== secret);
  saveAll(all);
  markDead(secret);
}

/** Адрес из параметра маршрута: кириллица приходит процентной записью. */
export const plainOf = (target: string) => {
  try {
    return decodeURIComponent(target);
  } catch {
    return target;
  }
};

/** Секрет из хвоста ссылки: `марина-котова-б7г4я9` → `б7г4я9`. */
export const secretOf = (target: string) => plainOf(target).split('-').pop() ?? '';

/** Имя из адреса, если приглашение на этом устройстве неизвестно. */
const nameOf = (target: string, secret: string) => {
  const stem = target.slice(0, Math.max(0, target.length - secret.length - 1));
  const words = stem.split('-').filter(Boolean);
  return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') || 'Гость';
};

/** Вход по личной ссылке: отозванный секрет не открывается, отозванный не возвращается. */
export async function resolveInvite(base: string, target: string): Promise<Entrance> {
  const secret = secretOf(target);
  const known = mapEvents.some((e) => e.id === base);

  if (API) {
    try {
      const res = await call<{ invite: { name: string }; event: { id: string; slug: string } }>(
        `/api/i/${encodeURIComponent(base)}/${encodeURIComponent(plainOf(target))}`,
      );
      return { live: true, name: res.invite.name, eventId: known ? base : res.event.slug };
    } catch {
      return { live: false };
    }
  }

  if (!known || !secret || deadSecrets().includes(secret)) return { live: false };
  const row = rowsOf(base).find((r) => r.secret === secret);
  return { live: true, name: row?.name ?? nameOf(plainOf(target), secret), eventId: base };
}
