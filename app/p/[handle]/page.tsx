import type { Metadata } from 'next';
import PublicProfile from '@/components/PublicProfile';

/* один демо-профиль: страница одна, адрес — из скилла, как и vecher.ru/p/smirnova */
export function generateStaticParams() {
  return [{ handle: 'smirnova' }];
}

export const metadata: Metadata = {
  title: 'Анна Смирнова — фотограф',
  description: 'Профиль фотографа: съёмки, контакты по нажатию. Открывается без приложения и регистрации.',
};

export default async function Page({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  return <PublicProfile handle={handle} />;
}
