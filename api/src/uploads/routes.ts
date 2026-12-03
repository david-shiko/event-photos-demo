import type { FastifyInstance } from 'fastify';
import type { Config } from '../config.ts';
import type { Db } from '../core.ts';
import { newId } from '../core.ts';
import { eventBySlug, eventStorage } from '../db/events.ts';
import { markPhotoMissing, insertPhoto, photoById, photosOfEvent } from '../db/photos.ts';
import { touchPass } from '../db/passes.ts';
import { optionalUser, readPass, requireUser } from '../auth/session.ts';
import { ApiError } from '../http.ts';
import { photoJson } from '../events/routes.ts';
import { checkOriginal, extensionOf, mimeOf, openOriginal, shipOriginal } from '../disks/files.ts';
import { stripMeta } from '../disks/meta.ts';
import { dropFiles, preparePhoto, readOriginal, readPreview, savePreview } from './store.ts';

const DAY = 86_400_000;

/** Оригинал уехал на диск — у нас остаётся превью. Карточка живёт, пока жива запись. */
export function uploadRoutes(app: FastifyInstance, ctx: { db: Db; cfg: Config }): void {
  app.post('/api/events/:slug/photos', { preHandler: optionalUser(ctx.db) }, async (request, reply) => {
    const { slug } = request.params as { slug: string };
    const event = eventBySlug(ctx.db, slug);
    if (!event) throw new ApiError(404, 'event_not_found');

    const pass = readPass(request, ctx.db);
    const guestPass = pass && pass.event_id === event.id ? pass : null;
    if (!request.user && !guestPass) {
      throw new ApiError(401, 'pass_required', 'Назовитесь, чтобы отдать кадры');
    }
    if (guestPass && guestPass.uploads >= ctx.cfg.passMaxPhotos) {
      throw new ApiError(429, 'pass_limit', 'Этот пропуск своё отдал');
    }

    const storage = eventStorage(ctx.db, event.id);
    if (storage.bytes >= ctx.cfg.eventQuotaBytes) throw new ApiError(413, 'event_quota');

    const part = await request.file();
    if (!part) throw new ApiError(400, 'file_required', 'Файл не пришёл');
    let data: Buffer;
    try {
      data = await part.toBuffer();
    } catch (error) {
      if ((error as { code?: string }).code === 'FST_REQ_FILE_TOO_LARGE') {
        throw new ApiError(413, 'file_too_large', 'Файл больше лимита');
      }
      throw error;
    }
    if (data.length === 0) throw new ApiError(400, 'file_empty');

    if (storage.bytes + data.length > ctx.cfg.eventQuotaBytes) throw new ApiError(413, 'event_quota');
    if (guestPass && guestPass.bytes + data.length > ctx.cfg.passMaxBytes) {
      throw new ApiError(413, 'pass_quota');
    }

    const field = (part.fields as { signed?: { value?: unknown } } | undefined)?.signed?.value;
    const signed = field === true || field === '1' || field === 'true';
    if (signed && !request.user) {
      throw new ApiError(401, 'sign_in_required', 'Чтобы подписать кадр, войдите');
    }
    if (signed && !request.user!.name) {
      throw new ApiError(409, 'name_required', 'В профиле нет имени — подписать нечем');
    }

    const prepared = await preparePhoto(data, ctx.cfg.previewWidth);
    const photoId = newId();

    // Диск не принял — убираем и превью: у нас не должно остаться ни файла, ни карточки.
    const previewPath = await savePreview(ctx.cfg.dataDir, event.id, photoId, prepared.preview);
    let shipped;
    try {
      shipped = await shipOriginal(ctx, event, {
        photoId,
        data,
        format: prepared.format,
        mime: mimeOf(prepared.format),
      });
    } catch (error) {
      await dropFiles([previewPath]);
      throw error;
    }

    let photo;
    try {
      photo = insertPhoto(ctx.db, {
        id: photoId,
        eventId: event.id,
        passId: guestPass?.id ?? null,
        userId: request.user?.id ?? null,
        uploaderName: guestPass ? (guestPass.name ?? 'Гость') : (request.user?.name ?? 'Фотограф'),
        fileName: part.filename,
        bytes: data.length,
        width: prepared.width,
        height: prepared.height,
        format: prepared.format,
        originalPath: '',
        previewPath,
        storage: 'disk',
        diskProvider: shipped.provider,
        diskPath: shipped.path,
        authorName: signed ? request.user!.name : null,
        authorUserId: signed ? request.user!.id : null,
        takenAt: null,
        expiresAt: event.starts_at + event.storage_days * DAY,
      });
    } catch (error) {
      await dropFiles([previewPath]);
      throw error;
    }
    if (guestPass) touchPass(ctx.db, guestPass.id, data.length);

    return reply.code(201).send({ photo: photoJson(photo, slug) });
  });

  app.get('/api/events/:slug/photos/:id/preview', { preHandler: optionalUser(ctx.db) }, async (request, reply) => {
    const { slug, id } = request.params as { slug: string; id: string };
    const event = eventBySlug(ctx.db, slug);
    if (!event) throw new ApiError(404, 'event_not_found');
    const photo = photoById(ctx.db, id);
    if (!photo || photo.event_id !== event.id || photo.disk_state === 'missing') {
      throw new ApiError(404, 'photo_not_found');
    }
    // Скрытый кадр видит только владелец: иначе он вернётся по прямой ссылке.
    if (photo.hidden_at && request.user?.id !== event.owner_id) {
      throw new ApiError(404, 'photo_not_found');
    }
    const file = await readPreview(photo.preview_path);
    return reply
      .header('content-type', 'image/webp')
      .header('cache-control', 'public, max-age=31536000, immutable')
      .send(file);
  });

  /** Скачивание идёт через нас: ссылка на диск временная, токен наружу не уходит. */
  app.get('/api/events/:slug/photos/:id/file', { preHandler: optionalUser(ctx.db) }, async (request, reply) => {
    const { slug, id } = request.params as { slug: string; id: string };
    const event = eventBySlug(ctx.db, slug);
    if (!event) throw new ApiError(404, 'event_not_found');
    const photo = photoById(ctx.db, id);
    if (!photo || photo.event_id !== event.id) throw new ApiError(404, 'photo_not_found');
    if (photo.hidden_at && request.user?.id !== event.owner_id) {
      throw new ApiError(404, 'photo_not_found');
    }
    if (photo.disk_state === 'missing') throw new ApiError(410, 'photo_gone', 'Оригинала больше нет на диске');

    const name = photo.file_name || `${photo.id}.${extensionOf(photo.format)}`;
    reply.header('content-disposition', `attachment; filename*=UTF-8''${encodeURIComponent(name)}`);

    let original: Buffer;
    if (photo.storage === 'local') {
      original = await readOriginal(photo.original_path);
    } else {
      try {
        const file = await openOriginal(ctx, event, photo);
        original = file.body ? Buffer.from(await new Response(file.body).arrayBuffer()) : Buffer.alloc(0);
      } catch (error) {
        if (error instanceof ApiError && error.code === 'photo_gone') {
          markPhotoMissing(ctx.db, photo.id);
          await dropFiles([photo.preview_path]);
        }
        throw error;
      }
    }

    // Оригинал отдаём без EXIF: координаты съёмки — не часть кадра.
    const clean = await stripMeta(original, photo.format);
    return reply
      .header('content-type', mimeOf(photo.format))
      .header('content-length', String(clean.length))
      .send(clean);
  });

  /**
   * Проверка диска: владелец видит, что оригиналы ещё на месте. Удалённый
   * оригинал гасит карточку и превью — серых заглушек не оставляем.
   */
  app.post(
    '/api/events/:slug/storage/check',
    { preHandler: requireUser(ctx.db) },
    async (request) => {
      const { slug } = request.params as { slug: string };
      const event = eventBySlug(ctx.db, slug);
      if (!event) throw new ApiError(404, 'event_not_found');
      if (event.owner_id !== request.user!.id) throw new ApiError(403, 'not_owner');

      const rows = photosOfEvent(ctx.db, event.id, 500, true).filter((photo) => photo.storage === 'disk');
      let missing = 0;
      for (const photo of rows) {
        const alive = await checkOriginal(ctx, event, photo);
        if (alive) continue;
        markPhotoMissing(ctx.db, photo.id);
        await dropFiles([photo.preview_path]);
        missing += 1;
      }
      return { checked: rows.length, missing };
    },
  );
}
