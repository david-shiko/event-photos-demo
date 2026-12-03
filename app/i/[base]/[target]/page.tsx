import type { Metadata } from 'next';
import InviteLanding from '@/components/InviteLanding';
import { seedPaths } from '@/lib/invite-seeds';

/* Статический экспорт отдаёт страницы только для известных адресов: демо-приглашения
   собираются заранее, остальные ловит app/not-found.tsx на клиенте. */
export function generateStaticParams() {
  return seedPaths();
}

export const metadata: Metadata = {
  title: 'Именное приглашение — Мероприятие',
  robots: { index: false, follow: false },
};

export default async function Page({ params }: { params: Promise<{ base: string; target: string }> }) {
  const { base, target } = await params;
  return <InviteLanding base={base} target={target} />;
}
