import { getSite } from '@/lib/site';
import type { TankerResult } from '@/lib/types';

type Context = { params: Promise<{ id: string }> };

function respond(result: TankerResult, success: number) {
  if (result.ok) return Response.json(result, { status: success });
  return Response.json({ error: result.error }, { status: result.code === 'conflict' ? 409 : 404 });
}

export async function PUT(_request: Request, { params }: Context) {
  return respond(getSite().sendTanker((await params).id), 201);
}

export async function DELETE(_request: Request, { params }: Context) {
  return respond(getSite().cancelTanker((await params).id), 200);
}
