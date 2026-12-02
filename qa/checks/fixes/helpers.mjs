// Общий хелпер проверок правок: чистый гость без загруженных кадров.

export const clearGuest = (h) =>
  h.page.evaluate(async () => {
    localStorage.clear();
    await new Promise((r) => {
      const q = indexedDB.deleteDatabase('ep-uploads');
      q.onsuccess = q.onerror = q.onblocked = r;
    });
  });
