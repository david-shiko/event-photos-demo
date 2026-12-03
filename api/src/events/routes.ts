import type { FastifyInstance } from 'fastify';
import type { Config } from '../config.ts';
import type { Db } from '../core.ts';
import {
  createEvent,
  eventById,
  eventBySlug,
  eventStats,
  listEvents,
  listOwnerEvents,
  resetEventFolder,
  updateEvent,
  type EventPatch,
  type EventRow,
} from '../db/events.ts';
import { addressOwner, rotateAddress } from '../db/links.ts';
import { diskOf } from '../db/disks.ts';
import { hiddenPhotosOfEvent, latestPhoto, photoById, photosOfEvent, setPhotoHidden, type PhotoRow } from '../db/photos.ts';
import { guestCount } from '../db/passes.ts';
import { canWrite, diskStatus, type DiskStatus } from '../disks/files.ts';
import { optionalUser, requireUser } from '../auth/session.ts';
import { ApiError } from '../http.ts';

export type EventStats = { photos: number; bytes: number; cover: PhotoRow | null };

export function photoJson(row: PhotoRow, slug: string) {
  return {
    id: row.id,
    fileName: row.file_name,
    bytes: row.bytes,
    width: row.width,
    height: row.height,
    format: row.format,
    uploader: row.uploader_name,
    author: row.author_name,
    signed: row.author_name !== null,
    hidden: row.hidden_at !== null,
    hiddenAt: row.hidden_at,
    storage: row.storage,
    takenAt: row.taken_at,
    createdAt: row.created_at,
    previewUrl: `/api/events/${slug}/photos/${row.id}/preview`,
    fileUrl:
      row.disk_state === 'missing' ? null : `/api/events/${slug}/photos/${row.id}/file`,
  };
}

export function eventJson(row: EventRow, stats: EventStats, disk: DiskStatus) {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    place: row.place,
    lat: row.lat,
    lon: row.lon,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    visibility: row.visibility,
    storageDays: row.storage_days,
    diskProvider: row.disk_provider,
    disk,
    photos: stats.photos,
    bytes: stats.bytes,
    coverUrl: stats.cover ? `/api/events/${row.slug}/photos/${stats.cover.id}/preview` : null,
    url: `/e/${row.slug}/`,
  };
}

const DAY = 86_400_000;

function statsOf(db: Db, event: EventRow): EventStats {
  return { ...eventStats(db, event.id), cover: latestPhoto(db, event.id) };
}

function view(db: Db, event: EventRow) {
  return eventJson(event, statsOf(db, event), diskStatus(db, event));
}

/** Диск мероприятия обязан быть подключён: без него оригиналу некуда лечь. */
function checkDisk(db: Db, userId: string, provider: string | null): void {
  if (!provider) return;
  if (!canWrite(provider)) {
    throw new ApiError(501, 'provider_unsupported', 'Этот диск пока не принимает файлы');
  }
  const disk = diskOf(db, userId, provider);
  if (!disk?.connected_at) {
    throw new ApiError(409, 'disk_not_connected', 'Сначала подключите этот диск');
  }
}

const listQuery = {
  type: 'object',
  additionalProperties: false,
  properties: {
    from: { type: 'integer' },
    to: { type: 'integer' },
    limit: { type: 'integer', minimum: 1, maximum: 500 },
  },
} as const;

const createBody = {
  type: 'object',
  required: ['title', 'lat', 'lon', 'startsAt'],
  additionalProperties: false,
  properties: {
    title: { type: 'string', minLength: 1, maxLength: 120 },
    place: { type: ['string', 'null'], maxLength: 200 },
    lat: { type: 'number', minimum: -90, maximum: 90 },
    lon: { type: 'number', minimum: -180, maximum: 180 },
    startsAt: { type: 'integer' },
    endsAt: { type: ['integer', 'null'] },
    storageDays: { type: 'integer', minimum: 7, maximum: 365 },
    visibility: { type: 'string', enum: ['public', 'link'] },
    diskProvider: { type: ['string', 'null'], enum: ['yandex', 'google', 'mailru', null] },
  },
} as const;

const hiddenBody = {
  type: 'object',
  required: ['hidden'],
  additionalProperties: false,
  properties: { hidden: { type: 'boolean' } },
} as const;

const patchBody = {
  type: 'object',
  additionalProperties: false,
  minProperties: 1,
  properties: {
    title: { type: 'string', minLength: 1, maxLength: 120 },
    place: { type: ['string', 'null'], maxLength: 200 },
    startsAt: { type: 'integer' },
    endsAt: { type: ['integer', 'null'] },
    storageDays: { type: 'integer', minimum: 7, maximum: 365 },
    visibility: { type: 'string', enum: ['public', 'link'] },
    diskProvider: { type: ['string', 'null'], enum: ['yandex', 'google', 'mailru', null] },
  },
} as const;

function ownedEvent(db: Db, slug: string, userId: string): EventRow {
  const alias = addressOwner(db, slug);
  const event = eventBySlug(db, slug) ?? (alias ? eventById(db, alias.event_id) : null);
  if (!event) throw new ApiError(404, 'event_not_found');
  if (event.owner_id !== userId) throw new ApiError(403, 'not_owner');
  return event;
}

