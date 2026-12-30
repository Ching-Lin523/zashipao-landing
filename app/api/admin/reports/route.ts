import { NextRequest } from 'next/server';
import { authenticated, failure, reply } from '@/lib/moderation/server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request: NextRequest) {
 try {
  const { db } = await authenticated(request,true);
  const offset=Number(request.nextUrl.searchParams.get('offset') ?? 0);
  if (!Number.isSafeInteger(offset) || offset<0) return reply({ error: 'INVALID_FILTER' },400);
  const { data,error }=await db.rpc('moderation_list',{p_status:request.nextUrl.searchParams.get('status') ?? 'all',p_offset:offset});
  if(error) throw error; return reply({ reports:data });
 } catch(e){return failure(e);}
}
