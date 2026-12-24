import type { Metadata } from 'next';
import { SupplyView } from '@/components/supply-view';

export const metadata: Metadata = { title: 'City supply' };

export default function Page() {
  return <SupplyView />;
}
