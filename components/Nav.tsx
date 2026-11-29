'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';

const KEY = 'ep:trail';

/* След экранов этой вкладки: «назад» ведёт туда, откуда пришли, а не на карту.
   Исключение одно — глубокий вход по ссылке (чат, новая вкладка): следа нет,
   и тогда честно открывается запасной экран. */
export function Trail() {
  const path = usePathname();
  useEffect(() => {
    try {
      const arr = JSON.parse(sessionStorage.getItem(KEY) ?? '[]') as string[];
      if (arr[arr.length - 1] !== path) {
        arr.push(path);
        sessionStorage.setItem(KEY, JSON.stringify(arr.slice(-20)));
      }
    } catch {
      /* приватный режим: истории нет, «назад» пойдёт в запасной экран */
    }
  }, [path]);
  return null;
}

export default function Back({
  fallback,
  label,
  className,
}: {
  fallback: string;
  label: string;
  className?: string;
}) {
  const router = useRouter();
  return (
    <button
      type="button"
      className={className}
      aria-label={label}
      onClick={() => {
        let depth = 0;
        try {
          depth = (JSON.parse(sessionStorage.getItem(KEY) ?? '[]') as string[]).length;
        } catch {
          depth = 0;
        }
        if (depth > 1) router.back();
        else router.push(fallback);
      }}
    >
      ‹
    </button>
  );
}
