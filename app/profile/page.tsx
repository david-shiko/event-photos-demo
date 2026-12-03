import type { Metadata } from 'next';
import Profile from '@/components/Profile';

export const metadata: Metadata = {
  title: 'Портфолио — съёмки фотографа',
  description: 'Витрина фотографа: список съёмок, тумблер «Отображать», сколько кадров в портфолио и сколько скрыл организатор.',
};

export default function Page() {
  return <Profile />;
}
