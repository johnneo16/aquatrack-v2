import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { rankByRisk } from '@/lib/format';
import { getSite } from '@/lib/site';

// Opens the tank that needs looking at most.
export default async function Page() {
  await connection();
  redirect(`/tanks/${rankByRisk(getSite().snapshot().state.nodes)[0].id}`);
}
