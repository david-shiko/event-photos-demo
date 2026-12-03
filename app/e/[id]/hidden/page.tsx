import type { Metadata } from 'next';
import HiddenFrames from '@/components/HiddenFrames';
import { eventFor, frames, mapEvents } from '@/lib/data';

export function generateStaticParams() {
  return mapEvents.map((e) => ({ id: e.id }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const ev = eventFor(id);
  const title = `Скрытые кадры — ${ev.title}`;
  const description = `${frames(ev.counts.all)} на «${ev.title}»: что организатор убрал из галереи и что можно вернуть назад.`;
  return { title, description, openGraph: { title, description, type: 'article' } };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <HiddenFrames id={id} />;
}
