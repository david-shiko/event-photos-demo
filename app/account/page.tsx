import type { Metadata } from 'next';
import AccountData from '@/components/AccountData';

export const metadata: Metadata = {
  title: 'Мои данные — имя, город и контакты',
  description: 'Один экран личных данных: имя, телефон, почта, мессенджеры. Фотографские поля открываются тумблером «Я — фотограф».',
};

export default function Page() {
  return <AccountData />;
}
