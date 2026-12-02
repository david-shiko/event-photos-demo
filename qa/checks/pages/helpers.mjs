// Общие хелперы проверок страниц: чистый гость и заранее выполненный вход.

export const clearGuest = (h) =>
  h.page.evaluate(async () => {
    localStorage.clear();
    await new Promise((r) => {
      const q = indexedDB.deleteDatabase('ep-uploads');
      q.onsuccess = q.onerror = q.onblocked = r;
    });
  });

/* кабинет открыт только вошедшему: этим проверкам вход не по теме, входим заранее */
export const signIn = (h) =>
  h.page.evaluate(() => localStorage.setItem('ep.auth', JSON.stringify({ via: 'phone', name: 'Давид' })));
