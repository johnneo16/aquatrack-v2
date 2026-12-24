import { getSite } from '@/lib/site';

// Asks the simulated city for extra water.
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const result = getSite().requestExtra(body?.amount);
  if (result.ok) return Response.json(result, { status: 201 });
  return Response.json({ error: result.error }, { status: result.code === 'conflict' ? 409 : 400 });
}
