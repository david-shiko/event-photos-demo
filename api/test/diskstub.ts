import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

/**
 * Заглушка диска для тестов: говорит на языках Яндекс.Диска и Google Drive.
 * Это HTTP-сервер, а не подмена функции: драйверы ходят по сети так же,
 * как в бою, и проверяется весь путь — ссылка, загрузка, выдача, удаление.
 */

export type DiskStub = {
  base: string;
  files: Map<string, Buffer>;
  folders: Set<string>;
  tokenCalls: number;
  resetTokenCalls: () => void;
  close: () => Promise<void>;
};

let shared: Promise<DiskStub> | null = null;

/** Один сервер на весь прогон: тесты идут в одном процессе. */
export function diskStub(): Promise<DiskStub> {
  return (shared ??= startStub());
}

async function startStub(): Promise<DiskStub> {
  const files = new Map<string, Buffer>();
  const folders = new Set<string>();
  const state = { tokenCalls: 0 };
  let base = '';

  const server = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const body = Buffer.concat(chunks);
    const url = new URL(request.url ?? '/', 'http://stub');
    const path = url.pathname;
    const reply = (status: number, payload?: unknown, type = 'application/json') => {
      response.statusCode = status;
      if (payload !== undefined) {
        response.setHeader('content-type', type);
        response.end(Buffer.isBuffer(payload) ? payload : String(payload));
      } else {
        response.end();
      }
    };
    const json = (status: number, payload: unknown) => reply(status, JSON.stringify(payload));

    // Токен: обновление refresh token
    if (path === '/token') {
      state.tokenCalls += 1;
      return json(200, { access_token: `access-${state.tokenCalls}`, expires_in: 3600 });
    }

    // Яндекс.Диск
    if (path === '/v1/disk/resources') {
      const target = url.searchParams.get('path') ?? '';
      if (request.method === 'PUT') {
        folders.add(target);
        return reply(201);
      }
      if (request.method === 'DELETE') {
        files.delete(target);
        folders.delete(target);
        return reply(204);
      }
      if (request.method === 'GET') {
        return files.has(target) || folders.has(target)
          ? json(200, { path: target })
          : json(404, { error: 'not found' });
      }
    }
    if (path === '/v1/disk/resources/upload') {
      const target = url.searchParams.get('path') ?? '';
      return json(200, {
        href: `${base}/yandex/upload?path=${encodeURIComponent(target)}`,
        method: 'PUT',
      });
    }
    if (path === '/yandex/upload') {
      const target = url.searchParams.get('path') ?? '';
      files.set(target, body);
      return reply(201);
    }
    if (path === '/v1/disk/resources/download') {
      const target = url.searchParams.get('path') ?? '';
      if (!files.has(target)) return json(404, { error: 'not found' });
      return json(200, { href: `${base}/yandex/download?path=${encodeURIComponent(target)}` });
    }
    if (path === '/yandex/download') {
      const target = url.searchParams.get('path') ?? '';
      const data = files.get(target);
      return data ? reply(200, data, 'image/jpeg') : reply(404, 'нет файла', 'text/plain');
    }

    // Google Drive: папки и файлы
    if (path === '/drive/v3/files' && request.method === 'POST') {
      const id = `folder-${folders.size + 1}`;
      folders.add(id);
      return json(200, { id });
    }
    if (path === '/drive/v3/files' && request.method === 'GET') {
      return json(200, { files: [] });
    }
    if (path === '/upload/drive/v3/files' && request.method === 'POST') {
      const id = `file-${files.size + 1}`;
      files.set(id, googleMedia(body, String(request.headers['content-type'] ?? '')));
      return json(200, { id });
    }
    if (path.startsWith('/drive/v3/files/')) {
      const id = decodeURIComponent(path.slice('/drive/v3/files/'.length));
      if (request.method === 'DELETE') {
        files.delete(id);
        return reply(204);
      }
      if (url.searchParams.get('alt') === 'media') {
        const data = files.get(id);
        return data ? reply(200, data, 'image/jpeg') : json(404, { error: 'not found' });
      }
      if (request.method === 'GET') {
        return files.has(id) ? json(200, { id, trashed: false }) : json(404, { error: 'not found' });
      }
    }

    return json(404, { error: 'no route', path });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  // Заглушка не держит процесс: тесты завершаются, сервер уходит вместе с ними.
  server.unref();
  const { port } = server.address() as AddressInfo;
  base = `http://127.0.0.1:${port}`;
  const stub: DiskStub = {
    base,
    files,
    folders,
    get tokenCalls() {
      return state.tokenCalls;
    },
    resetTokenCalls() {
      state.tokenCalls = 0;
    },
    close: () =>
      new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve()))),
  };
  return stub;
}

/** Тело multipart/related: достаём второй кусок — сам файл. */
function googleMedia(body: Buffer, contentType: string): Buffer {
  const match = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType);
  const boundary = (match?.[1] ?? match?.[2] ?? '').trim();
  if (!boundary) return body;
  const separator = Buffer.from('\r\n\r\n');
  const first = body.indexOf(separator);
  if (first < 0) return body;
  const second = body.indexOf(separator, first + separator.length);
  if (second < 0) return body;
  const end = body.indexOf(Buffer.from(`\r\n--${boundary}--`), second + separator.length);
  return body.subarray(second + separator.length, end < 0 ? body.length : end);
}
