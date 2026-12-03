/* Настоящие файлы гостя: лежат в IndexedDB, а не в памяти вкладки.
   Так кадр переживает перезагрузку и правда появляется в мероприятии.
   Обёртку над IndexedDB держит idb-keyval (Apache-2.0): транзакции, курсоры и версии
   базы — его работа, у нас только запись и выборка по мероприятию. */

import { createStore, del, entries, set } from 'idb-keyval';

export type StoredUpload = {
  id: string;
  eventId: string;
  name: string;
  type: string;
  size: number;
  addedAt: number;
  /** время самого файла: по нему кадры идут в галерее, а не по порядку заливки */
  takenAt?: number;
  /** подпись автора: имя есть только у кадра, залитого с галочкой «Показать моё авторство» */
  author?: string;
  blob: Blob;
};

/* имя базы и стора не меняем: загруженное до перевода остаётся на месте */
const store = createStore('ep-uploads', 'files');

export async function saveUpload(eventId: string, file: File, author?: string): Promise<string> {
  const id = `${eventId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  await set(
    id,
    {
      id,
      eventId,
      name: file.name,
      type: file.type,
      size: file.size,
      addedAt: Date.now(),
      takenAt: file.lastModified || undefined,
      author,
      blob: file,
    } satisfies StoredUpload,
    store,
  );
  return id;
}

/** Отмена: файл уже лёг в базу — убираем его, чтобы отмена была настоящей. */
export async function removeUpload(id: string): Promise<void> {
  await del(id, store);
}

export async function readUploads(eventId: string): Promise<StoredUpload[]> {
  const all = await entries<string, StoredUpload>(store);
  return all
    .map(([, row]) => row)
    .filter((row) => row.eventId === eventId)
    /* порядок — по времени кадра: у старых записей времени файла нет, берём заливку */
    .sort((a, b) => (a.takenAt ?? a.addedAt) - (b.takenAt ?? b.addedAt));
}

export async function clearUploads(eventId: string): Promise<void> {
  const all = await entries<string, StoredUpload>(store);
  await Promise.all(all.filter(([, row]) => row.eventId === eventId).map(([key]) => del(key, store)));
}
