import type { Metadata } from 'next';
import './globals.css';
import './globals-upload.css';
import './globals-cab.css';
import './globals-cal.css';
import './event.css';
import './event-timeline.css';
import './event-states.css';
import './event-pay.css';
import { Trail } from '@/components/Nav';

export const metadata: Metadata = {
  title: 'вечер — все кадры одного вечера в одной ссылке',
  description: 'Демо: карта вечера, кадры, загрузка, кабинет фотографа. Мок-данные.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body>
        <Trail />
        {children}
      </body>
    </html>
  );
}
