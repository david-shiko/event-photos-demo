/* Настоящие файлы гостя: лежат в IndexedDB, а не в памяти вкладки.
   Так кадр переживает перезагрузку и правда появляется в вечере. */

export type StoredUpload = {
  id: string;
  eventId: string;
  name: string;
  type: string;
  size: number;
  addedAt: number;
  blob: Blob;
};

const DB = 'ep-uploads';
const STORE = 'files';
const INDEX = 'eventId';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'id' });
        store.createIndex(INDEX, INDEX, { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveUpload(eventId: string, file: File): Promise<string> {
  const db = await open();
  const id = `${eventId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put({
      id,
      eventId,
      name: file.name,
      type: file.type,
      size: file.size,
      addedAt: Date.now(),
      blob: file,
    } satisfies StoredUpload);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
  db.close();
  return id;
}

/** Отмена: файл уже лёг в базу — убираем его, чтобы отмена была настоящей. */
export async function removeUpload(id: string): Promise<void> {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
  db.close();
}

export async function readUploads(eventId: string): Promise<StoredUpload[]> {
  const db = await open();
  const rows = await new Promise<StoredUpload[]>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).index(INDEX).getAll(eventId);
    req.onsuccess = () => resolve((req.result as StoredUpload[]) ?? []);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return rows.sort((a, b) => a.addedAt - b.addedAt);
}

export async function clearUploads(eventId: string): Promise<void> {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const req = store.index(INDEX).openCursor(IDBKeyRange.only(eventId));
    req.onsuccess = () => {
      const cur = req.result;
      if (cur) {
        store.delete(cur.primaryKey);
        cur.continue();
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}
