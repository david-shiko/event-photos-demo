import type { Metadata } from 'next';
import Guests from '@/components/Guests';
import { eventFor, mapEvents, people } from '@/lib/data';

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
  const title = `Гости — ${ev.title}`;
  const description = `${people(ev.sources)} принесли кадры на «${ev.title}»: кто представился сам, во сколько был и сколько снял.`;
  return { title, description, openGraph: { title, description, type: 'article' } };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Guests id={id} />;
}