export function eventRoutes(app: FastifyInstance, ctx: { db: Db; cfg: Config }): void {
  /** Мероприятия для карты: только открытые и только в запрошенном окне дат. */
  app.get('/api/events', { schema: { querystring: listQuery } }, async (request) => {
    const query = request.query as { from?: number; to?: number; limit?: number };
    const to = query.to ?? Date.now() + 90 * DAY;
    const from = query.from ?? Date.now() - 30 * DAY;
    const rows = listEvents(ctx.db, { from, to, limit: Math.min(query.limit ?? 200, 500) });
    return { events: rows.map((row) => view(ctx.db, row)) };
  });

  app.get('/api/events/mine', { preHandler: requireUser(ctx.db) }, async (request) => ({
    events: listOwnerEvents(ctx.db, request.user!.id).map((row) => view(ctx.db, row)),
  }));

  app.post('/api/events', { preHandler: requireUser(ctx.db), schema: { body: createBody } }, async (request, reply) => {
    const body = request.body as {
      title: string;
      place?: string | null;
      lat: number;
      lon: number;
      startsAt: number;
      endsAt?: number | null;
      storageDays?: number;
      visibility?: 'public' | 'link';
      diskProvider?: string | null;
    };
    const diskProvider = body.diskProvider ?? null;
    checkDisk(ctx.db, request.user!.id, diskProvider);
    const event = createEvent(ctx.db, {
      ownerId: request.user!.id,
      title: body.title.trim(),
      place: body.place?.trim() ?? null,
      lat: body.lat,
      lon: body.lon,
      startsAt: body.startsAt,
      endsAt: body.endsAt ?? null,
      storageDays: body.storageDays ?? 90,
      visibility: body.visibility ?? 'public',
      diskProvider,
    });
    return reply.code(201).send({ event: view(ctx.db, event) });
  });

  /** Страница мероприятия: ссылка и есть доступ, поэтому отдельного входа не требуем. */
  app.get('/api/events/:slug', { preHandler: optionalUser(ctx.db) }, async (request) => {
    const { slug } = request.params as { slug: string };
    const alias = addressOwner(ctx.db, slug);
    const event = eventBySlug(ctx.db, slug) ?? (alias ? eventById(ctx.db, alias.event_id) : null);
    if (!event) throw new ApiError(404, 'event_not_found');
    const isOwner = request.user?.id === event.owner_id;
    const payload = view(ctx.db, event);
    return {
      // сколько скрыто, знает только владелец: гостю это не его дело
      event: isOwner ? { ...payload, hiddenCount: hiddenPhotosOfEvent(ctx.db, event.id).length } : payload,
      photos: photosOfEvent(ctx.db, event.id, 200).map((photo) => photoJson(photo, slug)),
      guests: guestCount(ctx.db, event.id),
      isOwner,
    };
  });

  app.patch(
    '/api/events/:slug',
    { preHandler: requireUser(ctx.db), schema: { body: patchBody } },
    async (request) => {
      const { slug } = request.params as { slug: string };
      const event = ownedEvent(ctx.db, slug, request.user!.id);
      const body = request.body as EventPatch & { diskProvider?: string | null };
      if (body.diskProvider !== undefined && body.diskProvider !== event.disk_provider) {
        checkDisk(ctx.db, request.user!.id, body.diskProvider);
      }
      updateEvent(ctx.db, event.id, {
        title: body.title?.trim(),
        place: body.place,
        startsAt: body.startsAt,
        endsAt: body.endsAt,
        storageDays: body.storageDays,
        visibility: body.visibility,
        diskProvider: body.diskProvider,
      });
      // Папка прежнего диска к новому не относится: создадим заново.
      if (body.diskProvider !== undefined && body.diskProvider !== event.disk_provider) {
        resetEventFolder(ctx.db, event.id);
      }
      if (body.title !== undefined) rotateAddress(ctx.db, event, body.title);
      const updated = eventById(ctx.db, event.id)!;
      return { event: view(ctx.db, updated) };
    },
  );

  /** Скрытие кадра — дело организатора: файл остаётся, карточка уходит из галереи. */
  app.patch(
    '/api/events/:slug/photos/:id',
    { preHandler: requireUser(ctx.db), schema: { body: hiddenBody } },
    async (request) => {
      const { slug, id } = request.params as { slug: string; id: string };
      const event = eventBySlug(ctx.db, slug);
      if (!event) throw new ApiError(404, 'event_not_found');
      if (event.owner_id !== request.user!.id) throw new ApiError(403, 'not_owner');
      const photo = photoById(ctx.db, id);
      if (!photo || photo.event_id !== event.id) throw new ApiError(404, 'photo_not_found');

      const { hidden } = request.body as { hidden: boolean };
      setPhotoHidden(ctx.db, photo.id, hidden ? request.user!.id : null);
      return { photo: photoJson(photoById(ctx.db, photo.id)!, slug) };
    },
  );

  /** Список скрытых кадров мероприятия: только владелец, только для возврата. */
  app.get('/api/events/:slug/hidden', { preHandler: requireUser(ctx.db) }, async (request) => {
    const { slug } = request.params as { slug: string };
    const event = eventBySlug(ctx.db, slug);
    if (!event) throw new ApiError(404, 'event_not_found');
    if (event.owner_id !== request.user!.id) throw new ApiError(403, 'not_owner');
    return {
      photos: hiddenPhotosOfEvent(ctx.db, event.id).map((photo) => photoJson(photo, slug)),
    };
  });
}
