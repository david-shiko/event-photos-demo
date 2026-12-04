'use client';

import { useEffect, useRef } from 'react';

/**
 * «Назад» закрывает то, что открыто поверх страницы, а не уводит с неё.
 * Открытие кладёт в историю свою запись; popstate — это «назад», закрываем.
 *
 * Запись одна на слои: если она уже стоит (`history.state.layer`), вторую не
 * добавляем. Так двойной запуск эффекта в разработке не съедает «назад» и не
 * закрывает слой сразу после открытия.
 */
export function useBackClose(onClose: () => void) {
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    try {
      if (!(history.state as { layer?: boolean } | null)?.layer) {
        history.pushState({ layer: true }, '');
      }
    } catch {
      /* история недоступна — живём без этого */
    }
    const onPop = () => close.current();
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
}
