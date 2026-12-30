import { createClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { RoomServiceClient } from 'livekit-server-sdk';
export const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
export async function authenticated(request: NextRequest, admin = false) {
  const bearer = request.headers.get('authorization');
  if (!bearer?.startsWith('Bearer ')) throw new Error('AUTH_REQUIRED');
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    global: { headers: { Authorization: bearer } }, auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: { user }, error } = await db.auth.getUser(bearer.slice(7));
  if (error || !user) throw new Error('AUTH_REQUIRED');
  if (admin) { const check = await db.rpc('moderation_access'); if (check.error || check.data !== true) throw new Error(check.error?.message === 'MFA_REQUIRED' ? 'MFA_REQUIRED' : 'ADMIN_REQUIRED'); }
  return { db, user };
}
export function serviceDb() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('NOT_CONFIGURED');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
export function videoService() {
  const { LIVEKIT_URL: url, LIVEKIT_API_KEY: key, LIVEKIT_API_SECRET: secret } = process.env;
  if (!url || !key || !secret) throw new Error('NOT_CONFIGURED');
  return new RoomServiceClient(url.replace(/^wss:/, 'https:'), key, secret);
}
export function failure(e: unknown) {
  const message = (e as { message?: string })?.message ?? '';
  const known = ['AUTH_REQUIRED','ADMIN_REQUIRED','MFA_REQUIRED','NO_SHARED_PRESENCE','REPORT_RATE_LIMIT','INVALID_REPORT','INVALID_TARGET','IDEMPOTENCY_CONFLICT','INVALID_ACTION','INVALID_OPERATION','REASON_REQUIRED','PUBLIC_REASON_REQUIRED','REVIEW_TIME_REQUIRED','NOT_FOUND','RESTRICTION_REQUIRED','INVALID_RELATED_REPORT','INVALID_STATUS','INVALID_SEVERITY','INVALID_NOTE','INVALID_HOLD'];
  const code = known.includes(message) ? message : 'REQUEST_FAILED';
  return reply({ error: code }, code === 'AUTH_REQUIRED' ? 401 : ['ADMIN_REQUIRED','MFA_REQUIRED','NO_SHARED_PRESENCE'].includes(code) ? 403 : code === 'REPORT_RATE_LIMIT' ? 429 : code === 'NOT_FOUND' ? 404 : code === 'REQUEST_FAILED' ? 503 : 400);
}
export async function body(request: NextRequest) {
  const text = await request.text();
  if (text.length > 12000) throw new Error('INVALID_REPORT');
  try { return JSON.parse(text); } catch { throw new Error('INVALID_REPORT'); }
}
