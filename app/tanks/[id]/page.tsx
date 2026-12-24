import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TankView } from '@/components/tank-view';
import { isTank, NODES } from '@/lib/simulator';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return isTank(id) ? { title: NODES[id].name } : {};
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  if (!isTank(id)) notFound();
  return <TankView id={id} />;
}
